import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useInView, useMedia } from "../lib/dom.js";
import { goBrowse } from "../lib/route.jsx";
import { scrollToId } from "../lib/scroll.js";
import { blocks } from "../data/blocks.js";
import { Command } from "../components/Page.jsx";
import { useTheme } from "../lib/theme.js";
import { surfaceURL } from "../lib/surfaces.js";
import "./Hero.css";

const HERO_CMD = "npx infra-blocks add retry-backoff";
const REDUCED = "(prefers-reduced-motion: reduce)";
const COLS = 3;

// Eight blocks. The first five arrive on their own; all eight wait in the tray
// on the side, small, and grow when you pick one up.
const TILES = [
  { name: "AUTH", size: [2, 2], code: ["hash := argon2id(pw)", "ok := verify(hash, pw)", "if needsRehash(hash) {", "  save(rehash(pw))", "}"], sub: "hashing, signing keys", lang: "go", cat: "Auth", kind: "ink", slug: "password-hashing", file: "src/auth/password.go", fly: [-160, -210, -14] },
  { name: "SECURITY", size: [1, 1], sub: "CSRF, CORS, client IP", lang: "go", cat: "Security", kind: "glass", slug: "csrf-protection", file: "src/security/csrf.go", fly: [60, -240, 9] },
  { name: "RATE LIMIT", size: [1, 1], sub: "token bucket", lang: "ts", q: "rate limit", kind: "paper", slug: "token-bucket", file: "src/limits/bucket.ts", fly: [230, -170, 16] },
  { name: "LOGS", size: [1, 2], code: ["INFO  charged card", "  token=[REDACTED]", "  rid=r_81f2", "WARN  retry 2/5"], sub: "redaction, request ids", lang: "go", cat: "Observability", kind: "rule", slug: "log-redaction", file: "src/logs/redact.go", fly: [-220, 120, -11] },
  { name: "RETRY", size: [1, 1], sub: "backoff with jitter", lang: "ts", q: "retry", kind: "dots", slug: "retry-backoff", file: "src/retry/backoff.ts", fly: [200, 230, 12] },
  { name: "JWT", size: [2, 1], code: ["jwt.verify(token, key)", "// alg:none is refused"], sub: "signing, rejects alg:none", lang: "go", q: "jwt", kind: "paper", slug: "jwt-signing", file: "src/auth/jwt.go", fly: [0, -200, 8] },
  { name: "BREAKER", size: [1, 1], sub: "circuit breaker", lang: "ts", q: "breaker", kind: "glass", slug: "circuit-breaker", file: "src/retry/breaker.ts", fly: [0, 200, -8] },
  { name: "REQUEST ID", size: [1, 1], sub: "ids that follow a call", lang: "go", q: "request id", kind: "ink", slug: "request-id", file: "src/logs/rid.go", fly: [0, -180, 10] },
];

const SURFACE = { ink: "stone", glass: "glass", paper: "news", rule: "chart", dots: "crumpled" };
const AUTO_ORDER = [0, 1, 2, 3, 4];

const ICONS = {
  AUTH: <path d="M9 15.5a4.5 4.5 0 1 1 3.4-1.6L20 21m-3-3 2-2m-4-2 1.8-1.8" />,
  SECURITY: <path d="M12 3l7.5 3v5.5c0 4.6-3.1 7.9-7.5 9.5-4.4-1.6-7.5-4.9-7.5-9.5V6z" />,
  "RATE LIMIT": <path d="M5 7h14l-1.6 13H6.6zM8 7l.7-3h6.6l.7 3M8.5 12h7" />,
  LOGS: <path d="M4 6h16M4 11h11M4 16h14M4 21h8" />,
  RETRY: <path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v5.2h-5.2" />,
  JWT: <path d="M7 4h10v16l-5-3-5 3zM10 9h4" />,
  BREAKER: <path d="M3 12h5l2-6 4 12 2-6h5" />,
  "REQUEST ID": <path d="M5 8h14M5 16h14M9 4 7 20M17 4l-2 16" />,
};

