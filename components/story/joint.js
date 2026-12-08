// A hand-rolled joint, made of glass, lit (for the story of Toasted).
//   - the paper: a cone rolled from one sheet, a little out of round, with soft creases down its
//     length and the gummed edge of the sheet lying over the turn beneath it as a fine step that
//     winds up the cone. A paper grain (a normal map) runs through it.
//   - the crutch: a strip of card rolled into a spiral at the narrow end, frosted
//   - the lit end: the paper charred black and ragged where it's burning back, a short cap of
//     grey ash, and the ember under it, glowing orange and flickering (brighter on a drag)
// Units: 1 = 10 cm, so it's about 11 cm long and 1 cm across at the crutch (the hand,
// components/story/handMesh.js, uses the same units). The narrow end is at y = 0, the lit end up.
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const LEN = 1.1;
export const BURN = 1.04; // where the paper ends and the ash begins
const CRUTCH = 0.235;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// radius of the paper cone along its length (y from 0 to the burn line)
const PROFILE = [
  [0, 0], [0.043, 0], [0.0485, 0.003], [0.0505, 0.014], [0.0508, 0.232], [0.052, 0.26],
  [0.0565, 0.4], [0.062, 0.58], [0.0675, 0.78], [0.0725, 0.95], [0.074, 1.01], [0.0738, 1.035],
  [0.071, 1.048], [0.05, 1.053], [0, 1.055],
];
export const radiusAt = (y) => {
  for (let i = 1; i < PROFILE.length; i++) {
    const [r1, y1] = PROFILE[i];
    const [r0, y0] = PROFILE[i - 1];
    if (y <= y1 && y1 > y0) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return 0;
};
// where the sheet's edge lies, as an angle, at height y: it winds a little round the cone
const seamAt = (y) => -0.9 + y * 1.4;
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// a lathe whose normals are smooth everywhere (including across the lathe's own seam) but which
// keeps its uvs, so a paper grain can be mapped round it
function smoothLathe(points, segs, shape) {
  const g = new THREE.LatheGeometry(points, segs);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 1e-6) continue;
    const a = Math.atan2(z, x);
    const r2 = shape(r, a, y);
    pos.setXYZ(i, Math.cos(a) * r2, y, Math.sin(a) * r2);
  }
  const bare = g.clone();
  bare.deleteAttribute("uv");
  bare.deleteAttribute("normal");
  const merged = mergeVertices(bare, 1e-5);
  merged.computeVertexNormals();
  const key = (x, y, z) => `${Math.round(x * 1e5)},${Math.round(y * 1e5)},${Math.round(z * 1e5)}`;
  const map = new Map();
  const mp = merged.attributes.position, mn = merged.attributes.normal;
  for (let i = 0; i < mp.count; i++) map.set(key(mp.getX(i), mp.getY(i), mp.getZ(i)), i);
  const nrm = g.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const j = map.get(key(pos.getX(i), pos.getY(i), pos.getZ(i)));
    if (j !== undefined) nrm.setXYZ(i, mn.getX(j), mn.getY(j), mn.getZ(j));
  }
  bare.dispose();
  merged.dispose();
  return g;
}

