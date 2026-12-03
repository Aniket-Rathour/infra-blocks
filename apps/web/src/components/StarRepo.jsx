import { useEffect, useState } from "react";
import { toast } from "./Toast.jsx";
import "./StarRepo.css";

const REPO = "Aniket-Rathour/infra-blocks";
const URL = "https://github.com/" + REPO;
const CACHE = "ib:stars";

// "Star on GitHub", with a little sparkle. The count is fetched once an hour
// and kept; if the request fails the button simply shows no number.
export default function StarRepo({ wide }) {
  const [n, setN] = useState(() => {
    try {
      const c = JSON.parse(localStorage.getItem(CACHE));
      return c ? c.n : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    let c = null;
    try {
      c = JSON.parse(localStorage.getItem(CACHE));
    } catch {
      /* ignore */
    }
    if (c && Date.now() - c.at < 3600e3) return;
    const ctl = new AbortController();
    fetch("https://api.github.com/repos/" + REPO, { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j && typeof j.stargazers_count === "number") {
          setN(j.stargazers_count);
          localStorage.setItem(CACHE, JSON.stringify({ n: j.stargazers_count, at: Date.now() }));
        }
      })
      .catch(() => {});
    return () => ctl.abort();
  }, []);

  return (
    <a
      className={"star-repo" + (wide ? " wide" : "")}
      href={URL}
      target="_blank"
      rel="noreferrer"
      aria-label={"Star infra-blocks on GitHub" + (n != null ? " (" + n + " stars)" : "")}
      onClick={() => toast("Thank you!", { sub: "Every star helps more people find it", icon: "★" })}
    >
      <span className="sr-spark" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <i key={i} style={{ "--a": i * 60 + "deg" }} />
        ))}
      </span>
      <svg className="sr-star" viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
        <path d="M10 1.8l2.5 5.2 5.7.8-4.1 4 1 5.6L10 14.7l-5.1 2.7 1-5.6-4.1-4 5.7-.8z" strokeLinejoin="round" />
      </svg>
      <span className="sr-label">Star</span>
      {n > 0 && <b className="sr-count mono">{n >= 1000 ? (n / 1000).toFixed(1) + "k" : n}</b>}
    </a>
  );
}
