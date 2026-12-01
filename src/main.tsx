import { createRoot } from "react-dom/client";
import "./styles.css";
import { isTauri } from "./core/window";

// In a browser (a phone, say) there is no desktop to roam over, so the page gets a room of its own.
if (!isTauri()) document.documentElement.classList.add("web");

const root = createRoot(document.getElementById("root")!);

const q = new URLSearchParams(window.location.search);
// `?gallery` shows every cat / plush pose side by side, handy for tuning the art.
// `?eggs` plays every surprise one after another so they can be checked visually.
if (q.has("gallery")) {
  void import("./Gallery").then(({ Gallery }) => root.render(<Gallery />));
} else if (q.has("eggs")) {
  void import("./Eggs").then(({ Eggs }) => root.render(<Eggs />));
} else {
  void import("./App").then(({ App }) => root.render(<App />));
}
