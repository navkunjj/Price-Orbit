import { syncFeeds } from "./admitad.js";
import { account, identify } from "./account.js";
import { readFileSync } from "node:fs";
import { renderPage, sitemap } from "./page.js";
import { config, Problem } from "./config.js";
import cors from "cors";
import { routes } from "./routes.js";
import { setup, dailyImport } from "./importer.js";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { randomBytes, createHash } from "node:crypto";
import axios from "axios";
import { z } from "zod";
import { ObjectId } from "mongodb";
import {
  init,
  expire,
  inventory,
  profiles,
  checkAlerts,
  active,
  publicItem,
  notices,
} from "./db.js";

const app = express();
if (process.env.VERCEL) app.set("trust proxy", 1);
app.use(
  helmet(),
  cors({
    origin: process.env.VERCEL
      ? false
      : process.env.FRONTEND_URL || "http://localhost:5173",
    credentials: true,
  }),
  express.json({ limit: "32kb" }),
  rateLimit({
    windowMs: 60000,
    limit: 150,
    message: { error: "Request limit reached." },
  }),
);
// Public, cacheable pages must not create a visitor session.
app.get("/sitemap.xml", async (_req, res) => {
  const products = await inventory
    .find(active(), { projection: { id: 1, _id: 0 } })
    .sort({ id: 1 })
    .toArray();
  res
    .set("Cache-Control", "public, max-age=300, s-maxage=1800")
    .type("application/xml")
    .send(sitemap(products.map((p) => p.id)));
});
let template: string;
app.get("/product/:id", async (req, res) => {
  const numeric = /^[1-9][0-9]{0,14}$/.test(req.params.id);
  const product = numeric
    ? await inventory.findOne(
        { ...active(), id: Number(req.params.id) },
        { projection: { name: 1, category: 1 } },
      )
    : null;
  template ??= readFileSync("dist/index.html", "utf8");
  res.set(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'",
  );
  res.set("Cache-Control", "public, max-age=0, s-maxage=300");
  if (!product) res.status(404).set("X-Robots-Tag", "noindex");
  res
    .type("html")
    .send(
      renderPage(
        template,
        product ? "/product/" + req.params.id : "/missing",
        product ?? undefined,
      ),
    );
});
app.use((req, res, next) => {
  if (
    req.method !== "GET" &&
    (!req.is("application/json") || req.get("sec-fetch-site") === "cross-site")
  )
    return res.status(403).json({ error: "Request denied." });
  res.set("Cache-Control", "no-store");
  let key = req.headers.cookie?.match(
    /(?:^|; )cp_session=([a-f0-9]{64})(?:;|$)/,
  )?.[1];
  if (!key) {
    key = randomBytes(32).toString("hex");
    res.cookie("cp_session", key, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 90 * 86400000,
      path: "/api",
    });
  }
  res.locals.owner = createHash("sha256").update(key).digest("hex");
  next();
});
app.get(["/api/cron/daily", "/api/cron/admitad"], async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.get("authorization") !== "Bearer " + secret)
    return res.sendStatus(401);
  if (req.path === "/api/cron/admitad") {
    const result = await syncFeeds(false);
    return res
      .status(result.reports?.some((r) => r.error) ? 502 : 200)
      .json(result);
  }
  await expire();
  const result = await dailyImport();
  res.json(result ?? { skipped: true });
});
app.use(
  ["/api/session", "/api/profile", "/api/read", "/api/account"],
  identify,
);
app.use("/api/account", account);
app.use("/api", routes);
const id = z.number().int().nonnegative().safe();
const prefs = z.object({
  saved: z.array(id).max(500),
  alerts: z
    .array(
      z.object({
        id,
        target: z.number().int().min(1).max(9999999),
        enabled: z.boolean(),
      }),
    )
    .max(100),
});
app.put("/api/profile", async (req, res) => {
  const parsed = prefs.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "Invalid saved items or alerts." });
  const { saved, alerts } = parsed.data,
    keys = [...new Set([...saved, ...alerts.map((a) => a.id)])];
  if (
    new Set(alerts.map((a) => a.id)).size !== alerts.length ||
    (await inventory.countDocuments({ ...active(), id: { $in: keys } })) !==
      keys.length
  )
    return res.status(400).json({ error: "Invalid saved items or alerts." });
  const _id = res.locals.owner;
  const previous = await profiles.findOne({ _id });
  const state = alerts.map((a) => ({
    ...a,
    triggered:
      previous?.alerts.some(
        (b) =>
          b.id === a.id &&
          a.target === b.target &&
          b.triggered &&
          b.enabled &&
          a.enabled,
      ) ?? false,
  }));
  await profiles.updateOne(
    { _id },
    {
      $set: {
        saved: [...new Set(saved)],
        alerts: state,
        ...(res.locals.user
          ? {}
          : { expires: new Date(Date.now() + 90 * 86400000) }),
      },
    },
    { upsert: true },
  );
  for await (const p of inventory.find({
    id: { $in: state.filter((a) => a.enabled).map((a) => a.id) },
    ...active(),
  }))
    await checkAlerts(publicItem(p), _id);
  res.sendStatus(204);
});
app.post("/api/read", async (req, res) => {
  const ids = z
    .array(z.string().regex(/^[a-f0-9]{24}$/))
    .max(15)
    .parse(req.body.ids);
  await notices.deleteMany({
    owner: res.locals.owner,
    _id: { $in: ids.map((id) => new ObjectId(id)) },
  });
  res.sendStatus(204);
});
const limited = rateLimit({ windowMs: 60000, limit: 10 });
app.get("/api/videos/:id", limited, async (req, res) => {
  if (!process.env.YOUTUBE_API_KEY) return res.json([]);
  const product = await inventory.findOne({
    ...active(),
    id: Number(req.params.id),
  });
  if (!product) return res.sendStatus(404);
  const { data } = await axios.get(
    "https://www.googleapis.com/youtube/v3/search",
    {
      params: {
        part: "snippet",
        type: "video",
        q: product.name + " review",
        maxResults: 3,
        regionCode: "IN",
        key: process.env.YOUTUBE_API_KEY,
      },
      timeout: 7000,
    },
  );
  res.json(
    z
      .array(
        z.object({
          id: z.object({ videoId: z.string() }),
          snippet: z.object({ channelTitle: z.string() }),
        }),
      )
      .parse(data.items)
      .map((v) => ({ channel: v.snippet.channelTitle, video: v.id.videoId })),
  );
});
app.use((_req, res) => res.status(404).json({ error: "Route not found." }));
const handler: express.ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof Problem)
    return res.status(err.status).json({ error: err.message });
  if (err instanceof z.ZodError || err instanceof SyntaxError)
    return res.status(400).json({ error: "Invalid request parameters." });
  res.status(503).json({
    error: "Service unavailable. Check MongoDB or provider configuration.",
  });
};
app.use(handler);
export default app;
if (!process.env.VERCEL) {
  await init();
  await setup();
  app.listen(Number(process.env.PORT || 5000), "127.0.0.1", () =>
    console.log(
      "PikMyGadget API ready.",
      config.key ? "" : "SerpApi key missing. Imports disabled.",
    ),
  );
}
