import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const name = "creatorpick_test_" + randomUUID().replaceAll("-", "");
Object.assign(process.env, {
  MONGODB_URI: "mongodb://127.0.0.1:27017/" + name,
  SERPAPI_API_KEY: "fixture",
  SERPAPI_DAILY_LIMIT: "5",
  SERPAPI_MONTHLY_LIMIT: "4",
  SERPAPI_RESERVED_REQUESTS: "1",
  PRODUCT_IMPORT_ENABLED: "true",
  DISCOVERY_LISTINGS_ENABLED: "false",
  IMPORT_LAUNCH_DATE: "",
  PRICE_REFRESH_ENABLED: "false",
  CATALOG_RETENTION_HOURS: "24",
  SERPAPI_INTERVAL_MS: "1000",
  ADMIN_TOKEN: "test".repeat(10),
});
const { init, db, inventory, profiles, notices, close, record } =
  await import("./server/db");
const { normalize } = await import("./server/normalize");
const { list, budgetShelves } = await import("./server/routes");
const { run, usage, stats, dailyImport, dailyBudget } =
  await import("./server/importer");
const { config } = await import("./server/config");
const { storeRows } = await import("./server/providers");
const category = "Smartphones";
const a = {
  title: "Samsung Galaxy S24 8GB 128GB Black",
  product_id: "test-id",
  price: "₹45,000",
  extracted_price: 45000,
  extracted_old_price: 65000,
  in_stock: true,
  link: "https://www.amazon.in/dp/B012345678?tag=remove",
  rating: 4.6,
  reviews: 300,
};
const b = {
  ...a,
  link: "https://www.flipkart.com/model/p/itm123?pid=sku",
  extracted_price: 43500,
};
const c = {
  ...a,
  link: "https://www.croma.com/phone/p/12345",
  extracted_price: 41500,
  in_stock: false,
};
const second = {
  ...a,
  title: a.title.replace("128", "256"),
  extracted_price: 48000,
  link: "https://www.amazon.in/dp/B012345679",
};
const candidate = normalize(a, category)!;
const listing = {
  ...a,
  link: undefined,
  source: "Flipkart",
  product_link: "https://www.google.co.in/shopping/product/123",
  thumbnail: "https://example.com/photo.jpg",
};
const discovery = normalize(listing, category, undefined, true)!;
assert.equal(discovery.offers[0].url, null);
assert.equal(discovery.offers[0].available, null);
assert.equal(discovery.offers[0].shoppingUrl, listing.product_link);
assert.equal(normalize(listing, category, undefined, false), null);
assert.equal(
  normalize({ ...listing, currency: "USD" }, category, undefined, true),
  null,
);
assert.equal(
  normalize(
    { ...listing, product_link: "https://www.google.com.fake.com/search?q=x" },
    category,
    undefined,
    true,
  ),
  null,
);
let calls = 0;
const provider = {
  async account() {
    return {
      plan_name: "Free Plan",
      plan_monthly_price: 0,
      account_status: "Active",
      plan_searches_left: 10,
    };
  },
  async search() {
    calls++;
    return { shopping_results: [a, b, c, second] };
  },
};
try {
  await init();
  assert.equal(await inventory.countDocuments(), 0);
  for (const row of [
    { ...a, price: "$500" },
    { ...a, title: "Samsung Galaxy S24 cover" },
    { ...a, title: "Cotton shirt" },
    { ...a, link: "https://www.amazon.in.example.org/dp/B012345678" },
    { ...a, link: "https://www.google.com/search?q=samsung" },
  ])
    assert.equal(normalize(row, category), null);
  assert.equal(candidate.offers[0].url, "https://www.amazon.in/dp/B012345678");
  assert.equal(candidate.offers[0].affiliate, null);
  assert.equal(normalize(b, category)?.key, candidate.key);
  const phoneKey = (title: string, link: string) =>
    normalize({ ...a, product_id: undefined, title, link }, category)?.key;
  const white = phoneKey("Apple iPhone 17 (256GB, White)", c.link);
  assert.ok(white);
  assert.equal(white, phoneKey("Apple iPhone 17 White, 256 GB", b.link));
  for (const title of [
    "Apple iPhone 17 Black, 256 GB",
    "Apple iPhone 17 White, 512 GB",
    "Apple iPhone 17 White, 256 GB with AppleCare",
    "Apple iPhone 17 Pro White, 256 GB",
  ])
    assert.notEqual(white, phoneKey(title, b.link));
  for (const different of [
    second,
    { ...a, ram: "16GB" },
    { ...a, model: "Ultra" },
    { ...a, title: a.title.replace("24", "25") },
    { ...a, specifications: { Storage: "64GB" } },
  ])
    assert.notEqual(normalize(different, category)?.key, candidate.key);
  assert.equal(
    normalize({ ...a, in_stock: undefined }, category)?.offers[0].available,
    null,
  );
  assert.equal(
    storeRows({ product_results: { stores: [b] } }, a)[0].rating,
    4.6,
  );
  const job = { mode: "import" as const, category, budget: 1 };
  await assert.rejects(
    () =>
      run(job, {
        ...provider,
        account: async () => ({
          ...(await provider.account()),
          plan_monthly_price: 1,
        }),
      }),
    /free SerpApi/,
  );
  assert.equal(calls, 0);
  await run(job, provider);
  assert.equal(calls, 1);
  const result = await list({
    q: "Galaxy",
    limit: "1",
    sort: "Lowest price",
    page: "1",
  });
  assert.equal(result.total, 2);
  assert.equal(result.pages, 2);
  const p = result.items[0];
  assert.equal(p.price, 43500);
  assert.equal(p.offers.length, 3);
  assert.equal(p.offers[0].store.name, "Flipkart");
  assert.equal(
    (await list({ page: 2, limit: 1, sort: "Lowest price" })).items[0].price,
    48000,
  );
  assert.equal(
    (
      await list({
        category,
        brand: "Samsung",
        rating: 4,
        retailer: "Flipkart",
        max: 46000,
      })
    ).total,
    1,
  );
  assert.equal((await list({ min: 65000 })).total, 0);
  assert.equal(
    (await list({ retailer: "Amazon India", max: "₹44,999" })).total,
    0,
  );
  assert.equal(
    (await list({ retailer: "Amazon India", min: "₹45,000", max: "45,000" }))
      .items[0].price,
    45000,
  );
  assert.equal((await list({ under: 43500 })).total, 0);
  assert.equal((await list({ max: 43500 })).total, 1);
  await assert.rejects(() => list({ min: 500, max: 499 }));
  await assert.rejects(() => list({ max: "₹2,xx" }));
  await profiles.insertOne({
    _id: "test",
    saved: [p.id],
    alerts: [{ id: p.id, target: 42500, enabled: true }],
    expires: new Date(Date.now() + 60000),
  });
  for (const price of [42000, 40500, 43000, 41000])
    await record(normalize({ ...b, extracted_price: price }, category)!);
  assert.equal(await notices.countDocuments(), 2);
  await assert.rejects(() =>
    run(job, {
      ...provider,
      search: async () => {
        throw Error("offline");
      },
    }),
  );
  assert.equal((await inventory.findOne({ id: p.id }))?.price, 41000);
  assert.equal((await usage()).monthly, 2);
  await run(job, provider);
  assert.equal(await inventory.countDocuments(), 2);
  assert.equal((await usage()).importRemaining, 0);
  await assert.rejects(() => run(job, provider), /quota/);
  config.day = 3;
  await assert.rejects(
    () => run({ mode: "refresh", ids: [p.id], budget: 1 }, provider),
    /quota/,
  );
  config.day = 5;
  await run({ mode: "refresh", ids: [p.id], budget: 1 }, provider);
  assert.equal((await usage()).remaining, 0);
  await assert.rejects(
    () => run({ mode: "refresh", ids: [p.id], budget: 1 }, provider),
    /eligible/,
  );
  assert.equal((await stats()).total, 2);
  assert.equal(calls, 3);
  config.day = 12;
  config.month = 12;
  const engines: string[] = [];
  const resolved = await run(
    { mode: "import", category: "Laptops", budget: 3 },
    {
      ...provider,
      async search(params) {
        engines.push(params.engine);
        const title = "Lenovo laptop 16GB RAM";
        if (params.engine === "google_shopping")
          return {
            shopping_results: [
              {
                title,
                product_id: "test-2",
                immersive_product_page_token: "first",
              },
            ],
          };
        if (!params.next_page_token)
          return {
            product_results: { stores: [], stores_next_page_token: "next" },
          };
        return {
          product_results: {
            stores: [
              { ...b, title, link: "https://www.flipkart.com/model/p/itm987" },
            ],
          },
        };
      },
    },
  );
  assert.deepEqual(engines, [
    "google_shopping",
    "google_immersive_product",
    "google_immersive_product",
  ]);
  assert.equal(resolved.stored, 1);
  config.daily = true;
  config.day = 20;
  config.month = 250;
  config.dailyBudget = 4;
  const account = { ...(await provider.account()), plan_searches_left: 240 };
  assert.equal(
    dailyBudget({ ...account, plan_monthly_price: 1 }, await usage()),
    0,
  );
  assert.equal(
    dailyBudget({ ...account, plan_searches_left: 1 }, await usage()),
    0,
  );
  const categoriesSeen: string[] = [];
  const dailyProvider = {
    account: async () => account,
    search: async (params: Record<string, string>) => {
      if (params.engine === "google_shopping") {
        categoriesSeen.push(params.q);
        return {
          shopping_results: [
            {
              title: params.q,
              immersive_product_page_token: params.q,
              source: "Croma",
            },
          ],
        };
      }
      return { product_results: { stores: [] } };
    },
  };
  const midday = new Date("2027-03-01T05:00:00Z");
  const first = await dailyImport(dailyProvider, midday);
  assert.equal(first?.calls, 4);
  assert.equal(await dailyImport(dailyProvider, midday), undefined);
  assert.equal(categoriesSeen.length, 2);
  assert.equal(new Set(categoriesSeen).size, 2);
  assert.equal(
    await dailyImport(dailyProvider, new Date("2027-03-02T02:00:00Z")),
    undefined,
  );
  const { parseINR, shelves } = await import("./src/utils/price");
  assert.equal(parseINR("₹1,25,499.50"), 125499.5);
  assert.equal(parseINR("Rs. 299"), 299);
  for (const value of [
    "",
    null,
    "₹99 - ₹199",
    "$100",
    "₹99/mo",
    "unavailable",
    -2,
  ])
    assert.equal(parseINR(value), null);
  const watch = {
    ...listing,
    product_id: "watch-a",
    title: "Classic digital watch black",
    extracted_price: undefined,
    price: "₹298.99",
    extracted_old_price: undefined,
    rating: 4.4,
  };
  for (const price of ["₹400", "₹400.01", undefined, "₹0"])
    assert.equal(
      normalize({ ...watch, price }, "Digital watches", undefined, true, 400),
      null,
    );
  for (const [title, cat] of [
    ["Analog wrist watch", "Analog watches"],
    ["Wired earphones", "Wired earphones"],
    ["Phone case for iPhone", "Mobile accessories"],
    ["Screen protector", "Mobile accessories"],
    ["Mobile stand", "Mobile accessories"],
    ["USB C cable", "USB cables"],
    ["LED study desk lamp", "LED desk lamps"],
  ])
    assert.ok(normalize({ ...watch, title }, cat, undefined, true, 400), title);
  config.discovery = true;
  const budgetJob = await run(
    { mode: "import", category: "Digital watches", budget: 1 },
    {
      account: async () => account,
      search: async ({ q }) => {
        const limit = q.includes("400") ? 400 : 300;
        return {
          shopping_results: [
            watch,
            watch,
            { ...watch, title: "Digital watch black alternate title" },
            {
              ...watch,
              title: "Digital watch red",
              product_id: "watch-b",
              price: "₹299",
              rating: 4.9,
              extracted_old_price: 499,
            },
            {
              ...watch,
              title: "Digital watch over",
              product_id: "watch-c",
              price: "₹" + limit,
            },
          ],
        };
      },
    },
  );
  assert.equal(budgetJob.stored, 2);
  assert.equal((await list({ under: 299 })).total, 1);
  assert.equal((await list({ max: 299, essentials: "1" })).total, 2);
  for (const [sort, price] of [
    ["Highest Rated", 299],
    ["Highest Discount", 299],
    ["Price: High to Low", 299],
    ["Price: Low to High", 298.99],
    ["Relevance", 299],
  ]) {
    const r = await list({
      sort,
      q: "digital watch",
      under: 499,
      retailer: "Flipkart",
      limit: 1,
    });
    assert.equal(r.total, 2);
    assert.equal(r.items[0].price, price, sort);
  }
  const groups = await budgetShelves();
  assert.equal(groups.flat().length, 2);
  groups.forEach((group, i) =>
    assert.ok(group.every((p) => p.price < shelves[i].under)),
  );
  const { importFeed } = await import("./server/feed");
  const { readFeed, template } = await import("./src/utils/feed");
  const feed = readFeed(
    template +
      '\n,ONE,"Digital watch, green",Digital watches,₹180,https://www.meesho.com/green/p/abcd12,,in\n,ONE,"Digital watch, green",Digital watches,₹145,https://www.shopsy.in/green/p/itmabc123?pid=ABC,,in',
  );
  const startUsage = (await usage()).monthly;
  assert.equal((await importFeed(feed)).stored, 2);
  const green = (await list({ q: "green" })).items[0];
  assert.equal(green.offers.length, 2);
  assert.equal(green.price, 145);
  assert.equal(green.offers[0].store.name, "Shopsy");
  assert.equal(
    (await list({ q: "green", retailer: "Meesho" })).items[0].price,
    180,
  );
  assert.equal(
    (
      await importFeed([
        { ...feed[1], stock: "out" },
        { ...feed[0], title: "Digital watch orange" },
        { ...feed[0], url: "https://meesho.com.example.org/green/p/123" },
      ])
    ).stored,
    1,
  );
  assert.equal((await list({ q: "green" })).items[0].price, 180);
  assert.equal((await usage()).monthly, startUsage);
  const sellerWatch = normalize(
    { ...watch, source: "Shopsy By Flipkart", price: "₹120" },
    "Digital watches",
    undefined,
    true,
  )!;
  await record(sellerWatch);
  const merged = (await list({ q: "black digital watch" })).items[0];
  assert.equal(merged.offers.length, 2);
  assert.equal(merged.price, 120);
  assert.equal(
    await record(
      normalize(
        { ...watch, color: "red", source: "Meesho" },
        "Digital watches",
        undefined,
        true,
      )!,
    ),
    null,
  );
  console.log(
    "PASS: normalization, verified URLs, matching, MongoDB updates, alerts, list filters, pagination, free-plan gate, failed attempts, quotas, reserves and duplicate prevention",
  );
} finally {
  if (db.databaseName === name) await db.dropDatabase();
  await close();
}
