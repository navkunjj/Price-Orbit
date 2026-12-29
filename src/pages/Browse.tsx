import { Link, useParams, useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { api } from "@/services/catalog";
import type { Page } from "@/types";
import { kitItems, categories, collections, stores } from "@/data/catalog";
import { useShop } from "@/context/Shop";
import { Grid } from "@/components/products/Cards";
import { Kits } from "@/components/creators/Kits";

import {
  AnimatedBackground,
  MorphingPopover,
} from "@/components/common/Motion";
import { money } from "@/utils/format";
import { reached } from "@/services/catalog";
export function Browse({ deals = false }: { deals?: boolean }) {
  const { brands, merge, configuration } = useShop(),
    [params, set] = useSearchParams(),
    [open, toggle] = useState(false);
  const get = (k: string) => params.get(k) || "",
    change = (k: string, v: string) => {
      if (k !== "page") params.delete("page");
      if (v) params.set(k, v);
      else params.delete(k);
      set(params, { replace: true });
    };
  const sort = get("sort") || (deals ? "Discount" : "Featured");
  const [data, setData] = useState<Page>(),
    [error, warn] = useState("");
  const key = params.toString();
  useEffect(() => {
    const c = new AbortController();
    warn("");
    setData(undefined);
    const t = setTimeout(
      () =>
        api
          .get<Page>(deals ? "/products/deals" : "/products/search", {
            params: {
              ...Object.fromEntries(new URLSearchParams(key)),
              limit: 16,
              sort,
            },
            signal: c.signal,
          })
          .then((r) => {
            setData(r.data);
            merge(r.data.items);
          })
          .catch((err) => {
            if (!c.signal.aborted)
              warn(err.response?.data?.error || "Unable to load products.");
          }),
      220,
    );
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [key, deals, sort]);
  return (
    <section>
      <h1>{deals ? "Deals · 25% off or more" : "Explore products"}</h1>
      <div className="filters">
        <input
          type="search"
          aria-label="Search catalog"
          placeholder="Search the catalog"
          maxLength={120}
          value={get("q")}
          onChange={(e) => change("q", e.target.value)}
        />
        <div className="relative">
          <button
            className="outlineBtn"
            aria-expanded={open}
            onClick={() => toggle(!open)}
          >
            Filters {open ? "−" : "+"}
          </button>
          {open && (
            <MorphingPopover>
              {Object.entries({
                brand: brands,
                retailer: stores.map((s) => s.name),
                rating: ["4", "4.5", "4.8"],
              }).map(([k, options]) => (
                <label key={k}>
                  {k}
                  {k === "rating" ? " or higher" : ""}
                  <select
                    value={get(k)}
                    onChange={(e) => change(k, e.target.value)}
                  >
                    <option value="">All</option>
                    {options.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
              ))}
              {["min", "max"].map((k) => (
                <label key={k}>
                  {k} price ₹
                  <input
                    min="0"
                    type="number"
                    value={get(k)}
                    onChange={(e) => change(k, e.target.value)}
                  />
                </label>
              ))}
              <button className="primary" onClick={() => toggle(false)}>
                Show {data?.total ?? 0} results
              </button>
            </MorphingPopover>
          )}
        </div>
        <select
          aria-label="Sort by"
          onChange={(e) => change("sort", e.target.value)}
          value={sort}
        >
          {[
            "Featured",
            "Popularity",
            "Lowest price",
            "Highest price",
            "Discount",
          ].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <button className="more" onClick={() => set({})}>
          Clear all
        </button>
        <label className="flex gap-2 items-center">
          <input
            style={{ width: "auto" }}
            type="checkbox"
            checked={get("verified") === "1"}
            onChange={(e) => change("verified", e.target.checked ? "1" : "")}
          />
          Direct retailer links only
        </label>
      </div>
      <div className="tabs">
        {["", ...categories].map((c) => (
          <button key={c} onClick={() => change("category", c)}>
            {get("category") === c && <AnimatedBackground id="filter" />}
            {c || "All"}
          </button>
        ))}
      </div>
      {error ? (
        <div role="alert">
          {error} <button onClick={() => set({})}>Reset filters</button>
        </div>
      ) : !data ? (
        <div role="status" className="skeleton">
          Loading products…
        </div>
      ) : (
        <>
          <p>{data.total} products</p>
          {!data.total ? (
            <div className="panel">
              {configuration ||
                "No matching products. Try another search or remove filters."}
            </div>
          ) : (
            <Grid items={data.items} />
          )}
          {data.pages > 1 && (
            <div className="row">
              <button
                className="outlineBtn"
                disabled={data.page === 1}
                onClick={() => change("page", String(data.page - 1))}
              >
                Previous
              </button>
              Page {data.page} of {data.pages}
              <button
                className="outlineBtn"
                disabled={data.page >= data.pages}
                onClick={() => {
                  change("page", String(data.page + 1));
                  window.scrollTo(0, 0);
                }}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
export function Missing() {
  return (
    <section>
      <h2>Page unavailable</h2>
      <Link className="more" to="/">
        Return home
      </Link>
    </section>
  );
}
export function Creators() {
  const { id } = useParams(),
    { items: catalog } = useShop();
  if (id === undefined)
    return (
      <section>
        <h1>Creator picks</h1>
        <p>Explore setups built from current catalog listings.</p>
        <Kits />
      </section>
    );
  const c = collections[Number(id)];
  if (!c) return <Missing />;
  const items = kitItems(catalog, c.groups);
  return (
    <section>
      <Link to="/creators" className="more">
        ← Creator picks
      </Link>
      <h1>{c.title}</h1>
      <h3>
        {items.length} of {c.groups.length} categories available
      </h3>
      <p>{c.description}</p>
      {items.length > 0 && (
        <h2>Listed subtotal {money(items.reduce((a, p) => a + p.price, 0))}</h2>
      )}
      <Grid items={items} />
    </section>
  );
}
export function Saved({ profile = false }: { profile?: boolean }) {
  const { alerts, setAlerts, pick, saved, recent, edit, view } = useShop();
  return (
    <section>
      <h1>{profile ? "Your local profile" : "Wishlist"}</h1>
      {profile ? (
        <div className="row">
          <Link className="more" to="/wishlist">
            {saved.length} saved items →
          </Link>
          <button onClick={() => view([])}>Clear viewing history</button>
        </div>
      ) : (
        <Grid items={pick(saved)} />
      )}
      <h2>Price alerts ({alerts.length})</h2>
      <p>
        Targets are saved for this browser. Connected listings trigger in-app
        notifications.
      </p>
      {alerts.map((a) => {
        const p = pick([a.id])[0];
        return (
          p && (
            <div key={a.id} className="row panel flex-wrap">
              <Link to={"/product/" + p.id}>
                {p.name} · {money(a.target)}{" "}
                {reached(a, p) && " · Target reached"}
              </Link>
              <button onClick={() => edit(p)}>Edit</button>
              <button
                onClick={() =>
                  setAlerts(
                    alerts.map((b) =>
                      a === b ? { ...b, enabled: !a.enabled } : b,
                    ),
                  )
                }
              >
                {a.enabled ? "Pause" : "Resume"}
              </button>
              <button onClick={() => setAlerts(alerts.filter((b) => a !== b))}>
                Delete
              </button>
            </div>
          )
        );
      })}
      {profile && (
        <>
          <h2>Recently viewed</h2>
          <Grid items={pick(recent)} />
        </>
      )}
    </section>
  );
}
