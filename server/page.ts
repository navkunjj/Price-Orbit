import { metadata, origin, sections } from "../src/data/seo.js";
import { categories } from "../src/data/catalog.js";
const escape = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function renderPage(
  template: string,
  path: string,
  product?: { name: string; category: string },
) {
  const { title, url, description } = metadata(path, product?.name);
  const links =
    path === "/creators"
      ? Object.keys(sections)
          .filter((k) => k.startsWith("/creators/"))
          .map((k) => [k, sections[k][0]])
      : path === "/categories"
        ? categories.map((c) => [
            "/explore?category=" + encodeURIComponent(c),
            c,
          ])
        : [
            ["/", "PikMyGadget"],
            ["/explore", "Explore gadgets"],
            ["/categories", "Categories"],
            ["/deals", "Deals"],
          ];
  const main =
    '<main class="wrap initial-page"><h1>' +
    escape(product?.name ?? sections[path]?.[0] ?? "Page unavailable") +
    "</h1><p>" +
    escape(description) +
    "</p><div>" +
    links
      .map(
        ([href, name]) =>
          '<a href="' + escape(href) + '">' + escape(name) + "</a>",
      )
      .join(" · ") +
    "</div></main>";
  return template
    .replace(/<script[^>]*id="site-identity"[^>]*>[\s\S]*?<\/script>/, "")
    .replace(
      /<title>.*?<\/title>/,
      () => "<title>" + escape(title) + "</title>",
    )
    .replace(
      /(<(?:meta|link)\s+(?:property|name|rel)="([^"]+)"\s+(?:content|href)=")[^"]*"/g,
      (tag, prefix, key) => {
        const value =
          key === "canonical" || key === "og:url"
            ? url
            : key.endsWith(":title")
              ? title
              : key.endsWith("description")
                ? description
                : null;
        return value ? prefix + escape(value) + '"' : tag;
      },
    )
    .replace(/<main class="wrap initial-page">[\s\S]*?<\/main>/, () => main);
}
export function sitemap(ids: number[]) {
  const paths = [
    "/",
    ...Object.keys(sections),
    ...ids.map((id) => "/product/" + id),
  ];
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    paths
      .map((path) => "<url><loc>" + escape(origin + path) + "</loc></url>")
      .join("\n") +
    "\n</urlset>"
  );
}
