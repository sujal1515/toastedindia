"use client";

// The hero's David: a crisp photo with a life of pixels running over him.
//   - entrance: he loads in from big chunky blocks that refine down to the photo, spreading
//     out from his face
//   - pixel wave: every few seconds a diagonal band sweeps across him; inside it he turns
//     into pixel art in the brand palette (night, violet, lavender, cream; his eyes stay red),
//     with a fine grid between the blocks
//   - the pointer sends out rings of pixels that spread and settle
//   - now and then a quick glitch tears a few slices sideways with a red/cyan split
//   - his eyes smoulder; a faint scanline drifts down
//   - as the hero scrolls away he breaks into growing blocks that blink out
// Behind him, two rows of giant outlined type slide past in opposite directions.
// He is pinned to the screen (lib/heroLayout.js) and sits behind the 3D logo.
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { scroll, ease } from "@/lib/store";
import { heroLayout, DAVID_RATIO } from "@/lib/heroLayout";

const DZ = 9; // distance in front of the camera: behind the logo
const TRAIL = 8;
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
  uniform float uIntro;    // 0..1
  uniform float uLeave;    // 0..1 as the hero scrolls away
  uniform float uDpr;
  uniform float uAspect;
  uniform vec3 uTrail[${TRAIL}]; // pointer: x, y (device px, from the bottom-left), age (s)
  uniform vec2 uEye0;
  uniform vec2 uEye1;
  varying vec2 vUv;

  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  // the image coordinate under any screen point (the quad faces the camera, so this is exact)
  vec2 uvAt(vec2 frag){ vec2 o = frag - gl_FragCoord.xy; return vUv + dFdx(vUv) * o.x + dFdy(vUv) * o.y; }
  // the brand palette for the pixel-art state
  vec3 ramp(float l){
    vec3 a = vec3(0.10, 0.08, 0.19), b = vec3(0.29, 0.25, 0.53), c = vec3(0.66, 0.62, 0.88), d = vec3(0.96, 0.94, 0.86);
    l = floor(l * 5.0 + 0.5) / 5.0;
    return l < 0.33 ? mix(a, b, l / 0.33) : l < 0.66 ? mix(b, c, (l - 0.33) / 0.33) : mix(c, d, (l - 0.66) / 0.34);
  }

  void main(){
    vec2 asp = vec2(uAspect, 1.0);

    // --- how big the pixels are here (CSS px) ---
    // entrance: big blocks refining outwards from his face
    float fromFace = length((vUv - vec2(0.32, 0.56)) * asp);
    float k = clamp(uIntro * 1.7 - fromFace * 0.9, 0.0, 1.0);
    float P = 56.0 * (1.0 - k * k * (3.0 - 2.0 * k));
    // the pixel wave
    float phase = fract(uTime / 6.5);
    float s = vUv.x * 0.55 + (1.0 - vUv.y) * 0.45;
    float band = smoothstep(0.13, 0.0, abs(s - mix(-0.35, 1.35, phase)));
    P = max(P, band * 22.0);
    // pointer ripples
    float rip = 0.0;
    for (int i = 0; i < ${TRAIL}; i++){
      vec3 tp = uTrail[i];
      if (tp.z < 0.0 || tp.z > 1.1) continue;
      float d = length(gl_FragCoord.xy - tp.xy) / uDpr;
      float rr = tp.z * 240.0;
      rip += exp(-pow((d - rr) / 46.0, 2.0)) * (1.0 - tp.z / 1.1);
    }
    P = max(P, min(rip * 1.3, 1.0) * 24.0);
    // leaving
    P = max(P, uLeave * 72.0);

    // --- snap to a pixel grid (sizes in steps: 2, 4, 8, 16, 32, 64 px) ---
    float pixelated = step(2.0, P);
    float L = exp2(floor(log2(max(P, 1.0))));
    float Pd = L * uDpr;
    vec2 cell = floor(gl_FragCoord.xy / Pd);
    vec2 here = mix(gl_FragCoord.xy, (cell + 0.5) * Pd, pixelated);

    // --- the glitch: a few slices torn sideways, now and then ---
    float gOn = step(0.935, fract(uTime * 0.27));
    float row = floor(gl_FragCoord.y / (16.0 * uDpr));
    float rn = hash(vec2(row, floor(uTime * 22.0)));
    float tear = (rn - 0.5) * 70.0 * uDpr * gOn * step(0.55, hash(vec2(row * 3.1, floor(uTime * 22.0))));
    float split = 5.0 * uDpr * gOn;

    vec4 c = texture2D(uMap, uvAt(here + vec2(tear, 0.0)));
    float r = texture2D(uMap, uvAt(here + vec2(tear + split, 0.0))).r;
    float b = texture2D(uMap, uvAt(here + vec2(tear - split, 0.0))).b;
    vec3 col = vec3(r, c.g, b);
    float a = c.a;

    // --- the pixel-art look ---
    float art = smoothstep(2.0, 14.0, P) * pixelated;
    float lum = dot(c.rgb, vec3(0.3, 0.59, 0.11));
    float red = clamp((c.r - max(c.g, c.b)) * 3.0, 0.0, 1.0);
    vec3 pal = mix(ramp(lum), vec3(1.0, 0.3, 0.3), step(0.35, red));
    col = mix(col, pal, art * 0.9);
    a = mix(a, step(0.5, a), pixelated);
    // a fine grid between bigger blocks
    vec2 f = fract(gl_FragCoord.xy / Pd);
    float gap = step(4.0, L) * (1.0 - step(1.5 / L, f.x) * step(1.5 / L, f.y));
    col *= 1.0 - gap * 0.35;
    col += band * 0.05;

    // --- life on the photo: smouldering eyes, a drifting scanline ---
    float e = exp(-pow(length((vUv - uEye0) * asp) / 0.02, 2.0)) + exp(-pow(length((vUv - uEye1) * asp) / 0.02, 2.0));
    col += vec3(1.0, 0.16, 0.12) * e * (0.28 + 0.22 * sin(uTime * 1.8)) * (1.0 - art);
    col += vec3(0.7, 0.65, 1.0) * exp(-pow((vUv.y - (1.0 - fract(uTime * 0.12))) * 260.0, 2.0)) * 0.08 * (1.0 - art);

    // --- leaving: blocks blink out at random ---
    a *= 1.0 - smoothstep(0.3, 0.95, uLeave + hash(cell) * 0.45);
    a *= smoothstep(0.0, 0.06, uIntro);
    if (a < 0.02) discard;
    gl_FragColor = vec4(col, a);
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
    ctx.strokeStyle = "rgba(246,240,220,0.38)";
    ctx.lineWidth = 3.5;
    ctx.strokeText(text, 0, c.height / 2);
  } else {
    ctx.fillStyle = "rgba(246,240,220,0.09)";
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
  map.minFilter = THREE.LinearMipmapLinearFilter;

  const mesh = useRef();
  const rows = useRef([]);
  const strips = useRef([]);
  const trail = useRef({ pts: [], last: null });
  const tmp = useMemo(() => new THREE.Vector3(), []);

  const uniforms = useMemo(
    () => ({
      uMap: { value: map },
      uTime: { value: 0 },
      uIntro: { value: 0 },
      uLeave: { value: 0 },
      uDpr: { value: 1 },
      uAspect: { value: DAVID_RATIO },
      uTrail: { value: Array.from({ length: TRAIL }, () => new THREE.Vector3(0, 0, -1)) },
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

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const W = size.width;
    const H = size.height;
    const vh = 2 * DZ * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const k = vh / H; // world units per CSS px at this depth
    const L = heroLayout(W, H);
    const leave = scroll.heroLeave;
    const dpr = gl.getPixelRatio();

    // David: pinned to his box, rising out with the page as the hero scrolls
    const cx = (L.left + L.bw / 2 - W / 2) * k;
    const cy = (H / 2 - (L.top + L.bh / 2)) * k + leave * vh;
    tmp.set(cx, cy, -DZ).applyQuaternion(camera.quaternion).add(camera.position);
    const m = mesh.current;
    m.position.copy(tmp);
    m.quaternion.copy(camera.quaternion);
    m.scale.set(L.bw * k, L.bh * k, 1);
    m.visible = leave < 0.999;

    uniforms.uTime.value = t;
    uniforms.uIntro.value = Math.min(1, ease(Math.max(0, scroll.intro * 1.1 - 0.05)));
    uniforms.uLeave.value = leave;
    uniforms.uDpr.value = dpr;

    // the pointer leaves a ripple every time it has travelled far enough
    const px = (scroll.mouse.x * 0.5 + 0.5) * W;
    const py = (scroll.mouse.y * 0.5 + 0.5) * H - leave * H;
    const tr = trail.current;
    if (!tr.last || Math.hypot(px - tr.last.x, py - tr.last.y) > 70) {
      if (tr.last && scroll.intro > 0.9) tr.pts.push({ x: px, y: py, t });
      tr.last = { x: px, y: py };
      if (tr.pts.length > TRAIL) tr.pts.shift();
    }
    uniforms.uTrail.value.forEach((v, i) => {
      const p = tr.pts[i];
      if (p) v.set(p.x * dpr, p.y * dpr, t - p.t);
      else v.set(0, 0, -1);
    });

    // the type behind him
    rows.current.forEach((row, i) => {
      if (!row) return;
      const s = strips.current[i];
      const rowH = (L.tall ? 0.075 : 0.16) * H;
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
