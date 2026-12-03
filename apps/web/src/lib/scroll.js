import Lenis from "lenis";

// Smooth scrolling for the whole page. Everything that animates with scroll reads
// the live scroll position from here, so DOM and WebGL stay in step.

export const scrollState = { y: 0, velocity: 0 };

let lenis = null;

export function initScroll() {
  if (lenis) return lenis;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  lenis = new Lenis({
    lerp: reduce ? 1 : 0.085,
    smoothWheel: !reduce,
    wheelMultiplier: 0.9,
  });
  lenis.on("scroll", (e) => {
    scrollState.y = e.scroll;
    scrollState.velocity = e.velocity;
  });
  scrollState.y = window.scrollY;
  const raf = (t) => {
    lenis.raf(t);
    requestAnimationFrame(raf);
  };
  requestAnimationFrame(raf);
  return lenis;
}

export function scrollToId(id) {
  const el = document.getElementById(id);
  if (!el) return;
  if (lenis) lenis.scrollTo(el, { duration: 1.4 });
  else el.scrollIntoView({ behavior: "smooth" });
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
  if (!lenis) return;
  if (on) lenis.stop();
  else lenis.start();
}
