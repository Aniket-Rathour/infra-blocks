import { useSyncExternalStore } from "react";

// Light or dark, remembered, and applied before the first paint (index.html).
const KEY = "ib:theme";
const EVENT = "ib:theme";

export const getTheme = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");
export const isDark = getTheme;

const subscribe = (fn) => {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
};

export const useTheme = () => useSyncExternalStore(subscribe, getTheme, () => "light");

function apply(t) {
  document.documentElement.dataset.theme = t;
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* private mode: it just will not be remembered */
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "dark" ? "#0a0a0c" : "#f4f4f1");
  window.dispatchEvent(new Event(EVENT));
}

// The new theme spreads out from the button as a circle (where the browser can).
export function setTheme(t, from) {
  if (t === getTheme()) return;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || calm) return apply(t);

  const r = from?.getBoundingClientRect();
  const x = r ? r.left + r.width / 2 : window.innerWidth / 2;
  const y = r ? r.top + r.height / 2 : 0;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  document.documentElement.classList.add("theme-fx");
  const vt = document.startViewTransition(() => apply(t));
  vt.ready
    .then(() =>
      document.documentElement.animate(
        { clipPath: ["circle(0px at " + x + "px " + y + "px)", "circle(" + radius + "px at " + x + "px " + y + "px)"] },
        { duration: 750, easing: "cubic-bezier(0.22, 0.8, 0.2, 1)", pseudoElement: "::view-transition-new(root)" },
      ),
    )
    .catch(() => {});
  vt.finished.finally(() => document.documentElement.classList.remove("theme-fx"));
}

export const toggleTheme = (from) => setTheme(getTheme() === "dark" ? "light" : "dark", from);
