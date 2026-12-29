import { collections } from "./catalog.js";
export const origin = "https://pikmygadget.vercel.app";
export const homeTitle = "PikMyGadget | Discover Tech. Shop Smart.";
export const summary =
  "Compare gadget prices across Indian stores with PikMyGadget. Browse budget finds, track price changes and save your favourite tech.";
export const sections: Record<string, [string, string]> = {
  "/explore": [
    "Explore gadgets",
    "Search phones, laptops, watches and accessories by price, brand and marketplace on PikMyGadget.",
  ],
  "/categories": [
    "Gadget categories",
    "Explore technology by category, from wired earphones and everyday essentials to cameras and gaming PCs.",
  ],
  "/creators": [
    "Gear Guides",
    "Plan a gaming, photography, work or recording setup with PikMyGadget gear guides and current prices.",
  ],
  "/deals": [
    "Gadget deals",
    "Compare gadget listings with at least 25% off the listed reference price at Indian stores.",
  ],
  ...Object.fromEntries(
    collections.map((c, i) => [
      "/creators/" + i,
      [c.title, c.description + " Explore current listings on PikMyGadget."],
    ]),
  ),
};
const personal: Record<string, string> = {
  "/login": "Log in",
  "/register": "Create account",
  "/logout": "Log out",
  "/admin": "Catalog admin",
  "/profile": "Your profile",
  "/wishlist": "Wishlist",
  "/compare": "Compare products",
};
export function metadata(path: string, product?: string) {
  const home = path === "/";
  const page = Object.hasOwn(sections, path) ? sections[path] : undefined;
  const label =
    product ??
    page?.[0] ??
    personal[path] ??
    (path.startsWith("/product/") ? "Product details" : "Page unavailable");
  const title = home ? homeTitle : label + " | PikMyGadget";
  const description = product
    ? "Check prices and availability for " + product + " on PikMyGadget."
    : (page?.[1] ?? summary);
  return { title, description, url: origin + path };
}