// a little picture of the space a block takes on the board
const Footprint = ({ size }) => (
  <i className="foot" style={{ "--w": size[0], "--h": size[1] }} aria-hidden="true">
    {Array.from({ length: size[0] * size[1] }, (_, n) => (
      <b key={n} />
    ))}
  </i>
);

const Icon = ({ name, size = 22 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ICONS[name]}
  </svg>
);

// The loop that plays until someone touches the board: wait, drop five, run
// the tests, hold, lift them out, again.
const STEP = 640;
const HOLD = 4200;

// ---- small hooks ---------------------------------------------------------

function useCountUp(to, run) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!run) return;
    let raf;
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / 1400);
      setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, run]);
  return n;
}

// Letters rise out of a mask, one after another.
function Rise({ text, from = 0, className = "" }) {
  return (
    <span className={"hline " + className}>
      {[...text].map((c, i) => (
        <span key={i} className="hl" style={{ "--i": from + i }} aria-hidden="true">
          {c === " " ? " " : c}
        </span>
      ))}
    </span>
  );
}

// ---- the faces -----------------------------------------------------------

function Face({ t, i }) {
  const big = t.size[0] * t.size[1] > 1;
  return (
    <>
      <span className="f-top">
        <Icon name={t.name} />
        <small className="mono">
          {String(i + 1).padStart(2, "0")} · {t.lang}
        </small>
      </span>
      <span className="f-name mono">{t.name}</span>
      <span className="f-sub">{t.sub}</span>
      {big && t.code && (
        <span className="f-code mono" aria-hidden="true">
          {t.code.map((l, n) => (
            <i key={n}>{l}</i>
          ))}
        </span>
      )}
      <span className="f-ok mono" aria-hidden="true">
        <i /> tests pass
      </span>
    </>
  );
}

// ---- the whole hero ------------------------------------------------------

