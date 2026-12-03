import { isDark } from "../lib/theme.js";
import { useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { buildShapes } from "./shapes.js";
import { pinProgress, smooth } from "../lib/scroll.js";
import { morphAt } from "./morph.js";

const VERT = /* glsl */ `
  uniform float uMorph;
  uniform float uTime;
  uniform float uSize;
  uniform float uPR;
  uniform vec2 uMouse;
  attribute vec3 p0;
  attribute vec3 p1;
  attribute vec3 p2;
  attribute vec3 p3;
  attribute vec3 p4;
  attribute vec4 b0;
  attribute float b4;
  attribute vec2 aR;
  varying float vB;

  void main() {
    float m = clamp(uMorph, 0.0, 3.9999);
    int s = int(floor(m));
    float fr = m - float(s);
    vec3 a; vec3 b; float ba; float bb;
    if (s == 0) { a = p0; b = p1; ba = b0.x; bb = b0.y; }
    else if (s == 1) { a = p1; b = p2; ba = b0.y; bb = b0.z; }
    else if (s == 2) { a = p2; b = p3; ba = b0.z; bb = b0.w; }
    else { a = p3; b = p4; ba = b0.w; bb = b4; }

    // every point leaves a little after the one before it, so shapes pour into each other
    float f = smoothstep(0.0, 1.0, clamp((fr - aR.x * 0.45) / 0.55, 0.0, 1.0));
    vec3 pos = mix(a, b, f);

    float mid = sin(3.14159265 * f);
    float ang = mid * (aR.y - 0.5) * 2.4;
    float c = cos(ang);
    float sn = sin(ang);
    pos.xz = mat2(c, -sn, sn, c) * pos.xz;
    pos += (vec3(aR.y, aR.x, aR.y * aR.x) - 0.5) * mid * 0.9;

    float t = uTime * 0.05;
    float ct = cos(t);
    float st = sin(t);
    pos.xz = mat2(ct, -st, st, ct) * pos.xz;

    // the pointer pushes nearby points away
    vec2 d = pos.xy - uMouse;
    float k = exp(-dot(d, d) * 0.8);
    pos.xy += normalize(d + vec2(1e-4)) * k * 0.5;

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;

    float br = mix(ba, bb, f);
    br *= 0.86 + 0.14 * sin(uTime * 1.6 + aR.x * 40.0);
    vB = br;
    float size = uSize * (0.55 + 1.3 * br * br + (br > 0.93 ? 1.3 : 0.0));
    gl_PointSize = size * uPR * (9.0 / -mv.z);
  }
`;

const FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  varying float vB;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float core = 1.0 - smoothstep(0.12, 0.5, d);
    float a = core * (0.3 + 0.7 * vB) * uAlpha;
    gl_FragColor = vec4(uColor, a);
  }
`;

const INK = new THREE.Color("#15151a");
const WHITE = new THREE.Color("#ffffff");

function Field({ sectionRef, pointer, state, count }) {
  const matRef = useRef();
  const groupRef = useRef();
  const { viewport, size } = useThree();

  const geometry = useMemo(() => {
    const { shapes, rand } = buildShapes(count);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(shapes[0].pos, 3));
    shapes.forEach((s, i) => g.setAttribute("p" + i, new THREE.BufferAttribute(s.pos, 3)));
    const b0 = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      b0[i * 4] = shapes[0].br[i];
      b0[i * 4 + 1] = shapes[1].br[i];
      b0[i * 4 + 2] = shapes[2].br[i];
      b0[i * 4 + 3] = shapes[3].br[i];
    }
    g.setAttribute("b0", new THREE.BufferAttribute(b0, 4));
    g.setAttribute("b4", new THREE.BufferAttribute(shapes[4].br, 1));
    g.setAttribute("aR", new THREE.BufferAttribute(rand, 2));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 12);
    return g;
  }, [count]);

  const uniforms = useMemo(
    () => ({
      uMorph: { value: 0 },
      uTime: { value: 0 },
      uSize: { value: 1.9 },
      uPR: { value: 1 },
      uMouse: { value: new THREE.Vector2(99, 99) },
      uColor: { value: new THREE.Color("#15151a") },
      uAlpha: { value: 0.9 },
    }),
    [],
  );

  const mouse = useRef(new THREE.Vector2(99, 99));

  useFrame(({ clock, gl }) => {
    const p = pinProgress(sectionRef.current);
    state.current.p = p;
    const m = morphAt(p);
    state.current.morph = m;
    const dark = smooth(0.0, 0.7, p);
    state.current.dark = dark;

    uniforms.uMorph.value = m;
    uniforms.uTime.value = clock.elapsedTime;
    uniforms.uPR.value = gl.getPixelRatio();
    uniforms.uSize.value = size.width < 700 ? 1.5 : 1.9;
    uniforms.uColor.value.copy(INK).lerp(WHITE, isDark() ? 1 : smooth(0.47, 0.53, dark));
    uniforms.uAlpha.value = (0.82 + 0.18 * dark) * (size.width < 700 ? 0.5 : 1);

    // pointer in scene units (the field sits at z = 0)
    if (pointer.current.moved) {
      const tx = (pointer.current.nx * viewport.width) / 2;
      const ty = (-pointer.current.ny * viewport.height) / 2;
      mouse.current.x += (tx - mouse.current.x) * 0.2;
      mouse.current.y += (ty - mouse.current.y) * 0.2;
      uniforms.uMouse.value.set(mouse.current.x / groupScale(viewport), mouse.current.y / groupScale(viewport));
    }

    if (groupRef.current) {
      const s = groupScale(viewport) * (size.width < 700 ? 0.82 : 1);
      groupRef.current.scale.setScalar(s);
      const narrow = size.width < 700;
      groupRef.current.position.y = viewport.height * (narrow ? -0.04 : 0.12);
      groupRef.current.position.x = narrow ? 0 : viewport.width * 0.05;
    }
  });

  return (
    <group ref={groupRef}>
      <points geometry={geometry} frustumCulled={false}>
        <shaderMaterial
          ref={matRef}
          vertexShader={VERT}
          fragmentShader={FRAG}
          uniforms={uniforms}
          transparent
          depthWrite={false}
        />
      </points>
    </group>
  );
}

// Fit the widest shape (about 9 units across) into the view.
function groupScale(viewport) {
  return Math.min(0.74, (viewport.width * 0.78) / 9.4, (viewport.height * 0.9) / 6.4);
}

export default function FooterField({ sectionRef, pointer, state, onCanvas, active = true }) {
  const count = typeof window !== "undefined" && window.innerWidth < 760 ? 34000 : 82000;
  return (
    <Canvas
      className="footer-gl"
      dpr={[1, 1.5]}
      frameloop={active ? "always" : "never"}
      camera={{ position: [0, 0, 9], fov: 40 }}
      gl={{ alpha: true, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0);
        if (onCanvas) onCanvas(gl.domElement);
      }}
    >
      <Field sectionRef={sectionRef} pointer={pointer} state={state} count={count} />
    </Canvas>
  );
}
