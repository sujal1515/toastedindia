"use client";

// The Toasted paper pack, built from its print files (HC_Final.pdf, on the die line of the
// Richer Paper king slim booklet; textures by scripts/booklet-assets.py). One printed sheet,
// folded the way the real one is:
//   - the cover: bottom spine, front (the statues and the logo), top spine, then the flap, which
//     wraps round onto the back, and its rounded tab, which tucks into the slot on the back
//   - the back, and folded in over the leaves the pocket ("excited about where I am going",
//     the slot the leaves come out of, "grateful for where I am at")
//   - the inside of the cover is printed too: the bust, "It's okay! If all you did was exist
//     today.", and "Get toasted!" under the tab
//   - embossed where the print file marks it: the logo, the statues, "ToastedIndia" on the flap,
//     the little logo in the pocket, and inside the bust, "Toastedindia" and "Get toasted!"
//   - the leaves are unbleached paper
// Opening it (driven by the Director in Scene.jsx): the tab comes out of the slot, the flap
// unwraps off the back, and the cover swings open on the bottom spine and lies out flat. Open,
// it is designed to be read with that spine across the middle and the cover above it (the bust,
// "It's okay!", then "You will get to where you need to be", then the pocket), so the Director
// turns it round as it opens. Folds: rotation.x 0 is flat, -PI/2 folded.
// Units: the sheet is 1326 px wide in the textures = 112 mm = 3.6 scene units.
import { useMemo } from "react";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";

const PX = 3.6 / 1326; // scene units per texture px
const IMG = { w: 1326, h: 1791 };
// rows of the die line in the textures (px from the top)
const ROW = {
  tab: [0, 90],
  flap: [90, 260],
  topSpine: [260, 366],
  front: [366, 686],
  bottomSpine: [686, 786],
  back: [786, 1092],
  pocket: [1157, 1452],
};
const TAB_X = [425, 901];
export const PACK = {
  W: 3.6,
  D: (ROW.front[1] - ROW.front[0]) * PX, // 27 mm
  T: 0.28, // ~8.7 mm: the spines
  F: (ROW.flap[1] - ROW.flap[0]) * PX, // 14.5 mm
  TB: (ROW.tab[1] - ROW.tab[0]) * PX, // 7.5 mm
};
const { W, D, T, F, TB } = PACK;
const E = 0.0025; // gap between layers of paper
const TS = T + 2 * E; // the top spine: round the end of the leaves, and the flap clear of the back

// a quad: 3D corners for the art's top left, top right and bottom left (the fourth follows),
// and the art's rectangle in texture px (x0, y0, x1, y1)
function quad(tl, tr, bl, [x0, y0, x1, y1]) {
  const v = (a) => new THREE.Vector3(...a);
  const TL = v(tl);
  const TR = v(tr);
  const BL = v(bl);
  const BR = TR.clone().add(BL).sub(TL);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([...TL.toArray(), ...TR.toArray(), ...BL.toArray(), ...BR.toArray()], 3));
  const u = (x) => x / IMG.w;
  const w = (y) => 1 - y / IMG.h;
  g.setAttribute("uv", new THREE.Float32BufferAttribute([u(x0), w(y0), u(x1), w(y0), u(x0), w(y1), u(x1), w(y1)], 2));
  g.setIndex([0, 2, 1, 2, 3, 1]);
  g.computeVertexNormals();
  return g;
}

// the tab: a rounded hump, 40 mm wide. `at(a, b)` places a point across (a) and along it from
// its base (b), both 0..1; `rect` is its art.
function tabGeometry(at, [x0, y0, x1, y1]) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0, 0.5);
  s.quadraticCurveTo(0, 1, 0.2, 1);
  s.lineTo(0.8, 1);
  s.quadraticCurveTo(1, 1, 1, 0.5);
  s.lineTo(1, 0);
  s.closePath();
  const g = new THREE.ShapeGeometry(s, 10);
  const pos = g.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i);
    const b = pos.getY(i);
    const p = at(a, b);
    // the art: across = x0..x1, base at y1, tip at y0
    uv[i * 2] = (x0 + (x1 - x0) * a) / IMG.w;
    uv[i * 2 + 1] = 1 - (y1 - (y1 - y0) * b) / IMG.h;
    pos.setXYZ(i, p[0], p[1], p[2]);
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  // (the shape is wound so that, laid out as `at` lays it, the outside faces -y and the inside,
  // mirrored, faces +y)
  return g;
}