export default function Hero() {
  const [viewRef, inView] = useInView("0px");
  const reduced = useMedia(REDUCED);
  const theme = useTheme();
  const count = useCountUp(blocks.length, inView);

  // the printed surfaces, as images, for the current theme
  const surfaces = useMemo(() => {
    const out = {};
    Object.entries(SURFACE).forEach(([kind, tex]) => {
      const on = kind === "ink" ? (theme === "light" ? "dark" : "light") : theme === "light" ? "light" : "dark";
      out["--tex-" + kind] = "url(" + surfaceURL(tex, on) + ")";
    });
    return out;
  }, [theme]);

  // the project: blocks in the order they were added; it grows as they come
  const [items, setItems] = useState([]); // { id, in }
  const [last, setLast] = useState(null);
  const [ran, setRan] = useState(false);
  const [auto, setAuto] = useState(true);
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null); // { index, id, side } while a block is held over the board
  const [ready, setReady] = useState(false);

  const board = useRef(null);
  const grid = useRef(null);
  const inner = useRef(null);
  const h1 = useRef(null);
  const dragRef = useRef(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const pending = useRef(null); // where a dropped block came from, so it can fly in from there
  const [fitH, setFitH] = useState(null);

  const placed = items.filter((i) => i.in).length;
  const done = placed > 0 && ran;

  // tests run a moment after the board settles
  useEffect(() => {
    if (placed === 0) {
      setRan(false);
      return;
    }
    setRan(false);
    const t = setTimeout(() => setRan(true), 700);
    return () => clearTimeout(t);
  }, [placed]);

  // the glass follows the height of what is inside it, smoothly
  useEffect(() => {
    const el = inner.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFitH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // a block was just added: put it where it came from, then let it fly to its place
  useLayoutEffect(() => {
    if (!items.some((i) => !i.in)) return;
    const fresh = items.filter((i) => !i.in);
    fresh.forEach((it) => {
      const cell = grid.current?.querySelector('[data-id="' + it.id + '"]');
      const tile = cell?.querySelector(".tile");
      if (!cell || !tile) return;
      const p = pending.current && pending.current.id === it.id ? pending.current : null;
      if (p) {
        const r = cell.getBoundingClientRect();
        tile.style.setProperty("--fx", p.x - (r.left + r.width / 2) + "px");
        tile.style.setProperty("--fy", p.y - (r.top + r.height / 2) + "px");
        tile.style.setProperty("--fr", "-3deg");
        pending.current = null;
      }
    });
    const id = requestAnimationFrame(() =>
      requestAnimationFrame(() => setItems((cur) => cur.map((i) => (i.in ? i : { ...i, in: true })))),
    );
    return () => cancelAnimationFrame(id);
  }, [items]);

  const add = useCallback((id, index, from) => {
    if (from) pending.current = { id, ...from };
    setItems((cur) => {
      const next = cur.filter((i) => i.id !== id);
      const at = index === undefined || index > next.length ? next.length : index;
      next.splice(at, 0, { id, in: false });
      return next;
    });
    setLast(id);
  }, []);

  const clearAll = useCallback(() => {
    setItems((cur) => cur.map((i) => ({ ...i, in: false })));
    setLast(null);
    setTimeout(() => setItems([]), 600);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setReady(true), reduced ? 0 : 2100);
    return () => clearTimeout(t);
  }, [reduced]);

  // ---- the demo loop (plays until someone touches the board)
  useEffect(() => {
    if (reduced) {
      setAuto(false);
      setItems(AUTO_ORDER.map((id) => ({ id, in: true })));
      setLast(4);
    }
  }, [reduced]);

  useEffect(() => {
    if (!inView || !auto || reduced) return;
    let t;
    let s = 0;
    const next = () => {
      if (s === 0) {
        setItems([]);
        setLast(null);
      } else if (s <= 5) {
        add(AUTO_ORDER[s - 1]);
      } else if (s === 7) {
        clearAll();
      }
      const wait = s === 0 ? 900 : s <= 5 ? 700 : s === 6 ? 4200 : 1200;
      s = (s + 1) % 8;
      t = setTimeout(next, wait);
    };
    next();
    return () => clearTimeout(t);
  }, [inView, auto, reduced, add, clearAll]);

  // ---- the big letters shy away from the pointer, then spring back
  useEffect(() => {
    if (reduced) return;
    const fine = matchMedia("(pointer: fine)");
    const letters = () => [...(h1.current?.querySelectorAll(".hline-a .hl") || [])];
    const move = (e) => {
      if (!fine.matches || dragRef.current) return;
      letters().forEach((el) => {
        const ox = parseFloat(el.dataset.ox || 0);
        const oy = parseFloat(el.dataset.oy || 0);
        const r = el.getBoundingClientRect();
        const dx = r.left + r.width / 2 - ox - e.clientX;
        const dy = r.top + r.height / 2 - oy - e.clientY;
        const d = Math.hypot(dx, dy) || 1;
        const reach = Math.max(170, r.height * 0.9);
        const f = d < reach ? Math.pow(1 - d / reach, 1.6) : 0;
        const nx = (dx / d) * f * 60;
        const ny = (dy / d) * f * 60;
        el.dataset.ox = nx;
        el.dataset.oy = ny;
        el.style.translate = nx.toFixed(1) + "px " + ny.toFixed(1) + "px";
        el.style.rotate = ((dx / reach) * f * 16).toFixed(1) + "deg";
      });
    };
    const leave = () =>
      letters().forEach((el) => {
        el.dataset.ox = 0;
        el.dataset.oy = 0;
        el.style.translate = "";
        el.style.rotate = "";
      });
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", leave);
    };
  }, [reduced]);

  // ---- the board leans toward the pointer; the ghost word drifts on scroll
  const ghostWord = useRef(null);
  const wrap = useRef(null);
  useEffect(() => {
    const move = (e) => {
      const el = board.current;
      if (!el || dragRef.current || !matchMedia("(pointer: fine)").matches) return;
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      const cl = (v) => Math.max(-0.9, Math.min(0.9, v));
      el.style.setProperty("--ry", (cl(x) * 6).toFixed(2) + "deg");
      el.style.setProperty("--rx", (-cl(y) * 4).toFixed(2) + "deg");
      if (wrap.current) {
        wrap.current.style.setProperty("--px", cl(x).toFixed(3));
        wrap.current.style.setProperty("--py", cl(y).toFixed(3));
      }
    };
    const scroll = () => {
      if (ghostWord.current) ghostWord.current.style.setProperty("--sy", window.scrollY.toFixed(0));
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("scroll", scroll, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", scroll);
    };
  }, []);

  const takeControl = () => setAuto(false);

  const reset = () => {
    setAuto(false);
    clearAll();
  };

  const replay = () => {
    setItems([]);
    setLast(null);
    setAuto(true);
  };

  // where would a block dropped here go? Nearest block, before or after it.
  const targetAt = (x, y) => {
    const el = board.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const pad = 16;
    if (x < r.left - pad || x > r.right + pad || y < r.top - pad || y > r.bottom + pad) return null;
    const cells = [...(grid.current?.querySelectorAll(".cell[data-id]") || [])];
    if (!cells.length) return { index: 0, id: null, side: "after" };
    let best = 0;
    let bestD = Infinity;
    cells.forEach((c, i) => {
      const b = c.getBoundingClientRect();
      const d = Math.hypot(x - (b.left + b.width / 2), y - (b.top + b.height / 2));
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    const b = cells[best].getBoundingClientRect();
    const sameRow = y > b.top && y < b.bottom;
    const before = sameRow ? x < b.left + b.width / 2 : y < b.top + b.height / 2;
    return { index: best + (before ? 0 : 1), id: Number(cells[best].dataset.id), side: before ? "before" : "after" };
  };

  // ---- dragging: from the spare blocks, or out of the board
  const startDrag = (e, id, fromBoard) => {
    if (e.button !== undefined && e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX;
    const sy = e.clientY;
    const info = { id, fromBoard, active: false, w: rect.width, h: rect.height };
    dragRef.current = info;
    const t = TILES[id];
    const cell1 = grid.current ? grid.current.getBoundingClientRect().width / COLS : 190;

    const onMove = (ev) => {
      if (!info.active) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
        info.active = true;
        takeControl();
        if (fromBoard) {
          setItems((cur) => cur.filter((i) => i.id !== id));
          setLast((l) => (l === id ? null : l));
        }
        board.current?.style.setProperty("--rx", "0deg");
        board.current?.style.setProperty("--ry", "0deg");
        setDrag({ id, x: ev.clientX, y: ev.clientY, w: info.w, h: info.h, grown: false });
        // next frame: grow to the size the block takes on the board
        requestAnimationFrame(() =>
          setDrag((d) => (d ? { ...d, w: cell1 * t.size[0] - 8, h: cell1 * 0.62 * t.size[1], grown: true } : d)),
        );
      } else {
        setDrag((d) => (d ? { ...d, x: ev.clientX, y: ev.clientY } : d));
      }
      setOver(targetAt(ev.clientX, ev.clientY));
    };

    const end = (ev) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      dragRef.current = null;
      if (!info.active) {
        // a plain click: a block on the board opens its page; a spare block joins the project
        if (fromBoard) goBrowse(TILES[id].q || "", TILES[id].cat || "");
        else {
          takeControl();
          add(id);
        }
        return;
      }
      const tgt = ev.type === "pointercancel" ? null : targetAt(ev.clientX, ev.clientY);
      setOver(null);
      setDrag(null);
      if (tgt) add(id, tgt.index, { x: ev.clientX, y: ev.clientY });
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  const onBoard = (id) => items.some((i) => i.id === id);
  const spare = TILES.map((t, i) => i).filter((i) => !onBoard(i));
  const lastT = last !== null ? TILES[last] : null;
  const full = items.length >= TILES.length;

  return (
    <section className="hero" id="top" ref={viewRef}>
      <div className="hero-dots" aria-hidden="true" />
      <div className="hero-glow" aria-hidden="true" />
      <div className="hero-ghost" ref={ghostWord} aria-hidden="true">
        <span>AUTH · SECURITY · RATE LIMIT · LOGS · RETRY · AUTH · SECURITY · RATE LIMIT · LOGS · RETRY ·&nbsp;</span>
      </div>

      <div className="hero-inner">
        <div className="hero-head">
          <p className="hero-pill">
            <i aria-hidden="true" /> <b>{count}</b> blocks, every one tested
          </p>

          <h1 ref={h1} className={ready ? "ready" : ""} aria-label="Blocks, already built.">
            <Rise text="Blocks," className="hline-a" />
            <span className="hline hline-b">
              <span className="hl hl-word" style={{ "--i": 8 }} aria-hidden="true">
                already{" "}
              </span>
              <span className="hl hl-word hl-built" style={{ "--i": 10 }} aria-hidden="true">
                <i>built.</i>
                <svg className="scribble" viewBox="0 0 220 24" preserveAspectRatio="none">
                  <path d="M3 17C40 4 78 21 112 11s70-9 105-3" pathLength="1" />
                </svg>
              </span>
            </span>
          </h1>
        </div>

        <div className="hero-copy">
          <p className="hero-para">
            Tested, typed code for the parts of every backend you keep rewriting. One command and it is plain source in
            your repo: yours to read, change and ship.
          </p>

          <div className="hero-act">
            <Command text={HERO_CMD} />
            <div className="hero-cta">
              <button className="btn btn-ink" onClick={() => goBrowse()}>
                Browse all blocks <span aria-hidden="true">↗</span>
              </button>
              <button className="btn btn-line" onClick={() => scrollToId("how")}>
                How it works
              </button>
            </div>
          </div>
        </div>

        <div className="hero-board" ref={wrap} style={surfaces}>
          <svg className="sticker" viewBox="0 0 120 120" aria-hidden="true">
            <defs>
              <path id="stk" d="M60,60 m-45,0 a45,45 0 1,1 90,0 a45,45 0 1,1 -90,0" />
            </defs>
            <circle cx="60" cy="60" r="58" className="stk-bg" />
            <text className="stk-t">
              <textPath href="#stk" textLength="280">
                TESTED · TYPED · YOURS · NO LOCK-IN ·
              </textPath>
            </text>
            <path className="stk-star" d="M60 40c1.5 12.5 7.5 18.5 20 20-12.5 1.5-18.5 7.5-20 20-1.5-12.5-7.5-18.5-20-20 12.5-1.5 18.5-7.5 20-20Z" />
          </svg>
          <span className="float-chip fc-2" aria-hidden="true">
            Go · TS · Python
          </span>

          <div className={"hero-play" + (drag ? " dragging" : "")}>
            {/* spare blocks, small, on the side */}
            <aside className="spares" aria-label="Spare blocks">
              <p className="spares-h">
                spare blocks
                <small>{auto ? "drag one in" : spare.length ? "drag, or click" : "all in"}</small>
              </p>
              <div className="spares-list">
                {spare.map((i) => {
                  const t = TILES[i];
                  return (
                    <button
                      key={t.name}
                      className={"spare face-" + t.kind + (drag && drag.id === i && !dragRef.current?.fromBoard ? " lifted" : "")}
                      style={{ "--i": i, "--tilt": (i % 2 ? 1.4 : -1.6) + (i % 3) * 0.5 + "deg" }}
                      onPointerDown={(e) => startDrag(e, i, false)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          takeControl();
                          add(i);
                        }
                      }}
                      aria-label={"Add " + t.name + " to the project"}
                    >
                      <Icon name={t.name} size={16} />
                      <span className="mono">{t.name}</span>
                      <Footprint size={t.size} />
                    </button>
                  );
                })}
                {!spare.length && <p className="spares-empty">everything is in the project</p>}
              </div>
            </aside>

            <div className={"board" + (done ? " done" : "") + (over ? " over" : "")} ref={board} style={{ height: fitH ? fitH : undefined }}>
              <div className="board-in" ref={inner}>
                <div className="board-bar">
                  <span className="lights" aria-hidden="true">
                    <i /> <i /> <i />
                  </span>
                  <span className="board-title mono">my-project / src</span>
                  <span className="board-count mono">
                    {placed} {placed === 1 ? "block" : "blocks"}
                  </span>
                </div>

                <div className="board-pad">
                  <div className="yours" aria-hidden="true">
                    <span className="mono y-file">main.go</span>
                    <span className="y-lines">
                      <i style={{ "--w": "62%" }} />
                      <i style={{ "--w": "38%" }} />
                    </span>
                    <span className="mono y-note">your code</span>
                  </div>

                  <div className="board-grid" ref={grid}>
                    {items.map((it, n) => {
                      const t = TILES[it.id];
                      const mark = over && over.id === it.id ? " ins-" + over.side : "";
                      return (
                        <div
                          key={it.id}
                          data-id={it.id}
                          className={"cell" + mark + (t.size[0] * t.size[1] > 1 ? " big" : "")}
                          style={{ gridColumn: "span " + t.size[0], gridRow: "span " + t.size[1] }}
                        >
                          <div
                            className={"tile" + (it.in ? " in" : "") + (it.in && last === it.id ? " land" : "")}
                            style={{ "--fx": t.fly[0] + "px", "--fy": t.fly[1] + "px", "--fr": (t.fly[2] || 0) + "deg", "--i": n }}
                          >
                            <button
                              className={"face face-" + t.kind}
                              onPointerDown={(e) => startDrag(e, it.id, true)}
                              aria-label={t.name + ": " + t.sub}
                            >
                              <Face t={t} i={it.id} />
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {!full && (
                      <div className={"cell cell-drop" + (over && over.id === null ? " ins-after" : "")}>
                        <span className={"bslot" + (over ? " hot" : "")} aria-hidden="true">
                          <b>+</b>
                          <small>{items.length ? "drop here" : "drop a block"}</small>
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="term mono" aria-live="polite">
                    {done ? (
                      <>
                        <span className="term-line">
                          <b>$</b> go test ./...
                        </span>
                        <span className="term-ok">
                          <i aria-hidden="true">✓</i> {placed} {placed === 1 ? "block" : "blocks"} · tests passing
                        </span>
                        <span className="term-bar" aria-hidden="true" />
                      </>
                    ) : lastT ? (
                      <>
                        <span className="term-line term-static">
                          <b>$</b> infra add {lastT.slug}
                        </span>
                        <span className="term-ok term-show">
                          <i aria-hidden="true">✓</i> wrote {lastT.file}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="term-line">
                          <b>$</b> infra add
                        </span>
                        <span className="term-hint">drop a block on the board</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {auto ? (
            <p className="try-hint" aria-hidden="true">
              <svg viewBox="0 0 60 50" width="46" height="38" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 44C14 20 28 12 50 8M50 8l-11-2M50 8l-5 10" />
              </svg>
              <span>try it. drag a block in</span>
            </p>
          ) : (
            <p className="hero-caption">
              <button onClick={reset}>clear the board</button>
              <i aria-hidden="true">·</i>
              <button onClick={replay}>watch it build itself</button>
            </p>
          )}
        </div>
      </div>

      {drag && (
        <div
          className={"drag-ghost face face-" + TILES[drag.id].kind + (drag.grown ? " grown" : "")}
          style={{ ...surfaces, left: drag.x, top: drag.y, width: drag.w, height: drag.h }}
          aria-hidden="true"
        >
          <Face t={TILES[drag.id]} i={drag.id} />
        </div>
      )}
    </section>
  );
}
