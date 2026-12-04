"use client";

// Herbal Communication, Puff N Tough and Bombay Blaze on the lounge table, each built from its
// print files as the one printed sheet it really is, folded the way it really folds (textures by
// scripts/booklet-assets.py and scripts/box-assets.py; the outside of the sheet on one face of
// every panel, the inside on the other).
//
// When the camera parks on one, it stands up to face you and shows itself off:
//   1. the outside: the front, a turn to show the back, and round to the front again
//   2. the first flap opens
//        Herbal Communication: the tab comes out of the slot on the back, the flap unwraps, and
//        the cover swings open on the bottom spine: the bust, "It's okay! If all you did was
//        exist today.", and the pocket over the leaves
//        Puff N Tough: the front flap (the skeleton hands) lifts off over the top, onto the inside
//        of the rolling tray ("Did you actually...") and the inner front ("Did you get toasted
//        today?")
//        Bombay Blaze: the cover (Bombay Blaze) swings open on the top spine: its inner flap
//        ("What do you do in this city?") and, inside, "Did you get toasted today?"
//   3. all the way open
//        Herbal Communication: it lies out flat, "You will get to where you need to be" across
//        the middle, and a leaf slides up out of the slot in the pocket
//        Puff N Tough: the inner front swings away under it, and it lies open as the rolling tray:
//        "Did you actually / roll here / let it go....?"
//        Bombay Blaze: the pocket unfolds, its round side gussets opening out: the city skyline,
//        the card grinder, and "Mumbai din me bhaagti hai, aur raat me jaagti hai"
// A click folds it shut again (and opens it back up). Away from the camera it lies on the table.
//
// The sheet is a chain of panels hinged edge to edge, in the order they run down the print file.
// Everything is built in millimetres in the sheet's own frame: laid flat, the outside facing +z,
// the top of the print file up (+y). Every fold angle is measured toward the inside face (-z).
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { scroll, ease, seg, lerp } from "@/lib/store";
import { deskState, focusAmount } from "@/lib/desk";
import { LOW } from "@/lib/device";

const E = 0.22; // mm between the printed outside and inside of a panel
const D = Math.PI / 180;
const INK = new THREE.Color(0.6, 0.6, 0.6);