export function buildJoint() {
  const curve = new THREE.SplineCurve(PROFILE.map(([r, y]) => new THREE.Vector2(r, y)));
  const pts = curve.getPoints(220).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
  pts[0].x = 0;
  pts[pts.length - 1].x = 0;
  const body = smoothLathe(pts, 260, (r, a, y) => {
    if (y < 0.004) return r;
    let k = 1;
    // a little out of round, soft creases down its length, a few shallow dents
    k += 0.012 * Math.sin(2 * a + 0.7) * smooth(CRUTCH, 0.5, y);
    k += 0.006 * Math.sin(a * 7 + y * 6) + 0.004 * Math.sin(a * 13 - y * 17);
    k -= 0.01 * Math.exp(-((y - 0.62) ** 2) / 0.004) * Math.max(0, Math.cos(a - 2.2)) ** 6;
    // the overlapping edge of the sheet: one paper's thickness proud, its edge crisp
    const d = wrapA(a - seamAt(y));
    const flap = smooth(-0.045, 0.0, d) * (1 - smooth(0.9, 1.6, d));
    let r2 = r * k + 0.0016 * flap * smooth(0.0, 0.03, y);
    // the very end, burning back: ragged
    r2 *= 1 - 0.05 * smooth(1.02, 1.05, y) * (0.5 + 0.5 * Math.sin(a * 9 + 1.3) * Math.sin(a * 4));
    return r2;
  });

  // the crutch: a strip of card rolled into a spiral inside the narrow end
  const shape = new THREE.Shape();
  const turns = 2.4;
  const N = 110;
  const sp = (t, off) => {
    const a = t * Math.PI * 2 * turns;
    const r = 0.008 + 0.034 * t + off;
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  for (let i = 0; i <= N; i++) {
    const [x, y] = sp(i / N, 0.0032);
    i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y);
  }
  for (let i = N; i >= 0; i--) {
    const [x, y] = sp(i / N, 0);
    shape.lineTo(x, y);
  }
  const crutch = new THREE.ExtrudeGeometry(shape, { depth: CRUTCH - 0.012, bevelEnabled: false, curveSegments: 1 });
  crutch.rotateX(-Math.PI / 2);
  crutch.translate(0, 0.006, 0);
  crutch.computeVertexNormals();

  // the char: a thin skin just outside the paper below the burn line (shaded in charMaterial)
  const cp = [];
  for (let i = 0; i <= 40; i++) {
    const y = 0.975 + (i / 40) * 0.08;
    cp.push(new THREE.Vector2(radiusAt(Math.min(y, 1.035)) * 1.012 + 0.0004, y));
  }
  const char = new THREE.LatheGeometry(cp, 160);

  // the ash cap and the ember under it: a short, slightly flared cone with a crumbled top
  const ap = [
    [0.0732, 1.028], [0.0745, 1.044], [0.0732, 1.06], [0.069, 1.072], [0.058, 1.081], [0.036, 1.087],
    [0, 1.089],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const ash = new THREE.LatheGeometry(new THREE.SplineCurve(ap).getPoints(40), 120);
  const apos = ash.attributes.position;
  for (let i = 0; i < apos.count; i++) {
    const x = apos.getX(i), y = apos.getY(i), z = apos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 1e-6) continue;
    const a = Math.atan2(z, x);
    const n = Math.sin(a * 11 + y * 90) * 0.5 + Math.sin(a * 23 - y * 160) * 0.3 + Math.sin(a * 5 + 2) * 0.4;
    const r2 = r * (1 + 0.035 * n * smooth(1.045, 1.08, y));
    apos.setXYZ(i, Math.cos(a) * r2, y + 0.004 * n * smooth(1.07, 1.089, y), Math.sin(a) * r2);
  }
  ash.computeVertexNormals();
  return { body, crutch, char, ash };
}

/* ---------------- paper grain, as a normal map ---------------- */
export function paperGrain(size = 512) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  // a height field of fibres: long soft streaks running along the paper (v), crossed by a few
  const h = new Float32Array(size * size);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let f = 0; f < 2600; f++) {
    const x0 = rnd() * size, y0 = rnd() * size;
    const len = 20 + rnd() * 90;
    const ang = Math.PI / 2 + (rnd() - 0.5) * 0.9;
    const amp = 0.25 + rnd() * 0.75;
    for (let s = 0; s < len; s++) {
      const x = Math.floor(x0 + Math.cos(ang) * s + size) % size;
      const y = Math.floor(y0 + Math.sin(ang) * s + size) % size;
      h[x + y * size] += amp * Math.sin((s / len) * Math.PI);
    }
  }
  for (let i = 0; i < h.length; i++) h[i] += rnd() * 0.5;
  const img = ctx.createImageData(size, size);
  const at = (x, y) => h[((x + size) % size) + ((y + size) % size) * size];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 0.6;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 0.6;
      const l = Math.hypot(dx, dy, 1);
      const o = (x + y * size) * 4;
      img.data[o] = ((-dx / l) * 0.5 + 0.5) * 255;
      img.data[o + 1] = ((-dy / l) * 0.5 + 0.5) * 255;
      img.data[o + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      img.data[o + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 5);
  return t;
}

/* ---------------- the burning end ---------------- */
const NOISE = /* glsl */ `
  float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * n3(p); p *= 2.03; a *= 0.5; } return s; }
`;

