"use client";

// The hero's David, made of dust: a few hundred thousand grains, each one standing on the bust at
// its true place and depth (the volume map, public/hero/david-normal.webp) and taking its colour
// from the exact pixel of the poster under it (public/hero/david-chrome.webp), so every curl, lid
// and lip comes through. Looking straight on he is the poster; as he turns his depth shows.
//   - entrance: when the age gate clears, a faint cloud of violet dust drifts in the dark; a warm
//     band of light passes down him, crown to chest, and the dust gathers into stone as it passes
//   - the pointer sweeps him like dust: where it passes through him the grains are carried along
//     its stroke and pushed aside, coast with no gravity, drift, and float back to their places
//     over a few seconds (on touch screens, a finger dragged across him does the same)
//   - scroll: as the hero scrolls off he bursts, from between his eyes outward: a hot edge runs
//     out through him and the dust swirls apart and rushes past us, coral and violet, thinning
//     out (scrolling back puts him together again)
// Each grain's colour, slope and depth are read off the pictures once, when he loads, so the
// graphics chip only moves the grains each frame (phones also draw fewer, slightly bigger ones).
//   - he turns to look at the pointer, with a slow idle sway, and the grains shimmer faintly
// Behind him a soft coral glow and his shadow lift him off the smoke. He is pinned to the screen
// (lib/heroLayout.js), like the speech bubble.
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { scroll, ease, perf } from "@/lib/store";
import { heroJobs } from "@/lib/warm";
import { heroLayout, DAVID_RATIO } from "@/lib/heroLayout";
import { LOW, PHONE } from "@/lib/device";

const DZ = 9; // distance in front of the camera: behind the logo
const DEPTH = 0.2323 * 0.8; // his depth, as a fraction of the bust's height
const COUNT = PHONE ? 110000 : LOW ? 220000 : 420000;
const ENTER = 3.6; // seconds the band of light takes to pass down him
const FLOW_W = 96, FLOW_H = 128; // the dust's flow field over him (see flowFrag)

// His pictures, made for the dust at the size it reads them:
//   david-dust.webp   the poster cut-out (from david-chrome.webp, at half size)
//   david-depth.webp  the volume map (david-normal.webp) as three grey pictures one above the
//                     other, slope across, slope up, depth: kept grey so they pack small without
//                     the colour smearing that roughens the depth
const DUST = "/hero/david-dust.webp";
const RELIEF = "/hero/david-depth.webp";

// Where the grains go: an even scatter (jittered grid) over the inside of his outline, read from
// the poster's alpha, then shuffled, so that any first share of them is still an even
// scatter over all of him (only as many are drawn as the screen has pixels for him). Returns their
// uvs and four randoms each, and how much of the picture he covers.
function scatter(img, nimg, count) {
  const w = img.width, h = img.height;
  const c = document.createElement("canvas");
  c.width = w; c.height = h * 3;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0, w, h);
  const a = g.getImageData(0, 0, w, h).data;
  g.clearRect(0, 0, w, h * 3);
  g.drawImage(nimg, 0, 0, w, h * 3);
  const nm = g.getImageData(0, 0, w, h * 3).data;
  const tile = w * h * 4;
  let inside = 0;
  for (let i = 3; i < a.length; i += 4) if (a[i] > 127) inside++;
  const cover = inside / (w * h);
  const step = Math.sqrt((w * h * cover) / count);
  const uv = new Float32Array(count * 2), rnd = new Float32Array(count * 4), pos = new Float32Array(count * 3);
  const col = new Uint8Array(count * 4), nrm = new Uint8Array(count * 3);
  let n = 0, seed = 11;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < h && n < count; y += step) for (let x = 0; x < w && n < count; x += step) {
    const px = Math.min(w - 1, x + r() * step), py = Math.min(h - 1, y + r() * step);
    if (a[(Math.floor(py) * w + Math.floor(px)) * 4 + 3] < 128) continue;
    uv[n * 2] = px / w; uv[n * 2 + 1] = py / h;
    const at = (Math.floor(py) * w + Math.floor(px)) * 4;
    for (let k = 0; k < 4; k++) col[n * 4 + k] = a[at + k];
    for (let k = 0; k < 3; k++) nrm[n * 3 + k] = nm[at + k * tile];
    pos[n * 3] = px / w - 0.5; pos[n * 3 + 1] = 0.5 - py / h;
    for (let k = 0; k < 4; k++) rnd[n * 4 + k] = r();
    n++;
  }
  const order = new Uint32Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1)), t = order[i];
    order[i] = order[j]; order[j] = t;
  }
  const mix = (from, k) => {
    const to = new from.constructor(n * k);
    for (let i = 0; i < n; i++) for (let q = 0, o = order[i] * k; q < k; q++) to[i * k + q] = from[o + q];
    return to;
  };
  return { n, uv: mix(uv, 2), rnd: mix(rnd, 4), pos: mix(pos, 3), col: mix(col, 4), nrm: mix(nrm, 3), cover };
}

