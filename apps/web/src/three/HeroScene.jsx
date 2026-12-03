import { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { BLOCK_NAMES, layoutFor, makeTimeline } from "./timeline.js";

const BG = "#f4f4f1";

// Polished finishes: porcelain, piano black, chrome, graphite.
const STYLES = [
  { color: "#fcfcfa", ink: "#111214", lang: "go", metalness: 0, roughness: 0.1, clearcoat: 1 },
  { color: "#0c0c0e", ink: "#f4f4f1", lang: "go", metalness: 0.1, roughness: 0.08, clearcoat: 1 },
  { color: "#e4e8ed", ink: "#111214", lang: "ts", metalness: 1, roughness: 0.12, clearcoat: 0.5 },
  { color: "#3b3e43", ink: "#f4f4f1", lang: "go", metalness: 0.9, roughness: 0.2, clearcoat: 0.8 },
  { color: "#eef0f1", ink: "#111214", lang: "ts", metalness: 0, roughness: 0.1, clearcoat: 1 },
];

const FONT = '"JetBrains Mono", ui-monospace, monospace';

// A canvas texture that redraws once web fonts arrive.
function useCanvasTexture(w, h, draw) {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [w, h]);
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
  const drawTop = useMemo(
    () => (ctx, w, h) => {
      ctx.fillStyle = style.ink;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.font = "500 38px " + FONT;
      ctx.globalAlpha = 0.6;
      ctx.fillText(String(index + 1).padStart(2, "0"), 34, 30);
      ctx.textAlign = "right";
      ctx.fillText(style.lang, w - 34, 30);
      ctx.globalAlpha = 1;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      let size = 112;
      ctx.font = "600 " + size + "px " + FONT;
      const maxW = w - 80;
      const tw = ctx.measureText(name).width;
      if (tw > maxW) {
        size = Math.floor(size * (maxW / tw));
        ctx.font = "600 " + size + "px " + FONT;
      }
      ctx.fillText(name, w / 2, h / 2 + 6);
      ctx.globalAlpha = 0.55;
      ctx.font = "400 30px " + FONT;
      ctx.fillText("infra-blocks", w / 2, h - 52);
    },
    [index, name, style],
  );
  const drawFront = useMemo(
    () => (ctx, w, h) => {
      ctx.fillStyle = style.ink;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.font = "600 70px " + FONT;
      ctx.fillText(name, 40, h / 2);
    },
    [name, style],
  );
  const top = useCanvasTexture(512, 512, drawTop);
  const front = useCanvasTexture(512, 512, drawFront);

  return (
    <group ref={setRef}>
      <RoundedBox args={[1, 1, 1]} radius={0.09} smoothness={5} castShadow receiveShadow>
        <meshPhysicalMaterial
          color={style.color}
          metalness={style.metalness}
          roughness={style.roughness}
          clearcoat={style.clearcoat}
          clearcoatRoughness={0.03}
          envMapIntensity={1.7}
        />
      </RoundedBox>
      <mesh position={[0, 0.5012, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[0.82, 0.82]} />
        <meshStandardMaterial map={top} transparent roughness={0.6} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
      <mesh position={[0, 0, 0.5012]} receiveShadow>
        <planeGeometry args={[0.82, 0.82]} />
        <meshStandardMaterial map={front} transparent roughness={0.6} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
    </group>
  );
}

function Table() {
  const draw = useMemo(
    () => (ctx, w, h) => {
      ctx.fillStyle = "#e9e9e6";
      ctx.fillRect(0, 0, w, h);
      // fine grain
      for (let i = 0; i < 30000; i++) {
        const a = Math.random() * 0.05;
        ctx.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255," + a + ")" : "rgba(30,34,40," + a + ")";
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      // a drafting-mat grid of dots, every half unit
      ctx.fillStyle = "rgba(17,18,20,0.16)";
      const step = w / 52;
      for (let x = step / 2; x < w; x += step) {
        for (let y = step / 2; y < h; y += step) {
          ctx.beginPath();
          ctx.arc(x, y, 2.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
    [],
  );
  const tex = useCanvasTexture(1664, 1920, draw);
  return (
    <RoundedBox args={[26, 0.6, 30]} radius={0.14} smoothness={4} position={[0, -0.3, -8]} receiveShadow>
      <meshStandardMaterial map={tex} roughness={0.9} />
    </RoundedBox>
  );
}

// The dashed outline where the project is built, with its label.
function Plate({ x, z }) {
  const draw = useMemo(
    () => (ctx, w, h) => {
      ctx.strokeStyle = "rgba(17,18,20,0.7)";
      ctx.lineWidth = 6;
      ctx.setLineDash([24, 16]);
      ctx.beginPath();
      ctx.roundRect(36, 30, w - 72, h - 100, 40);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(17,18,20,0.75)";
      ctx.font = "500 38px " + FONT;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("PROJECT", w / 2, h - 34);
    },
    [],
  );
  const tex = useCanvasTexture(1024, 512, draw);
  return (
    <mesh position={[x, 0.006, z + 0.25]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[4.4, 2.2]} />
      <meshStandardMaterial map={tex} transparent roughness={0.9} polygonOffset polygonOffsetFactor={-1} />
    </mesh>
  );
}

const SKIN = "#c8ccd2";

function Seg({ len, r }) {
  return (
    <mesh castShadow position={[0, 0, -len / 2]} rotation={[Math.PI / 2, 0, 0]}>
      <capsuleGeometry args={[r, Math.max(0.01, len - 2 * r), 6, 14]} />
      <meshStandardMaterial color={SKIN} roughness={0.6} />
    </mesh>
  );
}

function Finger({ x, z = -0.58, lens, r = 0.1, yaw = 0, joints, id }) {
  joints[id] = joints[id] || {};
  const j = joints[id];
  return (
    <group position={[x, 0, z]} rotation={[0, yaw, 0]}>
      <group ref={(el) => (j.a = el)}>
        <Seg len={lens[0]} r={r} />
        <group position={[0, 0, -lens[0]]} ref={(el) => (j.b = el)}>
          <Seg len={lens[1]} r={r * 0.94} />
          {lens[2] ? (
            <group position={[0, 0, -lens[1]]} ref={(el) => (j.c = el)}>
              <Seg len={lens[2]} r={r * 0.88} />
            </group>
          ) : null}
        </group>
      </group>
    </group>
  );
}

const FINGERS = [
  { x: -0.4, lens: [0.44, 0.33, 0.27], w: 0.95 },
  { x: -0.135, lens: [0.5, 0.37, 0.29], w: 1 },
  { x: 0.135, lens: [0.47, 0.35, 0.28], w: 1 },
  { x: 0.4, lens: [0.4, 0.3, 0.24], w: 0.88 },
];

// A pale mannequin hand. Fingers are three jointed segments; "curl" 0..1 closes them.
function Hand({ stateRef }) {
  const root = useRef();
  const joints = useMemo(() => ({}), []);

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
      th.a.rotation.x = -(0.1 + c * 1.38);
      th.b.rotation.x = -(0.14 + c * 0.5);
    }
  });

  return (
    <group ref={root} rotation={[0, Math.PI, 0]}>
      <RoundedBox args={[1.12, 0.3, 1.24]} radius={0.13} smoothness={4} castShadow>
        <meshStandardMaterial color={SKIN} roughness={0.6} />
      </RoundedBox>
      {FINGERS.map((f, i) => (
        <Finger key={i} id={"f" + i} x={f.x} lens={f.lens} joints={joints} />
      ))}
      <Finger id="thumb" x={0.62} z={-0.16} yaw={-0.3} lens={[0.4, 0.32]} r={0.105} joints={joints} />
      {/* wrist, cuff and sleeve rising away from the table */}
      <group position={[0, 0.02, 0.58]} rotation={[-0.5, 0, 0]}>
        <mesh castShadow position={[0, 0, 0.45]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.31, 0.36, 0.9, 28]} />
          <meshStandardMaterial color={SKIN} roughness={0.6} />
        </mesh>
        <mesh castShadow position={[0, 0, 0.95]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.52, 0.52, 0.22, 36]} />
          <meshStandardMaterial color="#2e2f33" roughness={0.7} />
        </mesh>
        <mesh castShadow position={[0, 0, 5.4]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.58, 0.8, 8.6, 36]} />
          <meshStandardMaterial color="#121315" roughness={0.85} />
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

  useEffect(() => {
    camera.position.set(0, 8.4, 9.8);
    camera.zoom = layout.zoom;
    camera.lookAt(0, 0, layout.lookZ);
    // push the whole table down so the top of the screen stays free for the headline
    camera.setViewOffset(size.width, size.height, 0, -size.height * layout.shift, size.width, size.height);
    camera.updateProjectionMatrix();
  }, [camera, layout, size.width, size.height]);

  useFrame((_, delta) => {
    const target = progress.current;
    smoothP.current += (target - smoothP.current) * (1 - Math.exp(-delta * 7));
    const p = smoothP.current;
    handState.current.p = p;
    handState.current.hand = timeline.hand(p);
    const bs = timeline.blocks(p);
    bs.forEach((b, i) => {
      const g = blockRefs.current[i];
      if (!g) return;
      const hovering = hoverRef.current === i && !b.held;
      lifts.current[i] += ((hovering ? 0.24 : 0) - lifts.current[i]) * (1 - Math.exp(-delta * 10));
      g.position.set(b.x, b.y + lifts.current[i], b.z);
      g.rotation.y = hovering ? Math.sin(performance.now() / 600) * 0.06 : 0;
    });
  });

  return (
    <>
      <Table />
      <Plate x={layout.project.x} z={layout.project.z} />
      {BLOCK_NAMES.map((name, i) => (
        <BlockMesh
          key={name}
          index={i}
          name={name}
          style={STYLES[i]}
          setRef={(el) => (blockRefs.current[i] = el)}
        />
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
      gl={{ antialias: true, powerPreference: "high-performance" }}
    >
      <color attach="background" args={[BG]} />
      <hemisphereLight args={["#ffffff", "#c9ced4", 0.55]} />
      <directionalLight
        position={[-6, 10, 7]}
        intensity={2.8}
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
        shadow-radius={7}
      />
      <Suspense fallback={null}>
        <Environment resolution={512}>
          <Lightformer form="rect" intensity={0.55} position={[0, 12, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[40, 40, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={0.4} position={[0, 4, 14]} scale={[40, 14, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={0.35} position={[0, 4, -14]} scale={[40, 14, 1]} color="#f4f7ff" />
          <Lightformer form="rect" intensity={0.5} position={[-14, 4, 0]} rotation={[0, Math.PI / 2, 0]} scale={[30, 14, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={0.5} position={[14, 4, 0]} rotation={[0, -Math.PI / 2, 0]} scale={[30, 14, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={0.5} position={[0, -6, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[40, 40, 1]} color="#cfd4da" />
          <Lightformer form="rect" intensity={6} position={[-5, 7, 4]} scale={[10, 1.6, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={5} position={[7, 4, 5]} scale={[1.2, 8, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={3} position={[-7, 3, 5]} scale={[1, 7, 1]} color="#ffffff" />
        </Environment>
        <Scene progress={progress} hoverRef={hoverRef} />
      </Suspense>
    </Canvas>
  );
}