/* ------------------------------------------------------------------ */
/* The two boxes                                                        */
/* ------------------------------------------------------------------ */
// Rows are px in the print file (the textures are cut from row r0 to r1, `px` wide); px per mm
// from the die line. `fold` is [shut, first flap open, all the way open] in degrees; `at` is
// when in each opening step (0..1) that hinge moves.
// Side flaps ("ears") are printed flat, so they are painted: `wall` hinges off the panel's side
// edge, `tuck` (optional) off the wall's far edge.
const BOXES = {
  // The Richer Paper "king slim with filter tips" booklet, 112 mm wide (HC_Final.pdf). Down the
  // file: the tab, the flap ("ToastedIndia"), the top spine ("Taking care of yourself is
  // productive!"), the front (the statues and the logo), the bottom spine, the back (the slot,
  // the QR, the small print), a wall, the pocket ("excited about where I am going", "grateful
  // for where I am at"), a wall, and the base under the leaves. Inside: "Get toasted!" under the
  // tab, the bust ("It's okay!") on the flap and top spine, and "You will get to where you need
  // to be" on the bottom spine.
  "herbal-communication": {
    files: ["/pack/outside.webp", "/pack/inside.webp", "/pack/outside-emboss.webp", "/pack/inside-emboss.webp"],
    px: 11.84,
    r0: 0,
    r1: 1791,
    w: 1326,
    // shut: the cover comes over the leaves from the bottom spine, the top spine round the far
    // end, the flap back along the outside of the back, and the tab into the slot. Turned over
    // (about x) so the front faces you; it turns about y to show the back (printed that way up),
    // and rolls round as it opens, so the open sheet reads top to bottom the way it's printed.
    turn: "x",
    spin: "y",
    roll: true,
    anchor: { row: [786, 1092] },
    up: [
      // the bottom spine stands while the cover swings, then lies down flat
      { row: [686, 786], fold: [90, 90, 0], at: [[0, 1], [0, 1]] },
      { row: [366, 686], fold: [90, -90, 0], at: [[0.4, 1], [0, 1]] },
      { row: [260, 366], fold: [90, 0, 0], at: [[0.22, 0.62], [0, 1]] },
      { row: [90, 260], fold: [90, 0, 0], at: [[0.1, 0.5], [0, 1]] },
      { row: [0, 90], fold: [90, 0, 0], at: [[0, 0.3], [0, 1]], shape: "tab", x: [425, 901] },
    ],
    down: [
      // the pocket folds in over the leaves on its two walls; the base tucks in under them
      { row: [1092, 1157], fold: [90, 90, 90] },
      { row: [1157, 1452], fold: [90, 90, 90] },
      // (the second wall is a hair longer than the first: it leans in, so the base tucks in
      // under the leaves rather than out over the back)
      { row: [1452, 1519], fold: [72, 72, 72] },
      { row: [1519, 1791], fold: [112, 112, 112] },
    ],
    center: [[0, 0, -4.25], [0, 29, -4.5], [0, 33, -2.8]],
    size: [1, 0.74, 0.7],
    leaves: { pos: [0, 0, 2.8], size: [108, 24, 4.8], keep: true },
    // a leaf, pulled up out of the slot in the pocket when it lies open
    leaf: { row: 1303, pocket: 1157, depth: 5.5, size: [94, 6.5] },
    thick: 8.7,
  },
  // The "Elastic Tray Roach & Paper" die line, 111 mm wide. Down the file: the tuck tab and its
  // strip, the inner flap ("or do you keep looking back?") with its side flaps, a strip, the inner
  // front ("did you get toasted today?") with its side flaps, the bottom spine, the back (the QR,
  // the small print), the ridge ("roll here" inside), the front flap (the skeleton hands), and its
  // round tuck tab. Inside, the back and the front flap are the rolling tray.
  "puff-n-tough": {
    tex: "pt",
    px: 13.553,
    r0: 349,
    r1: 3400,
    w: 1502,
    ears: "#262221",
    // shut: the back stays put, the front flap comes over the top and down the front; the inner
    // front comes up from the bottom behind it, and its strip and inner flap fold in over the
    // leaves. Turned over (about x) so the front faces you, the right way up.
    turn: "x",
    anchor: { row: [1794, 2581] },
    up: [
      { row: [1727, 1794], fold: [90, 90, -90], at: [[0, 1], [0, 0.7]] },
      {
        row: [997, 1727],
        fold: [90, 90, -78],
        at: [[0, 1], [0.05, 0.85]],
        ears: { rows: [997, 1349], wall: 5.3, tuck: 15, inset: [3.9, 4.1], fold: [60, 120] },
      },
      { row: [936, 997], fold: [90, 90, 90] },
      {
        row: [570, 936],
        fold: [90, 90, 90],
        ears: { rows: [570, 936], wall: 3.5, tuck: 13, inset: [4.1, 4.2], fold: [90, 90] },
      },
      { row: [516, 570], fold: [0, 0, 0] },
      { row: [349, 516], fold: [0, 0, 0], shape: "trapezoid", inset: 4.7 },
    ],
    down: [
      { row: [2581, 2660], fold: [90, 6, 6], at: [[0.05, 1], [0, 1]] },
      { row: [2660, 3317], fold: [90, 6, 6], at: [[0, 0.9], [0, 1]] },
      { row: [3317, 3400], fold: [8, 0, 0], at: [[0, 0.4], [0, 1]], shape: "tuck", width: 33 },
    ],
    // where the middle of what you see is (mm, the pack's own frame), and how big it is, shut /
    // first flap open / all the way open
    center: [[0, 0, -2.9], [0, -27, -2.6], [0, -27, -0.4]],
    size: [1, 0.88, 0.84],
    // the leaves, in between the inner flap and the inner front
    leaves: { pos: [0, -2, 2.65], size: [104, 46, 3.4] },
    thick: 5.8,
  },
  // The Richer "king size slim with tips + tray + grinder" cover, 112 mm wide. Down the file: the
  // inner flap ("what do you do in this city?"), the front (Bombay Blaze), the top spine, the
  // back (the logo, the small print) with the pocket below it on its round side gussets, an inner
  // panel, a strip, and the inner flap ("did you get toasted today?", the QR).
  "bombay-blaze": {
    tex: "bb",
    px: 11.82,
    r0: 272,
    r1: 4226,
    w: 1322,
    ears: "#4d4086",
    // shut: the top spine and the front fold over the leaves, the inner flap tucked inside the
    // front; the pocket folds up inside the back (over the grinder), and the inner panel, the
    // strip and the last flap fold round the leaves. Turned round (about y) so the front faces you.
    turn: "y",
    anchor: {
      row: [1664, 2309],
      grinder: { row: 1977.5, size: 40 },
      // the top half of each round gusset (the bottom half is on the pocket)
      ears: { rows: [2309, 2309], quarter: 54.4, fold: [180, 180, 0], at: [0.35, 1] },
    },
    up: [
      { row: [1552, 1664], fold: [90, 0, 0], at: [[0, 0.85], [0, 1]] },
      { row: [906, 1552], fold: [90, 0, 0], at: [[0.1, 1], [0, 1]] },
      // (a hair of the next panel, so the inner flap lies just clear of the front's inside)
      { row: [899, 906], fold: [90, 90, 90] },
      { row: [272, 899], fold: [90, 90, 90] },
    ],
    down: [
      // (3 mm of the pocket: how deep the pocket is, over the grinder)
      {
        row: [2309, 2344],
        fold: [90, 90, 0],
        at: [[0, 1], [0.1, 0.8]],
      },
      {
        row: [2344, 2950],
        fold: [90, 90, 0],
        at: [[0, 1], [0.1, 0.8]],
        ears: { rows: [2309, 2309], quarter: 54.4, fold: [180, 180, 0], at: [0.35, 1], from: -3 },
      },
      { row: [2950, 2957], fold: [-90, -90, -90] },
      { row: [2957, 3591], fold: [-90, -90, -90] },
      { row: [3591, 3638], fold: [90, 90, 90], at: [[0, 1], [0, 0.4]] },
      { row: [3638, 3939], fold: [90, 90, 90] },
      { row: [3939, 4226], fold: [0, 0, 0] },
    ],
    center: [[0, 0, -4.75], [0, -32, -3.8], [0, -3.5, -0.3]],
    size: [1, 0.8, 0.55],
    leaves: { pos: [0, 0, 5.6], size: [106, 50, 3.0] },
    thick: 9.5,
  },
};

