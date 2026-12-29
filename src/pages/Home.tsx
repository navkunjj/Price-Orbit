import { shelves } from "@/utils/price";
import { api } from "@/services/catalog";
import type { Product } from "@/types";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  Cable,
  LampDesk,
  TabletSmartphone,
  Sparkles,
  ArrowRight,
  Smartphone,
  Laptop,
  Camera,
  Mic,
  Headphones,
  Gamepad2,
  Monitor,
  Watch,
  Cpu,
  Aperture,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { categories, stores } from "@/data/catalog";
import { useShop } from "@/context/Shop";
import { Search } from "@/components/layout/Header";
import { Grid, Photo } from "@/components/products/Cards";
import { Kits } from "@/components/creators/Kits";
import {
  TextScramble,
  TextEffect,
  InfiniteSlider,
} from "@/components/common/Motion";
import { priceDrop } from "@/services/catalog";
export function Categories({ all = false }: { all?: boolean }) {
  const icons = [
    Smartphone,
    Laptop,
    Smartphone,
    Monitor,
    Headphones,
    Headphones,
    Watch,
    Gamepad2,
    Gamepad2,
    Monitor,
    Laptop,
    Aperture,
    Cpu,
    Cpu,
    Cpu,
    Cpu,
    Cpu,
    Camera,
    Mic,
    Aperture,
    Smartphone,
    Aperture,
    Laptop,
    Aperture,
    Watch,
    Watch,
    Headphones,
    TabletSmartphone,
    Cable,
    LampDesk,
  ];
  return (
    <div className={all ? "cats allcats" : "cats"}>
      {(all
        ? categories.map((_, i) => i)
        : [0, 1, 17, 18, 4, 8, 9, 6, 12, 22]
      ).map((i) => {
        const Icon = icons[i];
        return (
          <Link
            key={i}
            to={"/explore?category=" + encodeURIComponent(categories[i])}
          >
            <span>
              <Icon size={26} strokeWidth={1.7} />
            </span>
            {all
              ? categories[i]
              : (
                  {
                    8: "Gaming",
                    6: "Smartwatches",
                    12: "Graphics",
                    22: "Accessories",
                  } as Record<number, string>
                )[i] || categories[i]}
          </Link>
        );
      })}
    </div>
  );
}
function More({ to }: { to: string }) {
  return (
    <Link className="more" to={to}>
      View all <ArrowRight size={17} />
    </Link>
  );
}
function BudgetSections() {
  const [groups, setGroups] = useState<Product[][]>();
  const { merge } = useShop();
  useEffect(() => {
    const c = new AbortController();
    api
      .get<Product[][]>("/budget", { signal: c.signal })
      .then(({ data }) => {
        if (!c.signal.aborted && Array.isArray(data)) {
          setGroups(data);
          merge(data.flat());
        }
      })
      .catch(() => {});
    return () => c.abort();
  }, []);
  if (!groups) return null;
  return (
    <>
      {shelves.map((s, i) => (
        <section className="budgetShelf" key={s.title}>
          <div className="row">
            <h2>{s.title}</h2>
            <More
              to={
                "/explore?under=" +
                s.under +
                (s.essentials ? "&essentials=1" : "")
              }
            />
          </div>
          {i === 0 && (
            <div className="budgetLinks">
              {[
                "Digital watches",
                "Analog watches",
                "Wired earphones",
                "Mobile accessories",
                "USB cables",
                "LED desk lamps",
              ].map((category) => (
                <Link
                  key={category}
                  to={
                    "/explore?under=1999&category=" +
                    encodeURIComponent(category)
                  }
                >
                  {category}
                </Link>
              ))}
            </div>
          )}
          {groups[i]?.length ? (
            <Grid items={groups[i]} />
          ) : (
            <p>
              No matching listings right now. Check back after the next catalog
              update.
            </p>
          )}
        </section>
      ))}
    </>
  );
}
export default function Home() {
  const { items, brands, configuration, pick, recent } = useShop(),
    [start, set] = useState(0);
  return (
    <>
      <div className="hero">
        <div className="art">
          <img src="/hero.jpg" alt="" />
          {[
            [0, 27, 52],
            [4, 75, 39],
            [17, 49, 76],
          ].map(([i, x, y]) => (
            <Link
              key={i}
              aria-label={"Shop " + categories[i]}
              className="pin"
              style={{ left: x + "%", top: y + "%" }}
              to={"/explore?category=" + categories[i]}
            />
          ))}{" "}
        </div>
        <div className="copy">
          <div className="eyebrow">
            <Sparkles size={16} fill="currentColor" /> PikMyGadget
          </div>
          <h1 aria-label="Discover Tech. Shop Smart.">
            <TextEffect>Discover Tech.</TextEffect>
            <br />
            <em>
              <TextScramble>Shop Smart.</TextScramble>
              <svg
                width="44"
                height="48"
                viewBox="0 0 44 48"
                fill="none"
                stroke="currentColor"
                strokeWidth="4"
                strokeLinecap="round"
              >
                <path d="M5 21 12 3M16 28 35 13M20 39 40 37" />
              </svg>
            </em>
          </h1>
          <p>
            Compare prices across Indian stores, explore gear guides and get
            alerts when prices drop.
          </p>
          <Search hero />
          <div className="popular">
            Popular:{" "}
            {[0, 1, 4].map((i) => (
              <Link key={i} to={"/explore?category=" + categories[i]}>
                {categories[i]}
              </Link>
            ))}{" "}
          </div>
        </div>
      </div>
      <section>
        <div className="row">
          <h2>Shop by category</h2>
          <More to="/categories" />
        </div>
        <Categories />
        {!items.length && (
          <div role="status" className="panel">
            <h3>Catalog awaiting its first import</h3>
            <p>
              {configuration ||
                "Choose a category in the admin panel to import products."}
            </p>
            <Link className="more" to="/admin">
              Catalog admin →
            </Link>
          </div>
        )}
      </section>
      {items.length > 0 && (
        <>
          <section>
            <div className="row">
              <h2>
                <TrendingUp /> Trending now
              </h2>
              <div className="flex gap-2 items-center">
                <More to="/explore" />
                {items.length > 4 &&
                  [-1, 1].map((n) => (
                    <button
                      className="circle"
                      aria-label={n === 1 ? "Next" : "Previous"}
                      key={n}
                      onClick={() =>
                        set((start + items.length * 4 + n * 4) % items.length)
                      }
                    >
                      {n === 1 ? <ChevronRight /> : <ChevronLeft />}
                    </button>
                  ))}
              </div>
            </div>
            <Grid
              items={[...items.slice(start), ...items.slice(0, start)].slice(
                0,
                4,
              )}
            />{" "}
          </section>
          <BudgetSections />
          <section>
            <div className="row">
              <h2>Gear Guides</h2>
              <More to="/creators" />
            </div>
            <Kits ids={[0, 1, 2]} />
          </section>
          <section>
            <div className="row">
              <h2>Best deals</h2>
              <More to="/deals" />
            </div>
            <Grid
              items={items
                .filter(
                  (p) =>
                    p.offers[0].available !== false && (p.discount ?? 0) >= 25,
                )
                .sort((a, b) => (b.discount ?? 0) - (a.discount ?? 0))
                .slice(0, 4)}
            />
          </section>
          {brands.length > 0 && (
            <section>
              <h2>Popular brands</h2>
              <InfiniteSlider>
                {brands.map((b) => (
                  <Link key={b} to={"/explore?brand=" + b}>
                    {b}
                  </Link>
                ))}
              </InfiniteSlider>
            </section>
          )}
          {items.some((p) => priceDrop(p) > 0) && (
            <section>
              <h2>Biggest price drops</h2>
              <Grid
                items={items
                  .filter((p) => priceDrop(p) > 0)
                  .sort((a, b) => priceDrop(b) - priceDrop(a))
                  .slice(0, 4)}
              />
            </section>
          )}
          {recent.length > 0 && (
            <section>
              <h2>Recently viewed</h2>
              <Grid items={pick(recent.slice(0, 4))} />
            </section>
          )}
          <section>
            <h2>Featured gear</h2>
            <InfiniteSlider>
              {items.slice(0, 12).map((p) => (
                <Link key={p.id} className="featured" to={"/product/" + p.id}>
                  <Photo p={p} />
                  {p.name}
                </Link>
              ))}
            </InfiniteSlider>
          </section>
        </>
      )}
      <section>
        <h2>Compare across retailers</h2>
        <InfiniteSlider>
          {[...stores, ...stores].map((s, i) => (
            <Link
              key={i}
              className={"retailer store" + (i % 4)}
              to={"/explore?retailer=" + encodeURIComponent(s.name)}
            >
              {s.name}
            </Link>
          ))}
        </InfiniteSlider>
      </section>
    </>
  );
}
