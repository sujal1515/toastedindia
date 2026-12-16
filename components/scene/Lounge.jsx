"use client";

// The room the camera comes out into from the smoke: a dark late-night lounge.
//   - in the middle, a black glass coffee table, chamfered at the corners, on a skirt of
//     wrought metal scrollwork and turned legs, with a glass shelf underneath
//   - on it, all five Toasted products, and around them the night: a retro console with its
//     controllers plugged in, an ashtray with a joint still burning in it, game cases with
//     Toasted stickers on, a lighter
//   - round it on three sides, overstuffed tan leather sofas; on the fourth, a big old tube TV
//     on a stand between two speakers, playing the Toasted boot screen
//   - monsteras in the corners, posters on the walls, the logo glowing over the TV, a blue
//     glow off a power strip, and a haze hanging in the air
// The camera tours it a full turn and more: down out of the smoke, round the table, swinging
// in to each product as it shows itself off, and back up and out over the table at the end.
//   - hover a product and it lifts; click it and the camera flies to it
//   - drag a focused product to spin it; click a focused pack to fold it shut or open it up
import { Suspense, startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, MeshReflectorMaterial, RoundedBox, useTexture } from "@react-three/drei";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import * as THREE from "three";
import { scroll, ease, seg, lerp } from "@/lib/store";
import { ROOM, DESK, LAYOUT, LIFT, TILT, deskState, focusAmount, activeIndex, requestFocus } from "@/lib/desk";
import { products } from "@/lib/products";
import { LOW, PHONE } from "@/lib/device";
import { madeTextures, trayArtTexture, TRAY_INK, grinderTopTexture, glowTexture, clothTexture } from "./deskTextures";
import {
  tanLeatherTexture, leatherBumpTexture, monsteraTexture, scrollworkTexture, loungeRugTexture, floorboardTexture,
  paintTV, tvTexture, TV,
} from "./loungeTextures";
import { Logo3D } from "./Logo3D";
import { FoldPack } from "./FoldPack";
import { steamVert, steamFrag, hazeFrag } from "./shaders";

/* ------------------------------------------------------------------ */
/* The room's measurements (room units: the table top is y = 0)         */
/* ------------------------------------------------------------------ */
const FLOOR = -1.9;
const TABLE = { w: 6.6, d: 3.8, c: 0.62, glass: 0.07, skirt: 0.36, shelf: -1.22 };
const WALLS = { back: -7.4, front: 10.5, side: 10.8, ceil: 6.2 };
const TV_AT = [-1.6, FLOOR, -5.6];
const ASHTRAY = [0.1, 0, -0.32];
const CONSOLE = [-1.3, 0, -1.2];

/* ------------------------------------------------------------------ */
/* Input helpers                                                        */
/* ------------------------------------------------------------------ */
// Ignore pointer events that are really meant for the page's own buttons and cards.
const usable = (e) => deskState.active && !e.nativeEvent?.target?.closest?.("a, button, .desk-card, .desk-rail");
const setCursor = (on) => document.documentElement.classList.toggle("cursor-3d", on);
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
// Was this click really a drag? Measured from the last pointerdown anywhere on the page.
const pressAt = { x: 0, y: 0 };
const dragged = (e) => Math.hypot(e.nativeEvent.clientX - pressAt.x, e.nativeEvent.clientY - pressAt.y) > 6;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/* ------------------------------------------------------------------ */
/* Camera: a tour round the table                                       */
/* ------------------------------------------------------------------ */
// Each product is shot from outside the table, looking in across it, a little to one side
// (a three-quarter view), so every stop has a different part of the room behind it.
const QUARTER = 0.2;
const SHOT = LAYOUT.map(({ pos: p }) => {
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

/* ------------------------------------------------------------------ */
/* Small geometry helpers                                               */
/* ------------------------------------------------------------------ */
// A cylinder running from one point to another (r2: radius at the "to" end, for a taper).
function Rod({ from, to, r, r2, seg: n = 12, children, ...rest }) {
  const { pos, quat, len } = useMemo(() => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const dir = b.clone().sub(a);
    return {
      pos: a.clone().add(b).multiplyScalar(0.5),
      quat: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()),
      len: dir.length(),
    };
  }, [from, to]);
  return (
    <mesh position={pos} quaternion={quat} {...rest}>
      <cylinderGeometry args={[r2 ?? r, r, len, n]} />
      {children}
    </mesh>
  );
}

// An upholstered block: a box with softly rounded edges, its faces puffed out like a stuffed
// cushion (`puff` per axis), welded into one smooth skin and box-mapped for a tiling material.
const softCache = new Map();
function softBox(w, h, d, r, puff = [0, 0, 0], uvScale = 0.4) {
  const key = [w, h, d, r, ...puff, uvScale].join();
  if (softCache.has(key)) return softCache.get(key);
  const seg = (s) => Math.max(4, Math.min(18, Math.round(s * 4)));
  const box = new THREE.BoxGeometry(w, h, d, seg(w), seg(h), seg(d));
  box.deleteAttribute("normal");
  box.deleteAttribute("uv");
  const g = mergeVertices(box, 1e-5);
  const p = g.attributes.position;
  const half = [w / 2, h / 2, d / 2];
  const inner = half.map((x) => Math.max(0, x - r));
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    // gather the grid toward the edges, so the rounding has vertices to bend
    const c = [p.getX(i), p.getY(i), p.getZ(i)].map((x, a) => {
      const t = x / half[a];
      return Math.sign(t) * Math.pow(Math.abs(t), 0.6) * half[a];
    });
    const n = c.map((x, a) => x / half[a]);
    // round: pull out from the inner box by r
    const ic = c.map((x, a) => Math.max(-inner[a], Math.min(inner[a], x)));
    v.set(c[0] - ic[0], c[1] - ic[1], c[2] - ic[2]);
    if (v.lengthSq() > 0) v.setLength(r);
    const out = [ic[0] + v.x, ic[1] + v.y, ic[2] + v.z];
    // puff: each face bulges in its middle, not at its edges
    const s = n.map((x) => 1 - Math.min(1, x * x));
    out[0] += puff[0] * Math.sign(n[0]) * Math.pow(Math.abs(n[0]), 3) * s[1] * s[2];
    out[1] += puff[1] * Math.sign(n[1]) * Math.pow(Math.abs(n[1]), 3) * s[0] * s[2];
    out[2] += puff[2] * Math.sign(n[2]) * Math.pow(Math.abs(n[2]), 3) * s[0] * s[1];
    p.setXYZ(i, out[0], out[1], out[2]);
  }
  g.computeVertexNormals();
  // box-mapped uvs, by whichever way each point faces
  const nrm = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(nrm.getX(i));
    const ay = Math.abs(nrm.getY(i));
    const az = Math.abs(nrm.getZ(i));
    const [a, b] = ay >= ax && ay >= az ? [p.getX(i), p.getZ(i)] : ax >= az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = a * uvScale;
    uv[i * 2 + 1] = b * uvScale;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  softCache.set(key, g);
  return g;
}

// the table top's outline: a long rectangle with its corners cut off
function chamfered(w, d, c) {
  const x = w / 2;
  const z = d / 2;
  return [[-x + c, -z], [x - c, -z], [x, -z + c], [x, z - c], [x - c, z], [-x + c, z], [-x, z - c], [-x, -z + c]];
}
const shapeOf = (pts) => new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));

/* ------------------------------------------------------------------ */
/* The rolling trays                                                    */
/* ------------------------------------------------------------------ */
// Pressed from one sheet of tinplate: a flat printed floor, a smooth curved fillet where the
// floor turns up into the wall, a short wall flaring outwards, a flat flange that rolls over
// into a bead at the edge; printed and lacquered on top, bare gold tinplate underneath. The
// cross-section below is lofted round the rounded-rectangle outline.
const TRAY = { floorW: 0.84, floorD: 0.62, floorR: 0.07 };
// [outward offset from the floor edge, height], from the floor up over the rolled edge
const PROFILE = [
  [0, 0], [0.004, 0.0006], [0.009, 0.0026], [0.014, 0.006], [0.018, 0.011], [0.026, 0.022], [0.036, 0.036],
  [0.046, 0.051], [0.051, 0.0585], [0.057, 0.0632], [0.065, 0.0652], [0.073, 0.0652], [0.079, 0.0636],
  [0.0835, 0.06], [0.0855, 0.055], [0.0848, 0.0505],
];

