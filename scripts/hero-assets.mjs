// Prepares the hero images.
//   - David: the poster cut-out is soft and blocky (it was saved as a small JPEG-quality web
//     image), so: a median pass takes out the compression blocks, it is enlarged 2× with a
//     Lanczos filter, then two detail layers are added back (fine carving lines, then the
//     broader curves of the form), a gentle contrast curve is applied, and the red of his eyes
//     is deepened so it reads clearly. The alpha is enlarged on its own and tightened so the
//     outline stays crisp. The speech bubble area is cleared (the bubble is drawn in HTML).
//   - Backgrounds: the two halftone purples, for the smoke effect.
// Run: node scripts/hero-assets.mjs <folder with 15.webp, 16.jpg, 17.jpg>
import sharp from "sharp";

const SRC = process.argv[2];
if (!SRC) throw new Error("pass the folder with the source images");
const OUT = "public/hero";
const K = 2;

const src = `${SRC}/15.webp`;
const { width: W, height: H } = await sharp(src).metadata();
const w = Math.round(W * K);
const h = Math.round(H * K);
const usedW = Math.round(1603 * K); // the right of the poster frame is empty

// enlarge the cleaned colour
const base = await sharp(src).removeAlpha().median(3).resize(w, h, { kernel: "lanczos3" }).raw().toBuffer();
const blurFine = await sharp(base, { raw: { width: w, height: h, channels: 3 } }).blur(1.1).raw().toBuffer();
const blurForm = await sharp(base, { raw: { width: w, height: h, channels: 3 } }).blur(4.5).raw().toBuffer();

// detail layers, contrast curve, deeper red eyes
const out = Buffer.alloc(w * h * 3);
for (let i = 0; i < w * h; i++) {
  const o = i * 3;
  let r = 0;
  let g = 0;
  let b = 0;
  for (let c = 0; c < 3; c++) {
    const v = base[o + c];
    let x = v + 1.1 * (v - blurFine[o + c]) + 0.55 * (v - blurForm[o + c]);
    x = 128 + (x - 128) * 1.07; // gentle contrast
    const val = Math.max(0, Math.min(255, x));
    if (c === 0) r = val;
    else if (c === 1) g = val;
    else b = val;
  }
  // the red eyes: wherever red clearly leads, push it richer
  const redness = r - Math.max(g, b);
  if (redness > 24) {
    const k = Math.min(1, (redness - 24) / 50);
    r = Math.min(255, r * (1 + 0.1 * k));
    g *= 1 - 0.25 * k;
    b *= 1 - 0.18 * k;
  }
  out[o] = r;
  out[o + 1] = g;
  out[o + 2] = b;
}

// alpha: enlarge, then tighten the soft edge
const alpha = await sharp(src).extractChannel(3).resize(w, h, { kernel: "lanczos3" }).linear(1.35, -34).raw().toBuffer();

// clear the speech bubble's box (the bubble is drawn in HTML)
const B = { x: 922, y: 140, h: 340 };
const bx = Math.round(B.x * K);
const by = Math.round(B.y * K);
const bh = Math.round(B.h * K);
for (let y = by; y < by + bh; y++) for (let x = bx; x < w; x++) alpha[y * w + x] = 0;

await sharp(out, { raw: { width: w, height: h, channels: 3 } })
  .joinChannel(alpha, { raw: { width: w, height: h, channels: 1 } })
  .extract({ left: 0, top: 0, width: usedW, height: h })
  .webp({ quality: 92, alphaQuality: 95, smartSubsample: true })
  .toFile(`${OUT}/david-hd.webp`);

for (const [f, n] of [["16.jpg", "smoke-light"], ["17.jpg", "smoke-dark"]]) {
  await sharp(`${SRC}/${f}`).webp({ quality: 84 }).toFile(`${OUT}/${n}.webp`);
}
console.log("david", usedW, h);
