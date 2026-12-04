"use client";

// The hero's right side: a sheet of cream rolling paper in a frame of glossy pixel tiles.
//   - the frame (a canvas): bevelled square tiles in Toasted's violets, a top bar in colour
//     blocks, and here and there windows where the tiles carry a product shot, pixelated. Its
//     inner edge steps in and out like a pixel mosaic.
//   - alive: the tiles pop in from the bottom-left corner when the site opens, a light runs
//     round the frame, tiles glint now and then, and the tiles near the pointer lift and light
//     up sun-yellow, cooling slowly after it has gone.
//   - the paper: a gum strip along the top ("lick here", scrolling), laid lines and a faint
//     watermark, the logo, a sticker, and the line: PAPER THIN. CULTURE THICK. ("thin" drawn
//     hollow, "thick" fat and coral), with (©26) at the bottom right
//   - a tab on the right edge: Shop the drop
// The paper wipes up and the line rises in from the intro timeline in components/Site.jsx.
import { useEffect, useRef } from "react";
import { products } from "@/lib/products";
import { cursor, scroll } from "@/lib/store";

const BADGE = "100% natural · chemical free · ultra thin · ";

// the frame's colours
const VIOLETS = [
  [75, 63, 133],
  [75, 63, 133],
  [75, 63, 133],
  [84, 71, 148],
  [84, 71, 148],
  [66, 54, 116],
  [58, 47, 95],
  [104, 90, 178],
];
const BAR = [
  [23, 20, 31],
  [255, 77, 77],
  [255, 210, 63],
  [75, 63, 133],
  [23, 20, 31],
  [255, 77, 77],
  [58, 47, 95],
  [255, 210, 63],
];
const SUN = [255, 210, 63];

// a fixed random number per cell
const hash = (x, y, s = 0) => {
  const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

const backOut = (k) => {
  const c = 1.9;
  const x = k - 1;
  return 1 + (c + 1) * x * x * x + c * x * x;
};

// Lay the frame out on a grid of cols x rows: which cells are tiles, and their colours.
function buildFrame(cols, rows, thumbs) {
  const tiles = [];
  // how deep the frame comes in from each side, stepping in and out (in tiles)
  const left = (r) => 4 + Math.floor(hash(Math.floor(r / 2), 1, 3) * 2.6);
  const bottom = (c) => 3 + Math.floor(hash(Math.floor(c / 2), 2, 5) * 1.8);
  const right = (r) => 2 + Math.floor(hash(Math.floor(r / 3), 3, 7) * 1.8);
  const top = 2;
  // the windows where the tiles carry a product shot
  const wins = [
    { c0: 0, r0: Math.round(rows * 0.16), w: 5, h: 7, img: 0 },
    { c0: 0, r0: Math.round(rows * 0.56), w: 5, h: 6, img: 3 },
    { c0: Math.round(cols * 0.22), r0: rows - 4, w: 8, h: 4, img: 1 },
    { c0: Math.round(cols * 0.6), r0: rows - 4, w: 7, h: 4, img: 2 },
    { c0: cols - 3, r0: Math.round(rows * 0.72), w: 3, h: 6, img: 4 },
  ];
  // the top bar: colour blocks of different lengths
  const bar = [];
  for (let c = 0, k = 0; c < cols; k++) {
    const len = 3 + Math.floor(hash(k, 9, 2) * 7);
    for (let j = 0; j < len && c < cols; j++, c++) bar[c] = BAR[k % BAR.length];
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const inFrame = r < top || c < left(r) || cols - 1 - c < right(r) || rows - 1 - r < bottom(c);
      if (!inFrame) continue;
      const h1 = hash(c, r, 1);
      let rgb;
      if (r < top) rgb = bar[c];
      else {
        const win = wins.find((w) => c >= w.c0 && c < w.c0 + w.w && r >= w.r0 && r < w.r0 + w.h);
        const th = win && thumbs[win.img];
        if (th && h1 > 0.05) {
          // a pixel of the product shot (sampled to the window's size)
          const i = ((r - win.r0) * win.w + (c - win.c0)) * 4;
          rgb = [th.d[i], th.d[i + 1], th.d[i + 2]];
        } else {
          rgb = VIOLETS[Math.floor(hash(c, r, 4) * VIOLETS.length)];
          if (h1 > 0.975) rgb = [255, 77, 77];
          else if (h1 < 0.02) rgb = SUN;
        }
      }
      const j = 0.95 + hash(c, r, 6) * 0.1; // a little variation from tile to tile
      tiles.push({
        c,
        r,
        rgb: rgb.map((v) => Math.min(255, v * j)),
        // where it sits on the way round the frame (0..1), for the light that runs round it
        s: (Math.atan2(r - rows / 2, c - cols / 2) / (Math.PI * 2) + 1) % 1,
        // when it pops in: from the bottom-left corner outwards
        at: 0.25 + (Math.hypot(c / cols, (rows - 1 - r) / rows) / 1.42) * 0.95 + hash(c, r, 8) * 0.12,
        tw: hash(c, r, 10), // its glint
        hot: 0,
      });
    }
  }
  return { tiles, wins };
}

