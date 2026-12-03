// The choreography of the hero: one block waits on the table, a hand picks it
// up as you scroll and sets it into a project that is already half built.
//
// Everything is a pure function of scroll progress p (0 to 1), so scrolling
// forward and back always shows the same thing.

import { smooth } from "../lib/scroll.js";

const GRIP = 1.3; // palm height when it rests on a block that sits on the table
const HOVER = 2.5;
const CARRY = 2.9; // clears the low column the hand passes over
const BLOCK_DROP = GRIP - 0.5; // a carried block hangs this far below the palm

// The hand holds a block from above: palm on the lid, fingers over the front
// edge and down its face, thumb down the side. So the palm sits a little off
// the block's centre (in the hand's own frame), and the block turns with it.
const YAW_PICK = Math.PI - 0.55; // how the hand comes in over the table
const YAW_PLACE = Math.PI; // square to the project
const OFF_X = -0.1;
const OFF_Z = -0.1;
const GAP = 1.22; // spacing between blocks in the project

export const BLOCK_NAMES = ["AUTH", "SECURITY", "RATE LIMIT", "LOGS", "RETRY"];
const MOVER = 2; // RATE LIMIT is the block that gets carried

// Where things sit for a given screen shape.
const mix = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t));

// The scene lives in a window, so this is about the window's shape: a narrow
// window gets a tight layout, a wide one spreads the block and the project
// apart so the hand has room to travel.
export function layoutFor(aspect) {
  if (aspect < 1.1) {
    return {
      home: { x: -1.5, z: 2.2 },
      project: { x: 0.1, z: -1.0 },
      zoom: Math.max(0.4, Math.min(0.8, aspect * 0.8)),
      lookZ: 0.4,
      shiftX: 0,
      shiftY: 0.03,
    };
  }
  const t = (aspect - 1.1) / 1.3; // 0 at a squarish window, 1 at a very wide one
  return {
    home: { x: mix(-2.0, -4.1, t), z: mix(1.6, 1.0, t) },
    project: { x: mix(1.2, 3.5, t), z: 0.3 },
    zoom: mix(0.62, 1.1, t),
    lookZ: 0.5,
    shiftX: 0,
    shiftY: mix(0.02, 0.05, t),
  };
}

export function makeTimeline(L) {
  const A = L.home;
  const P = L.project;
  const T = { x: P.x, z: P.z }; // the middle slot on the second row
  // t, x, y, z (where the block's centre is under the palm), curl, yaw, tag
  const K = [
    [0.0, A.x + 3.6, 3.6, A.z - 3.4, 0.25, YAW_PICK],
    [0.1, A.x + 0.1, HOVER, A.z, 0.2, YAW_PICK],
    [0.24, A.x, GRIP, A.z, 0.2, YAW_PICK],
    [0.32, A.x, GRIP, A.z, 1, YAW_PICK, "grab"],
    [0.44, A.x, CARRY, A.z, 1, YAW_PICK],
    [0.68, T.x, CARRY, T.z, 1, YAW_PLACE],
    [0.8, T.x, GRIP + 1, T.z, 1, YAW_PLACE],
    [0.86, T.x, GRIP + 1, T.z, 0.1, YAW_PLACE, "release"],
    [0.93, T.x, CARRY, T.z, 0.1, YAW_PLACE],
    [1.0, T.x + 5, 4.8, T.z - 5, 0.3, YAW_PLACE],
  ].map(([t, x, y, z, curl, yaw, tag]) => ({ t, x, y, z, curl, yaw, tag }));

  const tGrab = K.find((k) => k.tag === "grab").t;
  const tRelease = K.find((k) => k.tag === "release").t;

  const hand = (p) => {
    p = Math.min(1, Math.max(0, p));
    let i = 0;
    while (i < K.length - 2 && p > K[i + 1].t) i++;
    const a = K[i];
    const b = K[i + 1];
    const e = smooth(a.t, b.t, p);
    const yaw = a.yaw + (b.yaw - a.yaw) * e;
    const cx = a.x + (b.x - a.x) * e;
    const cz = a.z + (b.z - a.z) * e;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    return {
      cx,
      cz,
      x: cx + OFF_X * c + OFF_Z * s,
      y: a.y + (b.y - a.y) * e,
      z: cz - OFF_X * s + OFF_Z * c,
      curl: a.curl + (b.curl - a.curl) * e,
      yaw,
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
      if (id !== MOVER) return { ...f, ry: 0, held: false };
      if (p < tGrab) return { x: A.x, y: 0.5, z: A.z, ry: YAW_PICK - Math.PI, held: false };
      if (p < tRelease) return { x: h.cx, y: h.y - BLOCK_DROP, z: h.cz, ry: h.yaw - Math.PI, held: true };
      return { x: T.x, y: 1.5, z: T.z, ry: YAW_PLACE - Math.PI, held: false };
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
