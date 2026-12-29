import { useEffect } from "react";
import type { Product } from "@/types";
import { collections } from "@/data/catalog";

const homeTitle = document.title;
const summary = document.querySelector<HTMLMetaElement>(
  'meta[name="description"]',
)!.content;
const sections: Record<string, string> = {
  "/explore": "Explore gadgets",
  "/categories": "Shop by category",
  "/creators": "Gear Guides",
  "/deals": "Gadget deals",
  "/compare": "Compare products",
  "/wishlist": "Wishlist",
  "/profile": "Your profile",
  "/admin": "Catalog admin",
};

export function usePageMetadata(pathname: string, items: Product[]) {
  const path = pathname.replace(/\/+$/, "") || "/";
  const [, section, id] = path.split("/");
  const product =
    section === "product" ? items.find((p) => String(p.id) === id) : undefined;
  const label =
    sections[path] ??
    (section === "product"
      ? (product?.name ?? "Product details")
      : section === "creators"
        ? (collections[Number(id)]?.title ?? "Gear Guides")
        : "Page unavailable");
  const title = path === "/" ? homeTitle : label + " | PikMyGadget";
  const description = product
    ? "Check prices and availability for " + product.name + " on PikMyGadget."
    : summary;
  useEffect(() => {
    document.title = title;
    for (const tag of document.querySelectorAll<HTMLMetaElement>(
      'meta[property="og:title"],meta[name="twitter:title"]',
    ))
      tag.content = title;
    for (const tag of document.querySelectorAll<HTMLMetaElement>(
      'meta[name="description"],meta[property="og:description"],meta[name="twitter:description"]',
    ))
      tag.content = description;
  }, [title, description]);
}
