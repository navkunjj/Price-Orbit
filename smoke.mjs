import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 960 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (r.url().includes("serpapi.com/search.json"))
      errors.push("browser provider request");
  });
  const goto = async (path) => {
    await p.goto("http://localhost:5173" + path, {
      waitUntil: "domcontentloaded",
    });
    await p.locator("section").first().waitFor({ timeout: 10000 });
    await p.waitForTimeout(450);
  };
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  await p.route(
    "**/api/session**",
    async (route) => {
      await pending;
      await route.continue();
    },
    { times: 1 },
  );
  await goto("/");
  await p.locator(".productLoader").waitFor();
  assert.equal(await p.locator(".previewCard:visible").count(), 4);
  await p.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(
    await p
      .locator(".loadingMark img")
      .evaluate((el) => getComputedStyle(el).animationName),
    "none",
  );
  await p.emulateMedia({ reducedMotion: "no-preference" });
  release();
  await p.locator(".productLoader").waitFor({ state: "hidden" });

  assert.equal(await p.title(), "PikMyGadget | Discover Tech. Shop Smart.");
  for (const selector of ["header .logo", "footer .logo"])
    assert.equal(await p.locator(selector).textContent(), "PikMyGadget");
  assert.equal(
    await p.locator('meta[property="og:site_name"]').getAttribute("content"),
    "PikMyGadget",
  );
  await p
    .getByRole("heading", { name: "Discover Tech. Shop Smart." })
    .waitFor();
  await p.locator(".large input").fill("Sony");
  await p.locator(".large button.primary").click();
  await p.locator(".filters").waitFor();
  await p.getByText("Filters +").click();
  await p.locator(".popover select").first().waitFor();
  await p.getByText("Clear all").click();
  await p.getByRole("button", { name: "Under ₹299", exact: true }).click();
  assert.equal(new URL(p.url()).searchParams.get("under"), "299");
  await p.getByText("Custom price range", { exact: false }).click();
  await p.getByLabel("Minimum price (₹)").fill("₹100");
  await p.waitForURL((url) => url.searchParams.get("min") === "₹100");
  await p.getByLabel("Maximum price (₹)").fill("1,999");
  await p.waitForURL((url) => url.searchParams.get("max") === "1,999");
  await p.getByLabel("Maximum price slider").press("ArrowLeft");
  assert.equal(new URL(p.url()).searchParams.get("max"), "1998");
  await p.getByLabel("Sort by").selectOption("Highest Rated");
  assert.equal(new URL(p.url()).searchParams.get("min"), "₹100");
  await p.getByText("Clear all filters").click();
  assert.equal(new URL(p.url()).search, "");
  await p.getByLabel("Toggle theme").click();
  await p.setViewportSize({ width: 390, height: 844 });
  for (const path of [
    "/",
    "/explore",
    "/categories",
    "/deals",
    "/creators",
    "/creators/1",
    "/compare",
    "/wishlist",
    "/profile",
    "/login",
    "/register",
    "/logout",
    "/admin",
    "/bad",
  ]) {
    await goto(path);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      path + " overflow",
    );
  }
  // Browser-only fixtures exercise the populated state without writing to the local catalog.
  const now = new Date().toISOString();
  const offers = ["Amazon India", "Flipkart"].map((name, i) => ({
    store: { name },
    price: 1000 + i * 100,
    available: true,
    updated: now,
    currency: "INR",
    url: "https://www.amazon.in/dp/B012345678",
  }));
  const items = Array.from({ length: 4 }, (_, i) => ({
    name: "Test smartphone " + i,
    brand: "Test",
    source: "serpapi",
    category: "Smartphones",
    price: 1000,
    id: 101 + i,
    history: [{ date: now, price: 1000 }],
    images: [],
    offers,
    specs: {},
    rating: 4,
    reviews: 7,
  }));
  let profile = { saved: [], alerts: [] };
  await p.route("**/api/**", async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname;
    if (path === "/api/session")
      return route.fulfill({
        json: { items, notifications: [], configuration: "", profile },
      });
    if (path === "/api/profile") {
      profile = request.postDataJSON();
      return route.fulfill({ status: 204 });
    }
    if (path === "/api/products/search")
      return route.fulfill({
        json: { items, page: 1, pages: 1, total: items.length },
      });
    if (path.startsWith("/api/products/"))
      return route.fulfill({ json: items[0] });
    if (path.startsWith("/api/videos/")) return route.fulfill({ json: [] });
    if (path === "/api/admin/api-usage")
      return route.fulfill({
        json: {
          total: 4,
          usage: {
            daily: 0,
            monthly: 0,
            reserve: 1,
            remaining: 3,
            importRemaining: 2,
            dayLimit: 3,
            monthLimit: 5,
          },
          categories: [],
          markets: [],
          errors: [],
        },
      });
    if (path.startsWith("/api/admin")) return route.abort();
    return route.continue();
  });
  await goto("/explore");
  await p.locator("article").first().waitFor();
  await p.getByLabel("Wishlist Test smartphone 0").click();
  for (let i = 0; i < 4; i++)
    await p.getByLabel("Compare Test smartphone " + i).click();
  await p.locator("aside a").click();
  await p.locator("table").waitFor();
  assert.equal(await p.locator("thead .photo").count(), 4);
  await goto("/wishlist");
  assert.equal(await p.locator("article").count(), 1);
  await p.getByText("Compare Prices", { exact: true }).click();
  await p.getByText("Lowest in stock", { exact: false }).first().waitFor();
  await p.getByText("Set price alert", { exact: true }).click();
  await p.getByText("Save alert", { exact: true }).click();
  await p.waitForTimeout(400);
  assert.equal(profile.alerts.length, 1);
  await goto("/profile");
  await p.getByText("Price alerts (1)").waitFor();
  await p.route(
    "**/api/session?mode=updates",
    (route) => route.fulfill({ status: 503, json: {} }),
    { times: 2 },
  );
  const reconnect = async () => {
    const response = p.waitForResponse(
      (r) => r.url().endsWith("/session?mode=updates"),
      { timeout: 5000 },
    );
    await p.evaluate(() => window.dispatchEvent(new Event("online")));
    await (await response).finished();
    await p.waitForTimeout(100);
  };
  const delayed = p.getByText(/Price alert updates are delayed/);
  await reconnect();
  assert.equal(await delayed.count(), 0);
  await reconnect();
  await delayed.waitFor({ timeout: 3000 });
  assert.equal(await p.getByRole("alert").count(), 0);
  await reconnect();
  await delayed.waitFor({ state: "hidden", timeout: 3000 });
  assert.equal(await p.getByText("Price alerts (1)").count(), 1);
  await goto("/admin");
  await p.locator("input[type=password]").fill("test");
  await p.getByText("Open dashboard").click();
  await p.getByText("Refresh stale prices").waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS: desktop search and mobile routes");
} finally {
  await browser.close();
}
