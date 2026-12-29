import { Link, useLocation } from "react-router-dom";
import { useShop } from "@/context/Shop";
import { Photo } from "../products/Cards";
import { money } from "@/utils/format";

import type { Product } from "@/types";
export function Tray() {
  const { compared, compare } = useShop(),
    { pathname } = useLocation();
  return compared.length > 0 && pathname != "/compare" ? (
    <aside>
      <button onClick={() => compare([])}>Clear</button>
      <Link to="/compare" className="primary">
        Compare ({compared.length}/4) →
      </Link>
    </aside>
  ) : null;
}
export function Compare() {
  const { pick, compared, compare } = useShop(),
    items = pick(compared);
  const rows: [string, (p: Product) => string][] = [
    ["Price", (p) => money(p.price)],
    ["Rating", (p) => (p.rating ? p.rating + " ★" : "—")],
    ["Category", (p) => p.category],
    ["Features", (p) => p.description ?? "—"],
  ];
  for (const k of new Set(items.flatMap((p) => Object.keys(p.specs))))
    rows.push([k, (p) => p.specs[k] || "—"]);
  for (const name of new Set(
    items.flatMap((p) => p.offers.map((o) => o.store.name)),
  ))
    rows.push([
      name,
      (p) => {
        const o = p.offers.find((o) => o.store.name === name);
        return o
          ? money(o.price) +
              (o.available === true
                ? ""
                : o.available === false
                  ? " · Out of stock"
                  : " · Check stock")
          : "—";
      },
    ]);
  return (
    <section>
      <h1>Compare products</h1>
      <p>Shaded rows show differences. Choose up to four products.</p>
      <Link to="/explore" className="more">
        Explore products →
      </Link>
      {!!items.length && (
        <div className="overflow-auto">
          <table>
            <thead>
              <tr>
                <th>Product</th>
                {items.map((p) => (
                  <th key={p.id}>
                    <Photo p={p} />
                    <Link to={"/product/" + p.id}>{p.name}</Link>
                    <br />
                    <button
                      className="more"
                      onClick={() =>
                        compare(compared.filter((id) => id !== p.id))
                      }
                    >
                      Remove
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, f]) => (
                <tr
                  key={label}
                  className={new Set(items.map(f)).size > 1 ? "diff" : ""}
                >
                  <th>{label}</th>
                  {items.map((p) => (
                    <td key={p.id}>{f(p)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
