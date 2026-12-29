import assert from "node:assert/strict";
const base = "http://127.0.0.1:5000/api/";
const get = (route) => fetch(base + route);
const sitemap = await fetch(new URL("/sitemap.xml", base));
assert.match(sitemap.headers.get("content-type"), /application\/xml/);
assert.equal(sitemap.headers.get("set-cookie"), null);
const xml = await sitemap.text();
assert.ok(xml.includes("<loc>https://pikmygadget.vercel.app/</loc>"));
assert.ok(!xml.includes("/admin"));
const result = await get("session");
assert.equal(result.status, 200);
assert.match(result.headers.get("set-cookie"), /HttpOnly/);
const { items } = await result.json();
const updates = await get("session?mode=updates");
assert.equal(updates.headers.get("cache-control"), "no-store");
assert.deepEqual(await updates.json(), {
  user: null,
  items: [],
  notifications: [],
  profile: null,
});
assert.equal((await (await get("categories")).json()).categories.length, 30);
const groups = await (await get("budget")).json();
assert.equal(groups.length, 5);
assert.equal(
  new Set(groups.flat().map((p) => p.id)).size,
  groups.flat().length,
);
for (const [i, limit] of [1999, 299, 499, 999, 999].entries())
  assert.ok(groups[i].every((p) => p.price > 0 && p.price < limit));
for (const name of [
  "products",
  "products/search?q=phone",
  "products/trending",
  "products/deals",
  "products/category/Smartphones",
])
  assert.equal((await get(name)).status, 200);
assert.equal((await get("products?page=-1")).status, 400);
assert.equal((await get("products/compare?ids=1,2,3,4,5")).status, 400);
for (const route of [
  "admin/api-usage",
  "admin/products/import",
  "admin/products/feed",
  "admin/products/refresh",
]) {
  const response = await fetch(
    base + route,
    route.endsWith("usage")
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        },
  );
  assert([401, 503].includes(response.status));
}
if (items[0]) assert.equal((await get("products/" + items[0].id)).status, 200);
console.log("PASS: public APIs, validation and admin access control");
