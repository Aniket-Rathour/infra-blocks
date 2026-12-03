import { useEffect, useState } from "react";

// A tiny hash router: "#/browse?q=retry" is the browse page, anything else is
// the landing page. A hash keeps it working on any static host.

export function parseHash() {
  const h = window.location.hash || "";
  if (!h.startsWith("#/browse")) return { page: "home", q: "", cat: "" };
  const query = new URLSearchParams(h.split("?")[1] || "");
  return { page: "browse", q: query.get("q") || "", cat: query.get("cat") || "" };
}

export function goBrowse(q = "", cat = "") {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (cat) params.set("cat", cat);
  const s = params.toString();
  window.location.hash = "/browse" + (s ? "?" + s : "");
  window.scrollTo(0, 0);
}

export function goHome(sectionId) {
  window.location.hash = "";
  if (sectionId) {
    setTimeout(() => document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth" }), 60);
  } else {
    window.scrollTo(0, 0);
  }
}

export function useRoute() {
  const [route, setRoute] = useState(parseHash);
  useEffect(() => {
    const on = () => setRoute(parseHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}
