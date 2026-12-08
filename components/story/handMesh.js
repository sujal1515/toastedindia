// A human hand and forearm in glass, holding a joint between its first two fingers (for the
// story of Toasted). Blocked in the way a sculptor would: a palm, the fleshy pad under the thumb,
// three bones to each finger and two to the thumb, each a tapering capsule with a nail on its
// tip, all melted into one another (smooth union), then a wrist and a forearm. That shape is a
// signed distance field; it's sampled on a fine grid and turned into triangles (surface nets),
// every vertex pulled onto the true surface and lit by the field's own normal, so it reads as
// one smooth cast piece.
//
// The index and middle fingers are built spread in a V, ready to take the joint; a second set of
// positions (a morph target) has them closed on it, so the hand can close its grip smoothly.
//
// Local frame: fingers point +x, the back of the hand is +y (palm down), the thumb is on +z.
// Units: 1 = 10 cm, the same as the joint (components/story/joint.js).

const V = (x, y, z) => [x, y, z];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / l, a[1] / l, a[2] / l];
};

// a capsule whose radius runs from r1 at a to r2 at b (Inigo Quilez's round cone)
function roundCone(a, b, r1, r2) {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
  const l2 = bax * bax + bay * bay + baz * baz;
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  return (px, py, pz) => {
    const pax = px - a[0], pay = py - a[1], paz = pz - a[2];
    const y = pax * bax + pay * bay + paz * baz;
    const z = y - l2;
    const qx = pax * l2 - bax * y, qy = pay * l2 - bay * y, qz = paz * l2 - baz * y;
    const x2 = qx * qx + qy * qy + qz * qz;
    const y2 = y * y * l2;
    const z2 = z * z * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
  };
}
// an ellipsoid (approximate distance, good enough near the surface)
function ellipsoid(c, r) {
  return (px, py, pz) => {
    const x = (px - c[0]) / r[0], y = (py - c[1]) / r[1], z = (pz - c[2]) / r[2];
    const k0 = Math.sqrt(x * x + y * y + z * z);
    const k1 = Math.sqrt((x * x) / (r[0] * r[0]) + (y * y) / (r[1] * r[1]) + (z * z) / (r[2] * r[2]));
    return (k0 * (k0 - 1)) / k1;
  };
}
const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

/* ---------------- the pose ---------------- */
// the joint it holds: its radius where the fingers take it (on the roll of card at its end)
export const JOINT_R = 0.051;
// how far along the first finger bones (from the knuckles) the joint sits between them
const GRIP_D = 0.27;
// a finger from its knuckle: bone lengths, radii at each joint (knuckle → tip), how far each
// joint bends toward the palm (radians), and how far the finger fans out (yaw): open (spread in
// a V, reaching) and, for index and middle, closed (pressed against the joint)
const FINGERS = [
  { base: V(0.88, 0.02, 0.25), len: [0.43, 0.26, 0.2], r: [0.095, 0.085, 0.075, 0.063], bend: [0.1, 0.2, 0.14], yaw: 0.5 },
  { base: V(0.9, 0.03, 0.07), len: [0.47, 0.29, 0.21], r: [0.098, 0.087, 0.077, 0.065], bend: [0.14, 0.26, 0.18], yaw: -0.36 },
  // ring and little finger curled loosely into the palm
  { base: V(0.86, 0.015, -0.11), len: [0.42, 0.26, 0.19], r: [0.092, 0.081, 0.071, 0.06], bend: [0.95, 1.2, 0.75], yaw: -0.2 },
  { base: V(0.78, -0.005, -0.27), len: [0.34, 0.21, 0.17], r: [0.082, 0.072, 0.063, 0.054], bend: [1.05, 1.2, 0.7], yaw: -0.3 },
];
// the thumb from its root at the wrist: three bones, resting along the side of the index finger
const THUMB = {
  base: V(0.16, -0.05, 0.27),
  bones: [
    { dir: norm(V(0.6, -0.34, 0.7)), len: 0.36, r: 0.13 },
    { dir: norm(V(0.88, -0.34, 0.3)), len: 0.3, r: 0.103 },
    { dir: norm(V(0.96, -0.24, -0.06)), len: 0.23, r: 0.09 },
  ],
  tip: 0.074,
};
const dirOf = (pitch, yaw) => V(Math.cos(pitch) * Math.cos(yaw), -Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw));
// closed yaw for index (0) and middle (1): their surfaces just touch the joint between them
const CLOSED = (() => {
  const I = FINGERS[0], M = FINGERS[1];
  const rI = (I.r[0] + I.r[1]) / 2, rM = (M.r[0] + M.r[1]) / 2;
  const need = rI + rM + JOINT_R * 2; // centre to centre, across the joint
  // share the closing between the two fingers, each turning toward the other
  const zI = (yaw) => I.base[2] + GRIP_D * Math.cos(I.bend[0]) * Math.sin(yaw);
  const zM = (yaw) => M.base[2] + GRIP_D * Math.cos(M.bend[0]) * Math.sin(yaw);
  let lo = 0, hi = 1;
  for (let i = 0; i < 40; i++) {
    const t = (lo + hi) / 2;
    const gap = zI(I.yaw * (1 - t) + 0.05 * t) - zM(M.yaw * (1 - t) - 0.05 * t);
    if (gap > need) lo = t;
    else hi = t;
  }
  return [I.yaw * (1 - lo) + 0.05 * lo, M.yaw * (1 - lo) - 0.05 * lo];
})();

