import { useCallback, useEffect, useRef, useState } from "react";
import { useInView, useMedia } from "../lib/dom.js";
import { goBrowse } from "../lib/route.jsx";
import { scrollToId } from "../lib/scroll.js";
import { blocks } from "../data/blocks.js";
import { Command } from "../components/Page.jsx";
import "./Hero.css";

const HERO_CMD = "npx infra-blocks add retry-backoff";
const REDUCED = "(prefers-reduced-motion: reduce)";
const SLOTS = 5;

// Eight blocks. The first five arrive on their own; all eight wait in the tray
// on the side, small, and grow when you pick one up.
const TILES = [
  { name: "AUTH", sub: "hashing, signing keys", lang: "go", cat: "Auth", kind: "ink", slug: "password-hashing", file: "src/auth/password.go", fly: [-160, -210, -14] },
  { name: "SECURITY", sub: "CSRF, CORS, client IP", lang: "go", cat: "Security", kind: "glass", slug: "csrf-protection", file: "src/security/csrf.go", fly: [60, -240, 9] },
  { name: "RATE LIMIT", sub: "token bucket", lang: "ts", q: "rate limit", kind: "paper", slug: "token-bucket", file: "src/limits/bucket.ts", fly: [230, -170, 16] },
  { name: "LOGS", sub: "redaction, request ids", lang: "go", cat: "Observability", kind: "rule", slug: "log-redaction", file: "src/logs/redact.go", fly: [-220, 120, -11] },
  { name: "RETRY", sub: "backoff with jitter", lang: "ts", q: "retry", kind: "dots", slug: "retry-backoff", file: "src/retry/backoff.ts", fly: [200, 230, 12] },
  { name: "JWT", sub: "signing, rejects alg:none", lang: "go", q: "jwt", kind: "paper", slug: "jwt-signing", file: "src/auth/jwt.go", fly: [0, -200, 8] },
  { name: "BREAKER", sub: "circuit breaker", lang: "ts", q: "breaker", kind: "glass", slug: "circuit-breaker", file: "src/retry/breaker.ts", fly: [0, 200, -8] },
  { name: "REQUEST ID", sub: "ids that follow a call", lang: "go", q: "request id", kind: "ink", slug: "request-id", file: "src/logs/rid.go", fly: [0, -180, 10] },
];

