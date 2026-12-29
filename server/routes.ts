import { Router } from "express";
import type { Filter, Sort } from "mongodb";
import { timingSafeEqual, createHash } from "node:crypto";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import { active, inventory, notices, profiles, publicItem } from "./db.js";
import { categories, stores } from "../src/data/catalog.js";
import { config, configuration, Problem } from "./config.js";
import { run, stats } from "./importer.js";
export const routes = Router();
const id = z.coerce.number().int().positive().safe();
const category = z.string().refine((s) => categories.includes(s));
const ids = (value: unknown, max: number) =>
  z.array(id).min(1).max(max).parse(z.string().parse(value).split(","));
const filters = z.object({
  q: z.string().trim().max(120).optional(),
  category: category.optional(),
  brand: z.string().max(80).optional(),
  verified: z.literal("1").optional(),
  retailer: z
    .string()
    .refine((v) => stores.some((s) => s.name === v))
    .optional(),
  min: z.coerce.number().nonnegative().optional(),
  max: z.coerce.number().nonnegative().optional(),
  rating: z.coerce.number().min(0).max(5).optional(),
  sort: z
    .enum([
      "Featured",
      "Popularity",
      "Lowest price",
      "Highest price",
      "Discount",
      "Newest",
    ])
    .optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(60).default(20),
});
type Item = import("../src/types").Product & {
  expires: Date;
  views: number;
  key: string;
};
export async function list(params: unknown, deals = false) {
  const f = filters.parse(params);
  if ((f.min ?? 0) > (f.max ?? Infinity))
    throw new Problem("Minimum exceeds maximum price.");
  const where: Filter<Item> = { ...active() };
  if (f.q)
    where.$and = f.q.split(/\s+/).map((word) => {
      const regex = new RegExp(
        word.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&"),
        "i",
      );
      return { $or: [{ name: regex }, { brand: regex }, { category: regex }] };
    });
  if (f.category) where.category = f.category;
  if (f.brand) where.brand = f.brand;
  if (f.verified) where["offers.url"] = { $type: "string" };
  if (f.retailer) where["offers.store.name"] = f.retailer;
  if (f.min !== undefined || f.max !== undefined)
    where.price = { $gte: f.min ?? 0, $lte: f.max ?? Number.MAX_SAFE_INTEGER };
  if (f.rating) where.rating = { $gte: f.rating };
  if (deals) where.discount = { $gte: 25 };
  const sort: Sort =
    f.sort === "Lowest price"
      ? { price: 1 }
      : f.sort === "Highest price"
        ? { price: -1 }
        : f.sort === "Discount"
          ? { discount: -1 }
          : f.sort === "Newest"
            ? { updatedAt: -1 }
            : { views: -1, reviews: -1 };
  const [total, items] = await Promise.all([
    inventory.countDocuments(where),
    f.sort === "Featured"
      ? inventory
          .aggregate<Item>([
            { $match: where },
            {
              $set: {
                preferred: {
                  $gt: [
                    {
                      $size: {
                        $setIntersection: [
                          "$offers.store.name",
                          ["Amazon India", "Flipkart"],
                        ],
                      },
                    },
                    0,
                  ],
                },
              },
            },
            { $sort: { preferred: -1, views: -1, reviews: -1, id: 1 } },
            { $skip: (f.page - 1) * f.limit },
            { $limit: f.limit },
          ])
          .toArray()
      : inventory
          .find(where)
          .sort({ ...sort, id: 1 })
          .skip((f.page - 1) * f.limit)
          .limit(f.limit)
          .toArray(),
  ]);
  return {
    items: items.map(publicItem),
    total,
    page: f.page,
    pages: Math.ceil(total / f.limit),
  };
}
routes.get("/categories", async (_req, res) =>
  res.json({
    categories,
    brands: (await inventory.distinct("brand", active()))
      .filter(Boolean)
      .sort(),
    stores,
  }),
);
routes.get(
  [
    "/products",
    "/products/search",
    "/products/category/:category",
    "/products/trending",
    "/products/deals",
  ],
  async (req, res) => {
    const query = {
      ...req.query,
      ...req.params,
      ...(req.path.endsWith("/trending") ? { sort: "Popularity" } : {}),
    };
    res.json(await list(query, req.path.endsWith("/deals")));
  },
);
routes.get("/products/compare", async (req, res) => {
  const keys = [...new Set(ids(req.query.ids, 4))];
  const found = await inventory
    .find({ ...active(), id: { $in: keys } })
    .toArray();
  res.json({
    items: keys.flatMap((k) => found.filter((x) => x.id === k).map(publicItem)),
  });
});
routes.get("/products/:id", async (req, res) => {
  const p = await inventory.findOneAndUpdate(
    { ...active(), id: id.parse(req.params.id) },
    { $inc: { views: 1 } },
  );
  if (!p) throw new Problem("Product unavailable.", 404);
  res.json(publicItem(p));
});
routes.get("/session", async (req, res) => {
  const owner = res.locals.owner,
    user = await profiles.findOne({ _id: owner });
  const keys = [
    ...(req.query.ids ? ids(req.query.ids, 25) : []),
    ...(user?.saved ?? []),
    ...(user?.alerts.map((a) => a.id) ?? []),
  ];
  const notifications = await notices
    .find({ owner }, { projection: { owner: 0 } })
    .sort({ time: -1 })
    .limit(15)
    .toArray();
  const pinned = await inventory
    .find({
      ...active(),
      id: { $in: [...keys, ...notifications.map((n) => n.product)] },
    })
    .toArray();
  const visible = new Set(pinned.map((p) => p.id));
  const items = (await list({ limit: 40 })).items;
  const representatives = await inventory
    .aggregate<Item>([
      { $match: active() },
      { $sort: { price: 1 } },
      { $group: { _id: "$category", p: { $first: "$$ROOT" } } },
      { $replaceRoot: { newRoot: "$p" } },
    ])
    .toArray();
  const profile = user
    ? {
        saved: user.saved.filter((k) => visible.has(k)),
        alerts: user.alerts.filter((a) => visible.has(a.id)),
      }
    : null;
  res.json({
    items: [
      ...items,
      ...pinned.map(publicItem),
      ...representatives.map(publicItem),
    ],
    notifications: notifications.filter((n) => visible.has(n.product)),
    profile,
    configuration: configuration(),
  });
});
const hash = (v: string) => createHash("sha256").update(v).digest();
routes.use(
  "/admin",
  rateLimit({
    windowMs: 60000,
    limit: 25,
    message: { error: "Too many admin requests." },
  }),
  (req, _res, next) => {
    if (config.admin.length < 32)
      throw new Problem(
        "Set ADMIN_TOKEN to a random string of at least 32 characters.",
        503,
      );
    if (
      !timingSafeEqual(
        hash(req.get("Authorization") || ""),
        hash("Bearer " + config.admin),
      )
    )
      throw new Problem("Invalid admin token.", 401);
    next();
  },
);
routes.get("/admin/api-usage", async (_req, res) => res.json(await stats()));
for (const mode of ["import", "refresh"] as const)
  routes.post("/admin/products/" + mode, async (req, res) => {
    const input = z
      .object({
        category: category.optional(),
        ids: z.array(id).max(30).optional(),
        budget: z.number().int().min(1).max(30).default(1),
        confirm: z.boolean().optional(),
      })
      .strict()
      .parse(req.body);
    if (input.budget > 3 && !input.confirm)
      throw new Problem("Confirm this request budget before continuing.", 409);
    res.json(await run({ ...input, mode }));
  });
