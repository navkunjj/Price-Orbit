import axios from "axios";
import type { Product, RetailerOffer, PriceAlert } from "@/types";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api",
  timeout: 15000,
  withCredentials: true,
});
export const priceDrop = (p: Product) =>
  (p.history.at(-2)?.price ?? p.price) - p.price;
export function purchase(o: RetailerOffer) {
  if (
    o.affiliate?.retailer === o.store.name &&
    o.affiliate.url.startsWith("https://")
  )
    return o.affiliate.url;
  return o.url;
}
export const reached = (a: PriceAlert, p: Product) =>
  a.enabled && a.triggered && p.price <= a.target;
