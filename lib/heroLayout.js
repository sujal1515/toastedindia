// Where David sits in the hero, in CSS pixels. Shared by the WebGL David (components/scene/
// HeroDavid.jsx) and the HTML speech bubble, so the two always line up.
// The image frame is the poster's (2565 × 1728); his head is centred about 30% across it.
export const DAVID_RATIO = 2565 / 1728;

export function heroLayout(w, h) {
  const a = w / h;
  let bh;
  let cx;
  if (a < 1.25) {
    // tall screens: centred along the bottom
    const bw = Math.min(1.35 * w, 0.62 * h * DAVID_RATIO);
    bh = bw / DAVID_RATIO;
    cx = 0.5 * w;
  } else if (a < 1.6) {
    bh = Math.min(0.97 * h, 0.75 * w);
    cx = 0.3 * w;
  } else {
    bh = Math.min(0.97 * h, 0.62 * w);
    cx = 0.34 * w;
  }
  const bw = bh * DAVID_RATIO;
  return { left: cx - 0.3 * bw, top: h - bh, bw, bh, tall: a < 1.25 };
}
