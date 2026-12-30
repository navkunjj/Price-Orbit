import { seller } from "../src/data/catalog.js";
import "./config.js";
import { MongoClient } from "mongodb";
import { getCACertificates } from "node:tls";
import type { Product, PriceAlert } from "../src/types/index.js";
import { config } from "./config.js";
import { ranked, type Candidate } from "./normalize.js";

const client = new MongoClient(
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/creatorpick",
  {
    serverSelectionTimeoutMS: 10000,
    ...(process.platform === "win32" &&
    process.env.MONGODB_URI?.startsWith("mongodb+srv://")
      ? {
          ca: [...getCACertificates("default"), ...getCACertificates("system")],
        }
      : {}),
  },
);
export const db = client.db();
export const inventory = db.collection<
  Product & { key: string; expires: Date; views: number }
>("shoppingProducts");
export const profiles = db.collection<{
  _id: string;
  saved: number[];
  alerts: PriceAlert[];
  expires?: Date;
}>("shoppingProfiles");
export const notices = db.collection<{
  owner: string;
  product: number;
  price: number;
  target: number;
  time: Date;
}>("shoppingNotifications");
export async function init() {
  await inventory.createIndex({ id: 1 }, { unique: true });
  await inventory.createIndex({ key: 1 }, { unique: true });
  await inventory.createIndex({ externalId: 1 });
  await inventory.createIndex(
    { name: "text", brand: "text" },
    { default_language: "none" },
  );
  await inventory.createIndex({ category: 1, brand: 1, price: 1 });
  await inventory.createIndex({ "offers.store.name": 1, price: 1 });
  await inventory.createIndex({ discount: -1 });
  await inventory.createIndex({ views: -1, updatedAt: 1 });
  await inventory.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
  await profiles.createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
  await notices.createIndex({ time: 1 }, { expireAfterSeconds: 86400 });
  await notices.createIndex({ owner: 1, time: -1 });
}
export async function checkAlerts(p: Product, owner?: string) {
  const confirmed = p.offers.find(
    (o) =>
      o.available === true && Date.parse(o.updated) >= Date.now() - 86400000,
  );
  if (!confirmed) return;
  const match = { id: p.id, enabled: true };
  const scope = owner ? { _id: owner } : {};
  await profiles.updateMany(
    {
      ...scope,
      alerts: { $elemMatch: { ...match, target: { $lt: confirmed.price } } },
    },
    { $set: { "alerts.$.triggered": false } },
  );
  const filter = {
    alerts: {
      $elemMatch: {
        ...match,
        target: { $gte: confirmed.price },
        triggered: { $ne: true },
      },
    },
  };
  for await (const user of profiles.find({ ...scope, ...filter })) {
    const fired = await profiles.findOneAndUpdate(
      { _id: user._id, ...filter },
      { $set: { "alerts.$.triggered": true } },
    );
    if (fired)
      await notices.insertOne({
        owner: user._id,
        product: p.id,
        price: confirmed.price,
        target: fired.alerts.find((a) => a.id === p.id)!.target,
        time: new Date(),
      });
  }
}
export const active = () => ({
  expires: { $gt: new Date() },
  updatedAt: {
    $gt: new Date(Date.now() - (config.retention || 0)).toISOString(),
  },
});
export function publicItem(p: Product): Product {
  const cutoff = new Date(Date.now() - config.retention).toISOString();
  const offers = ranked(
    p.offers
      .filter((o) => o.updated > cutoff)
      .map((o) => ({ ...o, store: { name: seller(o.store.name) } })),
  );
  const { price, mrp, discount } = offers[0] ?? p;
  const {
    source,
    id,
    name,
    brand,
    category,
    externalId,
    subcategory,
    description,
    image,
    images,
    specs,
    rating,
    reviews,
    createdAt,
    updatedAt,
  } = p;
  return {
    source,
    id,
    name,
    brand,
    category,
    externalId,
    subcategory,
    description,
    image,
    images,
    specs,
    rating,
    reviews,
    createdAt,
    updatedAt,
    price,
    mrp,
    discount,
    offers,
    history: p.history.filter((h) => h.date > cutoff),
  };
}
export async function record(p: Candidate) {
  const prev = await inventory.findOne({ key: p.key });
  const counter = prev
    ? null
    : await db
        .collection<{ _id: string; n: number }>("counters")
        .findOneAndUpdate(
          { _id: "shopping" },
          { $inc: { n: 1 } },
          { upsert: true, returnDocument: "after" },
        );
  const update = productUpdate(p, prev, prev?.id ?? 10000000 + counter!.n);
  if (!update) return null;
  const product = await inventory.findOneAndUpdate({ key: p.key }, update, {
    upsert: true,
    returnDocument: "after",
  });
  if (product) await checkAlerts(product);
  return product;
}

// Single imports and bulk feed refreshes share seller ranking and price history.
export function productUpdate(
  p: Candidate,
  prev: (Product & { expires: Date }) | null,
  id: number,
) {
  const offer = p.offers[0],
    now = offer.updated;
  const existing = prev && prev.expires > new Date() ? publicItem(prev) : null;
  // A discovery title alone is insufficient for a seller comparison.
  const compatible =
    offer.url ||
    (existing?.externalId === p.externalId &&
      existing.category === p.category &&
      existing.offers.every(
        (o) =>
          o.feed ||
          o.matchId === offer.matchId ||
          (!o.matchId && o.store.name === offer.store.name),
      ));
  if (existing && !compatible) return null;
  const offers = ranked([
    ...(compatible ? (existing?.offers ?? []) : []).filter(
      (o) => o.store.name !== offer.store.name,
    ),
    offer,
  ]);
  const { price, mrp, discount } = offers[0];
  const sameListing = compatible;
  const history = (sameListing ? (existing?.history ?? []) : []).filter(
    (h) => h.date !== now,
  );
  if (offers[0].available !== false) history.push({ date: now, price });
  return {
    $set: {
      ...p,
      offers,
      price,
      mrp,
      discount,
      history: history.slice(-720),
      updatedAt: now,
      expires: new Date(Date.parse(now) + config.retention),
    },
    $setOnInsert: {
      id,
      views: 0,
      createdAt: now,
    },
  };
}
export async function expire() {
  const cutoff = new Date(Date.now() - config.retention).toISOString();
  if (!config.retention) return;
  await inventory.deleteMany({ updatedAt: { $lte: cutoff } });
  for await (const p of inventory.find({
    $or: [
      { "offers.updated": { $lte: cutoff } },
      { "history.date": { $lte: cutoff } },
    ],
  })) {
    const { price, mrp, discount, history, offers } = publicItem(p);
    await inventory.updateOne(
      { id: p.id, updatedAt: p.updatedAt },
      { $set: { price, mrp, discount, history, offers } },
    );
  }
}
export const close = () => client.close();
