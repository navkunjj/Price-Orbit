# PikMyGadget

**Discover Tech. Shop Smart.**

PikMyGadget (PMG) helps shoppers in India compare gadget prices, track price changes and save products. The package identifier is `pikmygadget`.

The storefront reads Indian technology offers from MongoDB. No example products are seeded. A new database shows an empty catalog until its first successful import. The original collections are untouched and ignored. The active collections have a shopping prefix. This avoids associating old placeholder IDs with unrelated products.

## Start locally

Use Node.js 22.16 or newer in the 22.x line and npm. Install the dependencies and create a local environment file if one does not already exist.

```powershell
npm install
if (!(Test-Path .env)) { Copy-Item .env.example .env }
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Save that random value privately as ADMIN_TOKEN. Keep .env out of Git. Only VITE_API_BASE_URL is intended for the frontend. Never put a key, admin token or database password in a VITE_ variable. The admin page requests the token on login and holds it in memory until locked or unmounted.

### MongoDB

For [MongoDB Atlas](https://www.mongodb.com/docs/atlas/getting-started/), create a free cluster, create a database user with read/write access to the creatorpick database and allow the server's IP in Network Access. In Connect → Drivers choose Node.js and copy the SRV URI into MONGODB_URI. URL-encode credentials and put /creatorpick before the query string. Do not enable a paid cluster, backups or upgrades. A blank URI uses a running local MongoDB at mongodb://127.0.0.1:27017/creatorpick. MongoDB must be reachable before the API starts.

### Free search configuration

1. Create a free [SerpApi account](https://serpapi.com/users/sign_up). Use a dedicated free account without paid credits, upgrades, automatic top-ups or paid subscriptions. Copy the [private key](https://serpapi.com/manage-api-key) into SERPAPI_API_KEY on the server.
2. Check the allowance shown by your account. Set positive integer SERPAPI_MONTHLY_LIMIT and SERPAPI_DAILY_LIMIT values no higher than your own budget. Set SERPAPI_RESERVED_REQUESTS to an integer smaller than the monthly limit. The default reserve is one search. A reserve preserves monthly capacity for refreshes but does not bypass the daily cap.
3. Review [SerpApi's terms](https://serpapi.com/legal) and the rights for retailer data, images and history before use. Set CATALOG_RETENTION_HOURS only for a permitted cache duration, between 1 and 720 hours. This is a project cap, not a grant of reuse rights. Leave it blank if retention is not permitted. The app does not persist raw responses or provider credentials. It prunes expired offers and price observations, and uses a TTL index for whole products. Cleanup runs every minute while the API runs. MongoDB TTL deletion is asynchronous. Do not rely on the cache for permanent product IDs.
4. Set PRODUCT_IMPORT_ENABLED=true for manual imports and refreshes. Leave PRICE_REFRESH_ENABLED=false until manual imports have worked and there is a sustainable free budget.
5. Keep the example ports and use localhost consistently. Restart after editing .env.

```sh
npm run dev
```

This starts Express on 127.0.0.1 port 5000 and Vite on port 5173. For separate terminals use npm run server and npx vite. Without a VITE_API_BASE_URL override, the frontend uses /api via the Vite proxy. If you change the API port, update the proxy or use the explicit base URL. Keep FRONTEND_URL consistent with the exact browser origin for credentialed requests. Use HTTPS and a same-origin reverse proxy in production.

## Daily catalog growth

With PRODUCT_IMPORT_ENABLED and DAILY_IMPORT_ENABLED enabled, the API checks for a daily run at startup and every 30 minutes from 9 AM India time. The standalone command `npm run import:daily` uses the same MongoDB run record. On the configured Windows machine the existing `Creator Pick Daily Import` task runs at 9 AM local time with the user signed in. It needs internet access and MongoDB. The storefront can be closed. To pause both paths, set DAILY_IMPORT_ENABLED=false and restart the API.

The current installation limits automatic runs to eight searches per day, paced against the free balance and renewal date. The shared ceiling is ten searches per UTC day and 245 per UTC month, with five searches reserved. IMPORT_LAUNCH_LIMIT applies only on IMPORT_LAUNCH_DATE in UTC. The importer rotates categories and queries, pauses when the active count reaches CATALOG_TARGET and resumes after listings expire. A final batch can overshoot the target. The 720-hour cache means counts may fall as older listings expire.

DISCOVERY_LISTINGS_ENABLED allows a Google Shopping product with an INR price, seller, product ID, image and Google Shopping link to appear without a direct retailer URL. The Featured sort prioritizes Amazon India and Flipkart. The direct retailer filter uses `/explore?verified=1`. Discovery listings use normalized titles for deduplication and can include variants or different descriptions of the same model. Prices and stock need seller confirmation. Direct offers follow the stricter matching rules below.

## First import

Open [Catalog admin](http://localhost:5173/admin), enter ADMIN_TOKEN and check the configuration message. Start with a single category and a maximum of two searches if the displayed allowance permits. Click **Import products**. A run can spend fewer searches than its maximum. Search limits above three require confirmation both in the dashboard and in the API. A job runs on the server even if the browser is closed. Check usage before retrying.

Review the offer count, total unique products and marketplace totals. Zero accepted rows can mean Google supplied no eligible direct links. Inspect Explore and check the retailer destinations. Select another category or all categories to broaden coverage. Searches are generated from server/queries.ts. The request cap is per run, so repeat with available quota to progress across queries. The target of 1,000–3,000 unique products is subject to eligibility, retention, account limits and coverage. It is not a guaranteed import size.

For updates, search stored products in the dashboard, tick the products and choose **Refresh selected**. With no selection the refresh targets stale listings, ordered by popularity and age. Allow extra searches for store details. Optional node-cron uses PRICE_REFRESH_CRON in Asia/Kolkata time and REFRESH_BATCH as its maximum searches per run. A database lease protects manual and scheduled runs from overlap. The API process must stay running.

## Source and cost controls

- [Google Shopping](https://serpapi.com/google-shopping-api) uses google.co.in, location India, gl=in and hl=en. Only explicit INR prices qualify. Google currently ignores start offsets. The importer varies brand and specification queries instead of repeating the first page.
- Google product links and ad redirects are not retailer URLs. The importer can use a budgeted [Immersive Product](https://serpapi.com/google-immersive-product-api) lookup with more_stores and next_page_token when needed. Only recognised HTTPS product paths on Amazon India, Flipkart and Croma are accepted. URL validation checks structure and host, not current retailer page contents. No affiliate accounts are required.
- Matching requires an identical external identifier, normalized complete title, brand and available variant attributes. Without a common identifier the fallback is a retailer-specific product key. This favours separate listings when identity is uncertain. Unconfirmed stock is labelled and does not trigger alerts. Unknown prices are never invented. Ratings are provider product ratings. Retailer ratings are excluded.
- Before each search the free [Account API](https://serpapi.com/account-api) must report an active free plan, zero monthly price and sufficient plan searches remaining. No API to purchase credits or upgrade is called. Local UTC day and month counts include failed search attempts and may be higher than billed searches. Provider allowance also applies across renewal boundaries. Requests use a configurable SERPAPI_INTERVAL_MS floor and SERPAPI_DEDUP_HOURS duplicate window. HTTP errors and quota exhaustion stop the job. There are no automatic retries. The admin quota figures are configured local counts, not a live account statement.
- Wishlists and alerts are tied to the existing HTTP-only browser session. Targets can trigger once per crossing for confirmed available prices checked within 24 hours. Notifications are in-app only. There is no cross-device account sync. Related YouTube reviews use the optional server YOUTUBE_API_KEY. Without it, product pages link to a specific YouTube search. No creator endorsement is inferred.

## REST endpoints

All paths are under /api. GET /products, /products/search, /products/trending, /products/deals and /products/category/:category accept page, limit (1–60), q, category, brand, min, max, retailer, rating and sort. Sort values are Popularity, Lowest price, Highest price, Newest and Discount. Deals require at least 25% off. GET /products/:id returns one item. GET /products/compare?ids=1,2 accepts up to four IDs. GET /categories returns configured categories, marketplaces and catalog brands. GET /session, PUT /profile and POST /read support browser saves and alerts.

Send Authorization with the Bearer scheme and ADMIN_TOKEN to the following endpoints. Use JSON for POST requests.

- GET /admin/api-usage returns local counters, product totals, category and store breakdowns, recent errors and last runs.
- POST /admin/products/import accepts `{"category":"Smartphones","budget":2}`. Omit category for coverage across categories.
- POST /admin/products/refresh accepts a budget and optional ids array. Omit ids for stale listings. Both operations accept a budget from 1 to 30 and require confirm=true above three.

## Code and tests

- server/config.ts and server/index.ts handle environment, Express, browser sessions and middleware. server/routes.ts handles catalog queries and protected administration.
- server/providers.ts handles SerpApi transport. server/normalize.ts validates and identifies listings. server/importer.ts manages searches, quotas, jobs and scheduling. server/db.ts maintains MongoDB indexes, retention, price history and alerts.
- src/context, src/pages, src/components and src/services connect the existing interface to MongoDB through Express. The purchase helper selects an authorized affiliate link when available, otherwise the original merchant URL.
- npm test uses a disposable, uniquely named local MongoDB database and simulated responses. It does not use Atlas or consume searches.
- npm run test:browser requires the default local servers and Chrome. It checks API access controls, responsive routes and browser-only product fixtures. No real imports are performed.
- npm run lint checks frontend and server code. npm run build runs TypeScript and builds the frontend in dist. Serve dist with SPA fallback and route /api to Express. The server command uses tsx, which is a development dependency.
