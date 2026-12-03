// Prepares the hero images.
//   - David, as the source of the chrome bust (components/scene/HeroDavid.jsx):
//       david-chrome.webp  his colour and cut-out, cropped tight to the bust, enlarged 2×. The
//                          poster cut-out is soft and blocky, so a median pass takes out the
//                          compression blocks, it is enlarged with a Lanczos filter, two detail
//                          layers are added back (fine carving, then the broader curves), and
//                          the red of his eyes is deepened. The soft drop shadow baked into the
//                          poster's alpha is dropped, and the speech bubble is cut away (it is
//                          drawn in HTML).
//       david-normal.webp  the bust's volume: a smooth depth made from his outline (rounded at
//                          the edges, swelling towards the middle), as surface normals in red
//                          and green and the depth itself in blue. The shader adds the fine
//                          detail of the carving on top from the colour image.
//   - Backgrounds: the two halftone purples, for the smoke effect.
// Run: node scripts/hero-assets.mjs <folder with 15.webp, 16.jpg, 17.jpg>
import sharp from "sharp";

const SRC = process.argv[2];
if (!SRC) throw new Error("pass the folder with the source images");
const OUT = "public/hero";
const K = 2;

const src = `${SRC}/15.webp`;
const { width: W, height: H } = await sharp(src).metadata();
const w = W * K;
const h = H * K;

// the bust's box in the poster (1×), right of it is the speech bubble
const CROP = { x: 16, y: 0, w: 914, h: H };
const BUBBLE = { x: 922, y: 140, y2: 480 };

// ---------- colour: clean, enlarge, add the detail back ----------
const base = await sharp(src).removeAlpha().median(3).resize(w, h, { kernel: "lanczos3" }).raw().toBuffer();
const blurFine = await sharp(base, { raw: { width: w, height: h, channels: 3 } }).blur(1.1).raw().toBuffer();
const blurForm = await sharp(base, { raw: { width: w, height: h, channels: 3 } }).blur(4.5).raw().toBuffer();
const col = Buffer.alloc(w * h * 3);
for (let i = 0; i < w * h; i++) {
  const o = i * 3;
  const v = [0, 1, 2].map((c) => {
    let x = base[o + c] + 1.1 * (base[o + c] - blurFine[o + c]) + 0.55 * (base[o + c] - blurForm[o + c]);
    x = 128 + (x - 128) * 1.07;
    return Math.max(0, Math.min(255, x));
  });
  let [r, g, b] = v;
  const redness = r - Math.max(g, b);
  if (redness > 24) {
    const k = Math.min(1, (redness - 24) / 50);
    r = Math.min(255, r * (1 + 0.1 * k));
    g *= 1 - 0.25 * k;
    b *= 1 - 0.18 * k;
  }
  col[o] = r;
  col[o + 1] = g;
  col[o + 2] = b;
}

// ---------- the cut-out: the bust only (the drop shadow is a faint dark alpha, so it falls away) ----------
const alpha = await sharp(src).extractChannel(3).resize(w, h, { kernel: "lanczos3" }).raw().toBuffer();
for (let y = 0; y < h; y++) {
  for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const inBubble = x >= BUBBLE.x * K && y >= BUBBLE.y * K && y < BUBBLE.y2 * K;
    alpha[i] = inBubble ? 0 : Math.max(0, Math.min(255, ((alpha[i] - 120) / 105) * 255));
  }
}

const cx = CROP.x * K;
const cw = CROP.w * K;
const ch = CROP.h * K;
// (sharp skips an extract that follows joinChannel, so the join is written out first)
const rgba = await sharp(col, { raw: { width: w, height: h, channels: 3 } })
  .joinChannel(alpha, { raw: { width: w, height: h, channels: 1 } })
  .raw()
  .toBuffer();