// Points round a rounded rectangle, with the same count and order for any size,
// so successive outlines can be stitched into a surface.
function outline(w, d, r, perSide = 10, perCorner = 12) {
  const pts = [];
  const hw = w / 2 - r;
  const hd = d / 2 - r;
  const corners = [
    [hw, -hd, -Math.PI / 2],
    [hw, hd, 0],
    [-hw, hd, Math.PI / 2],
    [-hw, -hd, Math.PI],
  ];
  corners.forEach(([cx, cz, a0], k) => {
    for (let i = 0; i < perCorner; i++) {
      const a = a0 + (i / perCorner) * (Math.PI / 2);
      pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
    }
    const [nx, nz, na] = corners[(k + 1) % 4];
    const ex = cx + Math.cos(a0 + Math.PI / 2) * r;
    const ez = cz + Math.sin(a0 + Math.PI / 2) * r;
    const sx = nx + Math.cos(na) * r;
    const sz = nz + Math.sin(na) * r;
    for (let i = 0; i < perSide; i++) {
      const t = i / perSide;
      pts.push([ex + (sx - ex) * t, ez + (sz - ez) * t]);
    }
  });
  return pts;
}

let trayGeoCache;
function trayGeometries() {
  if (trayGeoCache) return trayGeoCache;
  const rings = PROFILE.map(([o, y]) => outline(TRAY.floorW + 2 * o, TRAY.floorD + 2 * o, TRAY.floorR + o).map(([x, z]) => [x, y, z]));
  const n = rings[0].length;
  const pos = [];
  rings.forEach((ring) => ring.forEach((p) => pos.push(...p)));
  const idx = [];
  for (let k = 0; k < rings.length - 1; k++)
    for (let i = 0; i < n; i++) {
      const a = k * n + i;
      const b = k * n + ((i + 1) % n);
      const c = (k + 1) * n + i;
      const dd = (k + 1) * n + ((i + 1) % n);
      idx.push(a, c, b, b, c, dd);
    }
  const shell = new THREE.BufferGeometry();
  shell.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  shell.setIndex(idx);
  shell.computeVertexNormals();
  // make sure the front faces look into the tray (the printed side)
  const nrm = shell.attributes.normal;
  let maxX = -Infinity;
  let at = 4 * n;
  for (let i = 0; i < n; i++) {
    const x = pos[(4 * n + i) * 3];
    if (x > maxX) {
      maxX = x;
      at = 4 * n + i;
    }
  }
  if (nrm.getX(at) > 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    shell.setIndex(idx);
    shell.computeVertexNormals();
  }
  // the printed floor, uv-mapped edge to edge
  const shape = new THREE.Shape(rings[0].map(([x, , z]) => new THREE.Vector2(x, -z)));
  const floor = new THREE.ShapeGeometry(shape);
  const uv = floor.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) + TRAY.floorW / 2) / TRAY.floorW, (uv.getY(k) + TRAY.floorD / 2) / TRAY.floorD);
  floor.rotateX(-Math.PI / 2);
  floor.translate(0, 0.0004, 0);
  const under = new THREE.ShapeGeometry(shape);
  under.rotateX(Math.PI / 2);
  trayGeoCache = { shell, floor, under };
  return trayGeoCache;
}

// bare tinplate on the back of every tray
let tinMat;
const tin = () =>
  (tinMat =
    tinMat ||
    new THREE.MeshPhysicalMaterial({ color: "#b8945c", metalness: 0.9, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.15, side: THREE.BackSide }));

function TrayModel({ slug }) {
  const { geo, paint, art, back } = useMemo(() => {
    const ink = TRAY_INK[slug];
    const black = slug === "midnight-munchies";
    return {
      geo: trayGeometries(),
      // printed tin under a hard gloss lacquer
      paint: new THREE.MeshPhysicalMaterial({ color: ink, metalness: black ? 0.3 : 0.2, roughness: black ? 0.14 : 0.22, clearcoat: 1, clearcoatRoughness: 0.03 }),
      art: new THREE.MeshPhysicalMaterial({ map: trayArtTexture(slug), metalness: 0.06, roughness: black ? 0.18 : 0.28, clearcoat: 1, clearcoatRoughness: 0.03 }),
      back: new THREE.MeshPhysicalMaterial({ color: "#b8945c", metalness: 0.9, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.15 }),
    };
  }, [slug]);
  return (
    <group>
      <mesh geometry={geo.floor} material={art} receiveShadow />
      <mesh geometry={geo.under} material={back} />
      <mesh geometry={geo.shell} material={paint} castShadow receiveShadow />
      <mesh geometry={geo.shell} material={tin()} castShadow />
    </group>
  );
}

