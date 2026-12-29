import cron from "node-cron";
import { randomUUID } from "node:crypto";
import { config, configuration, Problem } from "./config.js";
import { inventory, db, record, active, expire } from "./db.js";
import { normalize, digest, object, str, type Row } from "./normalize.js";
import { queries, supported, budgetQueries, ceilings } from "./queries.js";
import {
  serp,
  shopping,
  shoppingRows,
  priority,
  storeRows,
  type Params,
  type Provider,
} from "./providers.js";
type Mode = "import" | "refresh";
type RequestLog = {
  at: Date;
  category?: string;
  mode: Mode;
  key: string;
  engine: string;
  status: string;
};
const log = db.collection<RequestLog>("shoppingRequests");
const jobs = db.collection<{
  mode: Mode;
  started: Date;
  finished?: Date;
  calls: number;
  stored: number;
  skipped: number;
  error?: string | null;
}>("shoppingJobs");
const locks = db.collection<{ _id: string; until: Date; owner: string }>(
  "shoppingLocks",
);
const runs = db.collection<{
  _id: string;
  started: Date;
  finished?: Date;
  status: string;
  calls?: number;
  stored?: number;
}>("shoppingDailyRuns");
export function dailyBudget(
  account: Row,
  quota: Awaited<ReturnType<typeof usage>>,
  now = new Date(),
) {
  if (
    account.account_status !== "Active" ||
    account.plan_monthly_price !== 0 ||
    !/^free(?:\s|$)/i.test(str(account.plan_name)) ||
    typeof account.plan_searches_left !== "number"
  )
    return 0;
  const day = 86400000;
  const monthDays = Math.ceil(
    (Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1) - now.getTime()) /
      day,
  );
  const renewal = Date.parse(str(account.plan_renewal_date));
  const planDays =
    renewal > now.getTime() ? Math.ceil((renewal - now.getTime()) / day) : 31;
  const planLeft = account.plan_searches_left - config.reserve;
  const monthLeft = quota.monthLimit - quota.monthly - quota.reserve;
  const capacity = Math.min(
    quota.importRemaining,
    config.dailyBudget,
    planLeft,
    monthLeft,
  );
  const unit = config.discovery ? 1 : 2;
  if (capacity < unit) return 0;
  const pace = Math.min(monthLeft / monthDays, planLeft / planDays);
  // Shopping discovery and a direct merchant lookup typically need two searches.
  if (
    pace < unit &&
    Math.floor((pace * planDays) / unit) ===
      Math.floor((pace * (planDays - 1)) / unit)
  )
    return 0;
  return (
    unit *
    Math.floor(Math.min(capacity, Math.max(unit, Math.ceil(pace))) / unit)
  );
}
export async function dailyImport(provider: Provider = serp, now = new Date()) {
  if (
    !config.daily ||
    configuration() ||
    now.getUTCHours() * 60 + now.getUTCMinutes() < 210
  )
    return;
  const _id = now.toISOString().slice(0, 10);
  if (await runs.findOne({ _id })) return;
  if ((await inventory.countDocuments(active())) >= config.target) return;
  const quota = await usage();
  if (quota.importRemaining < (config.discovery ? 1 : 2)) return;
  const budget = dailyBudget(await provider.account(), quota, now);
  if (!budget) return;
  const claim = await runs.updateOne(
    { _id },
    { $setOnInsert: { started: new Date(), status: "running" } },
    { upsert: true },
  );
  if (!claim.upsertedCount) return;
  try {
    const result = await run(
      { mode: "import", budget, rotate: true },
      provider,
    );
    await runs.updateOne(
      { _id },
      {
        $set: {
          finished: new Date(),
          status: "complete",
          calls: result.calls,
          stored: result.stored,
        },
      },
    );
    return result;
  } catch (error) {
    if (
      error instanceof Problem &&
      error.message === "A catalog job is already running."
    )
      await runs.deleteOne({ _id });
    else
      await runs.updateOne(
        { _id },
        { $set: { finished: new Date(), status: "stopped" } },
      );
    throw error;
  }
}
export async function setup() {
  await runs.createIndex({ started: 1 }, { expireAfterSeconds: 90 * 86400 });
  await log.createIndex({ at: 1 }, { expireAfterSeconds: 62 * 86400 });
  await log.createIndex({ key: 1, at: -1 });
  await jobs.createIndex({ started: 1 }, { expireAfterSeconds: 62 * 86400 });
  await expire();
  setInterval(
    () => expire().catch(() => console.warn("Cache expiry delayed")),
    60000,
  ).unref();
  if (config.daily && !configuration()) {
    const tick = async () => {
      try {
        await dailyImport();
      } catch {
        console.warn("Daily import unavailable. Check admin usage.");
      }
    };
    cron.schedule("*/30 * * * *", tick, {
      timezone: "Asia/Kolkata",
      noOverlap: true,
    });
    void tick();
  }
  if (config.schedule && !configuration() && cron.validate(config.cron))
    cron.schedule(
      config.cron,
      async () => {
        try {
          await run({ mode: "refresh", budget: config.batch, ids: [] });
        } catch {
          console.warn("Scheduled price refresh stopped. Check admin usage.");
        }
      },
      { timezone: "Asia/Kolkata", noOverlap: true },
    );
}
export async function usage() {
  const now = new Date();
  const day = new Date(now.toISOString().slice(0, 10)),
    month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const [daily, monthly] = await Promise.all(
    [day, month].map((at) => log.countDocuments({ at: { $gte: at } })),
  );
  const remaining = Math.max(
    0,
    Math.min(dayLimit() - daily, config.month - monthly),
  );
  return {
    daily,
    monthly,
    dayLimit: dayLimit(),
    monthLimit: config.month,
    reserve: config.reserve,
    remaining,
    importRemaining: Math.max(
      0,
      Math.min(remaining, config.month - monthly - config.reserve),
    ),
  };
}
function dayLimit() {
  return config.launchDate === new Date().toISOString().slice(0, 10)
    ? config.launchLimit
    : config.day;
}
export async function stats() {
  const groups = (key: string) =>
    inventory
      .aggregate([
        { $match: active() },
        ...(key.startsWith("offers") ? [{ $unwind: "$offers" }] : []),
        { $group: { _id: "$" + key, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ])
      .toArray();
  return {
    configuration: configuration(),
    dailyImport: {
      enabled: config.daily,
      budget: config.dailyBudget,
      target: config.target,
      last: await runs.findOne({}, { sort: { started: -1 } }),
    },
    usage: await usage(),
    total: await inventory.countDocuments(active()),
    categories: await groups("category"),
    markets: await groups("offers.store.name"),
    lastImport: await jobs.findOne(
      { mode: "import", finished: { $exists: true } },
      { sort: { started: -1 } },
    ),
    lastRefresh: await jobs.findOne(
      { mode: "refresh", finished: { $exists: true } },
      { sort: { started: -1 } },
    ),
    errors: await jobs
      .find({ error: { $type: "string" } })
      .sort({ started: -1 })
      .limit(8)
      .toArray(),
    running: !!(await locks.findOne({
      _id: "catalog",
      until: { $gt: new Date() },
    })),
  };
}
export type Job = {
  mode: Mode;
  budget: number;
  rotate?: boolean;
  category?: string;
  ids?: number[];
};
export async function run(job: Job, provider: Provider = serp) {
  const reason = configuration();
  if (reason) throw new Problem(reason, 409);
  return withCatalogLock(async (owner, lease) => {
    const mode = job.mode;
    const result = {
      mode,
      started: new Date(),
      calls: 0,
      stored: 0,
      skipped: 0,
      error: null as string | null,
    };
    const seen = new Set<string>();
    const { insertedId } = await jobs.insertOne({ ...result });
    try {
      let currentCategory = "";
      async function request(params: Params) {
        const key = digest(JSON.stringify(params));
        if (
          seen.has(key) ||
          (await log.findOne({
            key,
            at: { $gt: new Date(Date.now() - config.dedup) },
          }))
        )
          return;
        seen.add(key);
        if (result.calls >= job.budget) return;
        const quota = await usage();
        if (!(mode === "import" ? quota.importRemaining : quota.remaining))
          throw new Problem("Configured quota or reserve reached.", 429);
        const last = await log.findOne({}, { sort: { at: -1 } });
        const wait = (last?.at.getTime() ?? 0) + config.interval - Date.now();
        if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
        const account = await provider.account();
        if (
          account.plan_monthly_price !== 0 ||
          !/^free(?:\s|$)/i.test(str(account.plan_name)) ||
          account.account_status !== "Active"
        )
          throw new Problem(
            "An active, verified free SerpApi plan is required.",
            403,
          );
        if (
          typeof account.plan_searches_left !== "number" ||
          account.plan_searches_left <= (mode === "import" ? config.reserve : 0)
        )
          throw new Problem("Provider free allowance or reserve reached.", 429);
        if (
          typeof account.account_rate_limit_per_hour === "number" &&
          typeof account.this_hour_searches === "number" &&
          account.this_hour_searches >= account.account_rate_limit_per_hour
        )
          throw new Problem("Hourly search allowance reached.", 429);
        if (
          !(
            await locks.updateOne(
              { _id: "catalog", owner, until: { $gt: new Date() } },
              { $set: { until: lease() } },
            )
          ).matchedCount
        )
          throw new Problem("Import lease expired.", 409);
        const entry = await log.insertOne({
          mode,
          category: currentCategory,
          at: new Date(),
          engine: params.engine,
          key,
          status: "attempted",
        });
        result.calls++;
        try {
          const response = await provider.search(params);
          await log.updateOne(
            { _id: entry.insertedId },
            { $set: { status: "success" } },
          );
          return response;
        } catch (e) {
          await log.updateOne(
            { _id: entry.insertedId },
            { $set: { status: "failed" } },
          );
          throw e;
        }
      }
      const targets =
        mode === "refresh"
          ? await inventory
              .find({
                ...active(),
                ...(job.ids?.length
                  ? { id: { $in: job.ids } }
                  : {
                      updatedAt: {
                        $lt: new Date(Date.now() - config.dedup).toISOString(),
                      },
                    }),
              })
              .sort({ views: -1, updatedAt: 1 })
              .limit(job.budget)
              .toArray()
          : [];
      const work =
        mode === "refresh"
          ? targets.map((p) => ({
              category: p.category,
              q: p.name,
              target: p.key,
            }))
          : Object.keys(queries)
              .filter((c) => !job.category || c === job.category)
              .flatMap((category) =>
                queries[category].map((q, i) => ({
                  category,
                  q,
                  i,
                  target: "",
                })),
              )
              .sort((a, b) => a.i - b.i);
      if (mode === "import") {
        const recent = await log
          .aggregate<{ _id: string; last: Date }>([
            { $match: { engine: "google_shopping" } },
            { $group: { _id: "$key", last: { $max: "$at" } } },
          ])
          .toArray();
        const times = new Map(recent.map((r) => [r._id, r.last.getTime()]));
        const lastUsed = (q: string) =>
          times.get(digest(JSON.stringify(shopping(q)))) ?? 0;
        work.sort((a, b) => lastUsed(a.q) - lastUsed(b.q));
        if (job.rotate) {
          // Keep non-budget searches in rotation even during the initial affordable catalog expansion.
          const affordable = budgetQueries
            .filter((b) => !job.category || b.category === job.category)
            .sort((a, b) => lastUsed(a.q) - lastUsed(b.q))
            .map((b) => ({ ...b, target: "" }));
          const regular = work.filter((w) => !ceilings.has(w.q));
          const populated = new Set(
            await inventory.distinct("category", active()),
          );
          const lastCategory = (c: string) =>
            Math.max(...queries[c].map(lastUsed));
          const selected = new Set<string>();
          const order = regular
            .filter(({ category }) => {
              if (selected.has(category)) return false;
              selected.add(category);
              return true;
            })
            .sort((a, b) => {
              const ta = lastCategory(a.category),
                tb = lastCategory(b.category);
              return (
                Number(!!ta) - Number(!!tb) ||
                (!ta && !tb
                  ? Number(populated.has(a.category)) -
                    Number(populated.has(b.category))
                  : ta - tb)
              );
            });
          const other = [
            ...order,
            ...regular.filter((w) => !order.includes(w)),
          ];
          const seed = affordable.some((w) => !lastUsed(w.q));
          work.length = 0;
          while (affordable.length || other.length) {
            work.push(
              ...affordable.splice(0, seed ? 2 : 1),
              ...other.splice(0, seed ? 1 : 2),
            );
          }
        }
      }
      for (const { category, q, target } of work) {
        const discovery = mode === "import" && config.discovery;
        if (
          result.calls >= job.budget ||
          (!discovery && job.rotate && job.budget - result.calls < 2)
        )
          break;
        currentCategory = category;
        const ceiling = job.rotate ? result.calls + 2 : job.budget;
        const data = await request(shopping(q));
        if (!data) continue;
        const date = new Date().toISOString();
        const limit = mode === "import" ? ceilings.get(q) : undefined;
        const enrich: Row[] = [];
        async function save(row: Row) {
          const item = normalize(
            row,
            category,
            date,
            discovery || !!target,
            limit,
          );
          if (!item || (target && item.key !== target)) {
            result.skipped++;
            return false;
          }
          if (!(await record(item))) {
            result.skipped++;
            return false;
          }
          result.stored++;
          return true;
        }
        const candidates = shoppingRows(data);
        if (discovery) {
          // Deduplicate the page before concurrent writes. Process each key's offers in order.
          const groups = new Map<string, Row[]>();
          const seenListings = new Map<string, string>();
          const listed = await inventory
            .find(
              {
                ...active(),
                externalId: {
                  $in: candidates.map((r) => str(r.product_id)).filter(Boolean),
                },
              },
              { projection: { externalId: 1, key: 1 } },
            )
            .toArray();
          const known = new Map(listed.map((p) => [p.externalId, p.key]));
          for (const row of candidates.sort(
            (a, b) => priority(b) - priority(a),
          )) {
            const item = normalize(row, category, date, true, limit);
            if (!item) {
              result.skipped++;
              continue;
            }
            // Keep direct variants independent. Never copy a different seller's price onto them.
            if (!item.offers[0].url) {
              const previous = known.get(item.externalId);
              if (
                (seenListings.has(item.externalId) &&
                  seenListings.get(item.externalId) !== item.key) ||
                (previous && previous !== item.key)
              ) {
                result.skipped++;
                continue;
              }
            }
            seenListings.set(item.externalId, item.key);
            const group = groups.get(item.key) ?? [];
            const existing = group.findIndex(
              (r) =>
                normalize(r, category, date, true, limit)?.offers[0].store
                  .name === item.offers[0].store.name,
            );
            if (existing === -1) group.push(row);
            else if (
              item.price <
              normalize(group[existing], category, date, true, limit)!.price
            )
              group[existing] = row;
            groups.set(item.key, group);
          }
          const batches = Array.from(groups.values());
          for (let index = 0; index < batches.length; index += 6) {
            await Promise.all(
              batches.slice(index, index + 6).map(async (group) => {
                for (const row of group) await save(row);
              }),
            );
          }
          continue;
        }
        for (const row of candidates) {
          if (
            !(await save(row)) &&
            str(row.immersive_product_page_token) &&
            supported(str(row.title), category) &&
            (!target || str(row.title).toLowerCase() === q.toLowerCase())
          )
            enrich.push(row);
        }
        if (!discovery && enrich.length && result.calls < job.budget) {
          enrich.sort((a, b) => priority(b) - priority(a));
          for (const parent of enrich) {
            if (result.calls >= ceiling) break;
            const params = {
              engine: "google_immersive_product",
              page_token: str(parent.immersive_product_page_token),
              more_stores: "true",
            };
            const before = result.stored;
            let details = await request(params);
            while (details) {
              for (const row of storeRows(details, parent)) await save(row);
              const token = str(
                object(details.product_results).stores_next_page_token,
              );
              if (
                !token ||
                (mode === "import" &&
                  enrich.length > 1 &&
                  !!str(parent.source)) ||
                result.calls >= ceiling ||
                result.stored > before
              )
                break;
              details = await request({ ...params, next_page_token: token });
            }
            if (result.stored > before && (mode === "refresh" || !job.category))
              break;
          }
        }
      }
      if (!result.calls)
        throw new Problem(
          "No eligible requests. Check the duplicate window or selection.",
          409,
        );
      return result;
    } catch (e) {
      result.error =
        e instanceof Problem
          ? e.message
          : "Import failed. Existing records were preserved.";
      throw e;
    } finally {
      await jobs.updateOne(
        { _id: insertedId },
        { $set: { ...result, finished: new Date() } },
      );
    }
  });
}
export async function withCatalogLock<T>(
  work: (owner: string, lease: () => Date) => Promise<T>,
) {
  const owner = randomUUID();
  const lease = () => new Date(Date.now() + 120000);
  try {
    await locks.updateOne(
      { _id: "catalog", until: { $lte: new Date() } },
      { $set: { owner, until: lease() } },
      { upsert: true },
    );
  } catch {
    throw new Problem("A catalog job is already running.", 409);
  }
  try {
    return await work(owner, lease);
  } finally {
    await locks.deleteOne({ _id: "catalog", owner });
  }
}
