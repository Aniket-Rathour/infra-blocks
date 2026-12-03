// The choreography of the hero: one block waits on the table, a hand picks it
// up as you scroll and sets it into a project that is already half built.
//
// Everything is a pure function of scroll progress p (0 to 1), so scrolling
// forward and back always shows the same thing.

import { smooth } from "../lib/scroll.js";

const GRIP = 1.22; // palm height when it rests on a block that sits on the table
const HOVER = 2.5;
const CARRY = 2.8; // clears the low column the hand passes over
const BLOCK_DROP = 0.72; // a carried block hangs this far below the palm
const GAP = 1.08; // spacing between blocks in the project

export const BLOCK_NAMES = ["AUTH", "SECURITY", "RATE LIMIT", "LOGS", "RETRY"];
const MOVER = 2; // RATE LIMIT is the block that gets carried

// Where things sit for a given screen shape.
const mix = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t));

// Where things sit for a given window shape. The table slides toward the lower
// right on wide windows, and drops lower and smaller as the window narrows, so
// it always fills the bottom and never crowds the headline.
export function layoutFor(aspect) {
  if (aspect < 0.9) {
    return {
      home: { x: -1.6, z: 2.3 },
      project: { x: 0.2, z: -1.0 },
      zoom: Math.max(0.5, Math.min(1, aspect * 1.02)),
      lookZ: 0.4,
      shiftX: 0,
      shiftY: 0.2,
    };
  }
  const t = (aspect - 1.0) / 0.75; // 0 at a squarish window, 1 at a wide one
  return {
    home: { x: -2.7, z: 1.0 },
    project: { x: 2.1, z: 0.3 },
    zoom: Math.max(0.62, Math.min(1, aspect / 1.6)) * mix(0.86, 0.98, t),
    lookZ: 0.5,
    shiftX: mix(0.05, 0.16, t),
    shiftY: mix(0.2, 0.09, t),
  };
}

export function makeTimeline(L) {
  const A = L.home;
  const P = L.project;
  const T = { x: P.x, z: P.z }; // the middle slot on the second row
  // t, x, y, z, curl, tag
  const K = [
    [0.0, A.x - 0.2, 2.45, A.z - 0.9, 0.25],
    [0.1, A.x, HOVER, A.z, 0.2],
    [0.24, A.x, GRIP, A.z, 0.2],
    [0.32, A.x, GRIP, A.z, 1, "grab"],
    [0.44, A.x, CARRY, A.z, 1],
    [0.68, T.x, CARRY, T.z, 1],
    [0.8, T.x, GRIP + 1, T.z, 1],
    [0.86, T.x, GRIP + 1, T.z, 0.15, "release"],
    [0.93, T.x, CARRY, T.z, 0.15],
    [1.0, T.x + 5, 4.8, T.z - 5, 0.3],
  ].map(([t, x, y, z, curl, tag]) => ({ t, x, y, z, curl, tag }));

  const tGrab = K.find((k) => k.tag === "grab").t;
  const tRelease = K.find((k) => k.tag === "release").t;

  const hand = (p) => {
    p = Math.min(1, Math.max(0, p));
    let i = 0;
    while (i < K.length - 2 && p > K[i + 1].t) i++;
    const a = K[i];
    const b = K[i + 1];
    const e = smooth(a.t, b.t, p);
    return {
      x: a.x + (b.x - a.x) * e,
      y: a.y + (b.y - a.y) * e,
      z: a.z + (b.z - a.z) * e,
      curl: a.curl + (b.curl - a.curl) * e,
    };
  };

  // The project as it already stands: three blocks on the floor, one on top of the right-hand one.
  const fixed = [
    { x: P.x - GAP, y: 0.5, z: P.z }, // 0 AUTH
    { x: P.x, y: 0.5, z: P.z }, // 1 SECURITY
    null, // 2 RATE LIMIT moves
    { x: P.x + GAP, y: 1.5, z: P.z }, // 3 LOGS (on top of RETRY)
    { x: P.x + GAP, y: 0.5, z: P.z }, // 4 RETRY
  ];

  const blocks = (p) => {
    const h = hand(p);
    return fixed.map((f, id) => {
      if (id !== MOVER) return { ...f, held: false };
      if (p < tGrab) return { x: A.x, y: 0.5, z: A.z, held: false };
      if (p < tRelease) return { x: h.x, y: h.y - BLOCK_DROP, z: h.z, held: true };
      return { x: T.x, y: 1.5, z: T.z, held: false };
    });
  };

  return { hand, blocks };
}

export function statusAt(p) {
  if (p < 0.08) return { text: "1 block on the table", placed: 4 };
  if (p < 0.34) return { text: "Picking up RATE LIMIT", placed: 4 };
  if (p < 0.86) return { text: "Carrying it to the project", placed: 4 };
  return { text: "Placed. The project is complete", placed: 5 };
}
