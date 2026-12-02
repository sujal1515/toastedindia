// Prepares the hero images.
//   - David: the poster cut-out is soft, so it is enlarged 1.6× with a Lanczos filter, given
//     local contrast (CLAHE) so the marble's carving reads, and sharpened. The alpha is
//     enlarged on its own and tightened so the edge stays crisp. The speech bubble is split off
//     onto its own image so it can animate separately.
//   - Backgrounds: the two halftone purples, for the smoke effect.
// Run: node scripts/hero-assets.mjs <folder with 15.webp, 16.jpg, 17.jpg>
import sharp from "sharp";

const SRC = process.argv[2];
if (!SRC) throw new Error("pass the folder with the source images");
const OUT = "public/hero";
const K = 1.6;

const src = `${SRC}/15.webp`;
const { width: W, height: H } = await sharp(src).metadata();
const w = Math.round(W * K);
const usedW = Math.round(1603 * K); // the right of the frame is empty
const h = Math.round(H * K);

// colour: enlarge, add clarity, sharpen
const rgb = await sharp(src)
  .removeAlpha()
  .resize(w, h, { kernel: "lanczos3" })
  .clahe({ width: 96, height: 96, maxSlope: 2 })
  .sharpen({ sigma: 1.3, m1: 0.6, m2: 2.4, x1: 2, y2: 12, y3: 20 })
  .modulate({ brightness: 1.02 })
  .raw()
  .toBuffer();
// alpha: enlarge, then tighten the soft edge
const alpha = await sharp(src).extractChannel(3).resize(w, h, { kernel: "lanczos3" }).linear(1.25, -24).raw().toBuffer();
const full = await sharp(rgb, { raw: { width: w, height: h, channels: 3 } })
  .joinChannel(alpha, { raw: { width: w, height: h, channels: 1 } })
  .png()
  .toBuffer();

// the bubble's box in the original pixels, scaled
const B = { x: 922, y: 140, w: W - 922, h: 340 };
const bx = Math.round(B.x * K);
const by = Math.round(B.y * K);
const bw = usedW - bx;
const bh = Math.round(B.h * K);
await sharp(full).extract({ left: bx, top: by, width: bw, height: bh }).webp({ quality: 92, alphaQuality: 95 }).toFile(`${OUT}/bubble-hd.webp`);

// the bust without the bubble
const mask = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="white"/><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="black"/></svg>`
);
const m = await sharp(mask).extractChannel(0).raw().toBuffer();
const keep = await sharp(Buffer.alloc(w * h * 3, 255), { raw: { width: w, height: h, channels: 3 } })
  .joinChannel(m, { raw: { width: w, height: h, channels: 1 } })
  .png()
  .toBuffer();
const bust = await sharp(full).composite([{ input: keep, blend: "dest-in" }]).png().toBuffer();
await sharp(bust).extract({ left: 0, top: 0, width: usedW, height: h }).webp({ quality: 90, alphaQuality: 92 }).toFile(`${OUT}/david-hd.webp`);

for (const [f, n] of [["16.jpg", "smoke-light"], ["17.jpg", "smoke-dark"]]) {
  await sharp(`${SRC}/${f}`).webp({ quality: 84 }).toFile(`${OUT}/${n}.webp`);
}
console.log("david", w, h, "bubble at", bx, by, bw, bh);
