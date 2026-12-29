import { collections, kitItems } from "@/data/catalog";
import { useShop } from "@/context/Shop";
import { Photo } from "../products/Cards";
import { Spotlight } from "../common/Motion";
import { Link } from "react-router-dom";
import { money } from "@/utils/format";
export function Kits({ ids = [0, 1, 2, 3, 4, 5] }: { ids?: number[] }) {
  const { items: catalog } = useShop();
  return (
    <div className="kits">
      {ids.map((id) => {
        const c = collections[id],
          items = kitItems(catalog, c.groups);
        return (
          <Spotlight key={id}>
            <Link className="panel block space-y-3" to={"/creators/" + id}>
              <div className="flex bg-white rounded-xl p-3">
                {items.map((p) => (
                  <Photo key={p.id} p={p} />
                ))}
              </div>
              <h3>{c.title}</h3>
              <p>{c.description}</p>
              <b>
                {items.length
                  ? money(items.reduce((a, p) => a + p.price, 0)) +
                    " · " +
                    items.length +
                    "/" +
                    c.groups.length +
                    " available"
                  : "Awaiting listings"}{" "}
                →
              </b>
            </Link>
          </Spotlight>
        );
      })}
    </div>
  );
}
