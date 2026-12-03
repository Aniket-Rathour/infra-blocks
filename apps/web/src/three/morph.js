import { smooth } from "../lib/scroll.js";

// Where each scroll position sits between shapes. Shape 0 are the tiles
// (blocks), 2 the orbits (tools around a project) and 4 the sphere (shipped).
// The flat stretches hold a shape still while its message is on screen.
const KEYS = [
  [0.0, 0.0],
  [0.2, 0.0],
  [0.42, 2.0],
  [0.56, 2.0],
  [0.76, 4.0],
  [1.0, 4.0],
];

export function morphAt(p) {
  for (let i = 0; i < KEYS.length - 1; i++) {
    const [p0, m0] = KEYS[i];
    const [p1, m1] = KEYS[i + 1];
    if (p <= p1) {
      if (m0 === m1) return m0;
      return m0 + (m1 - m0) * smooth(p0, p1, p);
    }
  }
  return 4;
}
