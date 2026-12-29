import { Account } from "@/pages/Account";
import { usePageMetadata } from "@/hooks/usePageMetadata";
import Admin from "@/pages/Admin";
import { lazy, Suspense, useEffect } from "react";
import { Link, Routes, Route, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { ProductLoader } from "@/components/products/ProductLoader";
import { useShop } from "@/context/Shop";
import { Header, Logo } from "@/components/layout/Header";
import { Compare, Tray } from "@/components/comparison/Compare";
import { Dialogs } from "@/components/products/Cards";
import Home, { Categories } from "@/pages/Home";
import { Browse, Creators, Saved, Missing } from "@/pages/Browse";
const Details = lazy(() => import("@/pages/Details"));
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
  const skeleton = <ProductLoader />;
  return (
    <>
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
              <Route path="/login" element={<Account mode="login" />} />
              <Route
                path="/register"
                element={<Account key="register" mode="register" />}
              />
              <Route path="/logout" element={<Account mode="logout" />} />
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
