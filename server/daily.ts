import { close, expire, init } from "./db.js";
import { dailyImport } from "./importer.js";

try {
  await init();
  await expire();
  const result = await dailyImport();
  console.log(result ?? "No daily import due or free budget unavailable.");
} catch {
  console.error(
    "Daily import stopped. Check the local database and catalog admin.",
  );
  process.exitCode = 1;
} finally {
  await close();
}
