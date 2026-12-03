// Prepares the thinker bust (components/scene/ThinkerBust.jsx) from public/hero/thinker-joint.webp:
//   thinker-color.webp   his colour and a clean cut-out, enlarged 2× with the detail added back. The source has a soft drop shadow round
//                        its outline and fades out towards the bottom; the outline is found row by
//                        row (relative to how solid that row is) and the shadow dropped.
//   thinker-normal.webp  his volume, made the same way as David's (scripts/hero-assets.mjs):
//                        rounded at the outline, swelling towards the middle, with the broad relief
//                        of the carving; normals in red and green, the depth in blue.
// Prints the depth/height ratio and the depth at the ember, which the component needs.
// Run: node scripts/thinker-assets.mjs
import sharp from "sharp";

const SRC = "public/hero/thinker-joint.webp";
const OUT = "public/hero";
const EMBER = { x: 0.2218, y: 0.63 };

const { data, info } = await sharp(SRC).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width;
const H = info.height;

// how solid each row is at its most solid (the bottom fades out)
const rowMax = new Float32Array(H);
for (let y = 0; y < H; y++) {
  let m = 0;
  for (let x = 0; x < W; x++) m = Math.max(m, data[(y * W + x) * 4 + 3]);
  rowMax[y] = m;
}
// smooth it, so the outline doesn't jitter from row to row
const fade = new Float32Array(H);
for (let y = 0; y < H; y++) {
  let s = 0;
  let n = 0;
  for (let k = -12; k <= 12; k++) {
    const yy = Math.min(H - 1, Math.max(0, y + k));
    s += rowMax[yy];
    n++;
  }
  fade[y] = s / n / 255;
}
// above the bottom fade the bust is solid: there a faint row is only the shadow, not a fade
let solid = 0;
for (let y = 0; y < H; y++) if (rowMax[y] >= 245) solid = y;
for (let y = 0; y < H; y++) if (y <= solid || fade[y] > 0.97) fade[y] = 1;

// the shape: alpha relative to its row, the faint shadow outside the outline dropped
const shape = new Float32Array(W * H);
const out = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const rel = data[i * 4 + 3] / 255 / Math.max(0.03, fade[y]);
    const s = Math.min(1, Math.max(0, (rel - 0.42) / 0.3));
    shape[i] = s;
    out[i * 4] = data[i * 4];
    out[i * 4 + 1] = data[i * 4 + 1];
    out[i * 4 + 2] = data[i * 4 + 2];
    out[i * 4 + 3] = Math.round(s * 255 * Math.min(1, fade[y]));
  }
// the colour under the soft edge is the dark shadow: pull it from inside instead
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (shape[i] <= 0 || shape[i] >= 1) continue;
    // nearest solid pixel towards the middle of the row
    const dir = x < W / 2 ? 1 : -1;
    for (let k = 1; k < 8; k++) {
      const j = i + dir * k;
      if (shape[j] >= 1) {
        out[i * 4] = data[j * 4];
        out[i * 4 + 1] = data[j * 4 + 1];
        out[i * 4 + 2] = data[j * 4 + 2];
        break;
      }
    }
  }
// enlarged 2× for a crisp carving: a Lanczos enlargement, then two detail layers added back
// (the fine texture of the marble, then the broader curves), as for David
const K = 2;
const w2 = W * K;
const h2 = H * K;
const rgb = await sharp(out, { raw: { width: W, height: H, channels: 4 } }).removeAlpha().resize(w2, h2, { kernel: "lanczos3" }).raw().toBuffer();
const fine = await sharp(rgb, { raw: { width: w2, height: h2, channels: 3 } }).blur(1.1).raw().toBuffer();
const form = await sharp(rgb, { raw: { width: w2, height: h2, channels: 3 } }).blur(4.5).raw().toBuffer();
const a2 = await sharp(out, { raw: { width: W, height: H, channels: 4 } }).extractChannel(3).resize(w2, h2, { kernel: "lanczos3" }).raw().toBuffer();
const big = Buffer.alloc(w2 * h2 * 4);
for (let i = 0; i < w2 * h2; i++) {
  for (let c = 0; c < 3; c++) {
    const o = i * 3 + c;
    const v = rgb[o] + 0.5 * (rgb[o] - fine[o]) + 0.4 * (rgb[o] - form[o]);
    big[i * 4 + c] = Math.max(0, Math.min(255, v));
  }
  big[i * 4 + 3] = a2[i];
}
await sharp(big, { raw: { width: w2, height: h2, channels: 4 } })
  .webp({ quality: 90, alphaQuality: 100, smartSubsample: true })
  .toFile(`${OUT}/thinker-color.webp`);

