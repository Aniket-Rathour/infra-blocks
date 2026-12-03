import { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Edges, Environment, Lightformer, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { BLOCK_NAMES, layoutFor, makeTimeline } from "./timeline.js";

const BG = "#f4f4f1";
const FONT = '"JetBrains Mono", ui-monospace, monospace';

// Clear glass with the faintest tint of colour, and a small pale core so the
// colour has something to travel through. These are the only colour on the page.
const BLOCKS = [
  { tint: "#c9d3e6", glow: "#eef2fa", lang: "go", kind: "metal" }, // AUTH       brushed steel
  { tint: "#c9d3e6", glow: "#eef2fa", lang: "go", kind: "glass" }, // SECURITY   clear glass
  { tint: "#c9d3e6", glow: "#eef2fa", lang: "ts", kind: "black" }, // RATE LIMIT piano black (the one that moves)
  { tint: "#c9d3e6", glow: "#eef2fa", lang: "go", kind: "wood" }, // LOGS       light maple
  { tint: "#c9d3e6", glow: "#eef2fa", lang: "ts", kind: "white" }, // RETRY      white ceramic
];

// Loose blocks that wait on the table beside the one that gets picked up.
const SPARE = [
  { name: "CACHE", kind: "wood", tint: "#c9d3e6", lang: "ts", dx: -1.7, dz: 0.1, ry: 0.18 },
  { name: "QUEUE", kind: "glass", tint: "#c9d3e6", glow: "#eef2fa", lang: "go", dx: -0.6, dz: 1.5, ry: -0.12 },
  { name: "CORS", kind: "metal", tint: "#c9d3e6", lang: "go", dx: 1.0, dz: 1.15, ry: 0.1 },
  { name: "JWT", kind: "black", tint: "#c9d3e6", lang: "ts", dx: -1.45, dz: -1.35, ry: -0.2 },
];

// Light maple: long soft grain with a few darker rings, drawn once.
function useWood() {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#ead8b4";
    ctx.fillRect(0, 0, 512, 512);
    let s = 11;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 160; i++) {
      const y = r() * 512;
      ctx.strokeStyle = "rgba(150,108,60," + (0.04 + r() * 0.12) + ")";
      ctx.lineWidth = 0.6 + r() * 2.2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= 512; x += 64) ctx.lineTo(x, y + Math.sin(x * 0.02 + i) * (3 + r() * 5));
      ctx.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, []);
}

// Brushed metal: fine streaks that break up the reflection.
function useBrushed() {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#4a4a4a";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1400; i++) {
      const v = 60 + Math.random() * 70;
      ctx.fillStyle = "rgb(" + v + "," + v + "," + v + ")";
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 30 + Math.random() * 90, 1);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }, []);
}

function BlockBody({ style }) {
  const wood = useWood();
  const brushed = useBrushed();
  if (style.kind === "metal")
    return <meshPhysicalMaterial color="#dfe3e8" metalness={1} roughness={0.5} roughnessMap={brushed} bumpMap={brushed} bumpScale={0.15} envMapIntensity={1.9} />;
  if (style.kind === "wood")
    return <meshPhysicalMaterial map={wood} roughness={0.55} clearcoat={0.25} clearcoatRoughness={0.4} envMapIntensity={0.6} />;
  if (style.kind === "black")
    return <meshPhysicalMaterial color="#0e0f11" roughness={0.16} clearcoat={1} clearcoatRoughness={0.06} envMapIntensity={1.4} />;
  if (style.kind === "white")
    return <meshPhysicalMaterial color="#fbfbf9" roughness={0.32} clearcoat={0.8} clearcoatRoughness={0.2} />;
  return (
    <meshPhysicalMaterial
      color="#ffffff"
      transmission={1}
      thickness={1.2}
      ior={1.45}
      roughness={0.05}
      attenuationColor={style.tint}
      attenuationDistance={1.05}
      clearcoat={1}
      clearcoatRoughness={0.03}
      envMapIntensity={1.6}
      iridescence={0.35}
      specularIntensity={1}
    />
  );
}

