import { Router, type RequestHandler, type Response } from "express";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { MongoServerError } from "mongodb";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { db, profiles } from "./db.js";
import { Problem } from "./config.js";

type Session = { hash: string; expires: Date };
const users = db.collection<{
  _id: string;
  name: string;
  salt: string;
  digest: string;
  sessions: Session[];
}>("shoppingAccounts");
const cookie = {
  httpOnly: true,
  secure: !!process.env.VERCEL || process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/api",
};
const lifetime = 30 * 86400000;
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key)),
    ),
  );
}
const name = z.string().trim().min(1).max(50);
const credentials = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,30}$/),
  password: z.string().min(12).max(128),
});
const limited = rateLimit({
  limit: 12,
  windowMs: 15 * 60000,
  message: { error: "Too many attempts. Try again in 15 minutes." },
});
export const identify: RequestHandler = async (req, res, next) => {
  const match = req.headers.cookie?.match(
    /(?:^|; )pmg_login=([a-z0-9_]{3,30})[.]([a-f0-9]{64})(?:;|$)/,
  );
  if (match) {
    const token = hash(match[2]);
    const user = await users.findOne(
      {
        _id: match[1],
        sessions: { $elemMatch: { hash: token, expires: { $gt: new Date() } } },
      },
      { projection: { name: 1 } },
    );
    if (user) {
      res.locals.user = { username: user._id, name: user.name };
      res.locals.owner = "account:" + user._id;
      res.locals.token = token;
    }
  }
  if (
    req.method !== "GET" &&
    (req.get("x-pmg-user") ?? "guest") !==
      (res.locals.user ? "user:" + res.locals.user.username : "guest")
  )
    throw new Problem("Account changed. Reload this page.", 409);
  next();
};
async function signIn(res: Response, username: string) {
  const key = randomBytes(32).toString("hex");
  await users.updateOne(
    { _id: username },
    {
      $push: {
        sessions: {
          $each: [
            { hash: hash(key), expires: new Date(Date.now() + lifetime) },
          ],
          $slice: -8,
        },
      },
    },
  );
  res
    .cookie("pmg_login", username + "." + key, { ...cookie, maxAge: lifetime })
    .sendStatus(204);
}
export const account = Router();
account.post(["/login", "/register"], limited, async (req, res) => {
  if (res.locals.user)
    throw new Problem("Log out before switching accounts.", 409);
  const { username, password } = credentials.parse(req.body);
  if (req.path === "/register") {
    const display = name.parse(req.body.name);
    const salt = randomBytes(16).toString("hex");
    const digest = (await derive(password, salt)).toString("hex");
    const guest =
      req.body.copyGuest === true
        ? await profiles.findOne({ _id: res.locals.owner })
        : null;
    try {
      await users.insertOne({
        _id: username,
        name: display,
        salt,
        digest,
        sessions: [],
      });
    } catch (err) {
      if (err instanceof MongoServerError && err.code === 11000)
        throw new Problem("That username is taken. Try another.", 409);
      throw err;
    }
    if (guest)
      await profiles.insertOne({
        _id: "account:" + username,
        saved: guest.saved,
        alerts: guest.alerts,
      });
  } else {
    const user = await users.findOne({ _id: username });
    const actual = await derive(
      password,
      user?.salt ?? randomBytes(16).toString("hex"),
    );
    if (!user || !timingSafeEqual(actual, Buffer.from(user.digest, "hex")))
      throw new Problem("Incorrect username or password.", 401);
  }
  await signIn(res, username);
});
account.patch("/name", async (req, res) => {
  if (!res.locals.user) throw new Problem("Log in to edit your profile.", 401);
  await users.updateOne(
    { _id: res.locals.user.username },
    { $set: { name: name.parse(req.body.name) } },
  );
  res.sendStatus(204);
});
account.post("/logout", async (_req, res) => {
  if (res.locals.user)
    await users.updateOne(
      { _id: res.locals.user.username },
      { $pull: { sessions: { hash: res.locals.token } } },
    );
  res.clearCookie("pmg_login", cookie).sendStatus(204);
});
