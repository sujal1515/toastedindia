// Painted textures for the lounge (components/scene/Lounge.jsx). All drawn on canvases at load,
// through makeTexture (so they're uploaded with the rest before the room is revealed).
import * as THREE from "three";
import { makeTexture, breathe, drawLogo, assets, grain, rng, spacedText } from "./deskTextures";

const D = (px) => `${px}px ${assets.fonts.display}`;
const B = (px, w = 600) => `${w} ${px}px ${assets.fonts.body}`;

// Soft, worn tan leather: a warm base, mottled where it's been sat on, and a fine pebble grain.
export function tanLeatherTexture() {
  return makeTexture(
    1024,
    1024,
    async (ctx, w, h) => {
      ctx.fillStyle = "#9a8270";
      ctx.fillRect(0, 0, w, h);
      const r = rng(91);
      for (let i = 0; i < 260; i++) {
        if (!(i & 7)) await breathe(ctx);
        const x = r() * w;
        const y = r() * h;
        const rad = 40 + r() * 220;
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        const tone = r() > 0.55 ? "196,172,150" : "70,52,40";
        g.addColorStop(0, `rgba(${tone},0.11)`);
        g.addColorStop(1, `rgba(${tone},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      for (let i = 0; i < 60000; i++) {
        if (!(i & 255)) await breathe(ctx);
        const x = r() * w;
        const y = r() * h;
        const rad = 0.8 + r() * 2.2;
        ctx.fillStyle = r() > 0.5 ? "rgba(255,240,225,0.05)" : "rgba(40,26,18,0.08)";
        ctx.beginPath();
        ctx.ellipse(x, y, rad, rad * (0.6 + r() * 0.4), r() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { repeat: [1, 1] }
  );
}

// The leather's relief (a height map): the pebble grain, and a few soft creases.
export function leatherBumpTexture() {
  return makeTexture(
    1024,
    1024,
    async (ctx, w, h) => {
      ctx.fillStyle = "#808080";
      ctx.fillRect(0, 0, w, h);
      const r = rng(17);
      for (let i = 0; i < 90000; i++) {
        if (!(i & 255)) await breathe(ctx);
        const x = r() * w;
        const y = r() * h;
        const rad = 1 + r() * 2.6;
        const v = r() > 0.5 ? 150 : 100;
        ctx.fillStyle = `rgba(${v},${v},${v},0.5)`;
        ctx.beginPath();
        ctx.ellipse(x, y, rad, rad * (0.6 + r() * 0.4), r() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.lineCap = "round";
      for (let i = 0; i < 70; i++) {
        const x = r() * w;
        const y = r() * h;
        const len = 30 + r() * 120;
        const a = r() * Math.PI;
        ctx.strokeStyle = "rgba(40,40,40,0.35)";
        ctx.lineWidth = 1.5 + r() * 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + (r() - 0.5) * 20, y + Math.sin(a) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len);
        ctx.stroke();
      }
    },
    { srgb: false, repeat: [1, 1] }
  );
}

// A monstera leaf: heart shaped, split from the edge toward the midrib, a few holes along it.
// Transparent outside the leaf (and through the splits and holes).
export function monsteraTexture() {
  return makeTexture(1024, 1024, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    // the outline: a broad heart, the stem at the bottom notch
    const edge = (t, side) => {
      // t 0..1 from the notch at the base, round the side, to the tip
      const a = Math.PI * t;
      const rx = 430 * Math.sin(a) * (1 - 0.25 * t);
      const y = 880 - 820 * (1 - Math.cos(a)) * 0.5 - 60 * Math.sin(a) * (1 - t);
      return [cx + side * rx, y];
    };
    ctx.beginPath();
    ctx.moveTo(cx, 840);
    for (let k = 0; k <= 60; k++) ctx.lineTo(...edge(k / 60, 1));
    for (let k = 60; k >= 0; k--) ctx.lineTo(...edge(k / 60, -1));
    ctx.closePath();
    const g = ctx.createRadialGradient(cx, 520, 40, cx, 520, 520);
    g.addColorStop(0, "#2f6a2c");
    g.addColorStop(0.7, "#1f4f20");
    g.addColorStop(1, "#173d18");
    ctx.fillStyle = g;
    ctx.fill();
    // waxy sheen bands
    ctx.save();
    ctx.clip();
    const r = rng(5);
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = `rgba(160,210,140,${0.03 + r() * 0.04})`;
      ctx.beginPath();
      ctx.ellipse(cx + (r() - 0.5) * 600, 200 + r() * 600, 120 + r() * 160, 40 + r() * 60, r() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // veins, from the midrib out to the edge
    ctx.strokeStyle = "rgba(170,210,120,0.28)";
    ctx.lineWidth = 5;
    for (let k = 1; k < 9; k++) {
      const y = 820 - k * 82;
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(cx, y);
        ctx.quadraticCurveTo(cx + s * 180, y - 60, cx + s * 420, y - 150 + k * 6);
        ctx.stroke();
      });
    }
    ctx.restore();
    // the splits and the holes: cut right through
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = "round";
    for (let k = 1; k < 8; k++) {
      const y = 790 - k * 88;
      [-1, 1].forEach((s) => {
        // a split from the edge in toward the midrib, between two veins
        ctx.lineWidth = 16 + k;
        ctx.beginPath();
        ctx.moveTo(cx + s * 140, y - 10);
        ctx.quadraticCurveTo(cx + s * 280, y - 60, cx + s * 520, y - 150);
        ctx.stroke();
        // a hole nearer the midrib
        if (k % 2 && k < 7) {
          ctx.beginPath();
          ctx.ellipse(cx + s * 95, y - 25, 22, 12, s * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }
    ctx.globalCompositeOperation = "source-over";
    // the midrib
    ctx.strokeStyle = "#5c8f3e";
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(cx, 860);
    ctx.quadraticCurveTo(cx + 6, 500, cx, 70);
    ctx.stroke();
  });
}

// Wrought metal scrollwork for the table's skirt: a top and bottom rail, and between them rows
// of C- and S-scrolls. Opaque where there's metal (used as an alpha map).
export function scrollworkTexture() {
  return makeTexture(
    1024,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#fff";
      ctx.fillStyle = "#fff";
      ctx.lineCap = "round";
      // rails
      ctx.fillRect(0, 6, w, 22);
      ctx.fillRect(0, h - 22, w, 16);
      ctx.lineWidth = 11;
      const n = 4;
      const s = w / n;
      for (let i = 0; i < n; i++) {
        const x = i * s;
        // a pair of C-scrolls facing each other, joined at a collar
        [-1, 1].forEach((d) => {
          const cx = x + s / 2 + d * s * 0.22;
          ctx.beginPath();
          ctx.arc(cx, 92, 46, d > 0 ? Math.PI * 0.55 : -Math.PI * 0.45, d > 0 ? Math.PI * 2.2 : Math.PI * 1.2, d < 0);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(cx + d * 10, 100, 16, 0, Math.PI * 2);
          ctx.stroke();
          // an S down to the bottom rail
          ctx.beginPath();
          ctx.moveTo(cx - d * 30, 130);
          ctx.bezierCurveTo(cx - d * 70, 170, cx + d * 40, 190, cx + d * 30, h - 24);
          ctx.stroke();
        });
        ctx.fillRect(x + s / 2 - 9, 26, 18, h - 46);
        ctx.beginPath();
        ctx.arc(x + s / 2, 150, 16, 0, Math.PI * 2);
        ctx.fill();
        // a leaf at the top of the collar
        ctx.beginPath();
        ctx.ellipse(x + s / 2, 44, 14, 26, 0, 0, Math.PI * 2);
        ctx.fill();
        // posts between the units
        ctx.fillRect(x - 6, 26, 12, h - 46);
      }
    },
    { srgb: false, repeat: [1, 1] }
  );
}

// A deep pile rug in the brand colours: a dark indigo field, a coral border, a cream line.
export function loungeRugTexture() {
  return makeTexture(1024, 1024, async (ctx, w, h) => {
    ctx.fillStyle = "#1b1633";
    ctx.fillRect(0, 0, w, h);
    const ring = (inset, color, width) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.strokeRect(inset, inset, w - 2 * inset, h - 2 * inset);
    };
    ring(34, "#7a2a36", 44);
    ring(74, "#d8cdb0", 6);
    ring(98, "#2a2350", 20);
    const r = rng(8);
    for (let i = 0; i < 140000; i++) {
      if (!(i & 511)) await breathe(ctx);
      const x = r() * w;
      const y = r() * h;
      ctx.fillStyle = r() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.12)";
      ctx.fillRect(x, y, 1.6, 2.6);
    }
  });
}

// Dark stained floorboards.
export function floorboardTexture() {
  return makeTexture(
    1024,
    1024,
    async (ctx, w, h) => {
      const r = rng(64);
      const rows = 8;
      const bh = h / rows;
      for (let j = 0; j < rows; j++) {
        let x = -r() * 400;
        while (x < w) {
          await breathe(ctx);
          const len = 380 + r() * 420;
          const base = 26 + Math.floor(r() * 10);
          ctx.fillStyle = `rgb(${base + 8},${base + 2},${base - 2})`;
          ctx.fillRect(x, j * bh, len, bh);
          for (let k = 0; k < 26; k++) {
            ctx.strokeStyle = `rgba(${r() > 0.5 ? "80,62,48" : "8,6,5"},${0.15 + r() * 0.25})`;
            ctx.lineWidth = 0.6 + r() * 1.6;
            const y = j * bh + r() * bh;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.bezierCurveTo(x + len * 0.3, y + (r() - 0.5) * 8, x + len * 0.6, y + (r() - 0.5) * 8, x + len, y + (r() - 0.5) * 6);
            ctx.stroke();
          }
          ctx.fillStyle = "#070605";
          ctx.fillRect(x, j * bh, 3, bh);
          x += len;
        }
        ctx.fillStyle = "#070605";
        ctx.fillRect(0, j * bh, w, 3);
      }
      for (let i = 0; i < 80; i++) {
        await breathe(ctx);
        grain(ctx, w, h, 500, 0.03);
      }
    },
    { repeat: [5, 5] }
  );
}

// The TV: a canvas the screen shows. Boots to the logo, then names whatever's on the table.
export const TV = { w: 1024, h: 768 };
export function paintTV(ctx, { product, press }) {
  const { w, h } = TV;
  ctx.fillStyle = "#06050b";
  ctx.fillRect(0, 0, w, h);
  // a soft glow behind the logo
  const g = ctx.createRadialGradient(w / 2, h * 0.42, 20, w / 2, h * 0.42, w * 0.6);
  g.addColorStop(0, "rgba(75,63,133,0.65)");
  g.addColorStop(1, "rgba(6,5,11,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  drawLogo(ctx, w / 2, h * 0.38, 560, { face: "#f6f0dc", side: "#3a2f5f" });
  ctx.fillStyle = "#f6f0dc";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  if (product) {
    ctx.font = B(22, 700);
    ctx.fillStyle = "rgba(246,240,220,0.6)";
    spacedText(ctx, "NOW ON THE TABLE", w / 2, h * 0.66, 6);
    ctx.font = D(68);
    ctx.fillStyle = "#ffd23f";
    ctx.fillText(product.toUpperCase(), w / 2, h * 0.77);
  } else {
    ctx.font = B(22, 600);
    ctx.fillStyle = "rgba(246,240,220,0.72)";
    spacedText(ctx, "LICENSED FOR THE SESH", w / 2, h * 0.68, 5);
    ctx.font = B(18, 500);
    ctx.fillStyle = "rgba(246,240,220,0.42)";
    spacedText(ctx, "ROLLED IN MUMBAI · TOASTEDINDIA.COM", w / 2, h * 0.74, 4);
  }
  if (press) {
    ctx.font = B(20, 700);
    ctx.fillStyle = "#ff4d4d";
    spacedText(ctx, "PRESS START", w / 2, h * 0.88, 8);
  }
  // scanlines and a darker rim, like an old tube
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 2);
  const v = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.68);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,0.7)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
}

export function tvTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = TV.w;
  canvas.height = TV.h;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