// A canvas texture that redraws once web fonts arrive.
function useCanvasTexture(w, h, draw, repeat) {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (repeat) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeat, repeat);
    }
    return t;
  }, [w, h, repeat]);
  useEffect(() => {
    const run = () => {
      const c = tex.image;
      const ctx = c.getContext("2d");
      ctx.clearRect(0, 0, c.width, c.height);
      draw(ctx, c.width, c.height);
      tex.needsUpdate = true;
    };
    run();
    if (document.fonts?.ready) document.fonts.ready.then(run).catch(() => {});
  }, [tex, draw]);
  return tex;
}

function BlockMesh({ index, name, style, setRef }) {
  const dark = style.kind === "black";
  const drawTop = useMemo(
    () => (ctx, w, h) => {
      ctx.shadowColor = dark ? "rgba(255,255,255,0.2)" : "rgba(0,0,0,0.25)";
      ctx.shadowBlur = 10;
      ctx.fillStyle = dark ? "#f4f4f1" : "#17181b";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.font = "500 36px " + FONT;
      ctx.globalAlpha = 0.75;
      ctx.fillText(String(index + 1).padStart(2, "0"), 34, 30);
      ctx.textAlign = "right";
      ctx.fillText(style.lang, w - 34, 30);
      ctx.globalAlpha = 1;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      let size = 108;
      ctx.font = "600 " + size + "px " + FONT;
      const maxW = w - 84;
      const tw = ctx.measureText(name).width;
      if (tw > maxW) {
        size = Math.floor(size * (maxW / tw));
        ctx.font = "600 " + size + "px " + FONT;
      }
      ctx.fillText(name, w / 2, h / 2 + 6);
    },
    [index, name, style, dark],
  );
  const drawFront = useMemo(
    () => (ctx, w, h) => {
      ctx.shadowColor = dark ? "rgba(0,0,0,0.6)" : "rgba(255,255,255,0.6)";
      ctx.shadowBlur = 8;
      ctx.fillStyle = dark ? "#f4f4f1" : "#17181b";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.font = "600 64px " + FONT;
      ctx.fillText(name, 40, h / 2);
    },
    [name, dark],
  );
  const top = useCanvasTexture(512, 512, drawTop);
  const front = useCanvasTexture(512, 512, drawFront);

  return (
    <group ref={setRef}>
      <RoundedBox args={[1, 1, 1]} radius={0.1} smoothness={6} castShadow>
        <BlockBody style={style} />
        <Edges threshold={20} color={style.kind === "glass" ? "#566073" : style.kind === "black" ? "#5a5d63" : "#9aa0ab"} lineWidth={style.kind === "glass" ? 1.3 : 0.8} />
      </RoundedBox>
      {style.kind === "glass" && (
        <RoundedBox args={[0.46, 0.46, 0.46]} radius={0.08} smoothness={4}>
          <meshStandardMaterial color={style.glow} emissive={style.tint} emissiveIntensity={0.55} roughness={0.35} />
        </RoundedBox>
      )}
      <mesh position={[0, 0.5025, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={10}>
        <planeGeometry args={[0.84, 0.84]} />
        <meshBasicMaterial map={top} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, 0.5025]} renderOrder={10}>
        <planeGeometry args={[0.84, 0.84]} />
        <meshBasicMaterial map={front} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

// The floor is clear: it only catches shadows, with a huge tilted word lying on it
// like the poster this page borrows from. The page behind shows through.
function Floor({ x, z }) {
  const draw = useMemo(
    () => (ctx, w, h) => {
      ctx.fillStyle = "#101113";
      ctx.font = "400 900px Anton, Impact, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("SHIP", w / 2, h / 2 + 40);
    },
    [],
  );
  const tex = useCanvasTexture(2048, 1024, draw);
  return (
    <group>
      <mesh position={[x, 0.004, z + 2.6]} rotation={[-Math.PI / 2, 0, 0.3]}>
        <planeGeometry args={[8.4, 4.2]} />
        <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.012, -6]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[80, 90]} />
        <shadowMaterial transparent opacity={0.26} depthWrite={false} />
      </mesh>
    </group>
  );
}

