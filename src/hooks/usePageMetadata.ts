import { useEffect } from "react";
import type { Product } from "@/types";
import { metadata } from "@/data/seo";
export function usePageMetadata(pathname: string, items: Product[]) {
  const path = pathname.replace(/\/+$/, "") || "/";
  const [, section, id] = path.split("/");
  const product =
    section === "product" ? items.find((p) => String(p.id) === id) : undefined;
  const { title, description, url } = metadata(path, product?.name);
  useEffect(() => {
    document
      .querySelector<HTMLLinkElement>('link[rel="canonical"]')
      ?.setAttribute("href", url);
    document
      .querySelector('meta[property="og:url"]')
      ?.setAttribute("content", url);
    document.title = title;
    for (const tag of document.querySelectorAll<HTMLMetaElement>(
      'meta[property="og:title"],meta[name="twitter:title"]',
    ))
      tag.content = title;
    for (const tag of document.querySelectorAll<HTMLMetaElement>(
      'meta[name="description"],meta[property="og:description"],meta[name="twitter:description"]',
    ))
      tag.content = description;
  }, [title, description, url]);
}
