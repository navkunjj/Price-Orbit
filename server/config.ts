import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile(".env");
const e = process.env;
function limit(key: string, fallback = 0) {
  const n = Number(e[key] || fallback);
  return Number.isSafeInteger(n) && n >= 0 ? n : 0;
}
export const config = {
  key: e.SERPAPI_API_KEY?.trim() || "",
  admin: e.ADMIN_TOKEN?.trim() || "",
  month: limit("SERPAPI_MONTHLY_LIMIT"),
  day: limit("SERPAPI_DAILY_LIMIT"),
  launchDate: e.IMPORT_LAUNCH_DATE,
  launchLimit: limit("IMPORT_LAUNCH_LIMIT"),
  discovery: e.DISCOVERY_LISTINGS_ENABLED === "true",
  reserve: limit("SERPAPI_RESERVED_REQUESTS", 1),
  interval: Math.max(1000, limit("SERPAPI_INTERVAL_MS", 2500)),
  dedup: Math.max(1, limit("SERPAPI_DEDUP_HOURS", 24)) * 3600000,
  retention: limit("CATALOG_RETENTION_HOURS") * 3600000,
  imports: e.PRODUCT_IMPORT_ENABLED === "true",
  daily: e.DAILY_IMPORT_ENABLED === "true",
  dailyBudget: Math.min(30, limit("DAILY_IMPORT_BUDGET", 8)),
  target: Math.min(3000, limit("CATALOG_TARGET", 3000)),
  schedule: e.PRICE_REFRESH_ENABLED === "true",
  batch: Math.max(1, Math.min(20, limit("REFRESH_BATCH", 2))),
  cron: e.PRICE_REFRESH_CRON || "0 3 * * *",
};
export function configuration() {
  if (!config.key)
    return "SerpApi key missing. Configure SERPAPI_API_KEY on the server.";
  if (!config.day || !config.month || config.reserve >= config.month)
    return "Configure positive daily and monthly limits and reserve fewer than the monthly limit.";
  if (!config.retention || config.retention > 30 * 86400000)
    return "Set a permitted CATALOG_RETENTION_HOURS value between 1 and 720.";
  if (!config.imports)
    return "Product imports are disabled. Set PRODUCT_IMPORT_ENABLED=true.";
  return "";
}
export class Problem extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
