import { smooth } from "../lib/scroll.js";

// Where each scroll position sits between shapes. Flat stretches hold a shape
// still long enough to read it.
const KEYS = [
  [0.0, 0.0],
  [0.1, 0.0],
  [0.27, 1.0],
  [0.34, 1.0],
  [0.5, 2.0],
  [0.56, 2.0],
  [0.7, 3.0],
  [0.76, 3.0],
  [0.9, 4.0],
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