function fingerSegs(f, yaw) {
  const segs = [];
  let p = f.base;
  let pitch = 0;
  for (let i = 0; i < 3; i++) {
    pitch += f.bend[i];
    const d = dirOf(pitch, yaw);
    const q = add(p, mul(d, f.len[i]));
    segs.push(roundCone(p, q, f.r[i], f.r[i + 1]));
    if (i === 2) {
      // the nail: a thin shell on the back of the last bone, near the tip
      const up = V(Math.sin(pitch) * Math.cos(yaw), Math.cos(pitch), Math.sin(pitch) * Math.sin(yaw));
      const c = add(add(q, mul(d, -f.len[2] * 0.36)), mul(up, f.r[3] * 0.62));
      segs.push(ellipsoid(c, [f.len[2] * 0.38, f.r[3] * 0.4, f.r[3] * 0.74]));
    }
    p = q;
  }
  return segs;
}
const fingerD = (segs, x, y, z) => {
  let f = segs[0](x, y, z);
  f = smin(f, segs[1](x, y, z), 0.04);
  f = smin(f, segs[2](x, y, z), 0.034);
  return smin(f, segs[3](x, y, z), 0.012);
};

function handParts() {
  // the palm: a flattened slab, thicker toward the wrist, and the pad under the little finger
  const palm = ellipsoid(V(0.47, -0.01, -0.01), V(0.52, 0.15, 0.42));
  const heel = ellipsoid(V(0.25, -0.05, -0.17), V(0.3, 0.15, 0.22));
  const thenar = roundCone(V(0.14, -0.08, 0.2), V(0.42, -0.08, 0.31), 0.15, 0.1); // under the thumb
  // the knuckle ridge across the back of the hand
  const ridge = roundCone(V(0.84, 0.04, 0.28), V(0.78, 0.02, -0.28), 0.1, 0.085);
  // wrist and forearm, a little wider than they are deep, running off the screen
  const wrist = roundCone(V(0.1, 0.0, 0.0), V(-0.55, 0.02, 0.0), 0.255, 0.28);
  const arm = roundCone(V(-0.55, 0.02, 0.0), V(-2.5, 0.06, 0.0), 0.28, 0.35);
  const flat = (f, s) => (x, y, z) => f(x, y * s, z) / s; // squash in y
  const wristF = flat(wrist, 1.32);
  const armF = flat(arm, 1.22);
  const fingers = FINGERS.map((f) => fingerSegs(f, f.yaw));
  const thumb = [];
  {
    let p = THUMB.base;
    THUMB.bones.forEach((b, i) => {
      const q = add(p, mul(b.dir, b.len));
      thumb.push(roundCone(p, q, b.r, i < 2 ? THUMB.bones[i + 1].r : THUMB.tip));
      p = q;
    });
  }
  // everything but the index and middle fingers
  const rest = (x, y, z) => {
    let d = palm(x, y, z);
    d = smin(d, heel(x, y, z), 0.14);
    d = smin(d, thenar(x, y, z), 0.14);
    d = smin(d, ridge(x, y, z), 0.12);
    d = smin(d, wristF(x, y, z), 0.22);
    d = smin(d, armF(x, y, z), 0.28);
    d = smin(d, fingerD(fingers[2], x, y, z), 0.08);
    d = smin(d, fingerD(fingers[3], x, y, z), 0.08);
    let t = thumb[0](x, y, z);
    t = smin(t, thumb[1](x, y, z), 0.045);
    t = smin(t, thumb[2](x, y, z), 0.035);
    return smin(d, t, 0.12);
  };
  const index = (x, y, z) => fingerD(fingers[0], x, y, z);
  const middle = (x, y, z) => fingerD(fingers[1], x, y, z);
  const sdf = (x, y, z) => smin(smin(rest(x, y, z), index(x, y, z), 0.08), middle(x, y, z), 0.08);
  return { sdf, rest, index, middle };
}

