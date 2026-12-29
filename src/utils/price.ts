export function parseINR(raw: unknown): number | null {
  if (typeof raw === "number")
    return Number.isFinite(raw) && raw >= 0 && raw <= Number.MAX_SAFE_INTEGER
      ? raw
      : null;
  if (typeof raw !== "string") return null;
  const text = raw.trim().replace(/^(?:₹|INR|Rs\.?)\s*/i, "");
  if (
    !/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(
      text,
    )
  )
    return null;
  return parseINR(Number(text.replaceAll(",", "")));
}
export const budgets = [199, 299, 499, 999, 1999, 4999];
export const essentials = [
  "Analog watches",
  "Digital watches",
  "Smartwatches",
  "Wired earphones",
  "Wireless earbuds",
  "Mobile accessories",
  "USB cables",
  "Chargers",
  "Power banks",
  "Keyboards",
  "Mouse",
  "Speakers",
  "LED desk lamps",
  "Computer accessories",
];
export const shelves = [
  { title: "Budget Finds", under: 1999 },
  { title: "Products Under ₹299", under: 299 },
  { title: "Products Under ₹499", under: 499 },
  { title: "Products Under ₹999", under: 999 },
  { title: "Affordable Everyday Essentials", under: 999, essentials: true },
];