const vert = /* glsl */ `
  attribute vec2 aUv;
  attribute vec4 aRnd;
  attribute vec4 aCol;  // the poster's colour at this grain, and how solid it is there
  attribute vec3 aNrm;  // the volume map at this grain: its slope (xy) and depth (z)
  uniform float uDepth;
  uniform float uDist;
  uniform float uIntro;
  uniform float uLeave;
  uniform float uTime;
  uniform float uSize;
  uniform float uGrow;  // how big a grain may swell as it rushes past us
  uniform float uKeep;  // the share of the grains still drawn once he has burst
  uniform mat3 uRot;
  uniform vec2 uPtr;
  uniform float uAspect;
  uniform float uStir;     // 1 while the pointer has lately pushed the dust about
  uniform sampler2D uFlow; // how far the pointer has pushed the dust here (xy), and how fast (zw)
  varying vec4 vCol;

  vec2 rot2(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }

  void main(){
    vec2 uv = vec2(aUv.x, 1.0 - aUv.y); // textures are flipped
    vec3 target = vec3(position.xy, aNrm.z * uDepth);
    // a faint shimmer, so he is never quite still
    target.z += sin(uTime * 1.3 + aRnd.x * 40.0) * 0.0015;

    // the grains are lit a touch by the key light, which drifts with the pointer
    vec3 n = normalize(uRot * vec3(aNrm.xy * 2.0 - 1.0, 0.75));
    vec3 Lk = normalize(vec3(-0.55 + uPtr.x * 0.5, 0.55 + uPtr.y * 0.35, 0.75));
    vec3 col = aCol.rgb * (0.9 + 0.2 * max(dot(n, Lk), 0.0));
    col *= 0.94 + 0.12 * sin(uTime * 2.1 + aRnd.y * 30.0) * aRnd.z;

    vec3 pos = target;
    float alpha = aCol.a, size = 1.0, pe = 1.0, lv = 0.0;
    // (each part below is skipped while it isn't happening: once he has gathered and nobody has
    // touched him, all that's left is the shimmer)
    if (uIntro < 1.0) {
    // --- coming in: a cloud of dust, gathered into him by a band of light passing down him ---
    float it = uIntro * uIntro * (3.0 - 2.0 * uIntro);
    float s = it * 1.45 - 0.2;                       // the band, in his height from the crown
    float p = clamp((s - aUv.y + (aRnd.x - 0.5) * 0.08 + 0.32) / 0.32, 0.0, 1.0);
    pe = 1.0 - pow(1.0 - p, 4.0);              // it lands softly
    // the dust: loosely round him, drifting slowly, weightless
    float ca = aRnd.y * 6.2832, cr = pow(aRnd.z, 0.65) * 0.72;
    vec3 cloud = vec3(cos(ca) * cr * 1.15, sin(ca) * cr * 0.9 + 0.05, (aRnd.w - 0.5) * 0.8);
    cloud += vec3(sin(uTime * 0.35 + aRnd.x * 30.0), cos(uTime * 0.3 + aRnd.y * 30.0), sin(uTime * 0.25 + aRnd.z * 30.0)) * 0.03;
    vec3 start = mix(target, cloud, 0.8 + aRnd.w * 0.2);
    pos = mix(start, target, pe);
    // an easy arc on the way in, not a straight line
    pos.x += sin(pe * 3.1416) * (aRnd.z - 0.5) * 0.12;
    pos.z += sin(pe * 3.1416) * 0.08;
    // the band of light: the grains it has just set down glow warm, then cool to stone
    float band = exp(-pow((aUv.y - s) / 0.04, 2.0)) * pe;
    // (about a third of the grains show as dust, bright specks twinkling; the rest appear as
    // they land)
    float speck = step(aRnd.w, 0.14);
    float tw0 = 0.6 + 0.4 * sin(uTime * (2.0 + aRnd.x * 3.0) + aRnd.y * 40.0);
    col = mix(vec3(0.8, 0.74, 1.0), col, smoothstep(0.5, 1.0, pe));
    col = mix(col, mix(vec3(1.0, 0.56, 0.44), vec3(1.0, 0.86, 0.64), aRnd.w), band * 0.85);
    alpha = aCol.a * mix(speck * 0.75 * tw0, 1.0, smoothstep(0.15, 0.9, pe)) * smoothstep(0.0, 0.1, uIntro);
    size = mix(1.0 + speck * 0.3, 1.0, pe) * (1.0 + band * 0.45);
    }
    if (uLeave > 0.0) {

    // --- bursting: from between his eyes outward, swirling apart and rushing past us ---
    float nz = vnoise(aUv * vec2(4.0, 5.0) + 3.0);
    vec2 ctr = vec2(0.47, 0.36);                     // between his eyes, in his uv
    float rd = length((aUv - ctr) * vec2(uAspect, 1.0));
    float order = rd * 0.55 + nz * 0.3 + aRnd.z * 0.1;
    lv = clamp((uLeave * 1.5 - order) / 0.7, 0.0, 1.0);
    float acc = lv * lv;                             // it gathers speed
    if (lv > 0.0) {
      vec2 c0 = vec2(ctr.x - 0.5, 0.5 - ctr.y);
      vec2 q = vec2((pos.x - c0.x) * uAspect, pos.y - c0.y);
      q = rot2(q, acc * (0.8 + nz * 1.5) * (aRnd.y > 0.5 ? 1.0 : -0.55));
      q *= 1.0 + acc * (0.5 + aRnd.x * 1.3);
      pos.xy = vec2(q.x / uAspect + c0.x, q.y + c0.y + acc * 0.12);
      pos.z += acc * (0.3 + aRnd.w * 1.0);
    }
    // a hot edge runs out through him, then the dust goes coral and violet as it flies
    float front = smoothstep(0.0, 0.05, lv) * (1.0 - smoothstep(0.05, 0.22, lv));
    col = mix(col, vec3(1.0, 0.86, 0.66), front);
    col = mix(col, mix(vec3(1.0, 0.5, 0.45), vec3(0.86, 0.8, 1.0), nz), smoothstep(0.2, 0.55, lv));
    alpha *= 1.0 - smoothstep(0.65, 1.0, lv);
    // and it thins out: only a share of the grains fly all the way
    alpha *= 1.0 - step(uKeep, aRnd.w) * smoothstep(0.25, 0.6, lv);
    size *= 1.0 + front * 0.6;
    }
    if (uStir > 0.5) {

    // --- swept like dust: one look into the flow field the pointer stirs up ---
    vec2 fl = texture2D(uFlow, uv).xy;
    float sw = length(fl);
    // each grain is carried its own share of the way, and scattered a little to the side
    vec2 dd = fl * (0.55 + aRnd.y * 0.9) + vec2(-fl.y, fl.x) * (aRnd.z - 0.5) * 1.1;
    vec3 sweep = vec3(dd, sw * (aRnd.x - 0.3) * 1.4);
    // while it's adrift it wanders a little, weightless
    sweep.xy += vec2(sin(uTime * 0.9 + aRnd.x * 20.0), cos(uTime * 0.7 + aRnd.y * 20.0)) * min(sw, 0.12) * 0.35;
    sweep *= pe * (1.0 - lv);
    pos.xy += vec2(sweep.x / uAspect, sweep.y);
    pos.z += sweep.z;
    // dust catching the light as it's stirred up
    col = mix(col, vec3(1.0, 0.9, 0.78), min(sw * 2.5, 0.45) * pe * (1.0 - lv));
    }
    // where the frame cuts his chest he thins out into dust, so he stands on his own as he rises
    alpha *= smoothstep(1.0, 0.92, aUv.y + (aRnd.w - 0.5) * 0.05);

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    // cancel the perspective swelling of the parts nearer the camera, so straight on he
    // matches the poster exactly (turning him still shows his depth); as he bursts, the dust
    // keeps its perspective, and swells as it rushes past us
    float fly = smoothstep(0.0, 0.3, lv);
    float zc = max(-mv.z, 0.05);
    mv.xy *= mix(zc / uDist, 1.0, fly);
    size *= mix(1.0, clamp(uDist / zc, 1.0, uGrow), fly);
    alpha *= smoothstep(0.4, 1.6, -mv.z);
    vCol = vec4(col, alpha);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = alpha < 0.01 ? 0.0 : uSize * size;
  }
`;