// The dashed outline where the project is built, in a sapphire-to-rose line.
function Plate({ x, z }) {
  const draw = useMemo(
    () => (ctx, w, h) => {
      ctx.strokeStyle = "#111214";
      ctx.lineWidth = 4;
      ctx.setLineDash([24, 16]);
      ctx.beginPath();
      ctx.roundRect(46, 40, w - 92, h - 130, 34);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#111214";
      ctx.font = "500 34px " + FONT;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("PROJECT", w / 2, h - 52);
    },
    [],
  );
  const tex = useCanvasTexture(1024, 512, draw);
  return (
    <group position={[x, 0, z + 0.25]}>
      <RoundedBox args={[4.9, 0.14, 2.45]} radius={0.05} smoothness={4} position={[0, -0.05, 0]} receiveShadow castShadow>
        <meshPhysicalMaterial color="#fbfbf9" roughness={0.3} clearcoat={0.6} clearcoatRoughness={0.2} />
      </RoundedBox>
      <mesh position={[0, 0.026, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.9, 2.45]} />
        <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------- the hand

const SKIN = "#e9e7e2";
const NAIL = "#faf9f7";

function useSkinBump() {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9000; i++) {
      const v = 110 + Math.random() * 50;
      ctx.fillStyle = "rgb(" + v + "," + v + "," + v + ")";
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 1.6, 1.6);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 3);
    return t;
  }, []);
}

function Skin({ bump }) {
  return (
    <meshPhysicalMaterial
      color={SKIN}
      roughness={0.5}
      bumpMap={bump}
      bumpScale={1.4}
      sheen={0.7}
      sheenColor="#ffffff"
      sheenRoughness={0.55}
    />
  );
}

function Seg({ len, r, bump, nail }) {
  return (
    <group>
      <mesh castShadow position={[0, 0, -len / 2]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 1]}>
        <capsuleGeometry args={[r, Math.max(0.01, len - 2 * r), 8, 18]} />
        <Skin bump={bump} />
      </mesh>
      {nail && (
        <mesh position={[0, r * 0.82, -len * 0.7]} scale={[r * 0.78, r * 0.2, len * 0.3]}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshPhysicalMaterial color={NAIL} roughness={0.22} clearcoat={1} clearcoatRoughness={0.1} />
        </mesh>
      )}
    </group>
  );
}

function Finger({ x, z = -0.58, lens, r, yaw = 0, joints, id, bump }) {
  joints[id] = joints[id] || {};
  const j = joints[id];
  const [l1, l2, l3] = lens;
  return (
    <group position={[x, 0, z]} rotation={[0, yaw, 0]}>
      <mesh castShadow>
        <sphereGeometry args={[r * 1.04, 16, 12]} />
        <Skin bump={bump} />
      </mesh>
      <group ref={(el) => (j.a = el)}>
        <Seg len={l1} r={r} bump={bump} />
        <group position={[0, 0, -l1]} ref={(el) => (j.b = el)}>
          <mesh castShadow>
            <sphereGeometry args={[r * 0.97, 14, 10]} />
            <Skin bump={bump} />
          </mesh>
          <Seg len={l2} r={r * 0.93} bump={bump} nail={!l3} />
          {l3 ? (
            <group position={[0, 0, -l2]} ref={(el) => (j.c = el)}>
              <mesh castShadow>
                <sphereGeometry args={[r * 0.9, 14, 10]} />
                <Skin bump={bump} />
              </mesh>
              <Seg len={l3} r={r * 0.86} bump={bump} nail />
            </group>
          ) : null}
        </group>
      </group>
    </group>
  );
}

const FINGERS = [
  { x: -0.4, lens: [0.45, 0.3, 0.25], r: 0.092, w: 0.95 },
  { x: -0.135, lens: [0.5, 0.33, 0.27], r: 0.098, w: 1 },
  { x: 0.135, lens: [0.47, 0.31, 0.26], r: 0.094, w: 1 },
  { x: 0.4, lens: [0.38, 0.25, 0.21], r: 0.08, w: 0.9 },
];

