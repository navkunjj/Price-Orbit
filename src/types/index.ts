export interface Retailer {
  name: string;
}
export interface AffiliateLink {
  url: string;
  retailer: string;
}
export interface RetailerOffer {
  store: Retailer;
  price: number;
  mrp: number | null;
  discount: number | null;
  currency: "INR";
  available: boolean | null;
  url: string | null;
  shoppingUrl?: string;
  matchId?: string;
  feed?: boolean;
  affiliate: AffiliateLink | null;
  updated: string;
}
export interface PriceHistory {
  date: string;
  price: number;
}
export interface Review {
  channel: string;
  video: string;
}
export interface Product {
  id: number;
  externalId: string;
  source: "serpapi" | "feed";
  name: string;
  brand: string | null;
  category: string;
  subcategory: string | null;
  description: string | null;
  image?: string;
  images: string[];
  specs: Record<string, string>;
  rating: number | null;
  reviews: number | null;
  price: number;
  mrp: number | null;
  discount: number | null;
  offers: RetailerOffer[];
  history: PriceHistory[];
  createdAt: string;
  updatedAt: string;
  review?: Review;
}
export interface PriceAlert {
  id: number;
  target: number;
  enabled: boolean;
  triggered?: boolean;
}
export interface Page {
  items: Product[];
  total: number;
  page: number;
  pages: number;
}
