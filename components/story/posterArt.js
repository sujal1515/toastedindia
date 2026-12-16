// The story of Toasted, printed on a ticket: the stock and the torn, perforated edges of the pass
// in the hero (components/HeroTicket.jsx, .tc-paper in app/globals.css), the words laid out as a
// poster: three small red labels across the top, the story in huge stacked capitals, the three
// beats in small print, the mark, and the line in red at the foot.
// Everything is drawn into a 2D canvas (it becomes a texture behind the glass); the ink is
// multiplied into the paper's grain.
import { STORY } from "./storyCopy";

const INK = "#17141f";
const RED = "#c51f2a";
const STOCK = "#f4f0e4";

const loadImage = (src) =>
  new Promise((res) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => res(null);
    i.src = src;
  });

function wrap(ctx, text, maxW) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (ctx.measureText(t).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

// a seeded random, so the paper is the same every time
const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// a tileable fractal noise (value noise, a few octaves), 0..1
function noiseTile(n, base, octaves, seed) {
  const R = rng(seed);
  const out = new Float32Array(n * n);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const g = Math.max(2, Math.round(base * 2 ** o));
    const lat = new Float32Array(g * g).map(() => R());
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const fx = (x / n) * g, fy = (y / n) * g;
        const x0 = Math.floor(fx), y0 = Math.floor(fy);
        const tx = fx - x0, ty = fy - y0;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const v = (i, j) => lat[((i % g) + g) % g + (((j % g) + g) % g) * g];
        const a = v(x0, y0) + (v(x0 + 1, y0) - v(x0, y0)) * sx;
        const b = v(x0, y0 + 1) + (v(x0 + 1, y0 + 1) - v(x0, y0 + 1)) * sx;
        out[x + y * n] += (a + (b - a) * sy) * amp;
      }
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

// the pressed cotton grain: fine noise as a height field, lit from the top left (the same light
// as the ticket's feDiffuseLighting: azimuth 225, elevation 55), as a grey to multiply in
function grainTile(px) {
  const n = 256;
  const h = noiseTile(n, 128, 3, 4);
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(n, n);
  const az = (225 * Math.PI) / 180, el = (55 * Math.PI) / 180;
  const L = [Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el)];
  const S = 0.7;
  const at = (x, y) => h[((x + n) % n) + ((y + n) % n) * n];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * S, dy = (at(x, y + 1) - at(x, y - 1)) * S;
      const l = Math.hypot(dx, dy, 1);
      const d = Math.min(1, 1.14 * ((-dx * L[0] - dy * L[1] + L[2]) / l));
      const v = (0.8 + 0.2 * Math.max(0, d)) * 255;
      const o = (x + y * n) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = v;
      img.data[o + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  // drawn at the size the ticket shows it (a 280 css px tile)
  const t = document.createElement("canvas");
  t.width = t.height = Math.round(280 * px);
  t.getContext("2d").drawImage(c, 0, 0, t.width, t.height);
  return t;
}

// soft blotches across the sheet, warm grey, multiplied
function blotches(w, h) {
  const n = 128;
  const f = noiseTile(n, 3, 3, 9);
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const a = Math.min(1, Math.max(0, 1.1 * f[i] * 1.25 - 0.35 - 0.12));
    const o = i * 4;
    // multiplying by (1 - a) + a * (.55, .5, .42)
    img.data[o] = 255 * (1 - a + a * 0.55);
    img.data[o + 1] = 255 * (1 - a + a * 0.5);
    img.data[o + 2] = 255 * (1 - a + a * 0.42);
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const o = out.getContext("2d");
  o.imageSmoothingQuality = "high";
  o.drawImage(c, 0, 0, w, h);
  return out;
}

function stock(ctx, w, h, px) {
  ctx.fillStyle = STOCK;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = ctx.createPattern(grainTile(px), "repeat");
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(blotches(w, h), 0, 0);
  ctx.restore();
}

// the perforated edges (top and right): half-round bites, like the ticket's mask
function perforate(ctx, w, h, r) {
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "#000";
  const step = r * 2.7;
  for (let x = step / 2; x < w; x += step) {
    ctx.beginPath();
    ctx.arc(x, 0, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let y = h - step / 2; y > 0; y -= step) {
    ctx.beginPath();
    ctx.arc(w, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// lays the poster out at width w (device px, s per css px); draws it too if `draw`. Returns its
// height. Each piece of type it lays is noted in `blocks` (its box in device px, and how it comes
// in: 0 rises into place out of its own box, 1 is wiped on from the left), so it can be revealed
// on its own.
function lay(ctx, w, s, logo, draw, blocks = []) {
  // kind: 0 type (typed out, `rows` lines of about `n` letters each), 1 a rule, 2 the mark
  const note = (x0, y0, x1, y1, kind = 0, rows = 1, n = 12) => blocks.push({ x0, y0, x1, y1, kind, rows, n });
  const cw0 = w / s; // css width
  const m = Math.min(90, Math.max(22, cw0 * 0.06)) * s;
  const inner = w - m * 2;
  let y = m * 1.1;
  // the header: three small red labels across the top, on a hairline
  const hs = Math.min(16, Math.max(11, cw0 * 0.021)) * s;
  ctx.font = `400 ${hs}px "Archivo Black"`;
  if (draw) {
    ctx.fillStyle = RED;
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillText(STORY.head[0].toUpperCase(), m, y);
    ctx.textAlign = "center";
    ctx.fillText(STORY.head[1].toUpperCase(), w / 2, y);
    ctx.textAlign = "right";
    ctx.fillText(STORY.head[2].toUpperCase(), w - m, y);
  }
  note(m - 2 * s, y - hs * 0.15, w - m + 2 * s, y + hs * 1.2, 0, 1, Math.round(inner / (hs * 0.8)));
  y += hs * 1.4;
  if (draw) {
    ctx.fillStyle = "rgba(197,31,42,0.5)";
    ctx.fillRect(m, y, inner, Math.max(1, s));
  }
  note(m, y - 2 * s, w - m, y + 3 * s, 1);
  y += hs * 2.6;

  // the story in huge, tall capitals: one size for every line, as big as the widest allows
  const SQ = 0.74; // how narrow the letters are drawn
  ctx.font = `400 100px "Archivo Black"`;
  const widest = Math.max(...STORY.big.map((l) => ctx.measureText(l.toUpperCase()).width)) * SQ;
  const bs = Math.min((100 * inner) / widest, 168 * s);
  const lh = bs * 0.94;
  ctx.font = `400 ${bs}px "Archivo Black"`;
  for (const line of STORY.big) {
    if (draw) {
      ctx.save();
      ctx.translate(w / 2, y);
      ctx.scale(SQ, 1);
      ctx.fillStyle = INK;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(line.toUpperCase(), 0, 0);
      ctx.restore();
    }
    // its box hugs the words, so it types from the first letter to the last
    const tw = ctx.measureText(line.toUpperCase()).width * SQ;
    note(w / 2 - tw / 2 - bs * 0.06, y - bs * 0.04, w / 2 + tw / 2 + bs * 0.06, y + lh, 0, 1, line.length);
    y += lh;
  }
  y += bs * 0.35;

  // the three beats in small print, in columns
  if (draw) {
    ctx.fillStyle = INK;
    ctx.fillRect(m, y, inner, Math.max(1, 1.5 * s));
  }
  note(m, y - 2 * s, w - m, y + 4 * s, 1);
  y += 28 * s;
  const narrow = cw0 < 700;
  const cols = narrow ? 1 : 3;
  const gap = Math.min(60, cw0 * 0.04) * s;
  const cw = (inner - gap * (cols - 1)) / cols;
  const ts = (narrow ? 13 : 15) * s;
  const bsz = (narrow ? 13.5 : 15) * s;
  let colY = y;
  let bottom = y;
  STORY.beats.forEach(([title, body], i) => {
    const c = i % cols;
    if (c === 0 && i > 0) colY = bottom + 22 * s;
    const x = m + c * (cw + gap);
    let yy = colY;
    ctx.font = `400 ${ts}px "Archivo Black"`;
    if (draw) {
      ctx.fillStyle = RED;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(title.toUpperCase(), x, yy);
    }
    yy += ts * 1.7;
    ctx.font = `400 ${bsz}px "Archivo"`;
    const ls = wrap(ctx, body, cw);
    for (const l of ls) {
      if (draw) {
        ctx.fillStyle = INK;
        ctx.fillText(l, x, yy);
      }
      yy += bsz * 1.5;
    }
    note(x - 2 * s, colY - ts * 0.2, x + cw + 2 * s, yy, 0, 1 + ls.length, Math.round(cw / (bsz * 0.5)));
    bottom = Math.max(bottom, yy);
  });
  y = bottom + 48 * s;

  // signed off: the mark, and a line in red
  const lw = Math.min(150, cw0 * 0.16) * s;
  const lhh = logo ? (lw * logo.height) / logo.width : 0;
  if (draw && logo) ctx.drawImage(logo, w / 2 - lw / 2, y, lw, lhh);
  note(w / 2 - lw / 2 - 4 * s, y - 4 * s, w / 2 + lw / 2 + 4 * s, y + lhh + 4 * s, 2);
  y += lhh + 16 * s;
  ctx.font = `400 ${hs}px "Archivo Black"`;
  const tagW = ctx.measureText(STORY.tag.toUpperCase()).width;
  if (draw) {
    ctx.fillStyle = RED;
    ctx.textAlign = "center";
    ctx.fillText(STORY.tag.toUpperCase(), w / 2, y);
  }
  note(w / 2 - tagW / 2 - 4 * s, y - hs * 0.2, w / 2 + tagW / 2 + 4 * s, y + hs * 1.3, 0, 1, STORY.tag.length);
  y += hs + m * 1.1;
  return y;
}

// The ticket in two layers, so its type can be brought in piece by piece over the paper:
//   paper: the cotton stock with its perforated edges (its alpha cuts the bites out)
//   ink:   everything printed on it, on white, to be multiplied into the paper
//   blocks: each piece of type's box, in 0..1 of the sheet (v up, as the texture is sampled)
export async function drawPoster(cssW, dpr) {
  await Promise.all([
    document.fonts.load(`400 40px "Archivo Black"`),
    document.fonts.load(`400 20px "Archivo"`),
  ]).catch(() => {});
  const logo = await loadImage("/logo-letters.png");
  // wide posters are big textures: a little less density for them
  const s = Math.min(cssW > 900 ? 1.5 : 2, Math.max(1.5, dpr));
  const w = Math.round(cssW * s);
  const meas = document.createElement("canvas").getContext("2d");
  const h = Math.min(8192, Math.ceil(lay(meas, w, s, logo, false)));
  const cssH = h / s;

  // the ink, sharp
  const ink = document.createElement("canvas");
  ink.width = w;
  ink.height = h;
  const ictx = ink.getContext("2d");
  ictx.fillStyle = "#fff";
  ictx.fillRect(0, 0, w, h);
  const raw = [];
  lay(ictx, w, s, logo, true, raw);
  const blocks = raw.map((b) => ({
    u0: b.x0 / w, u1: b.x1 / w, v0: 1 - b.y1 / h, v1: 1 - b.y0 / h, top: b.y0 / s, kind: b.kind, rows: b.rows, n: b.n,
  }));

  // the paper: its grain is soft, so a wide sheet needn't be as dense as its type
  const ps = cssW > 900 ? 1 : s;
  const paper = document.createElement("canvas");
  paper.width = Math.round(cssW * ps);
  paper.height = Math.round(cssH * ps);
  const pctx = paper.getContext("2d");
  stock(pctx, paper.width, paper.height, ps);
  perforate(pctx, paper.width, paper.height, Math.min(14, Math.max(7, cssW * 0.0115)) * ps);
  return { paper, ink, blocks, cssH };
}

// its shadow on the wall: a soft dark sheet (drawn once, small, and stretched)
export function posterShadow() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext("2d");
  // the sheet is drawn off the canvas; only its blurred shadow lands on it
  ctx.shadowColor = "rgba(20, 4, 8, 0.6)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetX = 1000;
  ctx.fillStyle = "#000";
  ctx.fillRect(22 - 1000, 22, 84, 212);
  return c;
}
