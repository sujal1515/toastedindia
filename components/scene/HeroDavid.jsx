"use client";

// The hero's David, as a printed poster that comes alive:
//   - he is printed in: halftone dots develop into the sharp photo, from the bottom up
//   - the pointer is an x-ray lens: around it the marble turns back into halftone print
//   - his red eyes smoulder
//   - as the hero scrolls away he breaks back into dots that blink out, like smoke clearing
// Behind him, two rows of giant outlined type slide past in opposite directions.
// He is pinned to the screen (lib/heroLayout.js) and sits behind the 3D logo.
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { scroll, ease } from "@/lib/store";
import { heroLayout } from "@/lib/heroLayout";

const DZ = 9; // distance in front of the camera: behind the logo
const EYES = [
  [0.231, 0.567],
  [0.398, 0.554],
];

const vert = /* glsl */ `
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

const frag = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uReveal;     // 0..1: the print develops into the photo
  uniform float uDissolve;   // 0..1: as the hero scrolls away
  uniform vec2 uPointer;     // device px, origin bottom-left
  uniform float uLens;       // 0..1: lens strength (fades when the pointer rests)
  uniform float uLensR;      // device px
  uniform float uCell;       // halftone cell, device px
  uniform float uAspect;
  uniform vec2 uEye0;
  uniform vec2 uEye1;
  varying vec2 vUv;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main(){
    vec4 tex = texture2D(uMap, vUv);

    // halftone print: one dot per screen cell, sized by the brightness at the cell's centre
    vec2 g = gl_FragCoord.xy / uCell;
    vec2 cid = floor(g);
    vec2 f = fract(g) - 0.5;
    vec2 off = (cid + 0.5) * uCell - gl_FragCoord.xy;
    vec2 cuv = vUv + dFdx(vUv) * off.x + dFdy(vUv) * off.y;
    vec4 c = texture2D(uMap, cuv);
    float lum = dot(c.rgb, vec3(0.3, 0.59, 0.11));
    float red = clamp((c.r - max(c.g, c.b)) * 2.5, 0.0, 1.0);
    float rad = (0.12 + 0.46 * sqrt(lum)) * c.a;
    float dotm = smoothstep(rad + 0.06, rad - 0.06, length(f));
    vec3 ink = mix(vec3(0.97, 0.94, 0.86), vec3(1.0, 0.32, 0.3), red);

    // how much of the print shows: the develop (bottom up, cell by cell), the lens, the exit
    float rnd = hash(cid);
    // cells still waiting to develop are print; the front sweeps up from the bottom
    float develop = smoothstep(uReveal * 1.3 - 0.15, uReveal * 1.3, vUv.y * 0.75 + rnd * 0.3);
    float d = length(gl_FragCoord.xy - uPointer);
    float lens = smoothstep(uLensR, uLensR * 0.72, d) * uLens;
    float exit = smoothstep(0.02, 0.35, uDissolve);
    float printMix = clamp(max(max(develop, lens), exit), 0.0, 1.0);
    // dots blink out at random as he leaves
    float alive = 1.0 - smoothstep(0.25, 0.9, uDissolve + rnd * 0.45);

    vec3 col = mix(tex.rgb, ink, printMix);
    float a = mix(tex.a, dotm * alive, printMix);
    // a thin coral ring marks the lens
    float ring = smoothstep(3.0, 0.0, abs(d - uLensR * 0.86)) * uLens * step(0.5, c.a);
    col = mix(col, vec3(1.0, 0.3, 0.3), ring * 0.9);
    a = max(a, ring * 0.9 * alive);

    // smouldering eyes (on the photo)
    vec2 asp = vec2(uAspect, 1.0);
    float e = exp(-pow(length((vUv - uEye0) * asp) / 0.022, 2.0)) + exp(-pow(length((vUv - uEye1) * asp) / 0.022, 2.0));
    col += vec3(1.0, 0.18, 0.15) * e * (0.35 + 0.25 * sin(uTime * 1.8)) * (1.0 - printMix);

    if (a < 0.02) discard;
    gl_FragColor = vec4(col, a * smoothstep(0.0, 0.08, uReveal));
  }
`;