const AREAS = ["a", "b", "c", "d", "e"];
const EMPTY = Array(SLOTS).fill(null);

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
  const count = useCountUp(blocks.length, inView);

  const [slots, setSlots] = useState(EMPTY); // slot -> tile index or null
  const [origin, setOrigin] = useState({}); // slot -> where its tile flew in from
  const [last, setLast] = useState(null); // tile placed most recently
  const [ran, setRan] = useState(false); // tests have run
  const [auto, setAuto] = useState(true); // the demo loop is playing
  const [drag, setDrag] = useState(null); // { id, x, y, w, h, grown, from }
  const [hot, setHot] = useState(-1); // slot under the dragged block

  const board = useRef(null);
  const ghost = useRef(null);
  const h1 = useRef(null);
  const [ready, setReady] = useState(false); // the letters have risen; they may now move freely
  const cells = useRef([]);
  const shown = useRef([0, 1, 2, 3, 4]);
  const dragRef = useRef(null);
  const slotsRef = useRef(slots);
  slotsRef.current = slots;

  const placed = slots.filter((s) => s !== null).length;
  const done = placed === SLOTS && ran;

  // the tile each slot shows; kept after a block leaves so it can animate out
  slots.forEach((s, k) => {
    if (s !== null) shown.current[k] = s;
  });

  // tests run a moment after the board fills up
  useEffect(() => {
    if (placed < SLOTS) {
      setRan(false);
      return;
    }
    const t = setTimeout(() => setRan(true), 650);
    return () => clearTimeout(t);
  }, [placed]);

  // ---- the demo loop
  useEffect(() => {
    if (reduced) {
      setAuto(false);
      setSlots([0, 1, 2, 3, 4]);
      setLast(4);
    }
  }, [reduced]);

  useEffect(() => {
    if (!inView || !auto || reduced) return;
    let t;
    let s = 0;
    const next = () => {
      if (s === 0) {
        setSlots(EMPTY);
        setLast(null);
      } else if (s <= 5) {
        setSlots((cur) => cur.map((v, k) => (k < s ? k : v)));
        setLast(s - 1);
      } else if (s === 7) {
        setSlots(EMPTY);
        setLast(null);
      }
      const wait = s === 0 ? 900 : s <= 5 ? STEP : s === 6 ? HOLD : 1100;
      s = (s + 1) % 8;
      t = setTimeout(next, wait);
    };
    next();
    return () => clearTimeout(t);
  }, [inView, auto, reduced]);

  useEffect(() => {
    const t = setTimeout(() => setReady(true), reduced ? 0 : 2100);
    return () => clearTimeout(t);
  }, [reduced]);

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
      el.style.setProperty("--ry", (cl(x) * 8).toFixed(2) + "deg");
      el.style.setProperty("--rx", (-cl(y) * 6).toFixed(2) + "deg");
      if (wrap.current) {
        wrap.current.style.setProperty("--px", (cl(x)).toFixed(3));
        wrap.current.style.setProperty("--py", (cl(y)).toFixed(3));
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

  // ---- placing and removing
  const place = useCallback((id, k, from) => {
    setSlots((cur) => {
      const next = cur.slice();
      next[k] = id;
      return next;
    });
    setOrigin((o) => ({ ...o, [k]: from || null }));
    setLast(id);
  }, []);

  const firstFree = () => slotsRef.current.findIndex((s) => s === null);

  const takeControl = () => setAuto(false);

  const reset = () => {
    setAuto(false);
    setSlots(EMPTY);
    setOrigin({});
    setLast(null);
  };

  const replay = () => {
    setOrigin({});
    setSlots(EMPTY);
    setLast(null);
    setAuto(true);
  };

  // which slot is the pointer over?
  const slotAt = (x, y) => {
    let best = -1;
    let bestD = Infinity;
    cells.current.forEach((el, k) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      const pad = 10;
      if (x < r.left - pad || x > r.right + pad || y < r.top - pad || y > r.bottom + pad) return;
      const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    });
    return best;
  };

  // ---- dragging: from the tray (slot = -1) or out of a slot
  const startDrag = (e, id, fromSlot) => {
    if (e.button !== undefined && e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX;
    const sy = e.clientY;
    const info = { id, fromSlot, sx, sy, active: false, w: rect.width, h: rect.height };
    dragRef.current = info;

    const cell = cells.current.find(Boolean);
    const cr = cell ? cell.getBoundingClientRect() : { width: 190, height: 118 };

    const onMove = (ev) => {
      if (!info.active) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
        info.active = true;
        takeControl();
        if (fromSlot >= 0) {
          // lifting a block out of the board
          setSlots((cur) => cur.map((v, k) => (k === fromSlot ? null : v)));
          setLast((l) => (l === id ? null : l));
        }
        board.current?.style.setProperty("--rx", "0deg");
        board.current?.style.setProperty("--ry", "0deg");
        setDrag({ id, x: ev.clientX, y: ev.clientY, w: info.w, h: info.h, grown: false, fromSlot });
        // next frame: grow to the size of a slot
        requestAnimationFrame(() => setDrag((d) => (d ? { ...d, w: cr.width, h: cr.height, grown: true } : d)));
      } else {
        setDrag((d) => (d ? { ...d, x: ev.clientX, y: ev.clientY } : d));
      }
      setHot(slotAt(ev.clientX, ev.clientY));
    };

    const end = (ev) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      dragRef.current = null;
      if (!info.active) {
        // a plain click: a tile opens its page, a tray block drops into the next free slot
        if (fromSlot >= 0) goBrowse(TILES[id].q || "", TILES[id].cat || "");
        else {
          const k = firstFree();
          if (k >= 0) {
            takeControl();
            place(id, k, null);
          }
        }
        return;
      }
      const k = ev.type === "pointercancel" ? -1 : slotAt(ev.clientX, ev.clientY);
      setHot(-1);
      setDrag(null);
      if (k >= 0) {
        const r = cells.current[k].getBoundingClientRect();
        const from = [ev.clientX - (r.left + r.width / 2), ev.clientY - (r.top + r.height / 2), 0];
        // an occupied slot sends its block back to the tray
        place(id, k, from);
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  const inTray = (id) => !slots.includes(id);
  const lastT = last !== null ? TILES[last] : null;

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

        <div className="hero-board" ref={wrap}>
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
          <span className="float-chip fc-3" aria-hidden="true">
            <b>✓</b> tests included
          </span>

          <div className={"hero-play" + (drag ? " dragging" : "")}>
            {/* spare blocks, minimised on the side */}
            <aside className="spares" aria-label="Spare blocks">
              <p className="spares-h mono">
                spare blocks
                <small>{auto ? "drag one in" : "drag, or click"}</small>
              </p>
              <div className="spares-list">
                {TILES.map((t, i) =>
                  inTray(i) ? (
                    <button
                      key={t.name}
                      className={"spare face-" + t.kind + (drag && drag.id === i && drag.fromSlot < 0 ? " lifted" : "")}
                      style={{ "--i": i }}
                      onPointerDown={(e) => startDrag(e, i, -1)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          const k = firstFree();
                          if (k >= 0) {
                            takeControl();
                            place(i, k, null);
                          }
                        }
                      }}
                      aria-label={"Add " + t.name + " to the project"}
                    >
                      <Icon name={t.name} size={16} />
                      <span className="mono">{t.name}</span>
                    </button>
                  ) : null,
                )}
                {TILES.every((_, i) => !inTray(i)) && <p className="spares-empty mono">all dropped in</p>}
              </div>
            </aside>

            <div className={"board" + (done ? " done" : "")} ref={board}>
              <div className="board-bar">
                <span className="lights" aria-hidden="true">
                  <i /> <i /> <i />
                </span>
                <span className="board-title mono">my-project / src</span>
                <span className="board-count mono">{placed} / 5 blocks</span>
              </div>

              <div className="board-grid">
                {AREAS.map((a, k) => {
                  const b = shown.current[k];
                  const t = TILES[b];
                  const on = slots[k] !== null;
                  const fly = origin[k] || t.fly;
                  return (
                    <div key={a} className={"cell cell-" + a} ref={(el) => (cells.current[k] = el)}>
                      <span className={"bslot" + (hot === k ? " hot" : "")} aria-hidden="true" />
                      <div
                        className={"tile" + (on ? " in" : "") + (on && last === b ? " land" : "") + (!on && drag && drag.fromSlot === k ? " gone" : "")}
                        style={{ "--fx": fly[0] + "px", "--fy": fly[1] + "px", "--fr": (fly[2] || 0) + "deg", "--i": k }}
                      >
                        <button
                          className={"face face-" + t.kind}
                          onPointerDown={(e) => on && startDrag(e, b, k)}
                          aria-label={t.name + ": " + t.sub}
                        >
                          <Face t={t} i={b} />
                        </button>
                      </div>
                    </div>
                  );
                })}

                <div className="cell cell-y">
                  <div className="yours" aria-hidden="true">
                    <span className="mono y-file">main.go</span>
                    <span className="mono y-note">your code, the part that is yours</span>
                    <span className="y-lines">
                      <i style={{ "--w": "72%" }} />
                      <i style={{ "--w": "46%" }} />
                      <i style={{ "--w": "60%" }} />
                    </span>
                  </div>
                </div>

                <div className="cell cell-t">
                  <div className="term mono" aria-live="polite">
                    {done ? (
                      <>
                        <span className="term-line">
                          <b>$</b> go test ./...
                        </span>
                        <span className="term-ok">
                          <i aria-hidden="true">✓</i> 5 blocks · tests passing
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
                        <span className="term-hint">
                          {placed} of 5 · {5 - placed} to go
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="term-line">
                          <b>$</b> infra add
                        </span>
                        <span className="term-hint">drop a block on a dashed slot</span>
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
          ref={ghost}
          className={"drag-ghost face face-" + TILES[drag.id].kind + (drag.grown ? " grown" : "")}
          style={{ left: drag.x, top: drag.y, width: drag.w, height: drag.h }}
          aria-hidden="true"
        >
          <Face t={TILES[drag.id]} i={drag.id} />
        </div>
      )}
    </section>
  );
}