// each window's product shot, sampled down to one pixel per tile (cropped to fill, like cover)
function loadThumbs(wins, done) {
  const out = [];
  let left = wins.length;
  wins.forEach((w, n) => {
    const p = products[w.img % products.length];
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement("canvas");
      cv.width = w.w;
      cv.height = w.h;
      const g = cv.getContext("2d", { willReadFrequently: true });
      const s = Math.max(w.w / img.width, w.h / img.height) * 1.15; // a little closer in, on the product
      const dw = img.width * s;
      const dh = img.height * s;
      g.drawImage(img, (w.w - dw) / 2, (w.h - dh) / 2, dw, dh);
      out[w.img] = { d: g.getImageData(0, 0, w.w, w.h).data };
      if (--left === 0) done(out);
    };
    img.onerror = () => {
      if (--left === 0) done(out);
    };
    img.src = `/products/${p.slug}.jpg`;
    void n;
  });
}

export default function HeroPanel({ onShop }) {
  const panel = useRef(null);
  const canvas = useRef(null);

  useEffect(() => {
    const el = panel.current;
    const cv = canvas.current;
    if (!el || !cv) return;
    const g = cv.getContext("2d");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0;
    let H = 0;
    let dpr = 1;
    let cols = 0;
    let rows = 0;
    let tw = 0;
    let thh = 0;
    let frame = { tiles: [], wins: [] };
    let thumbs = [];
    let raf = 0;
    let last = performance.now();
    let t0 = -1;

    const layout = () => {
      const r = el.getBoundingClientRect();
      W = r.width;
      H = r.height;
      if (!W || !H) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      // square-ish tiles, about 1/38 of the panel's width
      const T = Math.max(9, Math.min(17, W / 38));
      cols = Math.round(W / T);
      rows = Math.round(H / T);
      tw = W / cols;
      thh = H / rows;
      el.style.setProperty("--tile", `${tw}px`);
      frame = buildFrame(cols, rows, thumbs);
      loadThumbs(frame.wins, (th) => {
        thumbs = th;
        const old = frame.tiles;
        frame = buildFrame(cols, rows, thumbs);
        // keep the warmth the pointer has left
        if (old.length === frame.tiles.length) frame.tiles.forEach((t, i) => (t.hot = old[i].hot));
      });
    };

    const draw = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      if (t0 < 0 && (scroll.intro > 0.01 || still)) t0 = t;
      const since = t0 < 0 ? -1 : still ? 99 : t - t0;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      if (since < 0) return;
      // the pointer, in the panel's own space
      const box = el.getBoundingClientRect();
      const px = cursor.x - box.left;
      const py = cursor.y - box.top;
      const reach = Math.max(tw, thh) * 4.2;
      const mouse = cursor.t > 0;
      const run = (t * 0.07) % 1; // the light running round the frame
      const cool = Math.exp(-dt * 1.6);
      const gap = Math.max(1, tw * 0.09);
      const bev = Math.max(1.5, tw * 0.15);
      for (const k of frame.tiles) {
        const pop = Math.min(1, Math.max(0, (since - k.at) / 0.45));
        if (pop <= 0) continue;
        const sc = backOut(pop);
        const cx = (k.c + 0.5) * tw;
        const cy = (k.r + 0.5) * thh;
        // warmed by the pointer, cooling slowly after
        if (mouse && !still) {
          const d = Math.hypot(px - cx, py - cy);
          if (d < reach) k.hot = Math.max(k.hot, 1 - d / reach);
        }
        k.hot *= cool;
        let ds = Math.abs(k.s - run);
        ds = Math.min(ds, 1 - ds);
        const wave = still ? 0 : Math.exp(-(ds * ds) / 0.0016) * 0.32;
        const glint = still ? 0 : Math.pow(0.5 + 0.5 * Math.sin(t * (0.5 + k.tw * 1.1) + k.tw * 60), 70) * 0.75;
        const hot = k.hot;
        // colour: its own, lifted by the running light and the glints, warmed toward sun
        const lift = wave + glint;
        let r = k.rgb[0] + (255 - k.rgb[0]) * lift;
        let gg = k.rgb[1] + (255 - k.rgb[1]) * lift;
        let b = k.rgb[2] + (255 - k.rgb[2]) * lift;
        r += (SUN[0] - r) * hot * 0.9;
        gg += (SUN[1] - gg) * hot * 0.9;
        b += (SUN[2] - b) * hot * 0.9;
        const s = sc * (1 + hot * 0.12);
        const w = (tw - gap) * s;
        const h = (thh - gap) * s;
        const x = cx - w / 2;
        const y = cy - h / 2 - hot * tw * 0.22;
        if (hot > 0.05) {
          g.fillStyle = `rgba(13,10,22,${(hot * 0.35).toFixed(3)})`;
          g.fillRect(x + tw * 0.1, y + tw * 0.18 + hot * tw * 0.2, w, h);
        }
        g.fillStyle = `rgb(${r | 0},${gg | 0},${b | 0})`;
        g.fillRect(x, y, w, h);
        // the bevel: lit along the top and left, shaded along the bottom and right
        const bv = bev * s;
        g.fillStyle = "rgba(255,255,255,0.32)";
        g.fillRect(x, y, w, bv);
        g.fillRect(x, y + bv, bv, h - bv);
        g.fillStyle = "rgba(10,6,24,0.3)";
        g.fillRect(x + bv, y + h - bv, w - bv, bv);
        g.fillRect(x + w - bv, y + bv, bv, h - bv * 2);
        // a little shine in the top-left corner
        g.fillStyle = "rgba(255,255,255,0.5)";
        g.fillRect(x + bv, y + bv, bv * 0.9, bv * 0.9);
      }
    };

    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      // asleep once the hero has gone
      if (scroll.heroLeave > 0.98 || document.hidden) return;
      draw(now);
    };

    layout();
    const ro = new ResizeObserver(layout);
    ro.observe(el);
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <div className="hp" ref={panel}>
      <canvas className="hp-tiles" ref={canvas} aria-hidden="true" />
      <div className="hp-in">
        {/* the gum strip along the top of the paper */}
        <div className="hp-gum" aria-hidden="true">
          <span>
            {"Lick here ✦ Stick it ✦ Light it ✦ Lick here ✦ Stick it ✦ Light it ✦ ".repeat(2)}
          </span>
        </div>
        <div className="hp-head">
          <div className="hp-brand fade">
            <i className="hp-logo" aria-hidden="true" />
            <span>
              Rolling papers &amp; trays
              <br />
              Made in Mumbai
            </span>
          </div>
          <div className="hp-badge" aria-hidden="true">
            <svg viewBox="0 0 120 120">
              <defs>
                <path id="hp-ring" d="M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0" />
              </defs>
              <text>
                <textPath href="#hp-ring" textLength="285">
                  {BADGE}
                </textPath>
              </text>
            </svg>
            <b>✦</b>
          </div>
        </div>
        <p className="hp-sub fade">
          Ultra-thin, chemical-free papers and trays, for the ones who roll different.
        </p>
        <div className="hp-foot">
          <p className="hp-title" aria-label="Paper thin. Culture thick.">
            <span className="hp-l"><Letters text="Paper" /></span>
            <span className="hp-l hp-thin"><Letters text="thin." /></span>
            <span className="hp-l"><Letters text="Culture" /></span>
            <span className="hp-l hp-thick">
              <Letters text="thick." />
              <svg className="hp-scribble" viewBox="0 0 300 40" preserveAspectRatio="none" aria-hidden="true">
                <path pathLength="1" d="M6 28 C 60 12, 118 34, 176 20 S 262 10, 294 22" />
              </svg>
            </span>
          </p>
          <p className="hp-year fade" aria-hidden="true">
            <span>(</span>©26<span>)</span>
          </p>
        </div>
      </div>
      {/* the tab on the right edge */}
      <a
        className="hp-tab"
        href="#drop"
        onClick={(e) => {
          e.preventDefault();
          onShop?.();
        }}
      >
        <i aria-hidden="true">↗</i>
        <span>Shop the drop</span>
      </a>
    </div>
  );
}

const Letters = ({ text }) =>
  text.split("").map((ch, i) => (
    <span className="ch" key={i} aria-hidden="true">
      <span>{ch}</span>
    </span>
  ));
