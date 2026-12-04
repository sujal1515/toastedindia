// The thermal light: where the pointer goes over a bust, he turns cold blue, as if seen through
// a thermal camera, in a soft pool that trails after the pointer. Inside it: a cold palette
// (deep blue, electric blue, cyan, white) laid over his own light and shade, white-hot edges
// where his surface turns away, scanlines and a fizz of colour noise, and a faint bright fringe
// where the light gives way. Shared by components/scene/HeroDavid.jsx and ThinkerBust.jsx.
//   GLSL: add THERMAL_GLSL to the fragment shader and call thermal(col, shade, nv, uTime).
//   JS:   spread thermalUniforms() into the material's uniforms, call updateThermal() each frame
//         with his box on screen (CSS px).
// With a mouse it follows the pointer, fading in as it comes near him; on touch screens (no
// pointer) it wanders slowly over him on its own.
import * as THREE from "three";
import { cursor } from "@/lib/store";

export const THERMAL_GLSL = /* glsl */ `
  uniform vec2 uCurA;   // the light's head (drawing-buffer px, as gl_FragCoord)
  uniform vec2 uCurB;   // its tail, lagging behind
  uniform float uCurR;  // its radius (px)
  uniform float uCurOn; // 0..1
  float thHash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float thermalMask(){
    vec2 p = gl_FragCoord.xy;
    // a soft pool at the head, and a fainter one trailing behind it, blended
    float dA = length(p - uCurA) / uCurR;
    vec2 mid = mix(uCurA, uCurB, 0.55);
    float dM = length(p - mid) / (uCurR * 0.85);
    float dB = length(p - uCurB) / (uCurR * 0.7);
    float m = max(exp(-dA * dA * 1.4), max(exp(-dM * dM * 1.6) * 0.8, exp(-dB * dB * 1.8) * 0.55));
    return m * uCurOn;
  }
  vec3 thermalCold(float t){
    t = clamp(t, 0.0, 1.0) * 4.0;
    vec3 c0 = vec3(0.02, 0.04, 0.2), c1 = vec3(0.04, 0.22, 0.92), c2 = vec3(0.2, 0.58, 1.0);
    vec3 c3 = vec3(0.58, 0.9, 1.0), c4 = vec3(0.95, 1.0, 1.0);
    if (t < 1.0) return mix(c0, c1, t);
    if (t < 2.0) return mix(c1, c2, t - 1.0);
    if (t < 3.0) return mix(c2, c3, t - 2.0);
    return mix(c3, c4, t - 3.0);
  }
  vec3 thermal(vec3 col, float shade, vec3 nv, float time){
    float m = thermalMask();
    if (m < 0.003) return col;
    float fres = pow(1.0 - max(nv.z, 0.0), 1.7);
    vec3 c = thermalCold(0.04 + pow(shade, 1.6) * 0.72 + fres * 0.45);
    // white-hot along the edges that turn away
    c += vec3(0.7, 0.95, 1.0) * fres * fres * 0.8 * m;
    // the camera's picture: scanlines and a fizz of colour noise
    vec2 fc = gl_FragCoord.xy;
    float scan = 0.8 + 0.2 * step(0.5, fract(fc.y * 0.5));
    vec3 fizz = vec3(thHash(fc + fract(time * 7.1) * 97.0), thHash(fc + 17.0 + fract(time * 5.3) * 89.0), thHash(fc + 39.0 + fract(time * 6.7) * 83.0)) - 0.5;
    c = c * scan + fizz * 0.11;
    // a faint bright fringe where it gives way to his own colours
    float fringe = smoothstep(0.06, 0.25, m) * (1.0 - smoothstep(0.25, 0.55, m));
    c += vec3(0.35, 0.75, 1.0) * fringe * 0.3;
    return mix(col, c, smoothstep(0.02, 0.75, m));
  }
`;

export function thermalUniforms() {
  return {
    uCurA: { value: new THREE.Vector2(-1e5, -1e5) },
    uCurB: { value: new THREE.Vector2(-1e5, -1e5) },
    uCurR: { value: 100 },
    uCurOn: { value: 0 },
  };
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// state: an object kept per bust ({} to start). box: his bounds on screen, CSS px.
// r: the light's radius, CSS px. H: the canvas height, CSS px. dpr: the canvas pixel ratio.
export function updateThermal(state, u, box, r, H, dpr, dt, t, active = true) {
  const mouse = cursor.t > 0;
  let tx;
  let ty;
  let target;
  if (mouse) {
    tx = cursor.x;
    ty = cursor.y;
    // full on near him, fading out as the pointer goes further away
    const dx = Math.max(box.left - tx, 0, tx - (box.left + box.width));
    const dy = Math.max(box.top - ty, 0, ty - (box.top + box.height));
    target = 1 - smooth(r * 0.3, r * 1.6, Math.hypot(dx, dy));
  } else {
    // no pointer: it wanders over him on its own
    tx = box.left + box.width * (0.5 + 0.26 * Math.sin(t * 0.45) + 0.08 * Math.sin(t * 1.3));
    ty = box.top + box.height * (0.4 + 0.2 * Math.sin(t * 0.33 + 1.2));
    target = 0.9;
  }
  if (!active) target = 0;
  if (!state.a || (state.on || 0) < 0.01) {
    // (re)appearing: start where it is, rather than sweeping in from far away
    state.a = { x: tx, y: ty };
    state.b = { x: tx, y: ty };
  }
  const fa = 1 - Math.exp(-dt * 11);
  const fb = 1 - Math.exp(-dt * 4.5);
  state.a.x += (tx - state.a.x) * fa;
  state.a.y += (ty - state.a.y) * fa;
  state.b.x += (state.a.x - state.b.x) * fb;
  state.b.y += (state.a.y - state.b.y) * fb;
  state.on = (state.on || 0) + (target - (state.on || 0)) * (1 - Math.exp(-dt * 5));
  u.uCurA.value.set(state.a.x * dpr, (H - state.a.y) * dpr);
  u.uCurB.value.set(state.b.x * dpr, (H - state.b.y) * dpr);
  u.uCurR.value = r * dpr;
  u.uCurOn.value = state.on;
}
