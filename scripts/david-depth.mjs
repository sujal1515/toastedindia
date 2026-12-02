// Builds a depth map for the David cut-out so the hero can show him as a 3D relief.
//   - shape: distance from the silhouette's edge, eased into a rounded dome (a head is round)
//   - features: the marble photo's own light and shade, high-passed, nudges the bright
//     forward-facing parts (nose, brow, cheekbones, curls) out and the shadows in
// Output: public/hero/david-depth.png (grey: white = nearest the viewer).
// Run: node scripts/david-depth.mjs
import sharp from "sharp";

const SRC = "public/hero/david-bust.webp";
const OUT = "public/hero/david-depth.png";
const W = 780;

const meta = await sharp(SRC).metadata();
const H = Math.round((W * meta.height) / meta.width);
const { data: rgba } = await sharp(SRC).resize(W, H).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

// alpha mask and luminance
const inside = new Uint8Array(W * H);
const lum = new Float32Array(W * H);
for (let i = 0; i < W * H; i++) {
  inside[i] = rgba[i * 4 + 3] > 140 ? 1 : 0;
  lum[i] = (rgba[i * 4] * 0.3 + rgba[i * 4 + 1] * 0.59 + rgba[i * 4 + 2] * 0.11) / 255;
}

// distance to the edge (two-pass chamfer); the bottom edge is the cut of the bust, not an edge
const INF = 1e9;
const dist = new Float32Array(W * H);
for (let i = 0; i < W * H; i++) dist[i] = inside[i] ? INF : 0;
const at = (x, y) => (x < 0 || x >= W || y < 0 ? 0 : y >= H ? INF : dist[y * W + x]);
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!inside[i]) continue;
    dist[i] = Math.min(dist[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414);
  }
for (let y = H - 1; y >= 0; y--)
  for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x;
    if (!inside[i]) continue;
    dist[i] = Math.min(dist[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414);
  }
let maxD = 0;
for (let i = 0; i < W * H; i++) if (inside[i]) maxD = Math.max(maxD, dist[i]);

// blurred luminance for the high-pass
const lumBuf = Buffer.from(lum.map((v) => Math.round(v * 255)));
const blurred = await sharp(lumBuf, { raw: { width: W, height: H, channels: 1 } }).blur(14).raw().toBuffer();

const out = Buffer.alloc(W * H);
for (let i = 0; i < W * H; i++) {
  if (!inside[i]) continue;
  const d = Math.min(1, dist[i] / maxD);
  const dome = Math.sqrt(1 - Math.pow(1 - d, 2)); // quarter-circle profile: round at the edges
  const detail = lum[i] - blurred[i] / 255; // bright bumps forward, dark creases back
  const v = 0.08 + 0.78 * dome + 0.9 * detail;
  out[i] = Math.max(1, Math.min(255, Math.round(v * 255)));
}
await sharp(out, { raw: { width: W, height: H, channels: 1 } }).blur(2.6).png().toFile(OUT);
console.log("wrote", OUT, W + "x" + H);
