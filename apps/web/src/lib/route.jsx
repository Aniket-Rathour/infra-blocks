import { useEffect, useState } from "react";
import { scrollTop, scrollToId } from "./scroll.js";

// A tiny hash router. "#/blocks/retry-backoff" is a block page, "#/browse?q=x"
// is the browse page with a search, and an empty hash is the landing page.
// A hash keeps it working on any static host.

export function parseHash() {
  const raw = (window.location.hash || "").replace(/^#/, "");
  const [pathPart, queryPart] = raw.split("?");
  const path = pathPart.startsWith("/") ? pathPart : "/";
  const parts = path.split("/").filter(Boolean);
  const query = Object.fromEntries(new URLSearchParams(queryPart || ""));
  return { path, parts, page: parts[0] || "home", query, q: query.q || "", cat: query.cat || "" };
}

// Go to any route, e.g. go("/docs/quick-start") or go("/browse", { q: "retry" }).
export function go(path, query) {
  const params = new URLSearchParams();
  Object.entries(query || {}).forEach(([k, v]) => v && params.set(k, v));
  const s = params.toString();
  const next = "#" + path + (s ? "?" + s : "");
  if (window.location.hash === next) {
    scrollTop();
    return;
  }
  window.location.hash = path + (s ? "?" + s : "");
}

export function goBrowse(q = "", cat = "") {
  go("/browse", { q, cat });
}

export function goBlock(id, lang) {
  go("/blocks/" + id, lang ? { lang } : undefined);
}

export function goHome(sectionId) {
  const onHome = parseHash().page === "home";
  if (onHome) {
    if (sectionId) scrollToId(sectionId);
    else scrollTop(true);
    return;
  }
  window.location.hash = "/";
  if (sectionId) setTimeout(() => scrollToId(sectionId), 120);
}

export function useRoute() {
  const [route, setRoute] = useState(() => ({ ...parseHash(), n: 0 }));
  useEffect(() => {
    let n = 0;
    const on = () => {
      // n changes on every real navigation, so a page can start fresh
      const next = { ...parseHash(), n: ++n };
      setRoute((prev) => {
        // a new page starts at the top; a new query on the same page does not
        if (prev.path !== next.path) scrollTop();
        return next;
      });
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

// An anchor that routes. Works with middle-click and "open in new tab".
export function Link({ to, query, className, children, onClick, ...rest }) {
  const params = new URLSearchParams();
  Object.entries(query || {}).forEach(([k, v]) => v && params.set(k, v));
  const s = params.toString();
  return (
    <a
      href={"#" + to + (s ? "?" + s : "")}
      className={className}
      onClick={(e) => {
        onClick && onClick(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        go(to, query);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
