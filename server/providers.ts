import { seller, stores } from "../src/data/catalog.js";
import axios from "axios";
import { Agent } from "node:https";
import { getCACertificates } from "node:tls";
import { config, Problem } from "./config.js";
import { object, rows, str, type Row } from "./normalize.js";
export type Params = Record<string, string>;
export interface Provider {
  account(): Promise<Row>;
  search(params: Params): Promise<Row>;
}
const http = axios.create({
  httpsAgent:
    process.platform === "win32"
      ? new Agent({
          ca: [...getCACertificates("default"), ...getCACertificates("system")],
        })
      : undefined,
  baseURL: "https://serpapi.com",
  timeout: 12000,
  maxRedirects: 0,
  maxContentLength: 8000000,
});
async function call(path: string, params: Params) {
  try {
    const { data } = await http.get(path, {
      params: { ...params, api_key: config.key },
    });
    if (
      !data ||
      typeof data !== "object" ||
      data.error ||
      object(data.search_metadata).status === "Error"
    )
      throw new Problem(
        "Provider returned an error. Check the account and search parameters.",
        502,
      );
    return object(data);
  } catch (error) {
    if (error instanceof Problem) throw error;
    const status = axios.isAxiosError(error)
      ? error.response?.status
      : undefined;
    throw new Problem(
      status === 429
        ? "SerpApi rate limit reached. Retry later."
        : "SerpApi unavailable or credentials rejected.",
      status === 429 ? 429 : 502,
    );
  }
}
export const serp: Provider = {
  account: () => call("/account.json", {}),
  search: (params) => call("/search.json", params),
};
export const shopping = (q: string) => ({
  engine: "google_shopping",
  q,
  gl: "in",
  hl: "en",
  google_domain: "google.co.in",
  location: "India",
  safe: "active",
});
export function shoppingRows(data: Row) {
  return [
    ...rows(data.shopping_results),
    ...rows(data.inline_shopping_results),
  ].filter((item) => !item.second_hand_condition);
}
export function priority(row: Row) {
  return Number(stores.some((s) => s.name === seller(str(row.source))));
}
export function storeRows(data: Row, parent: Row) {
  const product = object(data.product_results);
  return rows(product.stores).flatMap((store) => {
    // Never use merchant ratings as product ratings or transfer Google's group ID to another variant.
    if (!str(store.title)) return [];
    const exact =
      str(store.title).toLowerCase() === str(parent.title).toLowerCase();
    return [
      {
        ...store,
        product_id: exact ? parent.product_id : undefined,
        rating: exact ? parent.rating : undefined,
        reviews: exact ? parent.reviews : undefined,
        thumbnail: store.thumbnail ?? (exact ? parent.thumbnail : undefined),
        images: Array.isArray(product.thumbnails) ? product.thumbnails : [],
      },
    ];
  });
}
