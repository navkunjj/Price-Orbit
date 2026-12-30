import { parse } from "csv-parse";
import { Readable } from "node:stream";
import { categories } from "../src/data/catalog.js";
import { parseINR } from "../src/utils/price.js";
import { config, Problem } from "./config.js";
import { normalize, retailer, digest, type Candidate } from "./normalize.js";
import { supported } from "./queries.js";
import { db, inventory, profiles, checkAlerts, productUpdate } from "./db.js";
import { withCatalogLock } from "./importer.js";

const stores = ["Flipkart", "Croma"] as const;
type Store = (typeof stores)[number];
const feedURL = (store: Store) =>
  process.env["ADMITAD_" + store.toUpperCase() + "_FEED_URL"]?.trim();
const enabled = () => process.env.ADMITAD_SYNC_ENABLED === "true";
const status = db.collection<{
  _id: Store;
  at: Date;
  state: string;
  stored: number;
  skipped: number;
}>("admitadSync");
export async function feedStatus() {
  const last = await status.find({}).toArray();
  return {
    enabled: enabled(),
    stores: stores.map((store) => ({
      store,
      configured: !!feedURL(store),
      last: last.find((x) => x._id === store),
    })),
  };
}
const headers = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const safe = (url: URL) =>
  url.protocol === "https:" &&
  !url.port &&
  !url.username &&
  !url.password &&
  !url.hash;
function parseRow(row: Record<string, string>, store: Store, at: string) {
  const field = (...keys: string[]) =>
    keys.map((k) => row[k]?.trim()).find(Boolean) || "";
  const title = field("name", "title", "productname");
  const currency = field("currencyid", "currency").toUpperCase();
  if (currency !== "INR" || !title || title.length > 400) return;
  const raw = field("url", "link", "producturl", "canonicallink");
  if (!URL.canParse(raw) || raw.length > 2048) return;
  const link = new URL(raw);
  if (!safe(link)) return;
  const direct = retailer(raw);
  // Never follow redirects. Require a visible, independently validated retailer destination.
  const deep =
    !direct &&
    link.hostname === "ad.admitad.com" &&
    link.pathname.startsWith("/g/") &&
    link.searchParams.getAll("ulp").length === 1
      ? retailer(link.searchParams.get("ulp")!)
      : undefined;
  const target = direct ?? deep;
  if (!target || target.store.name !== store) return;
  const group = field("category", "categoryname", "producttype");
  const category =
    categories.find((c) => c.toLowerCase() === group.toLowerCase()) ??
    categories.find((c) => supported(title, c));
  if (!category) return;
  const sale = field("saleprice", "sellingprice");
  const price = parseINR(sale || field("price"));
  if (!price) return;
  const availability = field("available", "availability", "instock", "stock")
    .toLowerCase()
    .replace(/[_-]/g, " ");
  const photo = field("picture", "image", "imagelink", "imageurl");
  const image = URL.canParse(photo) ? new URL(photo) : null;
  const validPhoto =
    image &&
    safe(image) &&
    /(^|\.)(?:croma\.com|flixcart\.com|flipkart\.com|flipkartcdn\.com)$/.test(
      image.hostname,
    ) &&
    !image.search;
  const item = normalize(
    {
      title,
      link: target.url,
      currency,
      extracted_price: price,
      extracted_old_price: parseINR(
        field("oldprice", "mrp", "regularprice") ||
          (sale ? field("price") : ""),
      ),
      brand: field("brand", "vendor").slice(0, 80),
      thumbnail: validPhoto ? photo : undefined,
      in_stock: ["true", "1", "yes", "in stock", "instock"].includes(
        availability,
      )
        ? true
        : ["false", "0", "no", "out of stock", "outofstock"].includes(
              availability,
            )
          ? false
          : undefined,
    },
    category,
    at,
  );
  if (!item) return;
  item.source = "feed";
  item.offers[0].feed = true;
  if (deep) item.offers[0].affiliate = { url: raw, retailer: store };
  // Product path + Flipkart PID are stable when title, price or tracking parameters change.
  item.key = digest("admitad:" + target.ref);
  item.externalId = item.key;
  return item;
}
export async function scanFeed(
  input: Readable,
  store: Store,
  at: string,
  limit = 1500,
) {
  const items = new Map<string, Candidate>();
  let skipped = 0,
    count = 0,
    bytes = 0;
  const delimiter = process.env.ADMITAD_DELIMITER === "," ? "," : ";";
  const parser = parse({
    delimiter,
    bom: true,
    skip_empty_lines: true,
    trim: true,
    max_record_size: 65536,
    columns: (names: string[]) => {
      const keys = names.map(headers);
      if (
        !keys.some((k) =>
          ["url", "link", "producturl", "canonicallink"].includes(k),
        ) ||
        !keys.some((k) => ["title", "name", "productname"].includes(k)) ||
        !keys.some((k) => ["currency", "currencyid"].includes(k)) ||
        !keys.some((k) => ["price", "saleprice", "sellingprice"].includes(k)) ||
        new Set(keys).size !== keys.length
      )
        throw Error("Unexpected feed headers");
      return keys;
    },
  });
  const bounded = Readable.from(
    (async function* () {
      for await (const chunk of input) {
        bytes += Buffer.byteLength(chunk);
        if (bytes > 64 * 1024 * 1024) throw Error("Feed too large");
        yield chunk;
      }
    })(),
  );
  bounded.on("error", (err) => parser.destroy(err));
  try {
    for await (const row of bounded.pipe(parser)) {
      if (++count > 200000) throw Error("Too many rows");
      const item = parseRow(row, store, at);
      if (!item || items.has(item.key)) {
        skipped++;
        continue;
      }
      items.set(item.key, item);
      if (items.size >= limit) break;
    }
  } finally {
    bounded.destroy();
    input.destroy();
  }
  if (!items.size) throw Error("No usable products");
  return { items: [...items.values()], skipped, capped: items.size === limit };
}

