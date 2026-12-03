import { useRef, useState } from "react";

// State for a group of windows: which are closed, which are minimised, which
// is zoomed, and which was touched last (so it sits on top).
export function useWindows() {
  const [state, setState] = useState({});
  const zRef = useRef(20);

  const patch = (id, p) => setState((s) => ({ ...s, [id]: { ...s[id], ...p } }));

  return {
    get: (id) => state[id] || {},
    close: (id) => patch(id, { closed: true, min: false, zoom: false }),
    minimize: (id) => patch(id, { min: true, zoom: false }),
    restore: (id) => patch(id, { min: false, closed: false }),
    toggleZoom: (id) => patch(id, { zoom: !(state[id] && state[id].zoom), min: false }),
    front: (id) => {
      zRef.current += 1;
      patch(id, { z: zRef.current });
    },
    // anything the tray should offer back
    away: () =>
      Object.keys(state)
        .filter((k) => state[k].min || state[k].closed)
        .map((k) => ({ id: k, closed: !!state[k].closed })),
  };
}