function Hand({ stateRef }) {
  const root = useRef();
  const joints = useMemo(() => ({}), []);
  const bump = useSkinBump();

  useFrame(({ clock }) => {
    const s = stateRef.current;
    if (!s || !root.current) return;
    const t = clock.elapsedTime;
    const idle = Math.sin(t * 1.3) * 0.04 * (1 - Math.min(1, s.p / 0.05));
    root.current.position.set(s.hand.x, s.hand.y + idle, s.hand.z);
    const wiggle = (1 - Math.min(1, s.p / 0.05)) * 0.05;
    FINGERS.forEach((f, i) => {
      const j = joints["f" + i];
      if (!j || !j.a) return;
      const c = Math.min(1, s.hand.curl * f.w + Math.sin(t * 2 + i) * wiggle);
      j.a.rotation.x = -(0.1 + c * 1.42);
      j.b.rotation.x = -(0.16 + c * 0.42);
      j.c.rotation.x = -(0.08 + c * 0.3);
    });
    const th = joints.thumb;
    if (th && th.a) {
      const c = Math.min(1, s.hand.curl);
      th.a.rotation.x = -(0.08 + c * 1.1);
      th.b.rotation.x = -(0.12 + c * 0.45);
      th.c.rotation.x = -(0.06 + c * 0.3);
    }
  });

  return (
    <group ref={root} rotation={[0, Math.PI - 0.55, 0]}>
      {/* palm and back of the hand */}
      <RoundedBox args={[1.1, 0.27, 1.18]} radius={0.12} smoothness={5} castShadow>
        <Skin bump={bump} />
      </RoundedBox>
      <mesh castShadow position={[0.4, -0.02, -0.1]} scale={[0.36, 0.17, 0.46]}>
        <sphereGeometry args={[1, 20, 16]} />
        <Skin bump={bump} />
      </mesh>
      {[-0.4, -0.135, 0.135, 0.4].map((x) => (
        <mesh key={x} castShadow position={[x, 0.1, -0.52]} scale={[0.1, 0.07, 0.1]}>
          <sphereGeometry args={[1, 12, 10]} />
          <Skin bump={bump} />
        </mesh>
      ))}
      {FINGERS.map((f, i) => (
        <Finger key={i} id={"f" + i} x={f.x} lens={f.lens} r={f.r} joints={joints} bump={bump} />
      ))}
      <Finger id="thumb" x={0.62} z={-0.12} yaw={-0.34} lens={[0.34, 0.3, 0.24]} r={0.112} joints={joints} bump={bump} />
      {/* wrist, a white shirt cuff and a charcoal sleeve rising away from the table */}
      <group position={[0, 0.02, 0.58]} rotation={[-0.5, 0, 0]}>
        <mesh castShadow position={[0, 0, 0.42]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.3, 0.36, 0.84, 32]} />
          <Skin bump={bump} />
        </mesh>
        <mesh castShadow position={[0, 0, 0.9]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.46, 0.46, 0.34, 40]} />
          <meshStandardMaterial color="#f6f5f2" roughness={0.78} />
        </mesh>
        <mesh castShadow position={[0, 0, 5.2]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.62, 0.84, 8.2, 40]} />
          <meshPhysicalMaterial color="#141517" roughness={0.8} sheen={0.5} sheenColor="#555963" sheenRoughness={0.6} />
        </mesh>
      </group>
    </group>
  );
}

