import { Headphones, Watch, Smartphone, Laptop } from "lucide-react";

export function ProductLoader({ compact = false }: { compact?: boolean }) {
  return (
    <section
      role="status"
      className={"productLoader" + (compact ? " compact" : "")}
    >
      <div className="loadingMark" aria-hidden="true">
        <img src="/mark.svg" width="40" height="40" alt="" />
      </div>
      <div className="loadingLabel">
        Loading products
        <span aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </div>
      <div className="gridcards" aria-hidden="true">
        {[Headphones, Smartphone, Watch, Laptop].map((Icon, i) => (
          <div
            className="previewCard"
            key={i}
            style={{ animationDelay: i * 80 + "ms" }}
          >
            <div>
              <Icon size={44} strokeWidth={1.35} />
            </div>
            <i />
            <i />
            <i />
          </div>
        ))}
      </div>
    </section>
  );
}
