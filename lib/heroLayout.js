// Where David sits in the hero, in CSS pixels. Shared by the WebGL David (components/scene/
// HeroDavid.jsx) and the HTML speech bubble, so the two always line up.
// The image frame is the poster's (3206 × 2160); his head is centred about 30% across it.
// He sits on the left, standing on the bottom edge, with room above his head.
export const DAVID_RATIO = 3206 / 2160;

export function heroLayout(w, h) {
  const a = w / h;
  let bh;
  let cx;
  if (a < 1.25) {
    // tall screens: centred along the bottom, under the logo and words
    const bw = Math.min(1.15 * w, 0.5 * h * DAVID_RATIO);
    bh = bw / DAVID_RATIO;
    cx = 0.5 * w;
  } else if (a < 1.6) {
    bh = Math.min(0.78 * h, 0.5 * w);
    cx = 0.27 * w;
  } else {
    bh = Math.min(0.8 * h, 0.44 * w);
    cx = 0.25 * w;
  }
  const bw = bh * DAVID_RATIO;
  return { left: cx - 0.3 * bw, top: h - bh, bw, bh, tall: a < 1.25 };
}