/* ---------------- surface nets ---------------- */
export function buildHand(cell = 0.02) {
  const { sdf, rest, index, middle } = handParts();
  const b0 = [-2.4, -0.9, -0.66];
  const b1 = [2.05, 0.44, 0.9];
  const nx = Math.ceil((b1[0] - b0[0]) / cell);
  const ny = Math.ceil((b1[1] - b0[1]) / cell);
  const nz = Math.ceil((b1[2] - b0[2]) / cell);
  const sx = nx + 1, sy = ny + 1, sz = nz + 1;
  // sample the field; far from the surface a coarse sample is enough (only its sign matters)
  const B = 4;
  const cx = Math.ceil(sx / B) + 1, cy = Math.ceil(sy / B) + 1, cz = Math.ceil(sz / B) + 1;
  const CF = new Float32Array(cx * cy * cz);
  for (let k = 0; k < cz; k++)
    for (let j = 0; j < cy; j++)
      for (let i = 0; i < cx; i++) CF[i + cx * (j + cy * k)] = sdf(b0[0] + i * B * cell, b0[1] + j * B * cell, b0[2] + k * B * cell);
  const band = cell * B * 1.6;
  const F = new Float32Array(sx * sy * sz);
  for (let k = 0; k < sz; k++)
    for (let j = 0; j < sy; j++)
      for (let i = 0; i < sx; i++) {
        const c = CF[Math.round(i / B) + cx * (Math.round(j / B) + cy * Math.round(k / B))];
        F[i + sx * (j + sy * k)] = Math.abs(c) > band ? c : sdf(b0[0] + i * cell, b0[1] + j * cell, b0[2] + k * cell);
      }

  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cellV = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  const val = new Float32Array(8);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const v = F[i + C[c][0] + sx * (j + C[c][1] + sy * (k + C[c][2]))];
          val[c] = v;
          if (v < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let ax = 0, ay = 0, az = 0, n = 0;
        for (const [a, b] of E) {
          if ((val[a] < 0) === (val[b] < 0)) continue;
          const t = val[a] / (val[a] - val[b]);
          ax += C[a][0] + (C[b][0] - C[a][0]) * t;
          ay += C[a][1] + (C[b][1] - C[a][1]) * t;
          az += C[a][2] + (C[b][2] - C[a][2]) * t;
          n++;
        }
        cellV[i + nx * (j + ny * k)] = pos.length / 3;
        pos.push(b0[0] + (i + ax / n) * cell, b0[1] + (j + ay / n) * cell, b0[2] + (k + az / n) * cell);
      }

  // pull each vertex onto the true surface and take its normal from the field
  const eps = cell * 0.35;
  const nrm = new Float32Array(pos.length);
  const grad = (x, y, z, out, o) => {
    const gx = sdf(x + eps, y, z) - sdf(x - eps, y, z);
    const gy = sdf(x, y + eps, z) - sdf(x, y - eps, z);
    const gz = sdf(x, y, z + eps) - sdf(x, y, z - eps);
    const l = Math.hypot(gx, gy, gz) || 1;
    out[o] = gx / l; out[o + 1] = gy / l; out[o + 2] = gz / l;
  };
  for (let v = 0; v < pos.length; v += 3) {
    for (let it = 0; it < 3; it++) {
      grad(pos[v], pos[v + 1], pos[v + 2], nrm, v);
      if (it === 2) break;
      const d = sdf(pos[v], pos[v + 1], pos[v + 2]);
      pos[v] -= nrm[v] * d; pos[v + 1] -= nrm[v + 1] * d; pos[v + 2] -= nrm[v + 2] * d;
    }
  }

  // a quad across every grid edge the surface cuts
  const idx = [];
  const cv = (i, j, k) => cellV[i + nx * (j + ny * k)];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  for (let k = 0; k < sz; k++)
    for (let j = 0; j < sy; j++)
      for (let i = 0; i < sx; i++) {
        const f0 = F[i + sx * (j + sy * k)] < 0;
        if (i < nx && j > 0 && k > 0 && j < ny && k < nz) {
          const f1 = F[i + 1 + sx * (j + sy * k)] < 0;
          if (f0 !== f1) quad(cv(i, j - 1, k - 1), cv(i, j, k - 1), cv(i, j, k), cv(i, j - 1, k), f1);
        }
        if (j < ny && i > 0 && k > 0 && i < nx && k < nz) {
          const f1 = F[i + sx * (j + 1 + sy * k)] < 0;
          if (f0 !== f1) quad(cv(i - 1, j, k - 1), cv(i - 1, j, k), cv(i, j, k), cv(i, j, k - 1), f1);
        }
        if (k < nz && i > 0 && j > 0 && i < nx && j < ny) {
          const f1 = F[i + sx * (j + sy * (k + 1))] < 0;
          if (f0 !== f1) quad(cv(i - 1, j - 1, k), cv(i, j - 1, k), cv(i, j, k), cv(i - 1, j, k), f1);
        }
      }
  const P = Float32Array.from(pos);
  const I = Uint32Array.from(idx);
  // make sure every triangle faces out (along the field's normal)
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const dot = fx * (nrm[a] + nrm[b] + nrm[c]) + fy * (nrm[a + 1] + nrm[b + 1] + nrm[c + 1]) + fz * (nrm[a + 2] + nrm[b + 2] + nrm[c + 2]);
    if (dot < 0) {
      const s = I[t + 1];
      I[t + 1] = I[t + 2];
      I[t + 2] = s;
    }
  }

  // the grip closed: index and middle each turn about their knuckle (around the palm's normal)
  // toward each other. A vertex belongs to a finger as much as that finger is nearer to it than
  // the rest of the hand, so the turn fades out smoothly across the knuckle and the web.
  const MP = new Float32Array(P.length);
  const MN = new Float32Array(P.length);
  const dI = CLOSED[0] - FINGERS[0].yaw;
  const dM = CLOSED[1] - FINGERS[1].yaw;
  const sig = (x) => 1 / (1 + Math.exp(-x));
  const K = 0.018;
  for (let v = 0; v < P.length; v += 3) {
    const x = P[v], y = P[v + 1], z = P[v + 2];
    const r = rest(x, y, z), a = index(x, y, z), m = middle(x, y, z);
    // past the knuckle only (no turning the back of the hand)
    const pastI = sig((x - FINGERS[0].base[0] + 0.02) / 0.03);
    const pastM = sig((x - FINGERS[1].base[0] + 0.02) / 0.03);
    const wI = sig((Math.min(r, m) - a) / K) * pastI;
    const wM = sig((Math.min(r, a) - m) / K) * pastM;
    let px = x, pz = z, nx2 = nrm[v], nz2 = nrm[v + 2];
    for (const [w, d, f] of [[wI, dI, FINGERS[0]], [wM, dM, FINGERS[1]]]) {
      if (w < 1e-3) continue;
      const ang = d * w;
      const c = Math.cos(ang), s = Math.sin(ang);
      const ox = px - f.base[0], oz = pz - f.base[2];
      px = f.base[0] + ox * c - oz * s;
      pz = f.base[2] + ox * s + oz * c;
      const tx = nx2 * c - nz2 * s;
      nz2 = nx2 * s + nz2 * c;
      nx2 = tx;
    }
    MP[v] = px; MP[v + 1] = y; MP[v + 2] = pz;
    MN[v] = nx2; MN[v + 1] = nrm[v + 1]; MN[v + 2] = nz2;
  }
  return { position: P, normal: nrm, index: I, closedPosition: MP, closedNormal: MN };
}

// where the joint sits in the closed hand: between the first bones of the index and middle
// fingers, its length running through the gap (mostly along the palm's normal, leaning toward
// the fingertips), its burning end out over the back of the hand
export function gripFrame() {
  const at = (f, yaw) => add(f.base, mul(dirOf(f.bend[0], yaw), GRIP_D));
  const a = at(FINGERS[0], CLOSED[0]);
  const b = at(FINGERS[1], CLOSED[1]);
  const p = mul(add(a, b), 0.5);
  return { point: p, axis: norm(V(0.75, 1, 0.0)) };
}