// the leaves' cut edges, seen at the ends of the pack: fine stripes of unbleached paper
function useLeafEdges() {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 256;
    const x = c.getContext("2d");
    for (let y = 0; y < 256; y += 4) {
      const k = 0.85 + Math.random() * 0.15;
      x.fillStyle = `rgb(${Math.round(205 * k)},${Math.round(178 * k)},${Math.round(136 * k)})`;
      x.fillRect(0, y, 64, 3);
      x.fillStyle = "rgba(90,60,30,0.35)";
      x.fillRect(0, y + 3, 64, 1);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
}

export function Booklet({ packRef, coverRef, topRef, flapRef, tabRef, leafRef }) {
  const [out, inn, outB, innB] = useTexture(["/pack/outside.webp", "/pack/inside.webp", "/pack/outside-emboss.webp", "/pack/inside-emboss.webp"]);
  [out, inn].forEach((t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
  });
  const edges = useLeafEdges();

  const mats = useMemo(
    () => ({
      out: new THREE.MeshStandardMaterial({ map: out, bumpMap: outB, bumpScale: 3, roughness: 0.62, metalness: 0 }),
      inn: new THREE.MeshStandardMaterial({ map: inn, bumpMap: innB, bumpScale: 3, roughness: 0.7, metalness: 0 }),
      leaves: new THREE.MeshStandardMaterial({ color: "#cdb288", roughness: 0.95 }),
      edges: new THREE.MeshStandardMaterial({ map: edges, roughness: 0.95 }),
      leaf: new THREE.MeshStandardMaterial({ color: "#d3b98f", roughness: 0.9, side: THREE.DoubleSide }),
    }),
    [out, inn, outB, innB, edges]
  );

  const geo = useMemo(() => {
    const L = -W / 2;
    const R = W / 2;
    const tabL = L + TAB_X[0] * PX;
    const tabR = L + TAB_X[1] * PX;
    const r = (row, x0 = 0, x1 = IMG.w) => [x0, row[0], x1, row[1]];
    // the cover is hinged where the front meets the bottom spine; its parts are built relative
    // to that hinge. The top spine, flap and tab each hang off the end of the one before, and are
    // built laid out flat, the sheet running on in -z, so that opened out they lie in line, with
    // the inside printed face showing, the way the design is meant to be read.
    const H = [0, T / 2, D / 2];
    const c = (p) => [p[0] - H[0], p[1] - H[1], p[2] - H[2]];
    // a flat panel of length `len` in -z from its hinge: outside up (+y), inside under it
    // (mirrored, the sheet turned over)
    const panel = (len, row) => ({
      out: quad([L, 0, -len], [R, 0, -len], [L, 0, 0], r(row)),
      in: quad([R, -E, -len], [L, -E, -len], [R, -E, 0], r(row)),
    });
    return {
      // --- the tray: the back, the bottom spine, and the pocket folded in over the leaves ---
      back: quad([L, -T / 2, D / 2], [R, -T / 2, D / 2], [L, -T / 2, -D / 2], r(ROW.back)),
      spineOut: quad([L, T / 2, D / 2], [R, T / 2, D / 2], [L, -T / 2, D / 2], r(ROW.bottomSpine)),
      spineIn: quad([R, T / 2, D / 2 - E], [L, T / 2, D / 2 - E], [R, -T / 2, D / 2 - E], r(ROW.bottomSpine)),
      pocket: quad([L + 0.01, T / 2 - 0.012, -D / 2], [R - 0.01, T / 2 - 0.012, -D / 2], [L + 0.01, T / 2 - 0.012, D / 2], r(ROW.pocket)),
      // --- the cover ---
      frontOut: quad(c([L, T / 2, -D / 2]), c([R, T / 2, -D / 2]), c([L, T / 2, D / 2]), r(ROW.front)),
      frontIn: quad(c([R, T / 2 - E, -D / 2]), c([L, T / 2 - E, -D / 2]), c([R, T / 2 - E, D / 2]), r(ROW.front)),
      top: panel(TS, ROW.topSpine),
      flap: panel(F, ROW.flap),
      tabOut: tabGeometry((a, b) => [tabL + (tabR - tabL) * a, 0, -b * TB], r(ROW.tab, TAB_X[0], TAB_X[1])),
      tabIn: tabGeometry((a, b) => [tabR - (tabR - tabL) * a, -E, -b * TB], r(ROW.tab, IMG.w - TAB_X[1], IMG.w - TAB_X[0])),
      hinge: H,
      topHinge: c([0, T / 2, -D / 2]),
      flapHinge: [0, 0, -TS],
      tabHinge: [0, 0, -F],
    };
  }, []);

  return (
    <group ref={packRef}>
      {/* the tray */}
      <mesh geometry={geo.back} material={mats.out} />
      <mesh geometry={geo.spineOut} material={mats.out} />
      <mesh geometry={geo.spineIn} material={mats.inn} />
      <mesh geometry={geo.pocket} material={mats.out} />
      {/* the leaves, their cut edges showing at the ends */}
      <mesh position={[0, -0.01, 0]}>
        <boxGeometry args={[W - 0.03, T - 0.05, D - 0.05]} />
        <primitive object={mats.edges} attach="material-0" />
        <primitive object={mats.edges} attach="material-1" />
        <primitive object={mats.leaves} attach="material-2" />
        <primitive object={mats.leaves} attach="material-3" />
        <primitive object={mats.leaves} attach="material-4" />
        <primitive object={mats.leaves} attach="material-5" />
      </mesh>
      {/* the next leaf, up through the slot in the pocket (it rises as the cover opens) */}
      <mesh ref={leafRef} position={[0, T / 2 - 0.012, 0.02]} scale={[1, 0.001, 1]}>
        <boxGeometry args={[W * 0.9, 0.16, 0.006]} />
        <primitive object={mats.leaf} attach="material" />
      </mesh>

      {/* the cover, hinged on the bottom spine */}
      <group ref={coverRef} position={geo.hinge}>
        <mesh geometry={geo.frontOut} material={mats.out} />
        <mesh geometry={geo.frontIn} material={mats.inn} />
        {/* the top spine, folded down over the end of the leaves */}
        <group ref={topRef} position={geo.topHinge} rotation-x={-Math.PI / 2}>
          <mesh geometry={geo.top.out} material={mats.out} />
          <mesh geometry={geo.top.in} material={mats.inn} />
          {/* the flap, wrapped round under the back */}
          <group ref={flapRef} position={geo.flapHinge} rotation-x={-Math.PI / 2}>
            <mesh geometry={geo.flap.out} material={mats.out} />
            <mesh geometry={geo.flap.in} material={mats.inn} />
            {/* the tab, tucked into the slot */}
            <group ref={tabRef} position={geo.tabHinge} rotation-x={-Math.PI / 2}>
              <mesh geometry={geo.tabOut} material={mats.out} />
              <mesh geometry={geo.tabIn} material={mats.inn} />
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
