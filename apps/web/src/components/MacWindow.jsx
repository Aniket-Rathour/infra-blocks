import { useRef, useState } from "react";
import { useWindows } from "../lib/windows.js";
import "./MacWindow.css";

// A window that behaves like one. Drag it by the title bar. Red closes it,
// yellow minimises it, green zooms it. Double-click the bar to zoom.
//
// Pass `wm` (from useWindows) when the group has a tray that shows minimised
// windows. Without it the window shades up to its title bar instead.
export default function MacWindow({ id, wm, title, className = "", children }) {
  const local = useWindows();
  const tray = !!wm;
  const w = wm || local;
  const s = w.get(id);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const drag = useRef(null);

  const onDown = (e) => {
    if (e.target.closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y };
    setDragging(true);
    w.front(id);
  };
  const onMove = (e) => {
    if (!drag.current) return;
    setPos({ x: drag.current.ox + e.clientX - drag.current.sx, y: drag.current.oy + e.clientY - drag.current.sy });
  };
  const onUp = () => {
    drag.current = null;
    setDragging(false);
  };

  const hidden = s.min && tray;
  const shaded = s.min && !tray;

  return (
    <div
      className={"mw" + (hidden ? " is-hidden" : "") + (s.closed ? " is-closed" : "")}
      style={{ zIndex: s.z || 1 }}
      onPointerDown={() => w.front(id)}
    >
      <div className="mw-clip">
        {!s.closed && (
          <div
            className={"mw-box " + className + (dragging ? " dragging" : "") + (s.zoom ? " zoomed" : "") + (shaded ? " shaded" : "")}
            style={{ transform: "translate3d(" + pos.x + "px," + pos.y + "px,0)" }}
          >
            <div
              className="mw-bar win-bar"
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onDoubleClick={() => w.toggleZoom(id)}
            >
              <span className="mw-lights">
                <button className="l-red" aria-label={"Close " + title} onClick={() => w.close(id)}>
                  <i>×</i>
                </button>
                <button className="l-yellow" aria-label={"Minimise " + title} onClick={() => (shaded ? w.restore(id) : w.minimize(id))}>
                  <i>−</i>
                </button>
                <button className="l-green" aria-label={"Zoom " + title} onClick={() => w.toggleZoom(id)}>
                  <i>+</i>
                </button>
              </span>
              <span className="win-title">{title}</span>
            </div>
            <div className="mw-body">{children}</div>
          </div>
        )}
        {s.closed && (
          <button className="mw-ghost mono" onClick={() => w.restore(id)}>
            <span>{title}</span>
            <b>Reopen</b>
          </button>
        )}
      </div>
    </div>
  );
}

// The strip of minimised and closed windows. Click one to bring it back.
export function WindowTray({ wm, labels }) {
  const away = wm.away();
  // nothing is minimised: nothing to show (a hint here was only noise)
  if (!away.length) return null;
  return (
    <div className="tray mac has" aria-live="polite">
      <span className="tray-label mono">Minimised</span>
      {away.map((a) => (
        <button key={a.id} className={"tray-chip mono" + (a.closed ? " closed" : "")} onClick={() => wm.restore(a.id)}>
          <i />
          {labels[a.id] || a.id}
          <small>{a.closed ? "closed · reopen" : "restore"}</small>
        </button>
      ))}
    </div>
  );
}
