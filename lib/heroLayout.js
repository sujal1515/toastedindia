// Where David's bust sits in the hero, in CSS pixels. Shared by the WebGL chrome David
// (components/scene/HeroDavid.jsx) and the HTML speech bubble, so the two always line up.
// The box is the bust itself (public/hero/david-chrome.webp, 1828 × 2160). He stands on the
// bottom edge of the screen, on the left; on tall screens he sits under the logo and words.
export const DAVID_RATIO = 1828 / 2368; // the bust with its rebuilt crown

export function heroLayout(w, h) {
  const a = w / h;
  let bh;
  let cx;
  if (a < 1.25) {
    bh = Math.min(0.4 * h, (0.8 * w) / DAVID_RATIO);
    cx = 0.05 * w + (bh * DAVID_RATIO) / 2;
  } else if (a < 1.6) {
    bh = Math.min(0.82 * h, 0.53 * w);
    cx = 0.27 * w;
  } else {
    bh = Math.min(0.85 * h, 0.47 * w);
    cx = 0.25 * w;
  }
  const bw = bh * DAVID_RATIO;
  // a sliver below the screen edge, so the cut of his chest never shows as he turns
  return { left: cx - bw / 2, top: h - bh * 0.98, bw, bh, tall: a < 1.25 };
}
