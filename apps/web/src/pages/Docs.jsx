import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Page from "../components/Page.jsx";
import Markdown from "../lib/markdown.jsx";
import { useDocs } from "../lib/content.js";
import { useBlocks } from "../lib/store.js";
import { useRaf } from "../lib/dom.js";
import { go, useRoute } from "../lib/route.jsx";
import { toast } from "../components/Toast.jsx";
import NotFound from "./NotFound.jsx";
import "./pages.css";

function Helpful({ id }) {
  const [vote, setVote] = useState(null);
  return (
    <div className="doc-help mac">
      <span>{vote ? "Thanks for telling us." : "Was this page helpful?"}</span>
      {!vote && (
        <span className="doc-help-btns">
          {["Yes", "No"].map((v) => (
            <button
              key={v}
              onClick={() => {
                setVote(v);
                toast("Feedback sent", { sub: id + ": " + v.toLowerCase() });
              }}
            >
              {v}
            </button>
          ))}
        </span>
      )}
    </div>
  );
}

// One page of the docs at a time. The docs are pinned to the window, and the
// scroll does two jobs: it reads the current page (long pages move up as you
// scroll), and at the end of a page it turns to the next one, with a short
// animation, instead of lining all the text up in one long column.
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export default function Docs({ section }) {
  const DOCS = useDocs();
  const route = useRoute();
  const nBlocks = useBlocks().length;
  const groups = useMemo(() => [...new Set(DOCS.map((d) => d.group))], [DOCS]);
  const wanted = section || DOCS[0]?.id;

  const track = useRef(null);
  const view = useRef(null);
  const els = useRef([]);
  const inner = useRef([]);
  const bars = useRef([]);
  const layout = useRef({ starts: [], reads: [], turn: 0, total: 0, viewH: 600 });
  const [dims, setDims] = useState({ h: [], viewH: 600 });
  const [current, setCurrent] = useState(Math.max(0, DOCS.findIndex((d) => d.id === wanted)));
  const pending = useRef(wanted);
  const currentRef = useRef(current); // read inside the frame loop, so it lives above it

  // how tall each page is, and how tall the window for reading is
  useLayoutEffect(() => {
    const read = () =>
      setDims({
        h: DOCS.map((_, k) => inner.current[k]?.offsetHeight || 0),
        viewH: view.current?.clientHeight || 600,
      });
    read();
    const ro = new ResizeObserver(read);
    inner.current.forEach((el) => el && ro.observe(el));
    if (view.current) ro.observe(view.current);
    return () => ro.disconnect();
  }, [DOCS, nBlocks]);

  // the scroll distance of each page: reading it, then a turn to the next
  const L = useMemo(() => {
    const viewH = dims.viewH;
    const turn = Math.round(Math.min(520, Math.max(260, viewH * 0.55)));
    const starts = [];
    const reads = [];
    let total = 0;
    DOCS.forEach((_, k) => {
      const read = Math.max(0, (dims.h[k] || 0) - viewH + 40);
      starts.push(total);
      reads.push(read);
      total += read + (k < DOCS.length - 1 ? turn : 0);
    });
    return { starts, reads, turn, total, viewH };
  }, [DOCS, dims]);
  layout.current = L;

  const trackTop = () => (track.current ? track.current.getBoundingClientRect().top + window.scrollY : 0);
  const jumpTo = (k, smooth) => {
    const y = trackTop() + (layout.current.starts[k] || 0) + (k > 0 ? 1 : 0);
    window.scrollTo({ top: y, behavior: smooth ? "smooth" : "auto" });
  };

  // each frame: place every page according to the scroll
  useRaf(() => {
    const t = track.current;
    if (!t) return;
    const { starts, reads, turn, total } = layout.current;
    const y = Math.min(total, Math.max(0, -t.getBoundingClientRect().top));
    let i = DOCS.length - 1;
    for (let k = 0; k < DOCS.length; k++) {
      if (y < starts[k] + reads[k] + (k < DOCS.length - 1 ? turn : 1)) {
        i = k;
        break;
      }
    }
    const local = y - starts[i];
    const turning = i < DOCS.length - 1 && local > reads[i];
    const p = turning ? ease(Math.min(1, (local - reads[i]) / turn)) : 0;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

    els.current.forEach((el, k) => {
      if (!el) return;
      let ty = 0;
      let op = 0;
      let sc = 1;
      let rx = 0;
      let bl = 0;
      if (k === i) {
        ty = -Math.min(local, reads[i]);
        op = 1;
        if (turning) {
          ty -= p * 48;
          op = calm ? (p > 0.5 ? 0 : 1) : 1 - Math.min(1, p / 0.45);
          sc = 1 - p * 0.04;
          rx = p * 7;
          bl = p * 2;
        }
      } else if (k === i + 1 && turning) {
        ty = (1 - p) * 96;
        op = calm ? (p > 0.5 ? 1 : 0) : Math.max(0, (p - 0.55) / 0.45);
        sc = 0.96 + p * 0.04;
        rx = -(1 - p) * 6;
        bl = (1 - p) * 2;
      }
      el.style.opacity = op.toFixed(3);
      el.style.visibility = op < 0.01 ? "hidden" : "visible";
      el.style.pointerEvents = op > 0.6 ? "auto" : "none";
      el.style.transform = "perspective(1400px) translate3d(0," + ty.toFixed(1) + "px,0) rotateX(" + rx.toFixed(2) + "deg) scale(" + sc.toFixed(4) + ")";
      el.style.filter = bl > 0.1 ? "blur(" + bl.toFixed(1) + "px)" : "none";
    });

    // the side list: which page, and how far through it
    bars.current.forEach((b, k) => {
      if (!b) return;
      const frac = k < i ? 1 : k === i ? (reads[i] > 0 ? Math.min(1, local / reads[i]) : 1) : 0;
      b.style.transform = "scaleY(" + (k === i + 1 && turning ? p : frac).toFixed(3) + ")";
    });

    const now = turning && p > 0.5 ? i + 1 : i;
    if (now !== currentRef.current) {
      currentRef.current = now;
      setCurrent(now);
      window.history.replaceState(null, "", "/docs/" + DOCS[now].id);
    }
  });

  // arrive on a page, or follow a link to another one
  useEffect(() => {
    if (!wanted) return;
    const k = DOCS.findIndex((d) => d.id === wanted);
    if (k < 0) return;
    pending.current = null;
    // wait a frame so the page heights are known
    const id = requestAnimationFrame(() => jumpTo(k, window.scrollY > 0 && currentRef.current !== k));
    return () => cancelAnimationFrame(id);
  }, [wanted, route.n, L.total > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!DOCS.length || (section && !DOCS.some((d) => d.id === section))) return <NotFound what="doc" />;
  const cur = DOCS[Math.min(current, DOCS.length - 1)];

  return (
    <Page className="docs docs-flow">
      <div className="dp-track" ref={track} style={{ height: L.total + L.viewH + 140 }}>
        <div className="dp-stage">
          <aside className="docs-side dp-side">
            <p className="eyebrow">Docs</p>
            {groups.map((g) => (
              <div key={g} className="docs-group">
                <h3 className="mono">{g}</h3>
                <ul>
                  {DOCS.map((d, k) =>
                    d.group !== g ? null : (
                      <li key={d.id}>
                        <a
                          href={"/docs/" + d.id}
                          className={k === current ? "on" : ""}
                          aria-current={k === current ? "page" : undefined}
                          onClick={(e) => {
                            e.preventDefault();
                            jumpTo(k, true);
                          }}
                        >
                          <i className="dp-bar" aria-hidden="true">
                            <b ref={(el) => (bars.current[k] = el)} />
                          </i>
                          {d.title}
                        </a>
                      </li>
                    ),
                  )}
                </ul>
              </div>
            ))}
            <select className="docs-jump mac" value={cur.id} onChange={(e) => jumpTo(DOCS.findIndex((d) => d.id === e.target.value), true)} aria-label="Jump to a page">
              {DOCS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.group} · {d.title}
                </option>
              ))}
            </select>
          </aside>

          <div className="dp-view" ref={view}>
            {DOCS.map((doc, k) => (
              <article key={doc.id} className="dp-doc" id={"doc-" + doc.id} ref={(el) => (els.current[k] = el)} aria-hidden={k !== current}>
                <div className="doc dp-inner" ref={(el) => (inner.current[k] = el)}>
                  <span className="dp-num" aria-hidden="true">
                    {String(k + 1).padStart(2, "0")}
                  </span>
                  <p className="doc-kicker mono">
                    {doc.group} · {k + 1} of {DOCS.length}
                  </p>
                  <h1>{doc.title}</h1>
                  <p className="doc-summary">{doc.summary}</p>
                  <div className="doc-body">
                    <Markdown source={doc.body} vars={{ blocks: nBlocks }} />
                  </div>

                  <Helpful id={doc.id} />

                  {DOCS[k + 1] ? (
                    <button className="doc-next" onClick={() => jumpTo(k + 1, true)}>
                      <small className="mono">Keep scrolling, or</small>
                      Next: {DOCS[k + 1].title} ↓
                    </button>
                  ) : (
                    <button className="doc-next" onClick={() => go("/browse")}>
                      <small className="mono">That was the last page</small>
                      Browse the blocks →
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </Page>
  );
}