// The grinder that comes with Bombay Blaze.
function Grinder(props) {
  const mats = useMemo(() => {
    const body = new THREE.MeshStandardMaterial({ color: "#d8433c", metalness: 0.7, roughness: 0.32 });
    const top = new THREE.MeshStandardMaterial({ map: grinderTopTexture(), metalness: 0.5, roughness: 0.35 });
    return { body, top3: [body, top, body], groove: new THREE.MeshStandardMaterial({ color: "#3a1512", roughness: 0.6 }) };
  }, []);
  const parts = [0.05, 0.055, 0.05];
  let y = 0;
  return (
    <group {...props}>
      {parts.map((h, k) => {
        const cy = y + h / 2;
        y += h + 0.006;
        return (
          <group key={k}>
            <mesh position={[0, cy, 0]} material={k === parts.length - 1 ? mats.top3 : mats.body} castShadow receiveShadow>
              <cylinderGeometry args={[0.13, 0.13, h, 48]} />
            </mesh>
            <mesh position={[0, cy + h / 2 + 0.003, 0]} material={mats.groove}>
              <cylinderGeometry args={[0.122, 0.122, 0.006, 32]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* A product on the table                                               */
/* ------------------------------------------------------------------ */
function ProductItem({ i }) {
  const def = LAYOUT[i];
  // the three packs are built from their print files, and stand up to show themselves off
  // (outside, then inside) when the camera parks on them
  const fold = def.fold;
  const root = useRef();
  const aim = useRef();
  const tilt = useRef();
  const turn = useRef();
  const grinder = useRef();
  const anim = useRef({ hover: 0 });
  // turned to face the camera's shot of it, the short way round
  const face = def.yaw + wrap(SHOT[i].face - def.yaw);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const f = focusAmount(i, scroll.dive);
    const a = anim.current;
    a.hover = damp(a.hover, deskState.hover === i && f < 0.5 ? 1 : 0, 10, dt);
    if (deskState.drag?.i !== i) deskState.spin[i] = damp(deskState.spin[i], 0, 1.4, dt);
    root.current.position.set(def.pos[0], 0.004 + f * LIFT[def.type] + a.hover * 0.05 + Math.sin(t * 1.3 + i) * 0.012 * f, def.pos[2]);
    root.current.scale.setScalar(1 + a.hover * 0.03);
    // (the grinder stays down on the table while the pack lifts)
    if (grinder.current) grinder.current.position.y = -root.current.position.y + 0.004;
    aim.current.rotation.y = lerp(def.yaw, face, ease(f));
    // a folding pack stands up by itself, and only leans back a little to face the camera
    tilt.current.rotation.x = fold ? -0.38 * f : f * TILT[def.type];
    turn.current.rotation.y = deskState.spin[i] + Math.sin(t * 0.45 + i) * 0.16 * f;
  });

  const handlers = {
    onPointerOver: (e) => {
      if (!usable(e)) return;
      e.stopPropagation();
      deskState.hover = i;
      setCursor(true);
    },
    onPointerOut: () => {
      if (deskState.hover === i) deskState.hover = -1;
      setCursor(false);
    },
    onPointerDown: (e) => {
      if (!usable(e)) return;
      e.stopPropagation();
      if (focusAmount(i, scroll.dive) > 0.5) deskState.drag = { i, x: e.clientX };
    },
    onClick: (e) => {
      if (!usable(e) || dragged(e)) return;
      e.stopPropagation();
      if (focusAmount(i, scroll.dive) > 0.5) {
        if (def.type === "pack") deskState.open[i] = !deskState.open[i];
      } else requestFocus(i);
    },
  };

  return (
    <group ref={root} {...handlers}>
      <group ref={aim}>
        <group ref={tilt}>
          <group ref={turn}>
            {fold ? (
              <Suspense fallback={null}>
                <FoldPack slug={def.slug} i={i} />
              </Suspense>
            ) : (
              <TrayModel slug={def.slug} />
            )}
          </group>
        </group>
      </group>
      {/* the grinder that comes with Bombay Blaze stays on the table beside it */}
      {def.slug === "bombay-blaze" && <Grinder ref={grinder} position={[0.15, 0, -0.62]} />}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* The coffee table                                                     */
/* ------------------------------------------------------------------ */
function CoffeeTable() {
  const { top, slab, skirt, shelf, shelfRim, leg } = useMemo(() => {
    const pts = chamfered(TABLE.w, TABLE.d, TABLE.c);
    const top = new THREE.ShapeGeometry(shapeOf(pts));
    top.rotateX(-Math.PI / 2);
    const slab = new THREE.ExtrudeGeometry(shapeOf(pts), { depth: TABLE.glass, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2 });
    slab.rotateX(-Math.PI / 2);
    slab.translate(0, -TABLE.glass - 0.016, 0);
    // the skirt: a band of scrollwork round the edge, just in from the glass
    const band = (inset, y0, y1, repeatLen) => {
      const p = chamfered(TABLE.w - inset * 2, TABLE.d - inset * 2, TABLE.c - inset * 0.4);
      const pos = [];
      const uv = [];
      const idx = [];
      let run = 0;
      p.forEach((a, k) => {
        const b = p[(k + 1) % p.length];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        // a whole number of repeats on every side, so the pattern meets itself at the corners
        const reps = Math.max(1, Math.round(len / repeatLen));
        const base = pos.length / 3;
        pos.push(a[0], y1, a[1], b[0], y1, b[1], a[0], y0, a[1], b[0], y0, b[1]);
        uv.push(run, 1, run + reps, 1, run, 0, run + reps, 0);
        idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
        run += reps;
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    const skirt = band(0.1, -TABLE.glass - 0.03 - TABLE.skirt, -TABLE.glass - 0.03, 1.5);
    const sp = chamfered(TABLE.w - 0.7, TABLE.d - 0.7, TABLE.c * 0.8);
    const shelf = new THREE.ExtrudeGeometry(shapeOf(sp), { depth: 0.04, bevelEnabled: false });
    shelf.rotateX(-Math.PI / 2);
    shelf.translate(0, TABLE.shelf, 0);
    const shelfRim = band(0.33, TABLE.shelf - 0.09, TABLE.shelf + 0.005, 1.5);
    // a turned leg, floor to skirt
    const H = -TABLE.glass - 0.03 - FLOOR;
    const prof = [
      [0.0, 0], [0.12, 0], [0.15, 0.04], [0.09, 0.12], [0.065, 0.3], [0.075, 0.48], [0.12, 0.58], [0.075, 0.68],
      [0.055, 0.86], [0.06, 1.04], [0.1, 1.12], [0.07, 1.2], [0.065, 1.32], [0.11, 1.4], [0.13, 1.46], [0.12, H], [0, H],
    ].map(([r, y]) => new THREE.Vector2(r, Math.min(y, H)));
    const leg = new THREE.LatheGeometry(prof, 24);
    return { top, slab, skirt, shelf, shelfRim, leg };
  }, []);
  const scrollTex = useMemo(() => scrollworkTexture(), []);
  const mats = useMemo(
    () => ({
      // black glass: near-mirror, with a little haze
      glass: new THREE.MeshPhysicalMaterial({ color: "#050507", roughness: 0.06, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.2 }),
      edge: new THREE.MeshPhysicalMaterial({ color: "#0d1012", roughness: 0.08, metalness: 0.2, transmission: 0, clearcoat: 1, envMapIntensity: 1.4 }),
      metal: new THREE.MeshStandardMaterial({ color: "#3a2f24", metalness: 0.88, roughness: 0.36, envMapIntensity: 1.1 }),
      scroll: new THREE.MeshStandardMaterial({ color: "#3a2f24", metalness: 0.88, roughness: 0.36, alphaMap: scrollTex, alphaTest: 0.5, side: THREE.DoubleSide, envMapIntensity: 1.1 }),
      shelf: new THREE.MeshPhysicalMaterial({ color: "#0a0b0e", roughness: 0.1, metalness: 0.1, clearcoat: 1, transparent: true, opacity: 0.82, envMapIntensity: 1.2 }),
    }),
    [scrollTex]
  );
  const legAt = useMemo(() => {
    const x = TABLE.w / 2 - TABLE.c / 2 - 0.12;
    const z = TABLE.d / 2 - TABLE.c / 2 - 0.12;
    return [[x, z], [-x, z], [x, -z], [-x, -z]];
  }, []);
  return (
    <group>
      {/* the top: a reflective sheet of black glass (true reflections on bigger screens) */}
      <mesh geometry={top} position={[0, -0.0005, 0]} receiveShadow>
        {LOW ? (
          <primitive object={mats.glass} attach="material" />
        ) : (
          <MeshReflectorMaterial
            color="#0b0b0e"
            roughness={0.12}
            metalness={0.35}
            blur={[260, 90]}
            resolution={1024}
            mixBlur={0.7}
            mixStrength={4.2}
            mirror={0.92}
            depthScale={0.4}
            minDepthThreshold={0.4}
            maxDepthThreshold={1.2}
            envMapIntensity={0.9}
          />
        )}
      </mesh>
      <mesh geometry={slab} material={mats.edge} castShadow />
      <mesh geometry={skirt} material={mats.scroll} castShadow />
      <mesh geometry={shelf} material={mats.shelf} receiveShadow />
      <mesh geometry={shelfRim} material={mats.scroll} />
      {legAt.map(([x, z], k) => (
        <mesh key={k} geometry={leg} material={mats.metal} position={[x, FLOOR, z]} castShadow />
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Sofas                                                                */
/* ------------------------------------------------------------------ */
// An overstuffed leather sofa, facing +z, sitting on the floor at y = 0: a plinth, two rolled
// arms, a back, and loose puffy seat and back cushions.
const leatherMat = (() => {
  let m;
  return () => {
    if (m) return m;
    const map = tanLeatherTexture();
    const bump = leatherBumpTexture();
    m = new THREE.MeshPhysicalMaterial({
      map,
      bumpMap: bump,
      bumpScale: 1.4,
      color: "#c9b3a2",
      roughness: 0.48,
      metalness: 0,
      clearcoat: 0.35,
      clearcoatRoughness: 0.42,
      sheen: 0.3,
      sheenColor: new THREE.Color("#f2dcc8"),
      sheenRoughness: 0.6,
    });
    return m;
  };
})();

function Sofa({ width = 8.4, seats = 3, pillows = [], ...props }) {
  const D = 3.5;
  const arm = 0.95;
  const inner = width - arm * 2;
  const cw = inner / seats;
  const mat = leatherMat();
  const feet = useMemo(() => new THREE.MeshStandardMaterial({ color: "#1a120c", roughness: 0.5 }), []);
  const cloth = useMemo(() => pillows.map((c) => new THREE.MeshStandardMaterial({ map: clothTexture(c), roughness: 0.92 })), [pillows]);
  return (
    <group {...props}>
      {/* the plinth */}
      <mesh geometry={softBox(width - 0.25, 0.95, D - 0.25, 0.16, [0.03, 0.02, 0.05])} material={mat} position={[0, 0.6, 0]} castShadow receiveShadow />
      {/* the back */}
      <mesh geometry={softBox(inner + 0.2, 2.3, 0.85, 0.32, [0.04, 0.05, 0.1])} material={mat} position={[0, 1.95, -D / 2 + 0.43]} castShadow receiveShadow />
      {/* the rolled arms */}
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={softBox(arm, 1.85, D, 0.42, [0.08, 0.14, 0.04])} material={mat} position={[s * (width / 2 - arm / 2), 1.05, 0]} castShadow receiveShadow />
      ))}
      {/* seat and back cushions */}
      {Array.from({ length: seats }, (_, k) => {
        const x = -inner / 2 + cw * (k + 0.5);
        return (
          <group key={k}>
            <mesh geometry={softBox(cw - 0.04, 0.62, D - 1.0, 0.24, [0.04, 0.16, 0.06])} material={mat} position={[x, 1.34, 0.4]} castShadow receiveShadow />
            <mesh
              geometry={softBox(cw - 0.06, 1.75, 0.8, 0.3, [0.05, 0.08, 0.22])}
              material={mat}
              position={[x, 2.45, -D / 2 + 1.15]}
              rotation={[-0.16, 0, 0]}
              castShadow
              receiveShadow
            />
          </group>
        );
      })}
      {/* throw pillows, leaning in the corners */}
      {cloth.map((m, k) => {
        const s = k % 2 ? 1 : -1;
        return (
          <mesh
            key={k}
            geometry={softBox(1.15, 1.15, 0.32, 0.14, [0.02, 0.02, 0.16], 1)}
            material={m}
            position={[s * (inner / 2 - 0.55), 2.15, -0.35]}
            rotation={[-0.3, s * 0.35, s * 0.12]}
            castShadow
          />
        );
      })}
      {/* short dark feet */}
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], k) => (
        <mesh key={k} position={[sx * (width / 2 - 0.3), 0.07, sz * (D / 2 - 0.3)]} material={feet}>
          <cylinderGeometry args={[0.09, 0.07, 0.14, 12]} />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* The TV, its stand and the speakers                                   */
/* ------------------------------------------------------------------ */
function TVSet(props) {
  const screen = useRef();
  const tex = useMemo(() => tvTexture(), []);
  const paint = useRef({ at: -1, focus: -2, blink: -1 });
  const geo = useMemo(() => {
    // the tube's back: a box that narrows toward the wall
    const back = new THREE.BoxGeometry(3.5, 2.7, 1.7, 1, 1, 1);
    const p = back.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getZ(i) < 0) p.setXYZ(i, p.getX(i) * 0.62, p.getY(i) * 0.7 - 0.12, p.getZ(i));
    back.computeVertexNormals();
    // the glass: bulges out a little, like a real tube
    const glass = new THREE.PlaneGeometry(3.66, 2.66, 16, 12);
    const g = glass.attributes.position;
    for (let i = 0; i < g.count; i++) {
      const x = g.getX(i) / 1.83;
      const y = g.getY(i) / 1.33;
      g.setZ(i, 0.07 * (1 - x * x) * (1 - y * y));
    }
    glass.computeVertexNormals();
    return { back, glass };
  }, []);
  const mats = useMemo(
    () => ({
      body: new THREE.MeshPhysicalMaterial({ color: "#0c0c0f", roughness: 0.32, metalness: 0.1, clearcoat: 0.8, clearcoatRoughness: 0.2 }),
      matte: new THREE.MeshStandardMaterial({ color: "#121216", roughness: 0.7 }),
      screen: new THREE.MeshStandardMaterial({ color: "#000", emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 1.25, roughness: 0.12, metalness: 0, envMapIntensity: 0.6 }),
      stand: new THREE.MeshPhysicalMaterial({ color: "#b9b9be", roughness: 0.42, metalness: 0.05, clearcoat: 0.4 }),
      dark: new THREE.MeshStandardMaterial({ color: "#0a0a0c", roughness: 0.9 }),
      led: new THREE.MeshBasicMaterial({ color: "#ff3a2a", toneMapped: false }),
      grille: new THREE.MeshStandardMaterial({ color: "#1b1b20", roughness: 0.95 }),
      cone: new THREE.MeshStandardMaterial({ color: "#222228", roughness: 0.55, metalness: 0.2 }),
    }),
    [tex]
  );
  useFrame((state) => {
    // repaint when the product on stage changes, and for the blinking PRESS START
    const t = state.clock.elapsedTime;
    const blink = Math.floor(t * 1.6) % 2;
    const focus = deskState.focus;
    const pr = paint.current;
    if (focus === pr.focus && blink === pr.blink) return;
    pr.focus = focus;
    pr.blink = blink;
    const ctx = tex.image.getContext("2d");
    const p = focus >= 0 ? products[focus] : null;
    paintTV(ctx, { product: p ? `${p.name} ${p.name2}` : null, time: t });
    tex.needsUpdate = true;
  });
  return (
    <group {...props}>
      {/* the stand: a pale cabinet with an open shelf */}
      <RoundedBox args={[5.3, 1.12, 1.95]} radius={0.04} smoothness={3} position={[0, 0.56, 0]} material={mats.stand} castShadow receiveShadow />
      <mesh position={[0, 0.5, 0.86]} material={mats.dark}>
        <boxGeometry args={[4.6, 0.62, 0.3]} />
      </mesh>
      {/* the TV */}
      <group position={[0, 1.12 + 1.62, 0.1]}>
        <RoundedBox args={[4.35, 3.24, 0.42]} radius={0.12} smoothness={4} position={[0, 0, 0.5]} material={mats.body} castShadow />
        <mesh geometry={geo.back} material={mats.body} position={[0, 0.02, -0.55]} castShadow />
        <mesh ref={screen} geometry={geo.glass} material={mats.screen} position={[0, 0.1, 0.715]} />
        {/* the speaker grille along the bottom, the power light */}
        <mesh position={[0, -1.43, 0.72]} material={mats.grille}>
          <boxGeometry args={[3.2, 0.2, 0.01]} />
        </mesh>
        <mesh position={[1.85, -1.43, 0.725]} material={mats.led}>
          <circleGeometry args={[0.025, 12]} />
        </mesh>
      </group>
      {/* the speakers */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 3.45, 0, 0.1]}>
          <RoundedBox args={[1.0, 3.3, 1.05]} radius={0.03} smoothness={2} position={[0, 1.65, 0]} material={mats.body} castShadow receiveShadow />
          {[0.75, 1.75].map((y) => (
            <group key={y} position={[0, y, 0.53]} rotation={[Math.PI / 2, 0, 0]}>
              <mesh material={mats.grille}>
                <cylinderGeometry args={[0.36, 0.36, 0.02, 32]} />
              </mesh>
              <mesh position={[0, 0.03, 0]} material={mats.cone}>
                <cylinderGeometry args={[0.13, 0.3, 0.06, 32, 1, true]} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 2.6, 0.535]} rotation={[Math.PI / 2, 0, 0]} material={mats.cone}>
            <cylinderGeometry args={[0.12, 0.12, 0.02, 24]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* The console and its controllers                                      */
/* ------------------------------------------------------------------ */
const plastic = (() => {
  let m;
  return () =>
    (m =
      m ||
      new THREE.MeshPhysicalMaterial({ color: "#7f8086", roughness: 0.46, metalness: 0, clearcoat: 0.15, clearcoatRoughness: 0.6 }));
})();

function Console(props) {
  const mats = useMemo(
    () => ({
      dark: new THREE.MeshStandardMaterial({ color: "#2a2b30", roughness: 0.6 }),
      lid: new THREE.MeshPhysicalMaterial({ color: "#9ea0a5", roughness: 0.4, clearcoat: 0.2 }),
      led: new THREE.MeshBasicMaterial({ color: "#58ff5a", toneMapped: false }),
      button: new THREE.MeshPhysicalMaterial({ color: "#8f9196", roughness: 0.35 }),
    }),
    []
  );
  return (
    <group {...props}>
      <RoundedBox args={[1.12, 0.17, 0.8]} radius={0.04} smoothness={3} position={[0, 0.085, 0]} material={plastic()} castShadow receiveShadow />
      {/* the disc lid, raised a hair, and its hinge line */}
      <mesh position={[-0.12, 0.173, -0.02]} material={mats.lid} castShadow>
        <cylinderGeometry args={[0.29, 0.3, 0.012, 48]} />
      </mesh>
      <mesh position={[-0.12, 0.181, -0.02]} material={mats.dark}>
        <cylinderGeometry args={[0.05, 0.05, 0.004, 24]} />
      </mesh>
      {/* buttons: open, reset, power */}
      {[0.3, 0.42].map((x, k) => (
        <mesh key={k} position={[x, 0.172, k ? 0.2 : -0.2]} material={mats.button}>
          <cylinderGeometry args={[0.045, 0.045, 0.014, 24]} />
        </mesh>
      ))}
      <mesh position={[0.42, 0.176, 0.06]} material={mats.button}>
        <cylinderGeometry args={[0.032, 0.032, 0.014, 24]} />
      </mesh>
      <mesh position={[0.33, 0.13, 0.402]} material={mats.led}>
        <circleGeometry args={[0.014, 12]} />
      </mesh>
      {/* the two controller ports, a vent on the side */}
      {[-0.28, -0.06].map((x) => (
        <mesh key={x} position={[x, 0.075, 0.401]} material={mats.dark}>
          <boxGeometry args={[0.15, 0.05, 0.004]} />
        </mesh>
      ))}
      {Array.from({ length: 6 }, (_, k) => (
        <mesh key={k} position={[0.561, 0.08, -0.25 + k * 0.1]} material={mats.dark}>
          <boxGeometry args={[0.004, 0.06, 0.05]} />
        </mesh>
      ))}
    </group>
  );
}

// A generic pad: a body with two grips swept back, a d-pad, four face buttons and two sticks.
function Controller({ cable, ...props }) {
  const mats = useMemo(
    () => ({
      dark: new THREE.MeshStandardMaterial({ color: "#303136", roughness: 0.5 }),
      cable: new THREE.MeshStandardMaterial({ color: "#26272b", roughness: 0.55 }),
    }),
    []
  );
  const cableGeo = useMemo(() => {
    if (!cable) return null;
    const curve = new THREE.CatmullRomCurve3(cable.map((p) => new THREE.Vector3(...p)));
    return new THREE.TubeGeometry(curve, 64, 0.011, 6, false);
  }, [cable]);
  return (
    <>
      <group {...props}>
        <RoundedBox args={[0.46, 0.07, 0.2]} radius={0.03} smoothness={3} position={[0, 0.05, 0]} material={plastic()} castShadow />
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.17, 0.045, 0.12]} rotation={[0.25, 0, s * 0.18]} material={plastic()} castShadow>
            <capsuleGeometry args={[0.06, 0.14, 6, 12]} />
          </mesh>
        ))}
        {/* d-pad */}
        <mesh position={[-0.14, 0.089, -0.01]} material={mats.dark}>
          <boxGeometry args={[0.07, 0.01, 0.022]} />
        </mesh>
        <mesh position={[-0.14, 0.089, -0.01]} material={mats.dark}>
          <boxGeometry args={[0.022, 0.01, 0.07]} />
        </mesh>
        {/* face buttons */}
        {[[0.14, -0.04], [0.14, 0.02], [0.11, -0.01], [0.17, -0.01]].map(([x, z], k) => (
          <mesh key={k} position={[x, 0.089, z]} material={mats.dark}>
            <cylinderGeometry args={[0.014, 0.014, 0.012, 12]} />
          </mesh>
        ))}
        {/* sticks */}
        {[-0.06, 0.06].map((x) => (
          <mesh key={x} position={[x, 0.095, 0.05]} material={mats.dark}>
            <cylinderGeometry args={[0.024, 0.02, 0.025, 16]} />
          </mesh>
        ))}
      </group>
      {cableGeo && <mesh geometry={cableGeo} material={mats.cable} castShadow />}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* The ashtray, and the joint still burning in it                       */
/* ------------------------------------------------------------------ */
function Ashtray(props) {
  const smoke = useRef();
  const ember = useRef();
  const glow = useRef();
  const { camera } = useThree();
  const geo = useMemo(() => {
    const prof = [
      [0, 0.004], [0.24, 0.004], [0.28, 0.018], [0.3, 0.06], [0.3, 0.11], [0.285, 0.13], [0.255, 0.13], [0.235, 0.11],
      [0.215, 0.05], [0.18, 0.038], [0, 0.036],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    return new THREE.LatheGeometry(prof, 48);
  }, []);
  const butts = useMemo(() => {
    let s = 7;
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    return Array.from({ length: 11 }, () => {
      const a = rnd() * Math.PI * 2;
      const r = rnd() * 0.15;
      return { pos: [Math.cos(a) * r, 0.05 + rnd() * 0.03, Math.sin(a) * r], rot: [Math.PI / 2 + (rnd() - 0.5) * 0.6, 0, rnd() * Math.PI * 2], len: 0.07 + rnd() * 0.06 };
    });
  }, []);
  const mats = useMemo(
    () => ({
      ceramic: new THREE.MeshPhysicalMaterial({ color: "#b9b6c4", roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 }),
      ash: new THREE.MeshStandardMaterial({ color: "#6d6a68", roughness: 1 }),
      paper: new THREE.MeshStandardMaterial({ color: "#efe6d2", roughness: 0.85 }),
      crutch: new THREE.MeshStandardMaterial({ color: "#c9a36b", roughness: 0.9 }),
      burnt: new THREE.MeshStandardMaterial({ color: "#2a2522", roughness: 1 }),
      ember: new THREE.MeshBasicMaterial({ color: "#ff6a2a", toneMapped: false }),
      smoke: new THREE.ShaderMaterial({
        vertexShader: steamVert,
        fragmentShader: steamFrag,
        uniforms: { uTime: { value: 0 } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    }),
    []
  );
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    mats.smoke.uniforms.uTime.value = t;
    // the smoke turns to face the camera (round its own column)
    smoke.current.getWorldPosition(_a);
    smoke.current.rotation.y = Math.atan2(camera.position.x - _a.x, camera.position.z - _a.z);
    const f = 0.75 + Math.sin(t * 7.3) * 0.12 + Math.sin(t * 13.1) * 0.08;
    ember.current.scale.setScalar(f);
    if (glow.current) glow.current.intensity = 0.5 * f;
  });
  return (
    <group {...props}>
      <mesh geometry={geo} material={mats.ceramic} castShadow receiveShadow />
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.ash}>
        <circleGeometry args={[0.2, 24]} />
      </mesh>
      {butts.map((b, k) => (
        <group key={k} position={b.pos} rotation={b.rot}>
          <mesh material={k % 3 ? mats.paper : mats.crutch}>
            <cylinderGeometry args={[0.014, 0.014, b.len, 10]} />
          </mesh>
          <mesh position={[0, b.len / 2, 0]} material={mats.burnt}>
            <cylinderGeometry args={[0.0145, 0.014, 0.012, 10]} />
          </mesh>
        </group>
      ))}
      {/* the joint, resting on the rim, still lit */}
      <group position={[0.22, 0.125, 0.05]} rotation={[0, -0.4, 0]}>
        <group rotation={[0, 0, Math.PI / 2 + 0.12]}>
          <mesh position={[0, 0.17, 0]} material={mats.paper} castShadow>
            <cylinderGeometry args={[0.028, 0.019, 0.34, 14]} />
          </mesh>
          <mesh position={[0, 0.005, 0]} material={mats.crutch}>
            <cylinderGeometry args={[0.0195, 0.0195, 0.03, 12]} />
          </mesh>
        </group>
        <mesh ref={ember} position={[-0.35, 0.04, 0]} material={mats.ember}>
          <sphereGeometry args={[0.03, 12, 10]} />
        </mesh>
        {!LOW && <pointLight ref={glow} position={[-0.35, 0.08, 0]} color="#ff6a2a" intensity={0.5} distance={1.4} decay={2} />}
        {/* the smoke, rising off the tip */}
        <group position={[-0.35, 0.06, 0]}>
          <mesh ref={smoke} position={[0, 1.25, 0]} material={mats.smoke}>
            <planeGeometry args={[0.7, 2.5]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Little things: game cases with stickers on, a lighter, a power strip */
/* ------------------------------------------------------------------ */
const CASE_INK = ["#ff4d4d", "#4b3f85", "#ffd23f", "#f6f0dc"];
function GameCase({ n = 1, ...props }) {
  const art = useTexture(`/stickers/sticker-${n}.webp`);
  art.colorSpace = THREE.SRGBColorSpace;
  const mats = useMemo(
    () => ({
      shell: new THREE.MeshPhysicalMaterial({ color: "#16161b", roughness: 0.12, clearcoat: 1 }),
      back: new THREE.MeshStandardMaterial({ color: CASE_INK[(n - 1) % CASE_INK.length], roughness: 0.6 }),
      art: new THREE.MeshStandardMaterial({ map: art, transparent: true, roughness: 0.5 }),
    }),
    [art, n]
  );
  return (
    <group {...props}>
      <mesh position={[0, 0.014, 0]} material={mats.shell} castShadow receiveShadow>
        <boxGeometry args={[0.5, 0.028, 0.5]} />
      </mesh>
      <mesh position={[0, 0.029, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.back}>
        <planeGeometry args={[0.46, 0.46]} />
      </mesh>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.art}>
        <planeGeometry args={[0.44, 0.44]} />
      </mesh>
    </group>
  );
}

function Lighter(props) {
  const mats = useMemo(
    () => ({
      body: new THREE.MeshPhysicalMaterial({ color: "#ff4d4d", roughness: 0.25, clearcoat: 1 }),
      steel: new THREE.MeshStandardMaterial({ color: "#c7c9cf", metalness: 0.95, roughness: 0.25 }),
    }),
    []
  );
  return (
    <group {...props} rotation={[0, props.rotation?.[1] ?? 0, Math.PI / 2]}>
      <RoundedBox args={[0.2, 0.075, 0.035]} radius={0.016} smoothness={3} position={[0.03, 0, 0]} material={mats.body} castShadow />
      <mesh position={[-0.09, 0, 0]} material={mats.steel}>
        <boxGeometry args={[0.045, 0.07, 0.034]} />
      </mesh>
    </group>
  );
}

function PowerStrip(props) {
  return (
    <group {...props}>
      <RoundedBox args={[0.9, 0.08, 0.2]} radius={0.02} smoothness={2} position={[0, 0.04, 0]} castShadow>
        <meshStandardMaterial color="#55555c" roughness={0.5} />
      </RoundedBox>
      {[-0.3, -0.1, 0.1, 0.3].map((x) => (
        <mesh key={x} position={[x, 0.081, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.1, 0.1]} />
          <meshStandardMaterial color="#b4b4ba" roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[0.41, 0.081, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.05, 0.12]} />
        <meshBasicMaterial color="#3d6bff" toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* A monstera in a pot                                                  */
/* ------------------------------------------------------------------ */
function Monstera({ seed = 1, leaves: count = 15, scale = 1, ...props }) {
  const leaves = useRef();
  const group = useRef();
  const { geo, mat, layout } = useMemo(() => {
    let s = seed * 9301 + 49297;
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    // a leaf, its stem at the origin, cupped along its midrib and drooping toward the tip
    const geo = new THREE.PlaneGeometry(1.5, 1.5, 8, 10);
    geo.translate(0, 0.75 - 0.18 * 1.5, 0);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      p.setZ(i, 0.22 * x * x - 0.18 * Math.max(0, y) * Math.max(0, y));
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ map: monsteraTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.38, metalness: 0 });
    const layout = [];
    for (let k = 0; k < count; k++) {
      const yaw = k * 2.399 + rnd() * 0.4;
      const out = 0.5 + rnd() * 1.1;
      const top = [Math.sin(yaw) * out, 2.2 + rnd() * 2.3, Math.cos(yaw) * out];
      layout.push({
        top,
        yaw,
        pitch: -0.55 - rnd() * 0.75,
        roll: (rnd() - 0.5) * 0.5,
        size: 0.85 + rnd() * 0.5,
        shade: 0.75 + rnd() * 0.35,
      });
    }
    return { geo, mat, layout };
  }, [seed, count]);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const col = new THREE.Color();
    layout.forEach((l, i) => {
      // facing out and up off the end of its stem
      e.set(l.pitch, l.yaw, l.roll, "YXZ");
      q.setFromEuler(e);
      m.compose(new THREE.Vector3(...l.top), q, new THREE.Vector3(l.size, l.size, l.size));
      leaves.current.setMatrixAt(i, m);
      leaves.current.setColorAt(i, col.setScalar(l.shade));
    });
    leaves.current.instanceMatrix.needsUpdate = true;
    leaves.current.instanceColor.needsUpdate = true;
  }, [layout]);
  useFrame((state) => {
    group.current.rotation.z = Math.sin(state.clock.elapsedTime * 0.4 + seed) * 0.008;
  });
  const pot = useMemo(() => new THREE.MeshPhysicalMaterial({ color: "#1c1b21", roughness: 0.35, clearcoat: 0.6 }), []);
  const stem = useMemo(() => new THREE.MeshStandardMaterial({ color: "#3f5f2a", roughness: 0.7 }), []);
  return (
    <group {...props} scale={scale}>
      <mesh position={[0, 0.75, 0]} material={pot} castShadow receiveShadow>
        <cylinderGeometry args={[0.6, 0.48, 1.5, 40]} />
      </mesh>
      <mesh position={[0, 1.48, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.57, 32]} />
        <meshStandardMaterial color="#1b140f" roughness={1} />
      </mesh>
      <group ref={group}>
        {layout.map((l, k) => (
          <Rod key={k} from={[l.top[0] * 0.15, 1.45, l.top[2] * 0.15]} to={l.top} r={0.025} r2={0.018} seg={6} material={stem} />
        ))}
        <instancedMesh ref={leaves} args={[geo, mat, layout.length]} castShadow receiveShadow frustumCulled={false} />
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Walls, floor, rug, posters, the sign                                 */
/* ------------------------------------------------------------------ */
function Poster({ slug, ...props }) {
  const art = useTexture(`/posters/${slug}.jpg`);
  art.colorSpace = THREE.SRGBColorSpace;
  return (
    <group {...props}>
      <mesh position={[0, 0, -0.03]} castShadow>
        <boxGeometry args={[1.82, 3.1, 0.06]} />
        <meshStandardMaterial color="#0b0b0d" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.002]}>
        <planeGeometry args={[1.6, 2.85]} />
        <meshStandardMaterial map={art} roughness={0.35} color="#bdbdbd" />
      </mesh>
    </group>
  );
}

function Shell() {
  const tex = useMemo(() => ({ floor: floorboardTexture(), rug: loungeRugTexture(), glow: glowTexture() }), []);
  const mats = useMemo(
    () => ({
      wall: new THREE.MeshStandardMaterial({ color: "#16131d", roughness: 0.95 }),
      ceiling: new THREE.MeshStandardMaterial({ color: "#0d0c11", roughness: 1 }),
      floor: new THREE.MeshPhysicalMaterial({ map: tex.floor, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3, color: "#8a7c74" }),
      rug: new THREE.MeshStandardMaterial({ map: tex.rug, roughness: 1 }),
      trim: new THREE.MeshStandardMaterial({ color: "#0b0a0e", roughness: 0.6 }),
    }),
    [tex]
  );
  const W = WALLS;
  const H = W.ceil - FLOOR;
  const cy = (W.ceil + FLOOR) / 2;
  const span = W.front - W.back;
  const mid = (W.front + W.back) / 2;
  return (
    <>
      <mesh position={[0, FLOOR, mid]} rotation={[-Math.PI / 2, 0, 0]} material={mats.floor} receiveShadow>
        <planeGeometry args={[W.side * 2, span]} />
      </mesh>
      <mesh position={[0, FLOOR + 0.006, 0.4]} rotation={[-Math.PI / 2, 0, 0]} material={mats.rug} receiveShadow>
        <planeGeometry args={[12.5, 8.6]} />
      </mesh>
      <mesh position={[0, cy, W.back]} material={mats.wall} receiveShadow>
        <planeGeometry args={[W.side * 2, H]} />
      </mesh>
      <mesh position={[0, cy, W.front]} rotation={[0, Math.PI, 0]} material={mats.wall}>
        <planeGeometry args={[W.side * 2, H]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * W.side, cy, mid]} rotation={[0, -s * Math.PI / 2, 0]} material={mats.wall} receiveShadow>
          <planeGeometry args={[span, H]} />
        </mesh>
      ))}
      <mesh position={[0, W.ceil, mid]} rotation={[Math.PI / 2, 0, 0]} material={mats.ceiling}>
        <planeGeometry args={[W.side * 2, span]} />
      </mesh>
      {/* skirting */}
      <mesh position={[0, FLOOR + 0.18, W.back + 0.03]} material={mats.trim}>
        <boxGeometry args={[W.side * 2, 0.36, 0.06]} />
      </mesh>
      {/* the logo over the TV, glowing coral off the wall */}
      <mesh position={[TV_AT[0], 4.3, W.back + 0.02]}>
        <planeGeometry args={[7.5, 4.2]} />
        <meshBasicMaterial map={tex.glow} transparent depthWrite={false} toneMapped={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <group position={[TV_AT[0], 4.25, W.back + 0.45]} scale={0.42}>
        <Suspense fallback={null}>
          <Logo3D />
        </Suspense>
      </group>
      {/* posters of the three packs */}
      <Suspense fallback={null}>
        <Poster slug="herbal-communication" position={[-7.3, 2.4, W.back + 0.07]} />
        <Poster slug="puff-n-tough" position={[4.6, 2.4, W.back + 0.07]} />
        <Poster slug="bombay-blaze" position={[-W.side + 0.07, 2.4, -1.5]} rotation={[0, Math.PI / 2, 0]} />
      </Suspense>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Haze: the smoke the room comes out of, and what hangs in the air     */
/* ------------------------------------------------------------------ */
const PUFFS = (() => {
  let s = 3;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  return Array.from({ length: LOW ? 7 : 11 }, (_, k) => {
    const a = rnd() * Math.PI * 2;
    const r = 1.5 + rnd() * 5;
    // most hang where the camera comes down; a few stay up near the ceiling for good
    const stay = k < 3;
    return { pos: [Math.sin(a) * r, stay ? 3.6 + rnd() * 1.6 : 1.2 + rnd() * 4.2, Math.cos(a) * r], size: 5 + rnd() * 5, seed: rnd() * 20, stay };
  });
})();

function Haze() {
  const { camera } = useThree();
  const refs = useRef([]);
  const mats = useMemo(
    () =>
      PUFFS.map(
        (p) =>
          new THREE.ShaderMaterial({
            vertexShader: steamVert,
            fragmentShader: hazeFrag,
            uniforms: { uTime: { value: 0 }, uAmount: { value: 0 }, uSeed: { value: p.seed } },
            transparent: true,
            depthWrite: false,
          })
      ),
    []
  );
  useFrame((state) => {
    const d = scroll.dive;
    // thick as the camera comes out of the smoke, thinning to a haze by the overview
    const out = 1 - ease(seg(d, DESK.enter + 0.002, DESK.enter + 0.07));
    refs.current.forEach((m, k) => {
      if (!m) return;
      const p = PUFFS[k];
      const amt = p.stay ? 0.14 + out * 0.4 : out * 0.6;
      mats[k].uniforms.uAmount.value = amt;
      mats[k].uniforms.uTime.value = state.clock.elapsedTime;
      m.visible = amt > 0.01 && d > DESK.enter - 0.01;
      m.quaternion.copy(camera.quaternion);
    });
  });
  return PUFFS.map((p, k) => (
    <mesh key={k} ref={(m) => (refs.current[k] = m)} position={p.pos} material={mats[k]} renderOrder={10}>
      <planeGeometry args={[p.size, p.size * 0.7]} />
    </mesh>
  ));
}

/* ------------------------------------------------------------------ */
/* Lights                                                               */
/* ------------------------------------------------------------------ */
// A warm key over the table, the cool spill off the TV, a violet rim from behind, a coral kick
// from the side, the blue glow off the power strip, and a hero light that follows whichever
// product the camera is on. They exist the whole time (so shaders never recompile mid-scroll)
// but only shine in the room.
function LoungeLights() {
  const key = useRef();
  const keyTarget = useRef();
  const tv = useRef();
  const tvTarget = useRef();
  const rim = useRef();
  const rimTarget = useRef();
  const kick = useRef();
  const hero = useRef();
  const heroTarget = useRef();
  const blue = useRef();
  const fill = useRef();
  const heroAmt = useRef(0);
  const { gl, scene } = useThree();
  useLayoutEffect(() => {
    key.current.target = keyTarget.current;
    tv.current.target = tvTarget.current;
    rim.current.target = rimTarget.current;
    kick.current.target = keyTarget.current;
    hero.current.target = heroTarget.current;
  }, []);
  useFrame((state, dt) => {
    const d = scroll.dive;
    const room = ease(seg(d, DESK.enter - 0.01, DESK.enter + 0.01));
    // which product is on stage, and how much
    let best = -1;
    let amt = 0;
    LAYOUT.forEach((_, i) => {
      const f = focusAmount(i, d);
      if (f > amt) {
        amt = f;
        best = i;
      }
    });
    heroAmt.current = damp(heroAmt.current, amt, 6, dt);
    if (best >= 0) {
      const p = LAYOUT[best].pos;
      const y = LIFT[LAYOUT[best].type];
      const { u, right } = SHOT[best];
      heroTarget.current.position.set(ROOM[0] + p[0], ROOM[1] + y, ROOM[2] + p[2]);
      hero.current.position.set(ROOM[0] + p[0] + u[0] * 1.6 + right[0] * 1.0, ROOM[1] + y + 3.2, ROOM[2] + p[2] + u[1] * 1.6 + right[1] * 1.0);
    }
    // the room dims a touch while a product has the spotlight
    const stage = 1 - heroAmt.current * 0.3;
    const flicker = 1 + Math.sin(state.clock.elapsedTime * 9.0) * 0.03 + Math.sin(state.clock.elapsedTime * 23.0) * 0.02;
    key.current.intensity = room * 300 * stage;
    tv.current.intensity = room * 55 * flicker;
    rim.current.intensity = room * 180;
    kick.current.intensity = room * 60 * stage;
    hero.current.intensity = room * heroAmt.current * 46;
    blue.current.intensity = room * 9;
    fill.current.intensity = room * 0.55;
    gl.shadowMap.autoUpdate = room > 0;
    if (scene.fog) {
      scene.fog.near = lerp(12, 14, room);
      scene.fog.far = lerp(62, 46, room);
    }
  });
  const at = (p) => [ROOM[0] + p[0], ROOM[1] + p[1], ROOM[2] + p[2]];
  return (
    <>
      <spotLight
        ref={key}
        position={at([0.4, WALLS.ceil - 0.1, 0.8])}
        angle={0.78}
        penumbra={0.9}
        decay={2}
        distance={0}
        intensity={0}
        color="#ffe3c4"
        castShadow
        shadow-mapSize={LOW ? [1024, 1024] : [2048, 2048]}
        shadow-bias={-0.0002}
        shadow-normalBias={0.02}
        shadow-camera-near={1}
        shadow-camera-far={20}
      />
      <object3D ref={keyTarget} position={at([0, 0, 0])} />
      <spotLight ref={tv} position={at([TV_AT[0], 1.0, TV_AT[2] + 1.2])} angle={1.05} penumbra={1} decay={2} distance={0} intensity={0} color="#a9b8ff" />
      <object3D ref={tvTarget} position={at([0.4, -0.6, 2.5])} />
      <spotLight ref={rim} position={at([-8.5, 5.4, -6.4])} angle={0.42} penumbra={0.8} decay={2} distance={0} intensity={0} color="#7d5cff" />
      <object3D ref={rimTarget} position={at([0.5, 0, 0.5])} />
      <spotLight ref={kick} position={at([9.0, 1.8, 5.5])} angle={0.4} penumbra={0.9} decay={2} distance={0} intensity={0} color="#ff6a55" />
      <spotLight ref={hero} angle={0.28} penumbra={0.7} decay={2} distance={0} intensity={0} color="#fff4e6" />
      <object3D ref={heroTarget} />
      <pointLight ref={blue} position={at([-1.4, FLOOR + 0.7, 2.0])} color="#3d6bff" intensity={0} distance={5.5} decay={2} />
      <hemisphereLight ref={fill} args={["#8f88b8", "#2a2228", 0]} />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* The lounge                                                           */
/* ------------------------------------------------------------------ */
// Phones build the room a piece at a time (the shell and table, then the sofas, the TV and
// plants, the things on the table, then each product), one piece whenever the thumb is resting,
// so the page never locks up for seconds while the hero is on screen. Nearing the dive, the rest
// is built straight away. Bigger screens build it all at once, as before.
const STAGES = 4 + LAYOUT.length;
function useStages() {
  const [n, setN] = useState(PHONE ? 1 : STAGES);
  const lastScroll = useRef(0);
  useEffect(() => {
    if (!PHONE) return;
    const on = () => (lastScroll.current = performance.now());
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("touchmove", on, { passive: true });
    return () => {
      window.removeEventListener("scroll", on);
      window.removeEventListener("touchmove", on);
    };
  }, []);
  useEffect(() => {
    if (n >= STAGES) return;
    let id = 0;
    const idle = typeof requestIdleCallback === "function";
    const later = (fn, ms) => (id = idle ? requestIdleCallback(fn, { timeout: ms }) : setTimeout(fn, ms / 4));
    const tryNext = () => {
      const close = scroll.story > 0.55 || scroll.dive > 0;
      if (!close && performance.now() - lastScroll.current < 450) return later(tryNext, 300);
      startTransition(() => setN((k) => k + 1));
    };
    later(tryNext, 600);
    return () => (idle ? cancelIdleCallback(id) : clearTimeout(id));
  }, [n]);
  return n;
}

export function Lounge() {
  const { gl, scene, camera } = useThree();
  const stage = useStages();

  // live state: is the room on screen, which product is focused
  useFrame(() => {
    const d = scroll.dive;
    deskState.active = deskState.inSection && d > DESK.enter + 0.04;
    deskState.focus = deskState.active ? activeIndex(d) : -1;
    if (!deskState.active && deskState.hover !== -1) {
      deskState.hover = -1;
      setCursor(false);
    }
  });

  // drag-to-spin
  useEffect(() => {
    const move = (e) => {
      const drag = deskState.drag;
      if (!drag) return;
      deskState.spin[drag.i] += (e.clientX - drag.x) * 0.012;
      drag.x = e.clientX;
    };
    const release = () => (deskState.drag = null);
    const press = (e) => {
      pressAt.x = e.clientX;
      pressAt.y = e.clientY;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointerdown", press, true);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointerdown", press, true);
    };
  }, []);

  // Upload the room's textures and compile its shaders well before the reveal, so it doesn't
  // stutter, but a little at a time so the hero above keeps its frame rate: one texture per
  // frame as each finishes painting, then the shaders once they're all up.
  const warm = useRef({ i: 0, done: false, wait: 0 });
  useFrame(() => {
    const w = warm.current;
    if (w.done || stage < STAGES) return;
    if (w.wait-- > 0) return;
    const t = madeTextures[w.i];
    if (t) {
      if (!t.userData.painted) return;
      gl.initTexture(t);
      w.i++;
      return;
    }
    w.done = true;
    // (compile() skips hidden objects, and the smoke veil and haze are hidden until the
    // transition, so everything is shown just for the call)
    const go = () => {
      const hidden = [];
      scene.traverse((o) => {
        if (!o.visible) {
          hidden.push(o);
          o.visible = true;
        }
      });
      try {
        gl.compile(scene, camera);
      } finally {
        hidden.forEach((o) => (o.visible = false));
      }
    };
    // compile() starts every program without waiting on it (the driver links them in the
    // background). compileAsync's readiness poll throws if a material is disposed meanwhile.
    if (typeof requestIdleCallback === "function") requestIdleCallback(go, { timeout: 800 });
    else setTimeout(go, 50);
  });

  const cable = (from, to, sag) => [from, [lerp(from[0], to[0], 0.3), 0.014, lerp(from[2], to[2], 0.3) + sag], [lerp(from[0], to[0], 0.7), 0.014, lerp(from[2], to[2], 0.7) + sag * 0.6], to];
  return (
    <>
      {/* reflections: the TV's glow, a warm light overhead, coral and violet off to the sides */}
      <Environment resolution={LOW ? 128 : 256} environmentIntensity={0.4}>
        <color attach="background" args={["#08070c"]} />
        <Lightformer form="rect" intensity={3} color="#b8c4ff" position={[TV_AT[0], 1, -6]} scale={[4, 3, 1]} />
        <Lightformer form="circle" intensity={5} color="#ffd9a8" position={[0.4, 6, 0.8]} rotation-x={Math.PI / 2} scale={2} />
        <Lightformer form="rect" intensity={1.2} color="#ff6b5a" position={[9, 1, 4]} rotation-y={-Math.PI / 2} scale={[4, 4, 1]} />
        <Lightformer form="rect" intensity={1.4} color="#7d62e8" position={[-9, 2, -5]} rotation-y={Math.PI / 2} scale={[5, 5, 1]} />
        <Lightformer form="rect" intensity={0.6} color="#f3e8dc" position={[0, 2, 10]} rotation-y={Math.PI} scale={[10, 3, 1]} />
      </Environment>
      <LoungeLights />
      <group position={ROOM}>
        <Shell />
        <CoffeeTable />
        {/* the sofas, round three sides */}
        {stage > 1 && (<>
        <Sofa width={8.6} seats={3} pillows={["#ff4d4d", "#4b3f85"]} position={[0.2, FLOOR, 5.75]} rotation={[0, Math.PI, 0]} />
        <Sofa width={6.4} seats={2} pillows={["#ffd23f"]} position={[-7.1, FLOOR, 0.2]} rotation={[0, Math.PI / 2, 0]} />
        <Sofa width={6.4} seats={2} pillows={["#4b3f85"]} position={[7.1, FLOOR, -0.4]} rotation={[0, -Math.PI / 2, 0]} />
        </>)}
        {stage > 2 && (<>
        <TVSet position={TV_AT} />
        <Monstera seed={3} position={[5.9, FLOOR, -5.4]} />
        <Monstera seed={7} leaves={12} scale={0.9} position={[-6.9, FLOOR, 5.7]} />
        <Monstera seed={11} leaves={10} scale={0.75} position={[-7.4, FLOOR, -5.6]} />
        </>)}
        {/* on the table */}
        {stage > 3 && (<>
        <Console position={CONSOLE} rotation={[0, 0.12, 0]} />
        <Controller position={[-0.55, 0, 0.35]} rotation={[0, 0.5, 0]} cable={cable([-0.62, 0.03, 0.2], [CONSOLE[0] - 0.28, 0.07, CONSOLE[2] + 0.42], -0.25)} />
        <Controller
          position={[-6.0, FLOOR + 1.68, 1.6]}
          rotation={[0, 1.9, 0]}
          cable={[[-5.92, FLOOR + 1.7, 1.45], [-5.5, FLOOR + 1.62, 0.6], [-5.2, FLOOR + 0.8, -0.2], [-3.4, FLOOR + 0.02, -0.6], [-1.6, -0.05, -1.5], [CONSOLE[0] - 0.06, 0.07, CONSOLE[2] + 0.42]]}
        />
        <Ashtray position={ASHTRAY} rotation={[0, 0.6, 0]} />
        <Lighter position={[0.75, 0.018, 0.25]} rotation={[0, 0.8, 0]} />
        <Suspense fallback={null}>
          <GameCase n={3} position={[-0.25, 0, -1.25]} rotation={[0, 0.35, 0]} />
          <GameCase n={1} position={[2.35, 0, -1.3]} rotation={[0, -0.4, 0]} />
          <GameCase n={2} position={[1.1, TABLE.shelf + 0.04, 0.5]} rotation={[0, 0.2, 0]} />
          <GameCase n={4} position={[2.2, FLOOR + 0.01, 3.0]} rotation={[0, -0.7, 0]} />
        </Suspense>
        <PowerStrip position={[-1.4, FLOOR + 0.01, 2.4]} rotation={[0, 0.3, 0]} />
        <Haze />
        </>)}
        {LAYOUT.map((_, i) => stage > 4 + i && <ProductItem key={i} i={i} />)}
      </group>
    </>
  );
}