function Scene({ progress, hoverRef }) {
  const { size, camera } = useThree();
  const aspect = size.width / size.height;
  const layout = useMemo(() => layoutFor(aspect), [aspect]);
  const timeline = useMemo(() => makeTimeline(layout), [layout]);
  const blockRefs = useRef([]);
  const handState = useRef({ p: 0, hand: { x: 0, y: 5, z: 0, curl: 0 } });
  const lifts = useRef([0, 0, 0, 0, 0]);
  const smoothP = useRef(0);
  const mouse = useRef({ x: 0, y: 0, sx: 0, sy: 0 });

  // a slight parallax: the camera leans toward the pointer
  useEffect(() => {
    const move = (e) => {
      mouse.current.x = e.clientX / window.innerWidth - 0.5;
      mouse.current.y = e.clientY / window.innerHeight - 0.5;
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);

  useEffect(() => {
    camera.position.set(0, 8.4, 9.8);
    camera.zoom = layout.zoom;
    camera.lookAt(0, 0, layout.lookZ);
    // slide the whole table toward the lower right so the left stays free for the headline
    camera.setViewOffset(size.width, size.height, -size.width * layout.shiftX, -size.height * layout.shiftY, size.width, size.height);
    camera.updateProjectionMatrix();
  }, [camera, layout, size.width, size.height]);

  useFrame((_, delta) => {
    const m = mouse.current;
    m.sx += (m.x - m.sx) * (1 - Math.exp(-delta * 3));
    m.sy += (m.y - m.sy) * (1 - Math.exp(-delta * 3));
    camera.position.x = m.sx * 1.1;
    camera.position.y = 8.4 - m.sy * 0.7;
    camera.lookAt(0, 0, layout.lookZ);
    const target = progress.current;
    smoothP.current += (target - smoothP.current) * (1 - Math.exp(-delta * 7));
    const p = smoothP.current;
    handState.current.p = p;
    handState.current.hand = timeline.hand(p);
    const bs = timeline.blocks(p);
    const now = performance.now();
    bs.forEach((b, i) => {
      const g = blockRefs.current[i];
      if (!g) return;
      const hovering = hoverRef.current === i && !b.held;
      lifts.current[i] += ((hovering ? 0.26 : 0) - lifts.current[i]) * (1 - Math.exp(-delta * 10));
      const bob = b.held ? 0 : Math.sin(now / 900 + i * 1.7) * 0.012;
      g.position.set(b.x, b.y + lifts.current[i] + bob, b.z);
      g.rotation.y = hovering ? Math.sin(now / 600) * 0.07 : 0;
    });
  });

  return (
    <>
      <Floor x={layout.project.x + 0.3} z={layout.project.z} />
      <Plate x={layout.project.x} z={layout.project.z} />
      {BLOCK_NAMES.map((name, i) => (
        <BlockMesh key={name} index={i} name={name} style={BLOCKS[i]} setRef={(el) => (blockRefs.current[i] = el)} />
      ))}
      {SPARE.map((s, i) => (
        <group key={s.name} position={[layout.home.x + s.dx, 0.5, layout.home.z + s.dz]} rotation={[0, s.ry, 0]}>
          <BlockMesh index={5 + i} name={s.name} style={s} />
        </group>
      ))}
      <Hand stateRef={handState} />
    </>
  );
}

export default function HeroScene({ progress, hoverRef, active = true }) {
  return (
    <Canvas
      className="hero-canvas"
      shadows="soft"
      dpr={[1, 1.75]}
      frameloop={active ? "always" : "never"}
      camera={{ fov: 34, position: [0, 8.4, 9.8], near: 0.5, far: 60 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
    >
      <hemisphereLight args={["#ffffff", "#c9ced4", 0.5]} />
      <directionalLight
        position={[-6, 10, 7]}
        intensity={3.1}
        color="#ffffff"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
        shadow-camera-near={1}
        shadow-camera-far={40}
        shadow-bias={-0.0004}
        shadow-radius={8}
      />
      <Suspense fallback={null}>
        <Environment resolution={512}>
          <Lightformer form="rect" intensity={0.6} position={[0, 12, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[40, 40, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={0.45} position={[0, 4, 14]} scale={[40, 14, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={0.4} position={[0, 4, -14]} scale={[40, 14, 1]} color="#eef2ff" />
          <Lightformer form="rect" intensity={0.5} position={[-14, 4, 0]} rotation={[0, Math.PI / 2, 0]} scale={[30, 14, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={0.5} position={[14, 4, 0]} rotation={[0, -Math.PI / 2, 0]} scale={[30, 14, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={0.5} position={[0, -6, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[40, 40, 1]} color="#d6dbe4" />
          <Lightformer form="rect" intensity={6} position={[-5, 7, 4]} scale={[10, 1.6, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={5} position={[7, 4, 5]} scale={[1.2, 8, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={3} position={[-7, 3, 5]} scale={[1, 7, 1]} color="#ffffff" />
        </Environment>
        <Scene progress={progress} hoverRef={hoverRef} />
      </Suspense>
    </Canvas>
  );
}