const frag = /* glsl */ `
  varying vec4 vCol;
  void main(){
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = vCol.a * (1.0 - smoothstep(0.55, 1.0, d));
    if (a < 0.02) discard;
    gl_FragColor = vec4(vCol.rgb, a);
  }
`;

// The dust's flow field: a small texture laid over him, holding how far the pointer has pushed the
// dust at each spot (xy, in units of his height) and how fast it's moving (zw). Each frame the
// pointer's latest stroke gives the dust near it a shove along the stroke; then, with no gravity,
// it coasts, slows, and a soft pull floats it back home over a few seconds. The grains each read
// it once (one texture look per grain, which keeps it cheap on phones and laptops).
const flowVert = /* glsl */ `
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
const flowFrag = /* glsl */ `
  uniform sampler2D uPrev;
  uniform vec2 uA;      // the stroke this frame, from A to B (his uv, y up)
  uniform vec2 uB;
  uniform vec2 uVel;    // its velocity (his heights per second)
  uniform float uOn;    // 1 if the pointer moved over him this frame
  uniform float uDt;
  uniform float uAspect;
  varying vec2 vUv;
  void main(){
    vec4 s = texture2D(uPrev, vUv);
    vec2 disp = s.xy, vel = s.zw;
    vec2 p = vec2(vUv.x * uAspect, vUv.y), a = vec2(uA.x * uAspect, uA.y), b = vec2(uB.x * uAspect, uB.y);
    vec2 ab = b - a;
    float h = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    float fall = 1.0 - smoothstep(0.0, 0.085, length(p - a - ab * h));
    vel += uVel * fall * fall * uOn * 0.4;
    float vl = length(vel);
    if (vl > 1.6) vel *= 1.6 / vl;
    vel *= exp(-uDt * 1.8);      // drag: it slows as it coasts
    vel -= disp * uDt * 1.3;     // and floats home, unhurried
    disp += vel * uDt;
    float dl = length(disp);
    if (dl > 0.35) disp *= 0.35 / dl;
    gl_FragColor = vec4(disp, vel);
  }
