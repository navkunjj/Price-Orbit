import { parseINR } from "../src/utils/price.js";
import { createHash } from "node:crypto";
import { stores, seller } from "../src/data/catalog.js";
import type { Product, RetailerOffer } from "../src/types/index.js";
import { supported } from "./queries.js";
export type Row = Record<string, unknown>;
export const object = (v: unknown): Row =>
  typeof v === "object" && v && !Array.isArray(v) ? (v as Row) : {};
export const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
export const rows = (v: unknown) => (Array.isArray(v) ? v.map(object) : []);
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
const number = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
const clean = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/(\d)\s+(gb|tb|mhz|ghz|hz|mah|mb)\b/g, "$1$2")
    .replace(/[,()[\]{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const brands =
  "Apple Samsung Xiaomi Redmi OnePlus Motorola Nokia OPPO vivo realme Google Dell HP Acer ASUS Lenovo MSI Intel AMD NVIDIA Sony JBL boAt Bose Sennheiser Noise Logitech Canon Nikon Fujifilm Seagate Crucial Kingston Corsair SanDisk Gigabyte Philips Razer Nintendo Microsoft TP-Link Netgear WD Nothing iQOO".split(
    " ",
  );
export function retailer(link: string) {
  if (!URL.canParse(link)) return;
  const u = new URL(link);
  if (u.protocol !== "https:" || u.username || u.password || u.port) return;
  const i = [
    "amazon.in",
    "flipkart.com",
    "croma.com",
    "meesho.com",
    "shopsy.in",
    "jiomart.com",
    "reliancedigital.in",
  ].findIndex((domain) =>
    [domain, "www." + domain, "m." + domain].includes(u.hostname),
  );
  if (i < 0) return;
  const sku = u.pathname.match(
    [
      /\/(?:dp|gp\/product|gp\/aw\/d)\/([a-z0-9]{10})(?:\/|$)/i,
      /\/p\/(itm[a-z0-9]+)(?:\/|$)/i,
      /\/p\/(\d+)(?:\/|$)/i,
      /\/p\/([a-z0-9]+)\/?$/i,
      /\/p\/(itm[a-z0-9]+)\/?$/i,
      /^\/p\/[^/]+\/[^/]+\/(\d+)\/?$/i,
      /\/p\/(\d+)\/?$/i,
    ][i],
  )?.[1];
  if (!sku) return;
  const pid = u.searchParams.get("pid");
  u.search = "";
  u.hash = "";
  if ((i === 1 || i === 4) && pid && /^[\w-]+$/.test(pid))
    u.searchParams.set("pid", pid);
  return {
    store: stores[i],
    url: u.href,
    ref: i + ":" + sku + ":" + (i === 1 || i === 4 ? (pid ?? "") : ""),
  };
}
export type Candidate = Omit<
  Product,
  "id" | "history" | "createdAt" | "updatedAt"
> & { key: string };
function safeImage(v: unknown) {
  const s = str(v);
  return (
    s.startsWith("https://") && URL.canParse(s) && !/[?&]api_key=/i.test(s)
  );
}
export function normalize(
  row: Row,
  category: string,
  now = new Date().toISOString(),
  discovery = false,
  under?: number,
): Candidate | null {
  const name = str(row.title);
  if (!name || name.length > 400 || !supported(name, category)) return null;
  const direct = [row.link, row.direct_link, row.product_link]
    .map((v) => retailer(str(v)))
    .find(Boolean);
  const source = str(row.source);
  const google = str(row.product_link);
  const id = str(row.product_id);
  const canonicalStore = { name: seller(source) };
  const dest =
    direct ??
    (discovery &&
    source &&
    source.length <= 100 &&
    id &&
    safeImage(row.thumbnail) &&
    /^https:\/\/(?:www\.)?google\.(?:com|co\.in)\/(?:search\?|shopping\/product\/)/i.test(
      google,
    ) &&
    !/[?&]api_key=/i.test(google)
      ? { store: canonicalStore, url: null, ref: id }
      : null);
  if (!dest) return null;
  const price = parseINR(row.extracted_price ?? row.price);
  const inr = (value: unknown) => /₹|\bINR\b|\bRs\.?\s/i.test(str(value));
  if (
    !price ||
    price <= 0 ||
    (under !== undefined && price >= under) ||
    (!inr(row.price) && row.currency !== "INR") ||
    (row.currency && row.currency !== "INR") ||
    /[$€£]|\/mo|\bemi\b/i.test(str(row.price))
  )
    return null;
  const old = parseINR(
    row.extracted_old_price ??
      row.extracted_original_price ??
      row.old_price ??
      row.original_price,
  );
  const mrp =
    old &&
    old > price &&
    (!(row.old_price || row.original_price) ||
      inr(row.old_price ?? row.original_price))
      ? old
      : null;
  const discount = mrp ? Math.round(100 - (price * 100) / mrp) : null;
  const details = [
    row.availability,
    ...(Array.isArray(row.details_and_offers) ? row.details_and_offers : []),
    ...(Array.isArray(row.extensions) ? row.extensions : []),
  ].map(str);
  const available =
    typeof row.in_stock === "boolean"
      ? row.in_stock
      : details.some((x) => /out of stock|sold out|unavailable/i.test(x))
        ? false
        : details.some((x) => /\bin stock\b/i.test(x))
          ? true
          : null;
  const offer: RetailerOffer = {
    url: dest.url,
    store: dest.store,
    price,
    mrp,
    discount,
    available: direct || available === false ? available : null,
    ...(!direct ? { shoppingUrl: google } : {}),
    affiliate: null,
    currency: "INR",
    updated: now,
  };
  const images = [
    ...new Set(
      [
        row.thumbnail,
        row.image,
        ...(Array.isArray(row.images) ? row.images : []),
      ]
        .filter(safeImage)
        .map(str),
    ),
  ];
  const rating = number(row.rating),
    reviews = number(row.reviews);
  const label = clean(name);
  const brand =
    str(row.brand) ||
    brands.find((b) => label.startsWith(b.toLowerCase() + " ")) ||
    null;
  const specs = Object.fromEntries(
    Object.entries(object(row.specifications))
      .filter(([k, v]) => /^[\w -]{1,50}$/.test(k) && str(v))
      .map(([k, v]) => [k, str(v)]),
  );
  if (str(row.model)) specs.Model = str(row.model);
  const externalId = str(row.product_id) || str(row.gtin) || dest.ref;
  // Bare Apple handset titles can swap colour and capacity between stores.
  // Anchor the whole title so bundles, different editions and accessories stay separate.
  const phone = label.match(
    /^apple iphone (\d{1,2}(?: pro max| pro| plus| mini|e)?) (?:(\d+(?:gb|tb)) ([a-z]+)|([a-z]+) (\d+(?:gb|tb)))$/,
  );
  const hpModel =
    category === "Laptops" &&
    /^hp\b/.test(label) &&
    !str(row.gtin) &&
    !/bundle|warranty|upgraded|customised/i.test(label)
      ? label.match(/\b\d{2}-[a-z]{2}\d{4}[a-z]{2}\b/)?.[0]
      : null;
  const capacities = label.match(/\b\d+(?:gb|tb)\b/g) ?? [];
  const chip = label.match(/\b(?:i[3579]|ryzen [3579])\b/)?.[0];
  const generation = label.match(/\b\d{1,2}th gen\b/)?.[0];
  const variant =
    category === "Smartphones" && phone && !str(row.gtin)
      ? [
          "apple iphone",
          phone[1],
          phone[2] ?? phone[5],
          phone[3] ?? phone[4],
        ].join(" ")
      : hpModel &&
          capacities.length === 2 &&
          chip &&
          generation &&
          /windows 11 home/.test(label)
        ? [
            "hp",
            hpModel,
            ...capacities,
            chip,
            generation,
            "windows 11 home",
          ].join(" ")
        : null;
  const identity = [
    variant ?? externalId,
    variant ?? label,
    brand?.toLowerCase(),
    Object.entries(specs).sort(),
    ...[
      "variant",
      "color",
      "storage",
      "ram",
      "generation",
      "capacity",
      "size",
      "model_number",
    ].map((k) => JSON.stringify(row[k] ?? null)),
  ];
  if (!direct)
    offer.matchId = digest(
      JSON.stringify([category, ...identity, str(row.gtin)]),
    );
  // Keep one discovery card per exact title. A seller change is not evidence of identical variants.
  const key = !direct
    ? digest("listing:" + label)
    : digest(JSON.stringify(identity));
  return {
    key,
    source: "serpapi",
    externalId,
    name,
    category,
    subcategory: str(row.subcategory) || null,
    brand,
    description: str(row.description) || null,
    images,
    image: images[0],
    rating: rating && rating > 0 && rating <= 5 ? rating : null,
    reviews:
      reviews !== null && Number.isSafeInteger(reviews) && reviews >= 0
        ? reviews
        : null,
    price,
    mrp,
    discount,
    specs,
    offers: [offer],
  };
}
export function ranked(offers: RetailerOffer[]) {
  const weight = (v: boolean | null) => (v === true ? 0 : v === null ? 1 : 2);
  return offers.sort(
    (a, b) =>
      Number(a.available === false) - Number(b.available === false) ||
      a.price - b.price ||
      weight(a.available) - weight(b.available) ||
      Number(!!b.url) - Number(!!a.url),
  );
}