// a strip of outlined type, tiled sideways
function typeStrip(text, outline) {
  const font = getComputedStyle(document.body).getPropertyValue("--font-display").trim() || "sans-serif";
  const px = 220;
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  ctx.font = `${px}px ${font}`;
  const w = Math.ceil(ctx.measureText(text).width);
  c.width = w;
  c.height = Math.round(px * 1.15);
  ctx.font = `${px}px ${font}`;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  if (outline) {
    ctx.strokeStyle = "rgba(246,240,220,0.42)";
    ctx.lineWidth = 3.5;
    ctx.strokeText(text, 0, c.height / 2);
  } else {
    ctx.fillStyle = "rgba(246,240,220,0.1)";
    ctx.fillText(text, 0, c.height / 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return { t, aspect: c.width / c.height };
}

export function HeroDavid() {
  const { camera, size, gl } = useThree();
  const map = useTexture("/hero/david-hd.webp");
  map.colorSpace = THREE.NoColorSpace;
  map.anisotropy = 8;

  const mesh = useRef();
  const rows = useRef([]);
  const strips = useRef([]);
  const lens = useRef({ on: 0, last: 0, x: 0, y: 0 });
  const tmp = useMemo(() => new THREE.Vector3(), []);

  const uniforms = useMemo(
    () => ({
      uMap: { value: map },
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uDissolve: { value: 0 },
      uPointer: { value: new THREE.Vector2(-1e4, -1e4) },
      uLens: { value: 0 },
      uLensR: { value: 120 },
      uCell: { value: 9 },
      uAspect: { value: 2565 / 1728 },
      uEye0: { value: new THREE.Vector2(...EYES[0]) },
      uEye1: { value: new THREE.Vector2(...EYES[1]) },
    }),
    [map]
  );
  const material = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms, transparent: true, depthWrite: false }),
    [uniforms]
  );

  // the type is drawn once the brand font is ready
  useEffect(() => {
    let dead = false;
    document.fonts.ready.then(() => {
      if (dead) return;
      strips.current = [typeStrip("ROLLING PAPERS! ✦ ", true), typeStrip("WHOLE PERSONALITY ✦ ", false)];
      strips.current.forEach((s, i) => {
        const m = rows.current[i];
        if (m) {
          m.material.map = s.t;
          m.material.needsUpdate = true;
        }
      });
    });
    return () => {
      dead = true;
      strips.current.forEach((s) => s.t.dispose());
    };
  }, []);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const W = size.width;
    const H = size.height;
    const vh = 2 * DZ * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const k = vh / H; // world units per CSS px at this depth
    const L = heroLayout(W, H);
    const leave = scroll.heroLeave;

    // David: pinned to his box, rising out with the page as the hero scrolls
    const cx = (L.left + L.bw / 2 - W / 2) * k;
    const cy = (H / 2 - (L.top + L.bh / 2)) * k + leave * vh;
    tmp.set(cx, cy, -DZ).applyQuaternion(camera.quaternion).add(camera.position);
    const m = mesh.current;
    m.position.copy(tmp);
    m.quaternion.copy(camera.quaternion);
    m.scale.set(L.bw * k, L.bh * k, 1);
    m.visible = leave < 0.999;

    // the print develops as he arrives
    const dpr = gl.getPixelRatio();
    uniforms.uTime.value = t;
    uniforms.uReveal.value = Math.min(1, ease(Math.max(0, scroll.intro * 1.15 - 0.05)));
    uniforms.uDissolve.value = leave;
    uniforms.uCell.value = Math.max(6, Math.round(Math.min(W, H) / 95)) * dpr;
    uniforms.uLensR.value = (L.tall ? 90 : 130) * dpr;
    // the lens follows the pointer and fades out a moment after it stops
    const px = (scroll.mouse.x * 0.5 + 0.5) * W;
    const py = (scroll.mouse.y * 0.5 + 0.5) * H;
    const l = lens.current;
    if (Math.abs(px - l.x) + Math.abs(py - l.y) > 1) l.last = t;
    l.x = px;
    l.y = py;
    const want = scroll.intro > 0.95 && t - l.last < 1.6 ? 1 : 0;
    l.on += (want - l.on) * (1 - Math.exp(-6 * dt));
    uniforms.uLens.value = l.on;
    uniforms.uPointer.value.set(px * dpr, py * dpr);

    // the type behind him
    rows.current.forEach((row, i) => {
      if (!row) return;
      const s = strips.current[i];
      const rowH = (L.tall ? 0.075 : 0.17) * H;
      const y = (L.tall ? [0.17, 0.3] : [0.3, 0.62])[i] * H;
      tmp.set(0, (H / 2 - y) * k + leave * vh * 1.2, -DZ - 2).applyQuaternion(camera.quaternion).add(camera.position);
      row.position.copy(tmp);
      row.quaternion.copy(camera.quaternion);
      const kk = (DZ + 2) / DZ; // it sits a little further back
      row.scale.set(W * k * kk * 1.1, rowH * k * kk, 1);
      row.visible = !!s && leave < 0.999;
      if (s) {
        s.t.repeat.x = (W * 1.1) / (rowH * s.aspect);
        s.t.offset.x = (i ? -1 : 1) * (t * 0.025 + leave * 0.6);
      }
      row.material.opacity = Math.min(1, scroll.intro * 1.4) * (1 - leave);
    });
  });

  return (
    <>
      {[0, 1].map((i) => (
        <mesh key={i} ref={(m) => (rows.current[i] = m)} renderOrder={1}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial transparent depthWrite={false} toneMapped={false} opacity={0} />
        </mesh>
      ))}
      <mesh ref={mesh} material={material} renderOrder={2}>
        <planeGeometry args={[1, 1]} />
      </mesh>
    </>
  );
}