// the reveal, in seconds after the camera parks on it
const T = { spin: [0.5, 1.35, 2.0, 2.85], shut: 2.95, one: [3.0, 4.1], two: [4.5, 5.9], end: 6.0 };
const SCALE = 0.0072; // scene units per mm (a little smaller lying on the desk)

/* ------------------------------------------------------------------ */
/* Geometry                                                             */
/* ------------------------------------------------------------------ */
// A flat piece of the sheet from points (x mm across, d mm away from its hinge), mapped onto the
// art: `dir` is +1 if the panel runs down the print file from its hinge, -1 if it runs up.
function piece(box, pts, hingeRow, dir, face) {
  const W = box.w / box.px;
  const g = new THREE.BufferGeometry();
  const pos = [];
  const uv = [];
  const P = pts.map(([x, d]) => new THREE.Vector2(x, d));
  const faces = THREE.ShapeUtils.triangulateShape(P, []);
  P.forEach(({ x, y: d }) => {
    // the panel runs in -y if it runs down the file
    pos.push(x, -dir * d, face === "out" ? 0 : -E);
    const row = hingeRow + dir * d * box.px;
    const u = x / W + 0.5;
    uv.push(face === "out" ? u : 1 - u, 1 - (row - box.r0) / (box.r1 - box.r0));
  });
  // wind every triangle to face +z (outside) or -z (inside)
  const idx = [];
  const want = face === "out" ? 1 : -1;
  faces.forEach(([a, b, c]) => {
    const ax = pos[a * 3];
    const ay = pos[a * 3 + 1];
    const cross = (pos[b * 3] - ax) * (pos[c * 3 + 1] - ay) - (pos[b * 3 + 1] - ay) * (pos[c * 3] - ax);
    idx.push(...(Math.sign(cross) === want ? [a, b, c] : [a, c, b]));
  });
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// the outline of a panel, in (x across, d away from its hinge)
function outline(box, p, h) {
  const W = box.w / box.px;
  const L = -W / 2;
  const R = W / 2;
  if (p.shape === "trapezoid") return [[L, 0], [R, 0], [R - p.inset, h], [L + p.inset, h]];
  if (p.shape === "tab") {
    // the rounded tab that tucks into the slot
    const a = L + p.x[0] / box.px;
    const b = L + p.x[1] / box.px;
    const r = Math.min(h * 0.9, (b - a) * 0.2);
    const pts = [[a, 0], [b, 0]];
    for (let k = 0; k <= 8; k++) {
      const t = (k / 8) * (Math.PI / 2);
      pts.push([b - r + Math.cos(t) * r, h - r + Math.sin(t) * r]);
    }
    for (let k = 0; k <= 8; k++) {
      const t = Math.PI / 2 + (k / 8) * (Math.PI / 2);
      pts.push([a + r + Math.cos(t) * r, h - r + Math.sin(t) * r]);
    }
    return pts;
  }
  if (p.shape === "tuck") {
    // the round tuck tab: straight sides, then a shallow arc
    const a = p.width / 2;
    const pts = [[-a, 0], [a, 0], [a, h * 0.32]];
    for (let k = 1; k < 12; k++) {
      const t = k / 12;
      pts.push([a * (1 - 2 * t), h * 0.32 + h * 0.68 * Math.sin(Math.PI * t)]);
    }
    pts.push([-a, h * 0.32]);
    return pts;
  }
  return [[L, 0], [R, 0], [R, h], [L, h]];
}

// a side flap, in (out from the side edge, d along the panel from its hinge)
function earShape(e, h0, h1) {
  if (e.quarter) {
    // a quarter of the round gusset, centred where the pocket folds
    const r = e.quarter;
    const c = e.from ?? 0; // the centre, in d (it runs on from there, away from the hinge)
    const pts = [[0, c]];
    for (let k = 0; k <= 16; k++) {
      const t = (k / 16) * (Math.PI / 2);
      pts.push([Math.sin(t) * r, c + Math.cos(t) * r]);
    }
    return { wall: pts };
  }
  const wall = [[0, h0], [e.wall, h0], [e.wall, h1], [0, h1]];
  const tuck = [[0, h0], [e.tuck, h0 + e.inset[0]], [e.tuck, h1 - e.inset[1]], [0, h1]];
  return { wall, tuck };
}

function flatGeometry(pts) {
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ShapeGeometry(shape);
}

/* ------------------------------------------------------------------ */
/* The card grinder in Bombay Blaze's pocket                            */
/* ------------------------------------------------------------------ */
let grinderTex;
function grinderTexture() {
  if (grinderTex) return grinderTex;
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const x = c.getContext("2d");
  // brushed steel
  x.fillStyle = "#b9bcc2";
  x.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    x.fillStyle = `rgba(${Math.random() < 0.5 ? "255,255,255" : "40,44,52"},${0.04 + Math.random() * 0.06})`;
    x.fillRect(0, y, 256, 1);
  }
  // the grater: rows of little teeth
  for (let r = 0; r < 9; r++)
    for (let k = 0; k < 9; k++) {
      const cx = 38 + k * 22.5 + (r % 2 ? 11 : 0);
      const cy = 34 + r * 18;
      if (cx > 222) continue;
      x.fillStyle = "#3b3f47";
      x.beginPath();
      x.ellipse(cx, cy, 5.5, 3.6, 0, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = "rgba(255,255,255,0.7)";
      x.fillRect(cx - 5, cy + 3, 10, 1.4);
    }
  x.fillStyle = "#3b3f47";
  x.font = "bold 22px sans-serif";
  x.textAlign = "center";
  x.fillText("TOASTED", 128, 238);
  grinderTex = new THREE.CanvasTexture(c);
  grinderTex.colorSpace = THREE.SRGBColorSpace;
  return grinderTex;
}

/* ------------------------------------------------------------------ */
/* The pack                                                             */
/* ------------------------------------------------------------------ */
export function FoldPack({ slug, i }) {
  const box = BOXES[slug];
  const [out, inn, outB, innB] = useTexture(
    box.files ?? [`/pack/${box.tex}-out.webp`, `/pack/${box.tex}-in.webp`, `/pack/${box.tex}-out-emboss.webp`, `/pack/${box.tex}-in-emboss.webp`]
  );
  [out, inn].forEach((t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = LOW ? 4 : 8;
  });

  const mats = useMemo(
    () => ({
      // (a shade under full brightness: the hero light on the desk is strong, and printed card
      // should keep its colours rather than wash out)
      out: new THREE.MeshStandardMaterial({ map: out, bumpMap: outB, bumpScale: 2.2, color: INK, roughness: 0.55, metalness: 0, envMapIntensity: 0.45 }),
      in: new THREE.MeshStandardMaterial({ map: inn, bumpMap: innB, bumpScale: 2.2, color: INK, roughness: 0.65, metalness: 0, envMapIntensity: 0.45 }),
      ear: new THREE.MeshStandardMaterial({ color: new THREE.Color(box.ears ?? "#4b3f85").multiply(INK), roughness: 0.6, side: THREE.DoubleSide, envMapIntensity: 0.45 }),
      leaf: new THREE.MeshStandardMaterial({ color: "#eadbb8", roughness: 0.9, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
      leaves: new THREE.MeshStandardMaterial({ color: "#d8c29a", roughness: 0.95 }),
      grinder: new THREE.MeshStandardMaterial({ map: grinderTexture(), metalness: 0.85, roughness: 0.32 }),
    }),
    [out, inn, outB, innB, box]
  );

  // every panel's geometry, and the hinges to drive
  const parts = useMemo(() => {
    const W = box.w / box.px;
    const mm = (r) => (r[1] - r[0]) / box.px;
    const make = (p, hingeRow, dir) => {
      const h = mm(p.row);
      const pts = outline(box, p, h);
      const node = {
        p,
        h,
        out: piece(box, pts, hingeRow, dir, "out"),
        in: piece(box, pts, hingeRow, dir, "in"),
      };
      if (p.ears) {
        const e = p.ears;
        // the flap's rows, as d along the panel from its hinge
        const d0 = Math.abs(e.rows[0] - hingeRow) / box.px;
        const d1 = Math.abs(e.rows[1] - hingeRow) / box.px;
        const s = earShape(e, Math.min(d0, d1), Math.max(d0, d1));
        // in the ear's own frame: x out from the edge, y along the panel (-y if it runs down)
        const flip = (pts2) => pts2.map(([o, d]) => [o, -dir * d]);
        node.ears = { wall: flatGeometry(flip(s.wall)), tuck: s.tuck && flatGeometry(flip(s.tuck)), e, W };
      }
      return node;
    };
    const anchorH = mm(box.anchor.row);
    return {
      W,
      anchor: { ...make({ row: box.anchor.row, ears: box.anchor.ears }, box.anchor.row[1], -1), h: anchorH },
      up: box.up.map((p) => make(p, p.row[1], -1)),
      down: box.down.map((p) => make(p, p.row[0], 1)),
    };
  }, [box]);

  // refs to every hinge, filled in as the chain renders
  const hinges = useRef([]);
  const ears = useRef([]);
  const stand = useRef();
  const spin = useRef();
  const center = useRef();
  const leaves = useRef();
  const leaf = useRef();
  const st = useRef({ t: 0, rush: false, open: true });

  useFrame((state, dt) => {
    dt = Math.min(dt, 0.05);
    const f = focusAmount(i, scroll.dive);
    const s = st.current;
    const parked = f > 0.5;
    // a click on the pack while it shows itself off skips to the opening
    if (deskState.open[i] !== s.open) {
      if (deskState.open[i] && s.t < T.shut) s.rush = true;
      s.open = deskState.open[i];
    }
    if (parked) {
      if (s.open) s.t = Math.min(T.end, s.t + dt * (s.rush && s.t < T.shut ? 3 : 1));
      else s.t = s.t > T.shut ? Math.max(T.shut, s.t - dt * 1.7) : Math.min(T.shut, s.t + dt * 3);
    } else {
      s.t = Math.max(0, s.t - dt * 2.5);
      s.rush = false;
    }
    const t = s.t;
    const hover = deskState.hover === i && !parked ? 1 : 0;
    s.peek = (s.peek ?? 0) + ((hover ? 0.14 : 0) - (s.peek ?? 0)) * (1 - Math.exp(-8 * dt));
    // how far through each step (linear), and eased
    const one = Math.max(seg(t, T.one[0], T.one[1]), s.peek);
    const two = seg(t, T.two[0], T.two[1]);
    const e1 = ease(one);
    const e2 = ease(two);

    // the hinges
    hinges.current.forEach((h) => {
      if (!h) return;
      const p = h.p;
      const [a0, a1, a2] = p.fold;
      const w1 = ease(seg(one, p.at?.[0]?.[0] ?? 0, p.at?.[0]?.[1] ?? 1));
      const w2 = ease(seg(two, p.at?.[1]?.[0] ?? 0, p.at?.[1]?.[1] ?? 1));
      const a = (a0 + (a1 - a0) * w1 + (a2 - a1) * w2) * D;
      h.obj.rotation.x = h.dir < 0 ? -a : a;
    });
    ears.current.forEach((r) => {
      if (!r) return;
      const e = r.e;
      let a;
      if (e.quarter) {
        const [a0, a1, a2] = e.fold;
        const w1 = ease(one);
        const w2 = ease(seg(two, e.at[0], e.at[1]));
        a = (a0 + (a1 - a0) * w1 + (a2 - a1) * w2) * D;
      } else a = (r.tuck ? e.fold[1] : e.fold[0]) * D;
      r.obj.rotation.y = r.side * a;
    });

    // lying on the desk, or standing up to face the camera
    const fe = ease(f);
    const sc = SCALE * lerp(0.86, 1, fe) * lerp(lerp(box.size[0], box.size[1], e1), box.size[2], e2);
    stand.current.rotation.x = (-Math.PI / 2) * (1 - fe);
    stand.current.position.y = (1 - fe) * (box.thick / 2) * SCALE * 0.86;
    // the turn to show the back (and, for the booklet, the roll round as it opens)
    const back = Math.PI * (ease(seg(t, T.spin[0], T.spin[1])) + ease(seg(t, T.spin[2], T.spin[3])));
    const axis = box.spin ?? box.turn;
    spin.current.rotation.set(axis === "x" ? back : 0, axis === "y" ? back : 0, box.roll ? Math.PI * e1 : 0);
    spin.current.scale.setScalar(sc);
    const c = box.center;
    center.current.position.set(
      lerp(lerp(c[0][0], c[1][0], e1), c[2][0], e2),
      lerp(lerp(c[0][1], c[1][1], e1), c[2][1], e2),
      lerp(lerp(c[0][2], c[1][2], e1), c[2][2], e2)
    );
    // the leaves slip away as it opens all the way (the booklet keeps its leaves, and pulls one
    // up out of the slot instead)
    const lv = box.leaves.keep ? 1 : 1 - ease(seg(two, 0, 0.3));
    leaves.current.visible = lv > 0.01;
    leaves.current.scale.set(lv, lv, lv);
    if (leaf.current) {
      const up = ease(seg(two, 0.35, 1));
      leaf.current.visible = up > 0.01;
      leaf.current.scale.set(1, Math.max(up, 0.01), 1);
    }

    // tell the page which side it's showing (the card marks Outside / Inside)
    if (deskState.focus === i) {
      const view = e1 > 0.5 ? "in" : "out";
      if (document.documentElement.dataset.packView !== view) document.documentElement.dataset.packView = view;
    }
  });

  // the chain: each panel's group hangs off the far edge of the one before
  let k = 0;
  const chain = (nodes, dir, at) => {
    if (!nodes.length) return null;
    const [n, ...rest] = nodes;
    const idx = k++;
    return (
      <group
        position={[0, at, 0]}
        ref={(o) => {
          hinges.current[idx] = o && { obj: o, p: n.p, dir };
        }}
      >
        <mesh geometry={n.out} material={mats.out} castShadow={!LOW} />
        <mesh geometry={n.in} material={mats.in} />
        {n.ears && earsOf(n, dir)}
        {chain(rest, dir, dir < 0 ? n.h : -n.h)}
      </group>
    );
  };
  let ek = 0;
  const earsOf = (n, dir) =>
    [1, -1].map((side) => {
      const { wall, tuck, e, W } = n.ears;
      const a = ek++;
      const b = tuck ? ek++ : -1;
      return (
        <group
          key={side}
          position={[(side * W) / 2, 0, e.quarter ? -0.6 : 0]}
          scale={[side, 1, 1]}
          ref={(o) => {
            ears.current[a] = o && { obj: o, e, side, tuck: false };
          }}
        >
          <mesh geometry={wall} material={mats.ear} />
          {tuck && (
            <group
              position={[e.wall, 0, 0]}
              ref={(o) => {
                ears.current[b] = o && { obj: o, e, side: 1, tuck: true };
              }}
            >
              <mesh geometry={tuck} material={mats.ear} />
            </group>
          )}
        </group>
      );
    });

  const A = parts.anchor;
  const g = box.anchor.grinder;
  return (
    <group ref={stand}>
      <group ref={spin}>
        <group ref={center}>
          {/* the leaves, between the folds */}
          <mesh ref={leaves} position={box.leaves.pos} material={mats.leaves}>
            <boxGeometry args={box.leaves.size} />
          </mesh>
          {/* the sheet, turned so the front faces out */}
          <group rotation={box.turn === "x" ? [Math.PI, 0, 0] : [0, Math.PI, 0]}>
            <group position={[0, -A.h / 2, 0]}>
              <mesh geometry={A.out} material={mats.out} castShadow={!LOW} />
              <mesh geometry={A.in} material={mats.in} />
              {A.ears && earsOf(A, -1)}
              {g && (
                <mesh
                  position={[0, A.h - (g.row - box.anchor.row[0]) / box.px, -E - 0.45]}
                  material={mats.grinder}
                  rotation={[0, Math.PI, 0]}
                >
                  <boxGeometry args={[g.size, g.size, 0.8]} />
                </mesh>
              )}
              {chain(parts.up, -1, A.h)}
              {box.leaf && (
                // slides up out of the slot, over the pocket (the pocket folds back over the back)
                <group position={[0, (box.leaf.row - box.leaf.pocket) / box.px, -box.leaf.depth - E - 0.25]}>
                  <group ref={leaf} visible={false}>
                    <mesh position={[0, box.leaf.size[1] / 2, 0]} material={mats.leaf}>
                      <planeGeometry args={[box.leaf.size[0], box.leaf.size[1]]} />
                    </mesh>
                  </group>
                </group>
              )}
            </group>
            <group position={[0, -A.h / 2, 0]}>{chain(parts.down, 1, 0)}</group>
          </group>
        </group>
      </group>
    </group>
  );
}
