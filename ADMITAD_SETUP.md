# PikMyGadget · Flipkart and Croma feeds

## 1. Get approval

Select the PikMyGadget ad space in Admitad. Go to Programs → Admitad Affiliate programs, search for Flipkart and Croma, and inspect traffic rules and the Product Feed filter. A verified site does not automatically qualify for a campaign or a feed. If Join is disabled, use [Mitgo support](https://support.mitgo.com/hc/en-us/requests). Keep the actual comparison-site classification.

Suggested support request

> My verified ad space is PikMyGadget (https://pikmygadget.vercel.app/), an Indian gadget price comparison website. Flipkart [CPS] IN – Influencer Partnerships (35862) and Croma [CPS] IN (17685) both say I can't join. Original Product Feed shows no available programs. Is there an eligible India campaign for this site with a free daily product CSV? Please clarify the eligibility steps and whether we may display prices, images and links side by side, save up to 30 days of price history and send in-app price alerts. Which tracking domains, update intervals and retention limits are required?

Only proceed once the merchant approves the site and the intended uses. Confirm hosting eligibility before monetizing. Vercel Hobby is for personal, non-commercial use. An approved campaign alone does not confirm feed availability.

## 2. Generate a full export per approved program

1. In Product Feeds → Original Product Feed select the program and the feed.
2. Select or create a UTF-8 CSV export template using semicolon separators and a header row. Choose Indian Rupee (INR), no discounted-only filter, and leave last import date empty. Use a full daily snapshot. Partial update exports will let unchanged listings expire.
3. Include title or name, price, currencyId or currency (INR on each row), and url. Optional columns include sale_price, oldprice, category, brand, available and picture. Plain numeric price fields are preferred. Use categories supported by PikMyGadget. Source headers and permissions must be checked against the actual export.
4. Generate a private HTTPS link. Never commit it or paste it in a browser-side VITE variable, support ticket or chat. Only admitad.com and its subdomains are accepted, without redirects. Plain CSV is expected. If the feed uses a different host, archives, field names or opaque tracking links, check a redacted sample and adapt the connector before use.
5. The importer accepts canonical Flipkart and Croma product URLs and ad.admitad.com/g/ affiliate links with one validated ulp destination. It does not invent tracking IDs or fetch retailer pages. Canonical links are cleaned by the existing retailer parser. If tracked links are mandatory, confirm the actual export uses the supported tracking format before activation. Do not substitute untracked links for required affiliate links.

## 3. Configure and test

Use server-only environment variables in your eligible deployment. For local work use an ignored .env and a separate MongoDB test database. Keep the existing CRON_SECRET unchanged. Configure it privately if missing. Never publish a database URI, admin token or cron secret.

- ADMITAD_FLIPKART_FEED_URL and/or ADMITAD_CROMA_FEED_URL hold private export URLs. Each works independently.
- Keep ADMITAD_SYNC_ENABLED=false until preview succeeds. ADMITAD_DELIMITER defaults to semicolon. Set it to a comma only if both exports use commas.
- Redeploy after environment edits. Open /admin and unlock the existing dashboard. Click Preview feeds. This downloads and validates rows without writing catalog data. Check the eligible and skipped counts. Zero usable rows is an error. Preview does not prove the campaign permits the use.
- With approvals, set PRODUCT_IMPORT_ENABLED=true and CATALOG_RETENTION_HOURS to a value from 1 to 720 permitted by the merchant. These are shared catalog settings. Set ADMITAD_SYNC_ENABLED=true and redeploy. Click Sync feeds now, then verify product cards, seller, stock, checkout destinations, update times, price history and last-run status.
- The separate daily GET /api/cron/admitad uses CRON_SECRET authorization and is scheduled for the 02:00 UTC hour (07:30–08:29 India time). The existing SerpApi job is unchanged. The feed path never calls SerpApi. Turn off ADMITAD_SYNC_ENABLED and redeploy to stop future writes. Already imported rows remain until expiry.
- The admin POST /api/admin/admitad requires the existing admin Bearer token and a JSON body with preview set to true or false. Never put a feed URL in this body.

## 4. Understand the limits

The connector takes the first 1,500 unique eligible product links per retailer per run, in batches of 100 writes. Limit the source export to a stable selection if possible. It reads up to 64 MiB and 200,000 rows per feed, 64 KiB per CSV record and a 45-second download timeout. The hosting function has a total time limit. A failed write can be partial. Replaying a feed reuses its provider-specific product keys. Cross-store variants and pre-existing SerpApi listings are not automatically merged. Use the existing manually matched CSV path for verified cross-store comparisons.

A timestamp records observation at import, not when a retailer last verified a price. Confirm that the source regenerates the file daily. Single-source feed products expire after the shorter of the configured retention and 48 hours without a refresh. A failed download does not wipe the catalog. An unchanged or stale upstream file can still contain outdated offers. Check the feed generation date and dashboard regularly. Missing photos or stock are never fabricated.

For local regression testing, run `node --import tsx admitad.test.ts` with MongoDB on localhost port 27017. The test uses an isolated temporary database and simulated feeds. Run `npm test` for the existing backend suite.
