import { useEffect, useState } from "react";
import "./Toast.css";

// toast("Copied") from anywhere; <Toasts /> once at the root shows them.
const listeners = new Set();
let nextId = 1;

export function toast(text, opts = {}) {
  const t = { id: nextId++, text, sub: opts.sub, icon: opts.icon || "✓" };
  listeners.forEach((l) => l(t));
}

export default function Toasts() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const on = (t) => {
      setItems((s) => [...s.slice(-2), t]);
      setTimeout(() => setItems((s) => s.filter((x) => x.id !== t.id)), 2600);
    };
    listeners.add(on);
    return () => listeners.delete(on);
  }, []);
  return (
    <div className="toasts" aria-live="polite" role="status">
      {items.map((t) => (
        <div key={t.id} className="toast mac-dark">
          <span className="toast-ico" aria-hidden="true">
            {t.icon}
          </span>
          <span>
            {t.text}
            {t.sub && <small className="mono">{t.sub}</small>}
          </span>
        </div>
      ))}
    </div>
  );
}