`;

// a soft coral glow behind him, breathing, with his shadow on the smoke. Purely radial, and it
// reaches zero well inside its plane, so it never shows the plane's edges.
const backFrag = /* glsl */ `
  uniform float uShow;
  uniform float uTime;
  uniform sampler2D uMap;
  uniform vec2 uShadow;
  varying vec2 vUv;
  void main(){
    vec2 d = (vUv - vec2(0.5, 0.56)) * vec2(1.0, 1.15);
    float r = length(d) / 0.46;
    float glow = pow(max(0.0, 1.0 - r * r), 2.2) * (0.85 + 0.15 * sin(uTime * 1.3));
    vec3 col = mix(vec3(0.42, 0.2, 0.62), vec3(0.95, 0.42, 0.45), glow);
    float ga = glow * 0.26;
    vec2 su = (vUv - 0.5) * 1.14 + 0.5 - uShadow;
    float inside = step(0.0, su.x) * step(su.x, 1.0) * step(0.0, su.y) * step(su.y, 1.0);
    float sh = texture2D(uMap, su, 3.0).a * inside * smoothstep(0.02, 0.2, su.y) * 0.5;
    col = mix(col, vec3(0.03, 0.02, 0.07), sh / max(ga + sh, 0.001));
    gl_FragColor = vec4(col, max(ga, sh) * uShow);
  }
