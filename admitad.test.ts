import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";

const name = "pmg_admitad_test_" + randomUUID().replaceAll("-", "");
Object.assign(process.env, {
  MONGODB_URI: "mongodb://127.0.0.1:27017/" + name,
  PRODUCT_IMPORT_ENABLED: "true",
  CATALOG_RETENTION_HOURS: "720",
  ADMITAD_SYNC_ENABLED: "false",
  ADMITAD_DELIMITER: ";",
  ADMITAD_FLIPKART_FEED_URL: "https://store.admitad.com/private/fixture",
  ADMITAD_CROMA_FEED_URL: "https://store.admitad.com/private/other",
  SERPAPI_API_KEY: "",
  DAILY_IMPORT_ENABLED: "false",
  PRICE_REFRESH_ENABLED: "false",
});
const { init, inventory, db, close, notices, profiles } =
  await import("./server/db");
const { scanFeed, syncFeeds, feedStatus } = await import("./server/admitad");
const header = "title;price;currencyId;url;available;oldprice\n";
const row = (i: number, croma = false, price = 1000) =>
  '"Samsung Galaxy S24; device ' +
  i +
  '";' +
  price +
  ";INR;" +
  (croma
    ? "https://www.croma.com/phone/p/" + (i + 1)
    : "https://www.flipkart.com/phone/p/itm" + i + "?pid=sku" + i) +
  ";true;1200\n";
const scan = (text: string) =>
  scanFeed(Readable.from([text]), "Flipkart", new Date().toISOString());
const original = globalThis.fetch;
try {
  assert.equal(db.databaseName, name);
  await init();
  const preview = await scan(
    header +
      row(1) +
      row(1) +
      row(2, true) +
      row(3).replace("INR", "USD") +
      row(4, false, 0),
  );
  assert.equal(preview.items.length, 1);
  assert.equal(preview.skipped, 4);
  assert.equal(preview.items[0].discount, 17);
  const link =
    "https://ad.admitad.com/g/test/?ulp=" +
    encodeURIComponent("https://www.flipkart.com/phone/p/itm1?pid=sku1");
  const tracked = await scan(header + row(1).replace(/https:[^;]+/, link));
  assert.equal(tracked.items[0].offers[0].affiliate?.url, link);
  assert.equal(tracked.items[0].key, preview.items[0].key);
  await assert.rejects(scan("<html>bad export</html>"));
  await assert.rejects(scan(header + row(1) + '"unclosed'));
  let price = 1000;
  globalThis.fetch = async (url) => {
    const u = new URL(String(url));
    assert.equal(u.hostname, "store.admitad.com");
    return new Response(
      header +
        Array.from({ length: 1502 }, (_, i) =>
          row(i, u.pathname.endsWith("other"), i === 0 ? price : 1000),
        ).join(""),
    );
  };
  assert.deepEqual(await syncFeeds(false), { disabled: true });
  const dry = await syncFeeds(true);
  assert.deepEqual(
    dry.reports?.map((r) => r.eligible),
    [1500, 1500],
  );
  assert.equal(await inventory.countDocuments(), 0);
  process.env.ADMITAD_SYNC_ENABLED = "true";
  const first = await syncFeeds(false);
  assert.deepEqual(
    first.reports?.map((r) => r.stored),
    [1500, 1500],
  );
  const saved = await inventory.findOne({ key: preview.items[0].key });
  assert.ok(saved);
  const target = await inventory.findOne({ "offers.0.url": /itm0\?/ });
  assert.ok(target);
  await profiles.insertOne({
    _id: "fixture",
    saved: [],
    alerts: [{ id: target.id, target: 950, enabled: true }],
  });
  price = 900;
  const second = await syncFeeds(false);
  assert.deepEqual(
    second.reports?.map((r) => r.stored),
    [1500, 1500],
  );
  assert.equal(await inventory.countDocuments(), 3000);
  const changed = await inventory.findOne({ id: target.id });
  assert.equal(changed?.price, 900);
  assert.deepEqual(
    changed?.history.map((h) => h.price),
    [1000, 900],
  );
  assert.equal(await notices.countDocuments({ owner: "fixture" }), 1);
  assert.equal(await db.collection("shoppingRequests").countDocuments(), 0);
  assert.ok(!JSON.stringify(await feedStatus()).includes("/private/"));
  console.log(
    "PASS: isolated preview, invalid rows, affiliate links, 3,000 inserts + refresh, stable IDs, history and alert, zero provider searches",
  );
} finally {
  globalThis.fetch = original;
  if (db.databaseName === name) await db.dropDatabase();
  await close();
}
