// The water light: where the pointer goes over a bust, he goes under blue water with the sun
// shining down through it. A big soft pool that trails after the pointer, with a rippling edge
// like a water line; inside it he is lit from the pointer, as if the sun were there, so the side
// of him that faces it glows and the rest falls off into deep blue (that is what makes it read as
// 3D); over him run the bright, moving net of caustics the sun makes through ripples, wrapped
// round his form (bent by his surface normal) and split a little into colour at the edges, plus
// white-cyan rims where his surface turns away, and a faint camera grain and scanlines.
// Shared by components/scene/HeroDavid.jsx and ThinkerBust.jsx.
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
  // a ripple, for the pool's rippling edge
  float thRipple(vec2 p, float t){
    return sin(p.x * 3.1 + t * 1.7) * 0.5 + sin(p.y * 2.7 - t * 1.3 + p.x * 1.4) * 0.35 + sin((p.x + p.y) * 5.3 + t * 2.3) * 0.15;
  }
  float thermalMask(){
    vec2 p = gl_FragCoord.xy;
    vec2 q = p / uCurR;
    // the edge ripples like a water line
    float wob = 1.0 + 0.14 * thRipple(q * 1.3, uTime);
    float dA = length(p - uCurA) / (uCurR * wob);
    vec2 mid = mix(uCurA, uCurB, 0.55);
    float dM = length(p - mid) / (uCurR * 0.85 * wob);
    float dB = length(p - uCurB) / (uCurR * 0.7 * wob);
    float m = max(exp(-pow(dA, 2.6) * 1.1), max(exp(-pow(dM, 2.6) * 1.3) * 0.8, exp(-pow(dB, 2.6) * 1.5) * 0.55));
    return m * uCurOn;
  }
  // the bright net of light the sun throws through rippling water
  float thCaustic(vec2 uv, float t){
    vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
    vec2 i = p;
    float c = 1.0;
    float inten = 0.005;
    for (int n = 0; n < 4; n++) {
      float tt = t * (1.0 - 3.5 / float(n + 1));
      i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
      c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
    }
    c /= 4.0;
    c = 1.17 - pow(c, 1.4);
    return clamp(pow(abs(c), 8.0), 0.0, 1.6);
  }
  vec3 thermalCold(float t){
    t = clamp(t, 0.0, 1.0) * 4.0;
    vec3 c0 = vec3(0.01, 0.03, 0.16), c1 = vec3(0.02, 0.16, 0.62), c2 = vec3(0.05, 0.42, 0.95);
    vec3 c3 = vec3(0.3, 0.78, 1.0), c4 = vec3(0.85, 1.0, 1.0);
    if (t < 1.0) return mix(c0, c1, t);
    if (t < 2.0) return mix(c1, c2, t - 1.0);
    if (t < 3.0) return mix(c2, c3, t - 2.0);
    return mix(c3, c4, t - 3.0);
  }
  vec3 thermal(vec3 col, float shade, vec3 nv, float time){
    float m = thermalMask();
    if (m < 0.003) return col;
    vec2 fc = gl_FragCoord.xy;
    // lit from the pointer, as if the sun were there, a little in front of him
    vec3 L = normalize(vec3((uCurA - fc) / uCurR * 0.9, 1.1));
    float ndl = max(dot(nv, L), 0.0);
    float fres = pow(1.0 - max(nv.z, 0.0), 2.0);
    float lit = 0.06 + pow(shade, 1.3) * 0.38 + ndl * 0.42 + fres * 0.3;
    vec3 c = thermalCold(lit);
    // the caustics, wrapped round his form: the surface normal bends where they fall, and the
    // three colours land a touch apart, as sunlight through water does
    vec2 uv = fc / (uCurR * 1.15) + nv.xy * 0.32;
    float t = time * 0.55;
    vec2 k = vec2(0.012, 0.006);
    vec3 cau = vec3(thCaustic(uv - k, t), thCaustic(uv, t), thCaustic(uv + k, t));
    float sun = (0.35 + 0.9 * ndl) * smoothstep(0.15, 0.7, m);
    c += cau * vec3(0.55, 0.92, 1.0) * sun * 0.85;
    // soft shafts of light through the water, drifting
    float shaft = 0.5 + 0.5 * sin((fc.x * 0.6 + fc.y) / uCurR * 5.0 + time * 0.8 + thRipple(fc / uCurR, time) * 1.5);
    c += vec3(0.1, 0.35, 0.6) * shaft * shaft * 0.18 * ndl;
    // white-cyan rims where he turns away
    c += vec3(0.55, 0.92, 1.0) * fres * fres * 0.9;
    // the camera: faint scanlines and grain
    float scan = 0.9 + 0.1 * step(0.5, fract(fc.y * 0.5));
    vec3 fizz = vec3(thHash(fc + fract(time * 7.1) * 97.0), thHash(fc + 17.0 + fract(time * 5.3) * 89.0), thHash(fc + 39.0 + fract(time * 6.7) * 83.0)) - 0.5;
    c = c * scan + fizz * 0.07;
    // a bright line where the water meets the air
    float edge = smoothstep(0.08, 0.3, m) * (1.0 - smoothstep(0.3, 0.55, m));
    c += vec3(0.4, 0.85, 1.0) * edge * 0.45;
    return mix(col, c, smoothstep(0.03, 0.6, m));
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