// the ash and the ember: grey flaky ash with orange fire showing through its cracks, brightest
// in a ring where it meets the paper; heat (about 1 at rest, up to 3 on a drag) brings the glow
// up the cap
export function emberMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uHeat: { value: 1 }, uLit: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main() {
        vP = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uHeat; uniform float uLit;
      varying vec3 vP; varying vec3 vN; varying vec3 vV;
      ${NOISE}
      void main() {
        float t = uTime;
        vec3 q = vP * vec3(90.0, 70.0, 90.0);
        float cracks = fbm(q + vec3(0.0, -t * 0.35, 0.0));
        float fine = n3(q * 3.1 + t * 0.6);
        float flick = 0.85 + 0.15 * sin(t * 13.0 + fine * 6.0) * sin(t * 7.3);
        // the fire under everything: deep red where it's cooler, orange, yellow-white at its hottest
        float fire = (0.62 + 0.55 * cracks + 0.25 * fine) * flick * (0.8 + 0.22 * uHeat);
        vec3 hot = mix(vec3(0.5, 0.05, 0.0), vec3(0.98, 0.32, 0.02), smoothstep(0.55, 1.0, fire));
        hot = mix(hot, vec3(1.0, 0.62, 0.22), smoothstep(1.15, 1.6, fire));
        vec3 col = hot * (0.9 + 0.3 * uHeat);
        // flakes of ash over it, more of them toward the top, burnt away on a drag
        float flakes = smoothstep(0.5, 0.66, fbm(q * 1.4 + vec3(3.0, -t * 0.04, 0.0)));
        float top = smoothstep(1.04, 1.08, vP.y);
        float ashMask = flakes * (0.25 + 0.6 * top) * (1.0 - 0.55 * smoothstep(1.4, 3.0, uHeat));
        vec3 ash = mix(vec3(0.3, 0.29, 0.28), vec3(0.8, 0.78, 0.75), smoothstep(0.35, 0.8, fbm(q * 2.3)));
        float lit = 0.55 + 0.45 * max(dot(vN, normalize(vec3(-0.3, 0.8, 0.6))), 0.0);
        col = mix(col, ash * lit, ashMask);
        // the brightest ring, where it eats into the paper
        float ring = exp(-pow((vP.y - 1.034) / 0.009, 2.0));
        col += vec3(1.0, 0.55, 0.15) * ring * 0.7 * flick;
        // not lit yet (uLit 0): cold grey ash, the fire only catching in the cracks as it comes up
        vec3 cold = mix(vec3(0.12, 0.11, 0.105), vec3(0.5, 0.48, 0.45), smoothstep(0.35, 0.8, fbm(q * 2.3))) * lit;
        float th = 1.0 - 1.3 * uLit;
        col = mix(cold, col, smoothstep(th, th + 0.3, cracks));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

// the char on the paper below the ember: black at the burn line, browning, then gone, its
// edge ragged and glowing where it's still catching
export function charMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uHeat: { value: 1 }, uLit: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec3 vP;
      void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uHeat; uniform float uLit;
      varying vec3 vP;
      ${NOISE}
      void main() {
        float a = atan(vP.z, vP.x);
        float edge = 1.02 - 0.022 * fbm(vec3(cos(a) * 3.0, sin(a) * 3.0, 0.0) * 3.0 + vec3(0.0, 0.0, uTime * 0.05));
        float d = vP.y - edge; // > 0 above the char's ragged edge
        float charred = smoothstep(-0.012, 0.004, d);
        float brown = smoothstep(-0.03, -0.004, d) * (1.0 - charred);
        float glow = exp(-pow((d - 0.003) / 0.004, 2.0)) * (0.6 + 0.4 * sin(uTime * 9.0 + a * 5.0)) * (0.7 + 0.3 * uHeat) * uLit;
        vec3 col = mix(vec3(0.42, 0.24, 0.1), vec3(0.05, 0.04, 0.035), charred);
        col += vec3(1.0, 0.35, 0.04) * glow * 1.6;
        float alpha = max(charred * 0.96, brown * 0.5) + glow * 0.5;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }`,
  });
}

// a soft round glow (for the ember's light, and the smoke)
export function softDot(inner = "rgba(255,170,60,1)", outer = "rgba(255,80,0,0)", size = 128) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  // a halo, not a disc: soft in the middle so the ember itself shows through it
  g.addColorStop(0, inner.replace(/[\d.]+\)$/, "0.35)"));
  g.addColorStop(0.18, inner.replace(/[\d.]+\)$/, "0.5)"));
  g.addColorStop(0.45, inner.replace(/[\d.]+\)$/, "0.16)"));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// a puff of smoke: wisps (fractal noise, thresholded) fading out toward the edges
export function smokePuff(size = 128) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const layers = [4, 8, 16].map((g) => ({ g, v: Array.from({ length: (g + 1) * (g + 1) }, rnd) }));
  const noise = (x, y) => {
    let s = 0, a = 0.55, t = 0;
    for (const { g, v } of layers) {
      const fx = x * g, fy = y * g;
      const i = Math.floor(fx), j = Math.floor(fy);
      const u = fx - i, w = fy - j;
      const su = u * u * (3 - 2 * u), sw = w * w * (3 - 2 * w);
      const at = (ii, jj) => v[Math.min(g, ii) + Math.min(g, jj) * (g + 1)];
      const top = at(i, j) + (at(i + 1, j) - at(i, j)) * su;
      const bot = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * su;
      s += (top + (bot - top) * sw) * a;
      t += a;
      a *= 0.55;
    }
    return s / t;
  };
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = x / size - 0.5, dy = y / size - 0.5;
      const r = Math.hypot(dx, dy) * 2;
      const fall = Math.max(0, 1 - r) ** 1.6;
      const n = noise(x / size, y / size);
      const wisp = Math.min(1, Math.max(0, (n - 0.38) / 0.3));
      const o = (x + y * size) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = 255;
      img.data[o + 3] = 255 * fall * wisp * 0.7;
    }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