`;
const backVert = /* glsl */ `
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

export function HeroParticles() {
  const { camera, size, gl } = useThree();
  const [map, nrm] = useTexture([DUST, RELIEF]);
  map.colorSpace = THREE.NoColorSpace;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  nrm.colorSpace = THREE.NoColorSpace;

  const pts = useRef();
  const back = useRef();
  const look = useRef({ x: 0, y: 0 });
  const intro01 = useRef(0); // the entrance, 0..1
  const stirred = useRef(1e3); // seconds since the pointer last pushed the dust
  // the pointer as the page sees it (mouse, pen, or a finger dragged across the screen), and the
  // strokes recorded from it
  const ptr = useRef({ x: 0, y: 0, seen: false, fresh: false });
  const trail = useRef({ last: null });
  useEffect(() => {
    const at = (x, y, start) => {
      const p = ptr.current;
      p.x = x; p.y = y; p.seen = true; p.fresh = true;
      if (start) trail.current.last = null; // a new touch: no stroke from where the last one ended
    };
    const move = (e) => at(e.clientX, e.clientY, false);
    const touch = (e) => { const t0 = e.touches[0]; if (t0) at(t0.clientX, t0.clientY, e.type === "touchstart"); };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("touchstart", touch, { passive: true });
    window.addEventListener("touchmove", touch, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("touchstart", touch);
      window.removeEventListener("touchmove", touch);
    };
  }, []);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const euler = useMemo(() => new THREE.Euler(), []);
  const m4 = useMemo(() => new THREE.Matrix4(), []);

  const grains = useMemo(() => scatter(map.image, nrm.image, COUNT), [map, nrm]);
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(grains.pos, 3));
    g.setAttribute("aUv", new THREE.BufferAttribute(grains.uv, 2));
    g.setAttribute("aRnd", new THREE.BufferAttribute(grains.rnd, 4));
    g.setAttribute("aCol", new THREE.BufferAttribute(grains.col, 4, true));
    g.setAttribute("aNrm", new THREE.BufferAttribute(grains.nrm, 3, true));
    return g;
  }, [grains]);

  const uniforms = useMemo(
    () => ({
      uDepth: { value: DEPTH },
      uDist: { value: DZ },
      uIntro: { value: 0 },
      uLeave: { value: 0 },
      uTime: { value: 0 },
      uSize: { value: 2 },
      uGrow: { value: 3 },
      uKeep: { value: 0.4 },
      uRot: { value: new THREE.Matrix3() },
      uPtr: { value: new THREE.Vector2() },
      uAspect: { value: DAVID_RATIO },
      uStir: { value: 0 },
      uFlow: { value: null },
    }),
    [map, nrm]
  );
  const material = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms, transparent: true, depthWrite: false }),
    [uniforms]
  );
  const backUniforms = useMemo(() => ({ uShow: { value: 0 }, uTime: { value: 0 }, uMap: { value: map }, uShadow: { value: new THREE.Vector2(0.05, -0.02) } }), [map]);
  const backMaterial = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: backVert, fragmentShader: backFrag, uniforms: backUniforms, transparent: true, depthWrite: false }),
    [backUniforms]
  );
  // the flow field: two small half-float targets, drawn back and forth (if this GPU can't draw
  // into half floats, the field just stays still and he can't be swept)

  const flow = useMemo(() => {
    const ok = gl.capabilities.isWebGL2 && (gl.extensions.has("EXT_color_buffer_float") || gl.extensions.has("EXT_color_buffer_half_float"));
    const mk = () => new THREE.WebGLRenderTarget(FLOW_W, FLOW_H, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false });
    const u = { uPrev: { value: null }, uA: { value: new THREE.Vector2() }, uB: { value: new THREE.Vector2() }, uVel: { value: new THREE.Vector2() }, uOn: { value: 0 }, uDt: { value: 0.016 }, uAspect: { value: DAVID_RATIO } };
    const mat = new THREE.ShaderMaterial({ vertexShader: flowVert, fragmentShader: flowFrag, uniforms: u, depthTest: false, depthWrite: false });
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
    return { ok, rt: ok ? [mk(), mk()] : null, u, mat, scene, cam: new THREE.Camera(), i: 0 };
  }, [gl]);
  useEffect(() => () => {
    flow.mat.dispose();
    flow.rt?.forEach((r) => r.dispose());
  }, [flow]);
  useEffect(() => () => (geometry.dispose(), material.dispose(), backMaterial.dispose()), [geometry, material, backMaterial]);

  // everything the hero draws is compiled in the background while the gate is up; once it's ready
  // the gate can open (ReadySignal in Scene.jsx)
  useEffect(() => {
    heroJobs.set("david", { object: flow.scene, camera: flow.cam, target: flow.rt?.[0] });
  }, [flow]);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const W = size.width;
    const H = size.height;
    const vh = 2 * DZ * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const k = vh / H; // world units per CSS px at this depth
    const L = heroLayout(W, H);
    const leave = scroll.heroLeave;
    // the entrance runs on its own clock from the moment the gate clears
    // (counted frame by frame: the canvas's own clock starts again whenever drawing is paused)
    if (scroll.intro > 0.001) intro01.current = Math.min(1, intro01.current + Math.min(dt, 0.1) / ENTER);
    const intro = intro01.current;
    const settled = ease(intro);

    // he turns to look at the pointer, with a slow idle sway
    const lk = look.current;
    const f = 1 - Math.exp(-dt * 3);
    lk.x += (scroll.mouse.x - lk.x) * f;
    lk.y += (scroll.mouse.y - lk.y) * f;
    const yaw = lk.x * 0.42 + Math.sin(t * 0.33) * 0.13 + (1 - settled) * 0.18;
    const pitch = -lk.y * 0.17 + Math.sin(t * 0.27) * 0.045;
    euler.set(pitch, yaw, 0, "YXZ");
    q.setFromEuler(euler);

    // pinned to his box, rising out with the page as the hero scrolls (a little slower than it,
    // so there's time to watch him blow away)
    const cx = (L.left + L.bw / 2 - W / 2) * k;
    const cy = (H / 2 - (L.top + L.bh / 2)) * k + leave * vh * 0.45 + Math.sin(t * 0.8) * 0.006 * L.bh * k;
    tmp.set(cx, cy, -DZ).applyQuaternion(camera.quaternion).add(camera.position);
    const m = pts.current;
    m.position.copy(tmp);
    m.quaternion.copy(camera.quaternion).multiply(q);
    m.scale.set(L.bw * k, L.bh * k, L.bh * k);
    // (drawn, see-through, in the frames before the gate opens too: that's what sends the grains to
    // the graphics chip, so there's no hitch when he starts to gather)
    m.visible = leave < 0.999 && (intro > 0 || !window.__sceneReady);

    tmp.set(cx, cy, -DZ - 0.6).applyQuaternion(camera.quaternion).add(camera.position);
    const b = back.current;
    b.position.copy(tmp);
    b.quaternion.copy(camera.quaternion);
    const kb = (DZ + 0.6) / DZ;
    b.scale.set(L.bw * k * kb * 1.14, L.bh * k * kb * 1.14, 1);
    b.visible = m.visible;
    backUniforms.uShow.value = Math.min(1, Math.max(0, intro * 1.6 - 0.5)) * (1 - Math.min(1, leave * 1.6));

    // a couple of grains per pixel of him on this screen (more would only pile up on the same
    // pixels), each sized by how many are drawn
    const dpr = state.gl.getPixelRatio();
    const px = L.bw * L.bh * dpr * dpr * grains.cover;
    const used = Math.min(grains.n, Math.max(30000, Math.round(px * (PHONE ? 1.1 : 1.8 - perf.k * 0.2))));
    geometry.setDrawRange(0, used);
    // (sized so the grains overlap about two and a half deep: a closed surface that's still grain)
    uniforms.uSize.value = Math.max(1.0, Math.sqrt((px * 2.6) / used));
    uniforms.uTime.value = t;
    backUniforms.uTime.value = t;
    uniforms.uIntro.value = intro;
    uniforms.uLeave.value = leave;
    uniforms.uRot.value.setFromMatrix4(m4.makeRotationFromQuaternion(q));
    uniforms.uPtr.value.set(lk.x, lk.y);

    // the pointer's stroke across him this frame (in his uv, y up), stirred into the flow field
    const fu = flow.u;
    fu.uOn.value = 0;
    fu.uDt.value = Math.min(dt, 1 / 20);
    const p = ptr.current;
    if (p.fresh) {
      p.fresh = false;
      const top = L.top - leave * 0.45 * H;
      const U = (p.x - L.left) / L.bw, V = 1 - (p.y - top) / L.bh;
      const tr = trail.current;
      const last = tr.last;
      if (last && intro > 0.6 && leave < 0.5) {
        const near = (u, v) => u > -0.2 && u < 1.2 && v > -0.1 && v < 1.1;
        if (near(U, V) || near(last.u, last.v)) {
          const k = 1 / Math.max(t - last.t, 1 / 60);
          fu.uA.value.set(last.u, last.v);
          fu.uB.value.set(U, V);
          fu.uVel.value.set((U - last.u) * DAVID_RATIO * k, (V - last.v) * k);
          if (fu.uVel.value.length() > 4) fu.uVel.value.setLength(4);
          fu.uOn.value = 1;
          stirred.current = 0;
        }
      }
      tr.last = { u: U, v: V, t };
    }
    stirred.current += dt;
    const stir = flow.ok && m.visible && stirred.current < 9; // (long settled again by then)
    uniforms.uStir.value = stir ? 1 : 0;
    if (stir) {
      const src = flow.rt[flow.i], dst = flow.rt[1 - flow.i];
      fu.uPrev.value = src.texture;
      const prev = state.gl.getRenderTarget();
      state.gl.setRenderTarget(dst);
      state.gl.render(flow.scene, flow.cam);
      state.gl.setRenderTarget(prev);
      flow.i = 1 - flow.i;
      uniforms.uFlow.value = dst.texture;
    }
    backUniforms.uShadow.value.set(0.055 - lk.x * 0.035, -0.025 - lk.y * 0.015);
  });

  return (
    <>
      <mesh ref={back} material={backMaterial} renderOrder={2}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <points ref={pts} geometry={geometry} material={material} renderOrder={3} frustumCulled={false} />
    </>
  );
}
