// The camera's tour of the lounge (components/scene/Lounge.jsx), kept apart from the room itself so
// the page can load the room after the hero is up.
import * as THREE from "three";
import { scroll, ease, seg, lerp } from "@/lib/store";
import { ROOM, DESK, LAYOUT, LIFT, focusAmount } from "@/lib/desk";

/* ------------------------------------------------------------------ */
/* Camera: a tour round the table                                       */
/* ------------------------------------------------------------------ */
// Each product is shot from outside the table, looking in across it, a little to one side
// (a three-quarter view), so every stop has a different part of the room behind it.
const QUARTER = 0.2;
export const SHOT = LAYOUT.map(({ pos: p }) => {
  const az = Math.atan2(p[0], p[2]) + QUARTER;
  const u = [Math.sin(az), Math.cos(az)];
  return { u, right: [u[1], -u[0]], face: az };
});
const productShot = (i) => {
  const { pos: p, type } = LAYOUT[i];
  const L = LIFT[type];
  const dist = type === "tray" ? 2.25 : 1.8;
  const { u, right } = SHOT[i];
  // the product sits left of centre, clear of the card on the right
  const side = 0.3;
  return {
    pos: [p[0] + u[0] * dist + right[0] * side, L + dist * 0.45, p[2] + u[1] * dist + right[1] * side],
    look: [p[0] + right[0] * side, L + 0.05, p[2] + right[1] * side],
    fov: 40,
    wide: false,
    // (undone on narrow screens, where the card sits below instead)
    shift: [right[0] * side, 0, right[1] * side],
  };
};
const fromPolar = (az, r, y) => [Math.sin(az) * r, y, Math.cos(az) * r];
// down out of the smoke, spiralling in over the table
const ENTRY = { pos: fromPolar(-3.0, 4.6, 5.3), look: [0, -0.5, 0], fov: 62, wide: true };
// the whole table from above, three-quarters on, like a security camera in the corner
const OVERVIEW_A = { pos: fromPolar(-1.95, 7.6, 4.4), look: [0, -0.35, 0], fov: 42, wide: true };
const OVERVIEW_B = { pos: fromPolar(-1.6, 7.4, 4.1), look: [0, -0.3, 0], fov: 42, wide: true };
// back up and out over the table, still turning
const FINALE = { pos: fromPolar(5.75, 8.2, 4.8), look: [0, -0.2, 0], fov: 44, wide: true };
const OUTRO = { pos: fromPolar(6.9, 9.0, 6.0), look: [0, -0.4, 0], fov: 46, wide: true };
const KEYS = [
  { d: DESK.enter, s: ENTRY },
  { d: DESK.overview[0], s: OVERVIEW_A },
  { d: DESK.overview[1], s: OVERVIEW_B },
  ...DESK.centers.flatMap((c, i) => {
    const s = productShot(i);
    return [
      { d: c - DESK.hold, s },
      { d: c + DESK.hold, s },
    ];
  }),
  { d: DESK.finale, s: FINALE },
  { d: 1, s: OUTRO },
];
// the camera's bearing round the table at each key, unwound so it only ever turns one way
{
  let prev = -Infinity;
  KEYS.forEach((k) => {
    let a = Math.atan2(k.s.pos[0], k.s.pos[2]);
    while (a < prev - 0.001) a += Math.PI * 2;
    k.az = a;
    prev = a;
  });
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
// a shot's pose for this screen shape: on narrow screens step back (and up) so the subject fits
function framed(s, aspect, pos, look) {
  const narrow = aspect < 1;
  const back = s.wide ? Math.min(1.7, Math.max(1, 1.15 / aspect)) : Math.min(1.9, Math.max(1, 0.95 / aspect));
  look.set(...s.look);
  pos.set(...s.pos);
  if (narrow && s.shift) {
    look.x -= s.shift[0];
    look.z -= s.shift[2];
    pos.x -= s.shift[0];
    pos.z -= s.shift[2];
  }
  pos.sub(look).multiplyScalar(back).add(look);
  // (and aim a little low, so the product sits above the card)
  if (narrow && !s.wide) look.y -= 0.3;
}
// polar about the middle of the table: bearing, distance out, height
function toPolar(v, near) {
  let az = Math.atan2(v.x, v.z);
  az += Math.PI * 2 * Math.round((near - az) / (Math.PI * 2));
  return [az, Math.hypot(v.x, v.z), v.y];
}

// Writes the camera pose for dive progress d into out.pos / out.look (world space) and returns the fov.
export function roomCamera(d, aspect, out) {
  let i = 0;
  while (i < KEYS.length - 2 && d > KEYS[i + 1].d) i++;
  const A = KEYS[i];
  const Bk = KEYS[i + 1];
  const k = ease(seg(d, A.d, Bk.d));
  framed(A.s, aspect, out.pos, out.look);
  framed(Bk.s, aspect, _a, _b);
  // swing round the table rather than cutting across it, craning up and out mid-move so the
  // camera clears the TV and the sofas, then settling in on the next shot
  const [az0, r0, y0] = toPolar(out.pos, A.az);
  const [az1, r1, y1] = toPolar(_a, Bk.az);
  const moving = A.s !== Bk.s;
  const crane = moving ? Math.sin(Math.PI * k) : 0;
  const between = moving && !A.s.wide && !Bk.s.wide ? 1 : moving ? 0.55 : 0;
  const az = lerp(az0, az1, k);
  const r = lerp(r0, r1, k) + crane * 0.7 * between;
  const y = lerp(y0, y1, k) + crane * 2.1 * between;
  out.pos.set(Math.sin(az) * r, y, Math.cos(az) * r);
  out.look.lerp(_b, k);
  out.look.y += crane * 0.25 * between;
  // a slow arc round the product while the camera holds on it, like a turntable shot
  let arc = 0;
  DESK.centers.forEach((c, n) => {
    arc += focusAmount(n, d) * Math.max(-1, Math.min(1, (d - c) / (DESK.hold + 0.04))) * 0.22;
  });
  if (arc) out.pos.sub(out.look).applyAxisAngle(_up, arc).add(out.look);
  const close = lerp(A.s.wide ? 0 : 1, Bk.s.wide ? 0 : 1, k);
  // the pointer nudges it, sideways to the way it's looking
  _c.copy(out.look).sub(out.pos).cross(_up).normalize();
  out.pos.addScaledVector(_c, scroll.mouse.x * lerp(0.4, 0.16, close));
  out.pos.y += scroll.mouse.y * lerp(0.25, 0.1, close);
  out.pos.add(_a.set(...ROOM));
  out.look.add(_a.set(...ROOM));
  const narrowFov = aspect < 1 && (A.s.wide || Bk.s.wide) ? lerp(1.12, 1, close) : 1;
  return lerp(A.s.fov, Bk.s.fov, k) * narrowFov;
}
