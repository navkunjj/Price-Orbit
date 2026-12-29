import { usePageMetadata } from "@/hooks/usePageMetadata";
import Admin from "@/pages/Admin";
import { lazy, Suspense, useEffect, useState } from "react";
import { Link, Routes, Route, useLocation } from "react-router-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { TextScramble } from "@/components/common/Motion";
import { useShop } from "@/context/Shop";
import { Header, Logo } from "@/components/layout/Header";
import { Compare, Tray } from "@/components/comparison/Compare";
import { Dialogs } from "@/components/products/Cards";
import Home, { Categories } from "@/pages/Home";
import { Browse, Creators, Saved, Missing } from "@/pages/Browse";
const Details = lazy(() => import("@/pages/Details"));
function Loader() {
  const reduce = useReducedMotion();
  const [loading, set] = useState(() => {
    try {
      return !reduce && !sessionStorage.getItem("intro");
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (!loading) return;
    sessionStorage.setItem("intro", "1");
    const t = setTimeout(() => set(false), 1150);
    return () => clearTimeout(t);
  }, [loading]);
  return (
    <AnimatePresence>
      {loading && (
        <motion.div
          className="loader"
          role="status"
          exit={{ opacity: 0, scale: 1.04 }}
        >
          <motion.img
            initial={{ rotate: -50, scale: 0.5, borderRadius: "50%" }}
            animate={{ rotate: 0, scale: 1, borderRadius: "10%" }}
            src="/mark.svg"
            width="58"
            alt=""
          />
          <TextScramble>PikMyGadget</TextScramble>
          <motion.i
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 1 }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
export default function App() {
  const { pathname } = useLocation(),
    { dark, failed, loaded, items, show, edit, notifications, dismiss, error } =
      useShop();
  usePageMetadata(pathname, items);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  useEffect(() => {
    window.scrollTo(0, 0);
    show(undefined);
    edit(undefined);
  }, [pathname]);
  const skeleton = (
    <div className="skeleton" role="status">
      Loading PikMyGadget…
    </div>
  );
  return (
    <>
      <Loader />
      {error && (
        <div role="alert" className="panel">
          {error}
        </div>
      )}
      {notifications.length > 0 && (
        <div className="panel" role="status">
          <button className="float-right" onClick={dismiss}>
            Dismiss alerts
          </button>
          {notifications.map((n) => (
            <div key={n._id}>
              <Link className="more" to={"/product/" + n.product}>
                Target reached · {items.find((p) => p.id === n.product)?.name}{" "}
                at ₹{n.price.toLocaleString("en-IN")} →
              </Link>
            </div>
          ))}
        </div>
      )}
      <Header key={"header" + pathname} />
      <motion.main
        className="wrap"
        key={pathname}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
      >
        {failed ? (
          <section>
            PikMyGadget couldn’t load the catalog. Please try again.{" "}
            <button onClick={() => location.reload()}>Retry</button>
          </section>
        ) : !loaded ? (
          skeleton
        ) : (
          <Suspense fallback={skeleton}>
            <Routes>
              <Route path="/admin" element={<Admin />} />
              <Route path="/" element={<Home />} />
              <Route path="/explore" element={<Browse />} />
              <Route path="/deals" element={<Browse deals />} />
              <Route
                path="/categories"
                element={
                  <section>
                    <h1>Shop by category</h1>
                    <Categories all />
                  </section>
                }
              />
              <Route path="/creators/:id?" element={<Creators />} />
              <Route path="/product/:id" element={<Details />} />
              <Route path="/compare" element={<Compare />} />
              <Route path="/wishlist" element={<Saved />} />
              <Route path="/profile" element={<Saved profile />} />
              <Route path="*" element={<Missing />} />
            </Routes>
          </Suspense>
        )}
      </motion.main>
      <Tray />
      <Dialogs />
      <footer>
        <div className="wrap space-y-5">
          <div className="row flex-wrap">
            <Logo />
            <Link to="/explore">Explore</Link>
            <Link to="/compare">Compare</Link>
            <Link to="/creators">Gear Guides</Link>
            <Link to="/wishlist">Wishlist</Link>
          </div>
          <p>
            <Link className="more" to="/admin">
              Catalog admin
            </Link>{" "}
            · Retailer prices can change. The hero illustration is AI-generated.
            Creator reviews link to YouTube. We may earn a commission from
            purchases through affiliate links.
          </p>
          <p>© {new Date().getFullYear()} PikMyGadget · India</p>
        </div>
      </footer>
    </>
  );
}
