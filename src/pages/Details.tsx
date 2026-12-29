import { ProductLoader } from "@/components/products/ProductLoader";
import { Reviews } from "@/components/products/Reviews";
import { api } from "@/services/catalog";
import type { Product } from "@/types";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { motion, useScroll, useReducedMotion } from "framer-motion";
import {
  AreaChart,
  Area,
  Tooltip,
  XAxis,
  YAxis,
  ResponsiveContainer,
} from "recharts";
import { useShop } from "@/context/Shop";
import {
  Actions,
  Grid,
  Photo,
  Price,
  BestSeller,
} from "@/components/products/Cards";
import { Kits } from "@/components/creators/Kits";
import { categories, collections } from "@/data/catalog";
import { purchase } from "@/services/catalog";
import { money } from "@/utils/format";
import { Missing } from "./Browse";
function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  return (
    <motion.div className="progress" style={{ scaleX: scrollYProgress }} />
  );
}
export default function Details() {
  const { id } = useParams(),
    { items, view, recent, alerts, edit, merge } = useShop(),
    p = items.find((p) => String(p.id) === id),
    [zoom, set] = useState(0),
    reduce = useReducedMotion();
  const [loaded, finish] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    api
      .get<Product>("/products/" + id, { signal: c.signal })
      .then((r) => merge([r.data]))
      .catch(() => {})
      .finally(() => {
        if (!c.signal.aborted) finish(true);
      });
    return () => c.abort();
  }, [id]);
  useEffect(() => {
    if (p && location.hash === "#offers")
      document.getElementById("offers")?.scrollIntoView();
  }, [p?.id]);
  useEffect(() => {
    if (p) view([p.id, ...recent.filter((i) => i !== p.id)].slice(0, 12));
  }, [p?.id]);
  if (!p) return loaded ? <Missing /> : <ProductLoader compact />;
  const sorted = [...p.offers].sort(
    (a, b) =>
      Number(a.available === false) - Number(b.available === false) ||
      a.price - b.price,
  );
  const prices = p.history.map((h) => h.price),
    kits = collections.flatMap((c, i) =>
      c.groups.includes(categories.indexOf(p.category)) ? [i] : [],
    );
  return (
    <section>
      <ScrollProgress />
      <Link className="more" to="/explore">
        ← Explore
      </Link>
      <div className="detail">
        <div>
          <div className={"gallery zoom" + (zoom === 1 ? 2 : 0)}>
            <Photo
              key={zoom}
              p={zoom > 0 ? { ...p, images: p.images.slice(zoom - 1) } : p}
            />
          </div>
          {p.images.length > 0 && (
            <div className="tabs">
              {[
                "Overview",
                "Zoom",
                ...p.images.slice(1).map((_, i) => "Photo " + (i + 2)),
              ].map((label, i) => (
                <button
                  key={label}
                  aria-pressed={i === zoom}
                  onClick={() => set(i)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="space-y-4">
          <p>
            {p.category} {p.rating != null && " · ★ " + p.rating}{" "}
            {p.reviews != null && " · " + p.reviews + " reviews"}
          </p>
          <h1>{p.name}</h1>
          <p>{p.description}</p>
          <Price p={p} />
          <BestSeller p={p} />
          <p className="green">
            {p.offers[0].available === true
              ? "Lowest confirmed in-stock price"
              : p.offers[0].available === false
                ? "Out of stock"
                : "Availability unconfirmed"}{" "}
            · {new Date(p.offers[0].updated).toLocaleString("en-IN")}{" "}
          </p>
          <div className="flex gap-2">
            {p.offers.some((o) => o.url) && (
              <button className="primary" onClick={() => edit(p)}>
                {alerts.some((a) => a.id === p.id)
                  ? "Edit price alert"
                  : "Set price alert"}
              </button>
            )}
            <Actions p={p} />
          </div>
          <Reviews p={p} full />
          {Object.keys(p.specs).length > 0 && <h3>Specifications</h3>}
          {Object.entries(p.specs).map(([k, v]) => (
            <div key={k} className="row">
              <p>{k}</p>
              {v}
            </div>
          ))}
        </div>
      </div>
      <h2 id="offers">
        {p.offers.length > 1 || p.offers.some((o) => o.url)
          ? "Compare prices"
          : "Google Shopping listing"}
      </h2>
      <p>
        {p.offers[0].url
          ? "Final prices may vary. Check the exact variant and price at the retailer. We may earn a commission from affiliate links."
          : "This price comes from Google Shopping. A direct retailer link and stock confirmation are unavailable."}
      </p>
      <p>
        Prices exclude any extra delivery fees or coupons. Confirm availability
        and the exact variant before ordering.
      </p>
      {sorted.map((o) => (
        <div className="row panel flex-wrap" key={o.store.name}>
          <div>
            <h3>{o.store.name}</h3>
            {o.available !== false &&
              o.price === sorted[0].price &&
              sorted.filter((x) => x.available !== false).length > 1 && (
                <strong className="green">Lowest listed price</strong>
              )}
            {o.feed && <small>Supplier feed</small>}
            <p>Updated {new Date(o.updated).toLocaleString("en-IN")}</p>
          </div>
          <b>
            {money(o.price)}{" "}
            {o.available &&
              o.price === sorted.find((x) => x.available === true)?.price && (
                <span className="green"> · Lowest in stock</span>
              )}
          </b>
          {!o.url && o.available === false ? (
            <span>Out of stock</span>
          ) : !o.url ? (
            o.shoppingUrl && (
              <a
                className="more"
                href={o.shoppingUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                View on Google Shopping ↗
              </a>
            )
          ) : o.available !== false ? (
            <a
              className="primary"
              href={purchase(o) ?? undefined}
              target="_blank"
              rel="noopener noreferrer"
            >
              {o.available ? "In stock · Shop ↗" : "Check stock ↗"}
            </a>
          ) : (
            <span>Out of stock</span>
          )}
        </div>
      ))}
      <h2>Price history</h2>
      <p>
        {prices.length
          ? prices.length +
            " observations · Lowest " +
            money(Math.min(...prices)) +
            " · Highest " +
            money(Math.max(...prices))
          : "No price history yet."}
      </p>
      {prices.length > 1 && (
        <div style={{ height: 265 }}>
          <ResponsiveContainer initialDimension={{ width: 320, height: 265 }}>
            <AreaChart data={p.history}>
              <XAxis
                tickFormatter={(value) =>
                  p.source ? new Date(value).toLocaleDateString("en-IN") : value
                }
                dataKey="date"
                minTickGap={22}
              />
              <YAxis
                width={84}
                tickFormatter={money}
                domain={["auto", "auto"]}
              />
              <Tooltip
                formatter={(v) => money(Number(v))}
                contentStyle={{ color: "#222" }}
              />
              <Area
                isAnimationActive={!reduce}
                dataKey="price"
                stroke="#ff5824"
                strokeWidth={3}
                fill="#ff813d"
                fillOpacity={0.14}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
      {kits.length > 0 && (
        <>
          <h2>Creator recommendations</h2>
          <Kits ids={kits.length ? kits : [1, 2]} />
        </>
      )}
      <h2>Related products</h2>
      <Grid
        items={items
          .filter((i) => i !== p)
          .sort(
            (a, b) =>
              Number(b.category === p.category) -
              Number(a.category === p.category),
          )
          .slice(0, 4)}
      />
    </section>
  );
}