await sharp(rgba, { raw: { width: w, height: h, channels: 4 } })
  .extract({ left: cx, top: 0, width: cw, height: ch })
  .webp({ quality: 92, alphaQuality: 100, smartSubsample: true })
  .toFile(`${OUT}/david-chrome.webp`);

// ---------- the volume, at a quarter of that size ----------
const nw = Math.round(cw / 4);
const nh = Math.round(ch / 4);
const small = await sharp(alpha, { raw: { width: w, height: h, channels: 1 } })
  .extract({ left: cx, top: 0, width: cw, height: ch })
  .resize(nw, nh, { kernel: "lanczos3" })
  .extractChannel(0)
  .raw()
  .toBuffer();
if (small.length !== nw * nh) throw new Error("the matte should be one channel");
const matte = Float32Array.from(small, (v) => v / 255);

// distance to the outline (chamfer 3-4). The bottom edge is where the frame cuts his chest, so
// the bust carries on below it: rows past the bottom count as inside.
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

// separable box blur, three passes ≈ gaussian; edges clamp
function blur(src, r) {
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

// the carving's own light and shade, as gentle relief (brows, nose, cheeks, the big curls):
// the middle frequencies of its brightness, the fine texture and the overall light taken out
const lumBuf = await sharp(rgba, { raw: { width: w, height: h, channels: 4 } })
  .extract({ left: cx, top: 0, width: cw, height: ch })
  .removeAlpha()
  .resize(nw, nh, { kernel: "lanczos3" })
  .greyscale()
  .extractChannel(0)
  .raw()
  .toBuffer();
const lum = Float32Array.from(lumBuf, (v, i) => (v / 255) * (matte[i] > 0.5 ? 1 : 0.5));
const lumMid = blur(lum, 3);
const lumWide = blur(lum, 22);

// rounded at the outline (a quarter circle of radius R), a broad dome towards the middle, and
// the relief on top
const R = 0.15 * nw;
const swell = blur(matte, Math.round(0.16 * nw));
let z = new Float32Array(nw * nh);
for (let i = 0; i < nw * nh; i++) {
  const d = Math.min(dist[i] / 3, R) / R;
  const relief = (lumMid[i] - lumWide[i]) * 0.06 * nw * Math.min(1, dist[i] / 3 / R);
  z[i] = R * Math.sqrt(Math.max(0, 1 - (1 - d) * (1 - d))) + 0.24 * nw * swell[i] + relief;
}
z = blur(z, 2);
for (let i = 0; i < nw * nh; i++) z[i] *= Math.min(1, matte[i] * 1.6);
let zmax = 0;
for (const v of z) zmax = Math.max(zmax, v);

const nrm = Buffer.alloc(nw * nh * 3);
const zz = (x, y) => z[Math.min(nh - 1, Math.max(0, y)) * nw + Math.min(nw - 1, Math.max(0, x))];
for (let y = 0; y < nh; y++)
  for (let x = 0; x < nw; x++) {
    const dx = (zz(x + 1, y) - zz(x - 1, y)) / 2;
    const dy = (zz(x, y + 1) - zz(x, y - 1)) / 2; // image y runs down
    const len = Math.hypot(dx, dy, 1);
    const o = (y * nw + x) * 3;
    nrm[o] = Math.round((-dx / len) * 127.5 + 127.5);
    nrm[o + 1] = Math.round((dy / len) * 127.5 + 127.5); // up is +
    nrm[o + 2] = Math.round((z[y * nw + x] / zmax) * 255);
  }
await sharp(nrm, { raw: { width: nw, height: nh, channels: 3 } }).webp({ lossless: true }).toFile(`${OUT}/david-normal.webp`);

for (const [f, n] of [["16.jpg", "smoke-light"], ["17.jpg", "smoke-dark"]]) {
  await sharp(`${SRC}/${f}`).webp({ quality: 84 }).toFile(`${OUT}/${n}.webp`);
}
console.log(`david ${cw}x${ch}  volume ${nw}x${nh}  depth/height ${(zmax / nh).toFixed(4)}`);
