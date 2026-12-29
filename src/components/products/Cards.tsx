import {
  Heart,
  GitCompareArrows,
  Star,
  ArrowUpRight,
  Bell,
} from "lucide-react";
import { useState } from "react";
import { Reviews } from "./Reviews";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { useShop } from "@/context/Shop";
import type { Product } from "@/types";
import {
  AnimatedGroup,
  AnimatedNumber,
  MorphingDialog,
  Spotlight,
} from "@/components/common/Motion";
import { money } from "@/utils/format";
export type Props = { p: Product };
export function Photo({ p }: Props) {
  const [attempt, change] = useState(0);
  const image = p.images[attempt];
  const [loaded, setLoaded] = useState<string>();
  if (image)
    return (
      <img
        className={"photo real" + (loaded === image ? " isReady" : "")}
        onLoad={() => setLoaded(image)}
        decoding="async"
        alt={p.name}
        src={image}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => change(attempt + 1)}
      />
    );
  return <div className="photo blank">Photo unavailable</div>;
}
export function Actions({ p }: Props) {
  const { saved, save, compared, compare } = useShop();
  return (
    <>
      {[
        { list: saved, set: save, Icon: Heart, label: "Wishlist" },
        {
          list: compared,
          set: compare,
          Icon: GitCompareArrows,
          label: "Compare",
        },
      ].map(({ list, set, Icon, label }) => {
        const on = list.includes(p.id),
          full = label === "Compare" && !on && list.length >= 4;
        return (
          <motion.button
            key={label}
            className="circle"
            disabled={full}
            title={full ? "Remove an item to compare another" : label}
            aria-label={label + " " + p.name}
            aria-pressed={on}
            whileTap={{ scale: 0.8 }}
            onClick={() =>
              set(on ? list.filter((id) => id !== p.id) : [...list, p.id])
            }
          >
            <Icon
              size={18}
              fill={on && label === "Wishlist" ? "currentColor" : "none"}
            />
          </motion.button>
        );
      })}
    </>
  );
}
export function BestSeller({ p }: Props) {
  const usable = p.offers
    .filter((o) => o.available !== false)
    .sort((a, b) => a.price - b.price);
  const first = usable[0];
  if (!first) return null;
  const winners = usable.filter((o) => o.price === first.price);
  const multiple = usable.length > 1;
  const gap = multiple ? usable[1].price - first.price : 0;
  return (
    <div className="bestSeller">
      <strong>
        {multiple
          ? winners.length > 1
            ? "Joint lowest"
            : "Lowest listed"
          : "Listed"}{" "}
        on {winners.map((o) => o.store.name).join(" · ")}
        {first.price !== p.price ? " · " + money(first.price) : ""}
      </strong>
      {gap > 0 && (
        <small>
          {money(gap)} below {usable[1].store.name}
          {first.available === null ? " · Check stock" : ""}
        </small>
      )}
    </div>
  );
}
export function Price({ p }: Props) {
  return (
    <div className="flex gap-2 flex-wrap items-center">
      <strong className="text-xl">
        <AnimatedNumber value={p.price} format={money} />
      </strong>
      {p.mrp !== null && p.mrp > p.price && <s>{money(p.mrp)}</s>}
      {p.discount !== null && p.discount > 0 && (
        <small className="green">
          <AnimatedNumber value={p.discount} />% off
        </small>
      )}
    </div>
  );
}
export function Card({ p }: Props) {
  const { show } = useShop();
  return (
    <Spotlight>
      <article>
        <div className="picture">
          <button
            aria-label={"Quick view " + p.name}
            className="w-full"
            onClick={() => show(p)}
          >
            <Photo p={p} />
          </button>
          <div className="actions">
            <Actions p={p} />
          </div>
          {p.discount !== null && p.discount > 0 && (
            <small className="badge">{p.discount}% OFF</small>
          )}
        </div>
        <div className="info">
          <div className="row">
            <small>{p.brand}</small>
            {p.rating != null && (
              <span className="flex gap-1 items-center">
                <Star size={14} fill="#ffa800" stroke="none" />
                {p.rating}{" "}
                {p.reviews != null &&
                  "(" + p.reviews.toLocaleString("en-IN") + ")"}
              </span>
            )}
          </div>
          <h3>
            <Link to={"/product/" + p.id}>{p.name}</Link>
          </h3>
          <Price p={p} />
          <BestSeller p={p} />
          {!p.offers[0].url ? (
            <small>Google Shopping · Confirm price with seller</small>
          ) : (
            p.offers[0].available !== true && (
              <small>
                {p.offers[0].available === false
                  ? "Out of stock"
                  : "Check stock at retailer"}
              </small>
            )
          )}
          <Reviews p={p} />

          <Link className="more" to={"/product/" + p.id}>
            View Product <ArrowUpRight size={16} />
          </Link>
          {p.offers.length > 1 && (
            <Link to={"/product/" + p.id + "#offers"} className="more">
              Compare Prices
            </Link>
          )}
        </div>
      </article>
    </Spotlight>
  );
}
export function Grid({ items }: { items: Product[] }) {
  return items.length ? (
    <AnimatedGroup>
      {items.map((p) => (
        <Card key={p.id} p={p} />
      ))}
    </AnimatedGroup>
  ) : (
    <div className="panel">
      No products here yet.{" "}
      <Link className="more" to="/explore">
        Explore all products
      </Link>
    </div>
  );
}
export function Dialogs() {
  const { quick: p, show, target, edit, alerts, setAlerts } = useShop();
  const close = () => {
    show(undefined);
    edit(undefined);
  };
  if (target)
    return (
      <MorphingDialog title="Set price alert" close={close}>
        <p>
          {target.name} · {money(target.price)}
        </p>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setAlerts([
              ...alerts.filter((a) => a.id !== target.id),
              {
                id: target.id,
                target: Number(new FormData(e.currentTarget).get("price")),
                enabled: true,
              },
            ]);
            close();
          }}
        >
          <label>
            Target price (₹)
            <input
              autoFocus
              required
              name="price"
              type="number"
              min="1"
              max="9999999"
              defaultValue={
                alerts.find((a) => a.id === target.id)?.target ??
                Math.floor(target.price * 0.9)
              }
            />
          </label>
          <p>
            Saved for this browser. In-app alerts require a refreshed, confirmed
            in-stock price.{" "}
          </p>
          <button className="primary">Save alert</button>
        </form>
      </MorphingDialog>
    );
  if (p)
    return (
      <MorphingDialog title={p.name} close={close}>
        <Photo p={p} />
        <Price p={p} />
        <BestSeller p={p} />
        {!p.offers[0].url ? (
          <small>Google Shopping · {p.offers[0].store.name}</small>
        ) : (
          p.offers[0].available !== true && (
            <small>
              {p.offers[0].available === false
                ? "Out of stock"
                : "Check stock at retailer"}
            </small>
          )
        )}
        <Reviews p={p} />
        <p>{p.description} Check latest availability at the retailer. </p>
        <div className="flex gap-2 flex-wrap">
          <Actions p={p} />
          {p.offers.some((o) => o.url) && (
            <button aria-label="Set alert" onClick={() => edit(p)}>
              <Bell />
            </button>
          )}
          <Link
            onClick={close}
            to={"/product/" + p.id}
            className="primary ml-auto"
          >
            View details
          </Link>
        </div>
      </MorphingDialog>
    );
  return null;
}
