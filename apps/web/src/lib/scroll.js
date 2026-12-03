import Lenis from "lenis";

// Smooth, slightly slow scrolling is part of the landing page's feel, so it
// only runs there. Every other page uses the browser's own scrolling, which is
// the fastest and most natural. App.jsx switches between them on each route.
//
// Everything that animates with scroll reads the live scroll position from
// here, so DOM and WebGL stay in step in both modes.

export const scrollState = { y: 0, velocity: 0 };

let lenis = null;
let rafId = 0;
let lastY = 0;

if (typeof window !== "undefined") {
  window.addEventListener(
    "scroll",
    () => {
      scrollState.velocity = window.scrollY - lastY;
      lastY = scrollState.y = window.scrollY;
    },
    { passive: true },
  );
}

export function setSmooth(on) {
  if (on === !!lenis) return;
  if (on) {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    lenis = new Lenis({
      lerp: reduce ? 1 : 0.085,
      smoothWheel: !reduce,
      wheelMultiplier: 0.9,
    });
    const raf = (t) => {
      if (!lenis) return;
      lenis.raf(t);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);
  } else {
    cancelAnimationFrame(rafId);
    lenis.destroy();
    lenis = null;
  }
}

export const isSmooth = () => !!lenis;

export function scrollToId(id) {
  const el = document.getElementById(id);
  if (!el) return;
  if (lenis) lenis.scrollTo(el, { duration: 1.4 });
  else el.scrollIntoView({ behavior: "smooth" });
}

export function scrollToY(y, duration = 1) {
  if (lenis) lenis.scrollTo(y, { duration });
  else window.scrollTo({ top: y, behavior: "smooth" });
}

export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lerp = (a, b, t) => a + (b - a) * t;

// 0 when the element's top reaches the bottom of the viewport, 1 when its
// bottom leaves the top.
export function enterProgress(el) {
  if (!el) return 0;
  const r = el.getBoundingClientRect();
  const vh = window.innerHeight;
  return clamp01((vh - r.top) / (vh + r.height));
}

// For a tall section holding a sticky stage: 0 when the section's top hits the
// top of the viewport, 1 when its bottom hits the bottom.
export function pinProgress(el) {
  if (!el) return 0;
  const r = el.getBoundingClientRect();
  const span = r.height - window.innerHeight;
  return span <= 0 ? 0 : clamp01(-r.top / span);
}

// Jump to the top of the page (used when the route changes).
export function scrollTop(smoothly = false) {
  if (lenis) lenis.scrollTo(0, smoothly ? { duration: 1.2 } : { immediate: true, force: true });
  if (!lenis || !smoothly) window.scrollTo(0, 0);
}

// Lenis measures the page once; tell it when a new page changes the height.
export function refreshScroll() {
  if (lenis) lenis.resize();
}

// Pause smooth scrolling while a dialog is open.
export function lockScroll(on) {
  if (lenis) {
    if (on) lenis.stop();
    else lenis.start();
  }
  document.documentElement.style.overflow = on ? "hidden" : "";
}
