import { useEffect } from "react";
import { api } from "@/services/catalog";
import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  Search as Lens,
  Moon,
  Sun,
  Heart,
  Menu,
  UserRound,
  ChevronDown,
  X,
} from "lucide-react";
import { useShop } from "@/context/Shop";
import {
  AnimatedBackground,
  MorphingPopover,
} from "@/components/common/Motion";
import type { Product } from "@/types";
export const matches = (p: Product, q: string) =>
  q
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((w) =>
      ((p.brand ?? "") + " " + p.name + " " + p.category)
        .toLowerCase()
        .includes(w),
    );
export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="PikMyGadget home">
      <img width="37" src="/mark.svg" alt="" />
      PikMy<span>Gadget</span>
    </Link>
  );
}
export function Search({ hero = false }: { hero?: boolean }) {
  const [q, set] = useState(""),
    [open, toggle] = useState(false),
    go = useNavigate(),
    { items, merge } = useShop(),
    [suggest, setSuggestions] = useState<Product[]>([]);
  useEffect(() => {
    if (!open || !q.trim()) return;
    const c = new AbortController(),
      t = setTimeout(
        () =>
          api
            .get("/products/search", {
              params: { q, limit: 5 },
              signal: c.signal,
            })
            .then((r) => {
              setSuggestions(r.data.items);
              merge(r.data.items);
            })
            .catch(() => {}),
        300,
      );
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [q, open]);
  return (
    <form
      role="search"
      className={"search " + (hero ? "large" : "")}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) toggle(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") toggle(false);
      }}
      onSubmit={(e) => {
        e.preventDefault();
        toggle(false);
        go("/explore?q=" + encodeURIComponent(q.trim()));
      }}
    >
      <Lens size={hero ? 22 : 18} />
      <input
        maxLength={120}
        aria-label="Search products"
        value={q}
        placeholder={hero ? "Search products or brands" : "Search products..."}
        onFocus={() => toggle(true)}
        onChange={(e) => {
          set(e.target.value);
          toggle(true);
        }}
      />
      {hero && <button className="primary">Search</button>}
      {open && (
        <MorphingPopover>
          {(q.trim() ? suggest : items)
            .filter((p) => matches(p, q))
            .slice(0, 5)
            .map((p) => (
              <Link
                onClick={() => toggle(false)}
                key={p.id}
                to={"/product/" + p.id}
              >
                {p.name}
              </Link>
            ))}
          <button>See all results →</button>
        </MorphingPopover>
      )}
    </form>
  );
}
export function Header() {
  const [open, toggle] = useState(false),
    { dark, theme, saved, user } = useShop();
  return (
    <header>
      <div className="wrap row">
        <Logo />
        <nav className={open ? "expanded" : ""}>
          {["Home", "Explore", "Categories", "Gear Guides", "Deals"].map(
            (s, i) => (
              <NavLink
                key={s}
                to={["/", "/explore", "/categories", "/creators", "/deals"][i]}
                onClick={() => toggle(false)}
              >
                {({ isActive }) => (
                  <>
                    {s}
                    {i === 2 && <ChevronDown size={14} />}
                    {isActive && <AnimatedBackground id="navigation" />}
                  </>
                )}
              </NavLink>
            ),
          )}
          <Link className="mobileAccount" to="/profile">
            My profile
          </Link>
          <Search />
        </nav>
        <div className="tools">
          <Search />
          <button aria-label="Toggle theme" onClick={() => theme(!dark)}>
            {dark ? <Sun /> : <Moon />}
          </button>
          <Link className="relative" aria-label="Wishlist" to="/wishlist">
            <Heart />
            {saved.length > 0 && <small>{saved.length}</small>}
          </Link>
          <Link className="avatar" aria-label="Profile" to="/profile">
            {user ? (
              <strong>{Array.from(user.name)[0]?.toUpperCase()}</strong>
            ) : (
              <UserRound size={20} />
            )}
          </Link>
          <button
            aria-label="Menu"
            aria-expanded={open}
            className="menu"
            onClick={() => toggle(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}
