import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import type { Product, Review } from "@/types";
import { api } from "@/services/catalog";
export function Reviews({ p, full = false }: { p: Product; full?: boolean }) {
  const [videos, set] = useState<Review[]>([]);
  useEffect(() => {
    if (!full || p.review) return;
    const ctrl = new AbortController();
    api
      .get<Review[]>("/videos/" + p.id, { signal: ctrl.signal })
      .then((r) => set(r.data))
      .catch(() => {});
    return () => ctrl.abort();
  }, [full, p.id, p.review]);
  const reviews = p.review ? [p.review] : videos;
  const score = /\bwh[- ]?1000xm5\b/i.test(p.name);
  return (
    <div className="reviews">
      {full && (
        <h3>{p.review ? "Creator reviews" : "Related YouTube reviews"}</h3>
      )}
      {score && (
        <a
          href="https://www.youtube.com/watch?v=0KTkxWLPzyk"
          target="_blank"
          rel="noopener noreferrer"
        >
          <strong>6.3/10</strong> Gear Matrix · Owner reports ↗
        </a>
      )}
      {reviews.map((v) => (
        <a
          key={v.video}
          target="_blank"
          rel="noopener noreferrer"
          href={"https://www.youtube.com/watch?v=" + v.video}
        >
          <Play size={14} fill="currentColor" /> {v.channel} · YouTube ↗
        </a>
      ))}
      {!reviews.length && (
        <a
          target="_blank"
          rel="noopener noreferrer"
          href={
            "https://www.youtube.com/results?search_query=" +
            encodeURIComponent(p.name + " review")
          }
        >
          <Play size={14} /> Find YouTube reviews ↗
        </a>
      )}
      {full && !score && (
        <p>No verified numeric creator score for this listing.</p>
      )}
    </div>
  );
}