// ---------- the volume, at half size ----------
const nw = Math.round(W / 2);
const nh = Math.round(H / 2);
const S = nw / 457; // radii below were tuned for David's half-size map (914 wide)
const matte = new Float32Array(nw * nh);
const lum = new Float32Array(nw * nh);
for (let y = 0; y < nh; y++)
  for (let x = 0; x < nw; x++) {
    let m = 0;
    let l = 0;
    for (let dy = 0; dy < 2; dy++)
      for (let dx = 0; dx < 2; dx++) {
        const i = Math.min(H - 1, y * 2 + dy) * W + Math.min(W - 1, x * 2 + dx);
        m += shape[i];
        l += (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) / 255;
      }
    matte[y * nw + x] = m / 4;
    lum[y * nw + x] = (l / 4) * (m / 4 > 0.5 ? 1 : 0.5);
  }

// distance to the outline (chamfer 3-4); below the image the bust carries on
const INF = 1e9;
const dist = new Float32Array(nw * nh);
for (let i = 0; i < nw * nh; i++) dist[i] = matte[i] > 0.5 ? INF : 0;
const at = (x, y) => (y >= nh ? INF : x < 0 || x >= nw || y < 0 ? 0 : dist[y * nw + x]);
for (let y = 0; y < nh; y++)
  for (let x = 0; x < nw; x++) {
    const i = y * nw + x;
    if (!dist[i]) continue;
    dist[i] = Math.min(dist[i], at(x - 1, y) + 3, at(x, y - 1) + 3, at(x - 1, y - 1) + 4, at(x + 1, y - 1) + 4);
  }
for (let y = nh - 1; y >= 0; y--)
  for (let x = nw - 1; x >= 0; x--) {
    const i = y * nw + x;
    if (!dist[i]) continue;
    dist[i] = Math.min(dist[i], at(x + 1, y) + 3, at(x, y + 1) + 3, at(x + 1, y + 1) + 4, at(x - 1, y + 1) + 4);
  }

function blur(src, r) {
  r = Math.max(1, Math.round(r));
  let a = Float32Array.from(src);
  let b = new Float32Array(a.length);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < nh; y++)
      for (let x = 0; x < nw; x++) {
        let s = 0;
        for (let k = -r; k <= r; k++) s += a[y * nw + Math.min(nw - 1, Math.max(0, x + k))];
        b[y * nw + x] = s / (2 * r + 1);
      }
    [a, b] = [b, a];
    for (let y = 0; y < nh; y++)
      for (let x = 0; x < nw; x++) {
        let s = 0;
        for (let k = -r; k <= r; k++) s += a[Math.min(nh - 1, Math.max(0, y + k)) * nw + x];
        b[y * nw + x] = s / (2 * r + 1);
      }
    [a, b] = [b, a];
  }
  return a;
}

const lumMid = blur(lum, 3 * S);
const lumWide = blur(lum, 22 * S);
const R = 0.15 * nw;
const swell = blur(matte, 0.16 * nw);
let z = new Float32Array(nw * nh);
for (let i = 0; i < nw * nh; i++) {
  const d = Math.min(dist[i] / 3, R) / R;
  const relief = (lumMid[i] - lumWide[i]) * 0.06 * nw * Math.min(1, dist[i] / 3 / R);
  z[i] = R * Math.sqrt(Math.max(0, 1 - (1 - d) * (1 - d))) + 0.24 * nw * swell[i] + relief;
}
z = blur(z, 2 * S);
for (let i = 0; i < nw * nh; i++) z[i] *= Math.min(1, matte[i] * 1.6);
let zmax = 0;
for (const v of z) zmax = Math.max(zmax, v);

const nrm = Buffer.alloc(nw * nh * 3);
const zz = (x, y) => z[Math.min(nh - 1, Math.max(0, y)) * nw + Math.min(nw - 1, Math.max(0, x))];
for (let y = 0; y < nh; y++)
  for (let x = 0; x < nw; x++) {
    const dx = (zz(x + 1, y) - zz(x - 1, y)) / 2;
    const dy = (zz(x, y + 1) - zz(x, y - 1)) / 2;
    const len = Math.hypot(dx, dy, 1);
    const o = (y * nw + x) * 3;
    nrm[o] = Math.round((-dx / len) * 127.5 + 127.5);
    nrm[o + 1] = Math.round((dy / len) * 127.5 + 127.5);
    nrm[o + 2] = Math.round((z[y * nw + x] / zmax) * 255);
  }
await sharp(nrm, { raw: { width: nw, height: nh, channels: 3 } }).webp({ lossless: true }).toFile(`${OUT}/thinker-normal.webp`);

const ez = z[Math.round(EMBER.y * nh) * nw + Math.round(EMBER.x * nw)] / zmax;
console.log(`thinker ${W * 2}x${H * 2}  volume ${nw}x${nh}  depth/height ${(zmax / nh).toFixed(4)}  ember depth ${ez.toFixed(3)}`);
