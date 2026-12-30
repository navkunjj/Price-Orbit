import { readFeed, template } from "@/utils/feed";
import { useState } from "react";
import axios from "axios";
import { categories } from "@/data/catalog";
import { api } from "@/services/catalog";
import { useShop } from "@/context/Shop";
import type { Page, Product } from "@/types";
type Group = { _id: string; count: number };
type Job = {
  started: string;
  finished: string;
  error?: string;
  stored: number;
  calls: number;
};
type Stats = {
  admitad?: {
    enabled: boolean;
    stores: {
      store: string;
      configured: boolean;
      last?: { state: string; at: string; stored: number; skipped: number };
    }[];
  };

  dailyImport?: {
    enabled: boolean;
    budget: number;
    target: number;
    last?: { started: string; status: string; calls?: number; stored?: number };
  };
  configuration: string;
  running: boolean;
  total: number;
  categories: Group[];
  markets: Group[];
  lastImport?: Job;
  lastRefresh?: Job;
  errors: Job[];
  usage: {
    daily: number;
    monthly: number;
    dayLimit: number;
    monthLimit: number;
    remaining: number;
    importRemaining: number;
    reserve: number;
  };
};
const when = (job?: Job) =>
  job?.finished
    ? new Date(job.finished).toLocaleString("en-IN")
    : "No runs yet";