// Reserve IDs in bulk under the same catalog lock as the existing importer.
export async function storeFeed(
  items: Candidate[],
  renew: () => Promise<void>,
) {
  let stored = 0;
  for (let start = 0; start < items.length; start += 100) {
    await renew();
    const batch = items.slice(start, start + 100);
    const before = await inventory
      .find({ key: { $in: batch.map((p) => p.key) } })
      .toArray();
    const previous = new Map(before.map((p) => [p.key, p]));
    const missing = batch.filter((p) => !previous.has(p.key)).length;
    const counter = missing
      ? await db
          .collection<{ _id: string; n: number }>("counters")
          .findOneAndUpdate(
            { _id: "shopping" },
            { $inc: { n: missing } },
            { upsert: true, returnDocument: "after" },
          )
      : null;
    let next = 10000000 + (counter?.n ?? 0) - missing;
    const operations = batch.map((item) => {
      const prior = previous.get(item.key) ?? null;
      const update = productUpdate(item, prior, prior?.id ?? ++next);
      if (!update) throw Error("Incompatible row");
      // Retire unrefreshed, single-source listings after two days at most.
      if (update.$set.offers.length === 1)
        update.$set.expires = new Date(
          Date.parse(item.offers[0].updated) +
            Math.min(config.retention, 48 * 3600000),
        );
      return { updateOne: { filter: { key: item.key }, update, upsert: true } };
    });
    await inventory.bulkWrite(operations);
    stored += operations.length;
    // Only scan for alerts on products with active subscribers.
    const ids = await profiles.distinct("alerts.id", {
      alerts: {
        $elemMatch: {
          enabled: true,
          id: {
            $in: operations.map((o) => o.updateOne.update.$setOnInsert.id),
          },
        },
      },
    });
    if (ids.length) {
      const subscribed = await inventory
        .find({ id: { $in: ids }, key: { $in: batch.map((p) => p.key) } })
        .toArray();
      for (const item of subscribed) await checkAlerts(item);
    }
  }
  return stored;
}

async function download(store: Store) {
  const url = new URL(feedURL(store)!);
  if (
    !safe(url) ||
    !(url.hostname === "admitad.com" || url.hostname.endsWith(".admitad.com"))
  )
    throw Error("Unknown provider");
  const response = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok || !response.body) throw Error("Feed unavailable");
  return scanFeed(
    Readable.from(response.body as unknown as AsyncIterable<Uint8Array>),
    store,
    new Date().toISOString(),
  );
}

export async function syncFeeds(preview: boolean) {
  if (!preview && !enabled()) return { disabled: true };
  const selected = stores.filter((s) => feedURL(s));
  if (!selected.length)
    throw new Problem("No Admitad feed URL configured.", 409);
  if (
    !preview &&
    (!config.imports || !config.retention || config.retention > 720 * 3600000)
  )
    throw new Problem("Check product imports and retention settings.", 409);
  const reports = [];
  for (const store of selected) {
    const at = new Date();
    try {
      const { items, skipped, capped } = await download(store);
      const stored = preview
        ? 0
        : await withCatalogLock(async (owner, lease) => {
            const renew = async () => {
              const lock = await db
                .collection<{ _id: string; owner: string; until: Date }>(
                  "shoppingLocks",
                )
                .updateOne(
                  { _id: "catalog", owner, until: { $gt: new Date() } },
                  { $set: { until: lease() } },
                );
              if (!lock.matchedCount) throw Error("Catalog busy");
            };
            return storeFeed(items, renew);
          });
      if (!preview)
        await status.updateOne(
          { _id: store },
          { $set: { at, state: "complete", stored, skipped } },
          { upsert: true },
        );
      reports.push({ store, eligible: items.length, stored, skipped, capped });
    } catch {
      // Provider errors and CSV parser exceptions can contain signed links and entire rows.
      if (!preview)
        await status.updateOne(
          { _id: store },
          { $set: { at, state: "failed", stored: 0, skipped: 0 } },
          { upsert: true },
        );
      reports.push({
        store,
        error:
          "Check feed access, CSV fields, eligible product links and catalog lock. A failed write can be partial.",
      });
    }
  }
  return { preview, reports };
}
