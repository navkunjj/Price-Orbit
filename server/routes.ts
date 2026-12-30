import { feedStatus, syncFeeds } from "./admitad.js";
import { importFeed } from "./feed.js";
import { Router } from "express";
import type { Filter, Document } from "mongodb";
import { timingSafeEqual, createHash } from "node:crypto";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import { active, inventory, notices, profiles, publicItem } from "./db.js";
import { categories, stores, sellerNames } from "../src/data/catalog.js";
import { config, configuration, Problem } from "./config.js";
import { run, stats } from "./importer.js";
export const routes = Router();
const id = z.coerce.number().int().positive().safe();
const category = z.string().refine((s) => categories.includes(s));
const ids = (value: unknown, max: number) =>
  z.array(id).min(1).max(max).parse(z.string().parse(value).split(","));
import { parseINR, shelves, essentials } from "../src/utils/price.js";
const amount = z.preprocess(parseINR, z.number().nonnegative()).optional();
const filters = z.object({
  q: z.string().trim().max(120).optional(),
  category: category.optional(),
  brand: z.string().max(80).optional(),
  verified: z.literal("1").optional(),
  retailer: z
    .string()
    .refine((v) => stores.some((s) => s.name === v))
    .optional(),
  min: amount,
  max: amount,
  under: amount,
  essentials: z.literal("1").optional(),
  rating: z.coerce.number().min(0).max(5).optional(),
  sort: z
    .enum([
      "Featured",
      "Highest Rated",
      "Relevance",
      "Price: Low to High",
      "Price: High to Low",
      "Highest Discount",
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
// Offers are stored in availability/price order. Filter first so the selected seller's
// price, discount and availability agree on the card, in sorting and in the count.
function offerStages(retailer?: string, verified = false): Document[] {
  const cutoff = new Date(Date.now() - config.retention).toISOString();
  return [
    {
      $set: {
        offers: {
          $filter: {
            input: "$offers",
            as: "o",
            cond: {
              $and: [
                { $gt: ["$$o.updated", cutoff] },
                { $isNumber: "$$o.price" },
                { $gt: ["$$o.price", 0] },
                ...(retailer
                  ? [{ $in: ["$$o.store.name", sellerNames(retailer)] }]
                  : []),
                ...(verified
                  ? [{ $eq: [{ $type: "$$o.url" }, "string"] }]
                  : []),
              ],
            },
          },
        },
      },
    },
    { $match: { "offers.0": { $exists: true } } },
    {
      $set: {
        price: { $first: "$offers.price" },
        discount: { $first: "$offers.discount" },
      },
    },
  ];
}
export async function budgetShelves() {
  const pool = await inventory
    .aggregate<Item>([
      {
        $match: {
          ...active(),
          category: {
            $in: [
              ...essentials,
              "Smart home devices",
              "Headphones",
              "Gaming accessories",
            ],
          },
          price: { $gt: 0, $lt: 1999 },
        },
      },
      ...offerStages(),
      {
        $match: {
          "offers.0.available": { $ne: false },
          price: { $lt: 1999 },
          "offers.0.store.name": {
            $in: stores.flatMap((s) => sellerNames(s.name)),
          },
        },
      },
      { $sort: { reviews: -1, rating: -1, id: 1 } },
    ])
    .toArray();
  const used = new Set<number>();
  const groups: Item[][] = shelves.map(() => []);
  // Allocate the narrowest ranges first, then fill broader sections with other products.
  for (const i of [1, 2, 4, 3, 0]) {
    const shelf = shelves[i],
      group = groups[i];
    const eligible = pool.filter(
      (p) =>
        p.price < shelf.under &&
        (!shelf.essentials || essentials.includes(p.category)),
    );
    for (const diverse of [true, false]) {
      for (const p of eligible) {
        if (group.length >= 4) break;
        if (
          used.has(p.id) ||
          (diverse && group.some((x) => x.category === p.category))
        )
          continue;
        used.add(p.id);
        group.push(p);
      }
    }
  }
  return groups.map((g) => g.map(publicItem));
}
routes.get("/budget", async (_req, res) => res.json(await budgetShelves()));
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
  if (f.essentials) {
    if (!f.category) where.category = { $in: essentials };
    else if (!essentials.includes(f.category)) where.category = { $in: [] };
  }
  if (f.rating) where.rating = { $gte: f.rating };
  if (f.retailer) where["offers.store.name"] = { $in: sellerNames(f.retailer) };
  const pipeline: Document[] = [
    { $match: where },
    ...offerStages(f.retailer, !!f.verified),
  ];
  const price = {
    $gt: 0,
    $gte: f.min ?? 0,
    $lte: f.max ?? Number.MAX_SAFE_INTEGER,
    ...(f.under !== undefined ? { $lt: f.under } : {}),
  };
  pipeline.push({
    $match: { price, ...(deals ? { discount: { $gte: 25 } } : {}) },
  });
  const sorts: Record<string, Record<string, 1 | -1>> = {
    "Lowest price": { price: 1 },
    "Price: Low to High": { price: 1 },
    "Highest price": { price: -1 },
    "Price: High to Low": { price: -1 },
    "Highest Rated": { rating: -1, reviews: -1 },
    Discount: { discount: -1 },
    "Highest Discount": { discount: -1 },
    Newest: { updatedAt: -1 },
    Popularity: { views: -1, reviews: -1 },
    Featured: { preferred: -1, views: -1, reviews: -1 },
    Relevance: { matchScore: -1, preferred: -1, views: -1, reviews: -1 },
  };
  const sort = f.sort ?? "Popularity";
  if (sort === "Featured" || sort === "Relevance") {
    const phrase = (f.q ?? "").toLowerCase();
    pipeline.push({
      $set: {
        preferred: {
          $gt: [
            {
              $size: {
                $setIntersection: [
                  "$offers.store.name",
                  stores.flatMap((s) => sellerNames(s.name)),
                ],
              },
            },
            0,
          ],
        },
        matchScore: {
          $switch: {
            branches: [
              {
                case: { $eq: [{ $toLower: "$name" }, { $literal: phrase }] },
                then: 3,
              },
              {
                case: {
                  $eq: [
                    {
                      $indexOfCP: [{ $toLower: "$name" }, { $literal: phrase }],
                    },
                    0,
                  ],
                },
                then: 2,
              },
              {
                case: {
                  $gte: [
                    {
                      $indexOfCP: [{ $toLower: "$name" }, { $literal: phrase }],
                    },
                    0,
                  ],
                },
                then: 1,
              },
            ],
            default: 0,
          },
        },
      },
    });
  }
  const [page] = await inventory
    .aggregate<{ count: { n: number }[]; items: Item[] }>([
      ...pipeline,
      {
        $facet: {
          count: [{ $count: "n" }],
          items: [
            { $sort: { ...sorts[sort], id: 1 } },
            { $skip: (f.page - 1) * f.limit },
            { $limit: f.limit },
          ],
        },
      },
    ])
    .toArray();
  const total = page.count[0]?.n ?? 0,
    items = page.items;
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
  const pinned =
    !keys.length && !notifications.length
      ? []
      : await inventory
          .find({
            ...active(),
            id: { $in: [...keys, ...notifications.map((n) => n.product)] },
          })
          .toArray();
  const visible = new Set(pinned.map((p) => p.id));
  const profile = user
    ? {
        saved: user.saved.filter((k) => visible.has(k)),
        alerts: user.alerts.filter((a) => visible.has(a.id)),
      }
    : null;
  const updates = {
    user: res.locals.user ?? null,
    profile,
    notifications: notifications.filter((n) => visible.has(n.product)),
  };
  if (req.query.mode === "updates")
    return res.json({ ...updates, items: pinned.map(publicItem) });
  const items = (await list({ limit: 40 })).items;
  const representatives = await inventory
    .aggregate<Item>([
      { $match: active() },
      { $sort: { price: 1 } },
      { $group: { _id: "$category", p: { $first: "$$ROOT" } } },
      { $replaceRoot: { newRoot: "$p" } },
    ])
    .toArray();
  res.json({
    items: [
      ...items,
      ...pinned.map(publicItem),
      ...representatives.map(publicItem),
    ],
    ...updates,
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
routes.post("/admin/products/feed", async (req, res) =>
  res.json(await importFeed(req.body)),
);
routes.get("/admin/api-usage", async (_req, res) =>
  res.json({ ...(await stats()), admitad: await feedStatus() }),
);
routes.post("/admin/admitad", async (req, res) => {
  const { preview } = z
    .object({ preview: z.boolean() })
    .strict()
    .parse(req.body);
  res.json(await syncFeeds(preview));
});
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
