import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { Shop } from "@/context/Shop";
import App from "@/App";
import "./style.css";
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <MotionConfig reducedMotion="user">
      <Shop>
        <App />
      </Shop>
    </MotionConfig>
  </BrowserRouter>,
);