export default function Admin() {
  const [token, auth] = useState(""),
    [data, set] = useState<Stats>(),
    [busy, toggle] = useState(false),
    [message, say] = useState(""),
    [category, choose] = useState(""),
    [budget, limit] = useState(2),
    [q, search] = useState(""),
    [found, results] = useState<Product[]>([]),
    [ids, select] = useState<number[]>([]);
  const { sync } = useShop();
  const headers = { Authorization: "Bearer " + token.trim() };
  async function status() {
    set((await api.get<Stats>("/admin/api-usage", { headers })).data);
  }
  async function action(mode?: "refresh" | "import") {
    if (
      mode &&
      budget > 3 &&
      !window.confirm(
        "Allow up to " + budget + " free searches for this " + mode + "?",
      )
    )
      return;
    toggle(true);
    say("");
    try {
      if (mode) {
        const { data: r } = await api.post<Job>(
          "/admin/products/" + mode,
          {
            budget,
            confirm: budget > 3,
            ...(mode === "import"
              ? { category: category || undefined }
              : { ids }),
          },
          { headers, timeout: 0 },
        );
        say(
          r.calls +
            " searches · " +
            r.stored +
            " offer updates. " +
            (!r.stored
              ? "No matching retailer offers with verified URLs."
              : ""),
        );
        await sync();
      }
      await status();
    } catch (err) {
      say(
        axios.isAxiosError(err)
          ? err.response?.data?.error ||
              "Admin request interrupted. Check usage before retrying."
          : "Unable to load admin data.",
      );
      if (mode) await status().catch(() => set(undefined));
    } finally {
      toggle(false);
    }
  }
  async function upload(file: File) {
    toggle(true);
    let stored = 0;
    const skipped: number[] = [];
    try {
      if (file.size > 1500000) throw Error("Choose a CSV smaller than 1.5 MB.");
      const rows = readFeed(await file.text());
      for (let start = 0; start < rows.length; start += 10) {
        say("Importing offers · " + start + " of " + rows.length);
        const r = await api.post<{ stored: number; rejected: number[] }>(
          "/admin/products/feed",
          rows.slice(start, start + 10),
          { headers, timeout: 90000 },
        );
        stored += r.data.stored;
        skipped.push(...r.data.rejected.map((n) => n + start + 2));
      }
      say(
        stored +
          " offers imported · 0 searches" +
          (skipped.length ? ". Check CSV lines " + skipped.join(", ") : ""),
      );
      await Promise.all([sync(), status()]);
    } catch (e) {
      say(
        stored +
          " offers imported. " +
          (axios.isAxiosError(e)
            ? e.response?.data?.error || "Check the feed and connection."
            : e instanceof Error
              ? e.message
              : "Invalid CSV."),
      );
    } finally {
      toggle(false);
    }
  }
  async function admitad(preview: boolean) {
    if (
      !preview &&
      !window.confirm("Update the catalog from approved Admitad feeds now?")
    )
      return;
    toggle(true);
    say("");
    try {
      const { data: r } = await api.post<{
        disabled?: boolean;
        reports?: {
          store: string;
          error?: string;
          eligible: number;
          stored: number;
          skipped: number;
          capped: boolean;
        }[];
      }>("/admin/admitad", { preview }, { headers, timeout: 290000 });
      say(
        r.disabled
          ? "Feed imports are disabled."
          : (r.reports ?? [])
              .map(
                (x) =>
                  x.store +
                  " — " +
                  (x.error ||
                    (preview ? x.eligible + " eligible" : x.stored + " saved") +
                      ", " +
                      x.skipped +
                      " skipped" +
                      (x.capped ? " (limit reached)" : "")),
              )
              .join(" · "),
      );
      if (!preview) await Promise.all([sync(), status()]);
    } catch {
      say(
        "Could not complete feed checks. Review server settings and the last run before retrying.",
      );
    } finally {
      toggle(false);
    }
  }
  const u = data?.usage;
  return (
    <section className="admin">
      <div className="row">
        <h1>PikMyGadget catalog admin</h1>
        {data && (
          <button
            className="outlineBtn"
            onClick={() => {
              set(undefined);
              auth("");
              say("");
            }}
          >
            Lock
          </button>
        )}
      </div>
      {!data ? (
        <form
          className="panel space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            action();
          }}
        >
          <label>
            Admin token
            <input
              type="password"
              autoComplete="off"
              required
              value={token}
              onChange={(e) => auth(e.target.value)}
            />
          </label>
          <button className="primary" disabled={busy}>
            Open dashboard
          </button>
        </form>
      ) : null}
      {message && (
        <p role="status" className="panel">
          {message}
        </p>
      )}
      {data && u && (
        <>
          {data.admitad && (
            <div className="panel space-y-3">
              <h3>Admitad product feeds</h3>
              <p>
                Daily sync {data.admitad.enabled ? "enabled" : "off"} · Up to
                1,500 eligible listings per store · No SerpApi searches
              </p>
              {data.admitad.stores.map((s) => (
                <p key={s.store}>
                  <strong>{s.store}</strong> —{" "}
                  {s.configured
                    ? "Feed configured"
                    : "Awaiting private feed URL"}
                  {s.last &&
                    " · " +
                      new Date(s.last.at).toLocaleString("en-IN") +
                      " · " +
                      s.last.state +
                      (s.last.state === "complete"
                        ? " · " +
                          s.last.stored +
                          " saved, " +
                          s.last.skipped +
                          " skipped"
                        : "")}
                </p>
              ))}
              <div className="row flex-wrap">
                <button
                  className="outlineBtn"
                  disabled={
                    busy || !data.admitad.stores.some((s) => s.configured)
                  }
                  onClick={() => admitad(true)}
                >
                  Preview feeds
                </button>
                <button
                  className="primary"
                  disabled={
                    busy ||
                    !data.admitad.enabled ||
                    !data.admitad.stores.some((s) => s.configured)
                  }
                  onClick={() => admitad(false)}
                >
                  Sync feeds now
                </button>
              </div>
              <details>
                <summary>Setup instructions</summary>
                <p>
                  After approval, export a full UTF-8 CSV with semicolon
                  separators, INR currency, product names, prices and retailer
                  links. Set the private feed URLs on the server. Preview before
                  enabling daily updates. Never paste feed URLs into a public
                  page.
                </p>
              </details>
            </div>
          )}
          {data.configuration && (
            <p role="alert" className="panel">
              {data.configuration}
            </p>
          )}
          <div className="panel space-y-2">
            <h3>Import retailer prices from CSV</h3>
            <p>
              Use a current, authorized feed. No SerpApi searches. Up to 200
              rows per file.
            </p>
            <a
              className="more"
              href={
                "data:text/csv;charset=utf-8," +
                encodeURIComponent(template + "\n")
              }
              download="pikmygadget-offers.csv"
            >
              Download CSV template ↓
            </a>
            <details>
              <summary>How to match offers</summary>
              <p>
                For an existing product, copy its catalogId, exact title and
                category from the search below. Check that the model, colour,
                size and pack match. For a new product, leave catalogId blank
                and supply a unique variantSku shared only by identical offers.
              </p>
              <p>
                Use INR prices and direct product URLs from Amazon India,
                Flipkart, Croma, Meesho, Shopsy, JioMart or Reliance Digital.
                Use in, out or unknown for stock. An HTTPS image is optional.
                Upload again to refresh prices.
              </p>
              <p>Categories · {categories.join(", ")}</p>
            </details>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const file = new FormData(e.currentTarget).get("feed");
                if (file instanceof File) upload(file);
              }}
              className="flex gap-2 flex-wrap"
            >
              <input
                aria-label="Retailer CSV"
                required
                type="file"
                accept=".csv,text/csv"
                name="feed"
                style={{ maxWidth: "100%" }}
              />
              <button className="primary" disabled={busy}>
                Import CSV
              </button>
            </form>
          </div>
          {data.dailyImport && (
            <div className="panel space-y-2">
              <h3>
                Daily catalog imports ·{" "}
                {data.dailyImport.enabled ? "On" : "Off"}
              </h3>
              <p>
                {data.categories.length} of {categories.length} categories
                populated · {data.total.toLocaleString("en-IN")} of{" "}
                {data.dailyImport.target.toLocaleString("en-IN")} products
              </p>
              {data.dailyImport.enabled && (
                <p>
                  From 9:00 am IST · Up to {data.dailyImport.budget} free
                  searches per day, paced to the remaining allowance.
                </p>
              )}
              {data.dailyImport.last && (
                <p>
                  Last daily run ·{" "}
                  {new Date(data.dailyImport.last.started).toLocaleString(
                    "en-IN",
                  )}{" "}
                  · {data.dailyImport.last.status} ·{" "}
                  {data.dailyImport.last.stored ?? 0} offer updates
                </p>
              )}
            </div>
          )}
          <div className="gridcards">
            {[
              ["Products", data.total],
              ["Today", u.daily + " / " + u.dayLimit],
              ["This month", u.monthly + " / " + u.monthLimit],
              ["Remaining today", u.remaining],
            ].map(([k, v]) => (
              <div className="panel" key={k}>
                <p>{k}</p>
                <h2>{v}</h2>
              </div>
            ))}
          </div>
          <div className="row flex-wrap">
            <p>
              {u.importRemaining} searches available for imports · {u.reserve}{" "}
              reserved monthly for refreshes
            </p>
            <button className="more" disabled={busy} onClick={() => action()}>
              Reload usage
            </button>
          </div>
          <label>
            Maximum free searches per run (1–30)
            <input
              type="number"
              min="1"
              max="30"
              value={budget}
              onChange={(e) => limit(Number(e.target.value))}
            />
          </label>
          <div className="grid md:grid-cols-2 gap-5">
            <div className="panel space-y-4">
              <h2>Import products</h2>
              <p>Last import · {when(data.lastImport)}</p>
              <select
                aria-label="Import category"
                value={category}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <p>
                Some Google results require a second search for store links.
                Choose at least two for those results.
              </p>
              <button
                disabled={
                  busy ||
                  data.running ||
                  !!data.configuration ||
                  budget > Math.min(u.importRemaining, 30) ||
                  !Number.isInteger(budget) ||
                  budget < 1
                }
                className="primary"
                onClick={() => action("import")}
              >
                Import products
              </button>
            </div>
            <div className="panel space-y-4">
              <h2>Refresh prices</h2>
              <p>Last refresh · {when(data.lastRefresh)}</p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    results(
                      (
                        await api.get<Page>("/products/search", {
                          params: { q },
                        })
                      ).data.items,
                    );
                  } catch {
                    say("Product search failed");
                  }
                }}
              >
                <label>
                  Find products to refresh
                  <input
                    type="search"
                    value={q}
                    onChange={(e) => search(e.target.value)}
                  />
                </label>
                <button className="more">Search catalog</button>
              </form>
              {found.map((p) => (
                <label className="flex gap-2" key={p.id}>
                  <input
                    style={{ width: "auto" }}
                    type="checkbox"
                    checked={ids.includes(p.id)}
                    onChange={(e) =>
                      select(
                        e.target.checked
                          ? [...ids, p.id]
                          : ids.filter((i) => i !== p.id),
                      )
                    }
                  />
                  {p.id} · {p.category} · {p.name}
                </label>
              ))}
              <button
                disabled={
                  busy ||
                  data.running ||
                  !!data.configuration ||
                  budget > Math.min(u.remaining, 30) ||
                  !Number.isInteger(budget) ||
                  budget < 1
                }
                className="primary"
                onClick={() => action("refresh")}
              >
                {ids.length
                  ? "Refresh selected (" + ids.length + ")"
                  : "Refresh stale prices"}
              </button>
              {ids.length > 0 && (
                <button onClick={() => select([])}>Clear selection</button>
              )}
            </div>
          </div>
          {busy && <p role="status">Processing…</p>}
          {(
            [
              ["Products by category", data.categories],
              ["Products by marketplace", data.markets],
            ] as const
          ).map(([name, group]) => (
            <div key={name} className="panel space-y-2">
              <h3>{name}</h3>
              {group.length ? (
                group.map((g) => (
                  <div className="row" key={g._id}>
                    {g._id}
                    <b>{g.count}</b>
                  </div>
                ))
              ) : (
                <p>No products yet.</p>
              )}
            </div>
          ))}
          <h2>Import and refresh errors</h2>
          {data.errors.length ? (
            data.errors.map((j) => (
              <p key={j.started}>
                {when(j)} · {j.error}
              </p>
            ))
          ) : (
            <p>No errors recorded.</p>
          )}
        </>
      )}
    </section>
  );
}
