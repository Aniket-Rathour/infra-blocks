import { useEffect, useState } from "react";
import { scrollTop, scrollToId } from "./scroll.js";

// A tiny history router with plain paths: "/blocks/retry-backoff" is a block
// page, "/browse?q=x" is the browse page with a search, "/" is the landing page.
// The host must serve index.html for any path (see vercel.json and public/_redirects).

const EVENT = "ib:route";

export function parseRoute() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  const parts = path.split("/").filter(Boolean);
  const query = Object.fromEntries(new URLSearchParams(window.location.search));
  return { path, parts, page: parts[0] || "home", query, q: query.q || "", cat: query.cat || "" };
}
export const parseHash = parseRoute;

const urlOf = (path, query) => {
  const params = new URLSearchParams();
  Object.entries(query || {}).forEach(([k, v]) => v && params.set(k, v));
  const s = params.toString();
  return path + (s ? "?" + s : "");
};

// Keep the address bar in step with the page without adding a history entry.
export function replaceUrl(path, query) {
  window.history.replaceState(null, "", urlOf(path, query));
}

// Go to any route, e.g. go("/docs/quick-start") or go("/browse", { q: "retry" }).
export function go(path, query) {
  const next = urlOf(path, query);
  if (window.location.pathname + window.location.search === next) {
    scrollTop();
    return;
  }
  window.history.pushState(null, "", next);
  window.dispatchEvent(new Event(EVENT));
}

export function goBrowse(q = "", cat = "") {
  go("/browse", { q, cat });
}

export function goBlock(id, lang) {
  go("/blocks/" + id, lang ? { lang } : undefined);
}

export function goHome(sectionId) {
  const onHome = parseRoute().page === "home";
  if (onHome) {
    if (sectionId) scrollToId(sectionId);
    else scrollTop(true);
    return;
  }
  go("/");
  if (sectionId) setTimeout(() => scrollToId(sectionId), 120);
}

export function useRoute() {
  const [route, setRoute] = useState(() => ({ ...parseRoute(), n: 0 }));
  useEffect(() => {
    let n = 0;
    const on = () => {
      // n changes on every real navigation, so a page can start fresh
      const next = { ...parseRoute(), n: ++n };
      setRoute((prev) => {
        // a new page starts at the top; a new query on the same page does not
        if (prev.path !== next.path) scrollTop();
        return next;
      });
    };
    window.addEventListener(EVENT, on);
    window.addEventListener("popstate", on);
    return () => {
      window.removeEventListener(EVENT, on);
      window.removeEventListener("popstate", on);
    };
  }, []);
  return route;
}

// An anchor that routes. Works with middle-click and "open in new tab".
export function Link({ to, query, className, children, onClick, ...rest }) {
  return (
    <a
      href={urlOf(to, query)}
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
