"use client";

import { Suspense, lazy, startTransition, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { heroLayout } from "@/lib/heroLayout";
import { scroll, seg, ease, lerp } from "@/lib/store";
import { CALLOUTS } from "@/lib/callouts";
import { DESK } from "@/lib/desk";
import { LOW, PHONE } from "@/lib/device";
import { NOISE_SIZE, noisePixels } from "@/lib/glkit";
import { warmPrograms, heroJobs } from "@/lib/warm";
import AdaptiveDpr from "./AdaptiveDpr";

// every picture on a surface seen at an angle (the stickers, posters and packs on the table)
// stays crisp instead of smearing (the renderer holds it to what the graphics chip offers)
THREE.Texture.DEFAULT_ANISOTROPY = 8;
import { roomCamera } from "./roomCamera";
import { Logo3D } from "./Logo3D";
import { HeroParticles } from "./HeroParticles";
import { Booklet, PACK } from "./Booklet";
import {
  bgVert, bgFrag, bgShowFrag, paperVert, paperFrag, smokeVert, logoVert, logoFrag, veilVert,
  SMOKE_ATLAS, smokeBakeVert, smokeBakeFrag, smokeFragPhone,
} from "./shaders";

// the lounge is only seen at the end of the dive: it loads once the visitor is in (AfterIntro, below)
const Lounge = lazy(() => import("./Lounge").then((m) => ({ default: m.Lounge })));

const C = {
  indigo: "#3a2f5f",
  violet: "#4b3f85",
  coral: "#ff4d4d",
  cream: "#f6f0dc",
  night: "#0d0a16",
};

const PAPER_W = 3.2;
const PAPER_H = 1.1;

// The brand name, repeated on the diagonal, pressed into every leaf as a watermark.
let markTexture;
function getMarkTexture() {
  if (markTexture) return markTexture;
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = "#fff";
  ctx.font = "italic 900 58px Arial, Helvetica, sans-serif";
  ctx.textBaseline = "middle";
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) {
      ctx.save();
      ctx.translate(col * 342 + (row % 2) * 171 + 20, row * 128 + 64);
      ctx.rotate(-0.2);
      ctx.fillText("TOASTED", 0, 0);
      ctx.restore();
    }
  }
  markTexture = new THREE.CanvasTexture(c);
  markTexture.wrapS = markTexture.wrapT = THREE.RepeatWrapping;
  markTexture.anisotropy = 8;
  return markTexture;
}

const paperUniforms = () => ({
  uRoll: { value: 0 },
  uTight: { value: 0 },
  uWave: { value: 0 },
  uFold: { value: 0 },
  uEmber: { value: 0 },
  uTime: { value: 0 },
  uOpacity: { value: 1 },
  uFade: { value: 0 },
  uFogCol: { value: new THREE.Color("#1a1236") },
  uMark: { value: getMarkTexture() },
  uL1: { value: new THREE.Vector3(0.45, 0.75, 0.9).normalize() },
  uH: { value: PAPER_H },
});

/* ------------------------------------------------------------------ */
/* Background smoke                                                     */
/* ------------------------------------------------------------------ */
// How big the smoke is worked out, per CSS pixel (see bgFrag in shaders.js).
const SMOKE_SCALE = LOW ? 0.55 : 0.7;

function Background() {
  const { size, gl } = useThree();
  const palette = useMemo(
    () => ({
      // the original hero smoke: deep night violet, poster purple, plum
      hero: [new THREE.Color("#17112f"), new THREE.Color("#3a2f78"), new THREE.Color("#7a3a8c")],
      story: [new THREE.Color("#120e1f"), new THREE.Color(C.indigo), new THREE.Color("#ff5a3c")],
      dive: [new THREE.Color("#07050d"), new THREE.Color("#2a2147"), new THREE.Color(C.coral)],
    }),
    []
  );
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uAspect: { value: 1 },
      uWarp: { value: 0 },
      uHero: { value: 1 },
      uCenter: { value: new THREE.Vector2() },
      uMouse: { value: new THREE.Vector2() },
      uDeep: { value: new THREE.Color() },
      uMid: { value: new THREE.Color() },
      uHot: { value: new THREE.Color() },
      uTrail: { value: Array.from({ length: 10 }, () => new THREE.Vector3(0, 0, -1)) },
      uNoise: { value: null },
      uSmoke: { value: null },
    }),
    []
  );
  // the smoke, drawn small into its own texture (in half floats, so its dark tones never band)
  const smoke = useMemo(() => {
    const fine = gl.extensions.has("EXT_color_buffer_float") || gl.extensions.has("EXT_color_buffer_half_float");
    const target = new THREE.WebGLRenderTarget(2, 2, { type: fine ? THREE.HalfFloatType : THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false });
    const noise = new THREE.DataTexture(noisePixels(), NOISE_SIZE, NOISE_SIZE);
    noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
    noise.anisotropy = 1;
    noise.needsUpdate = true;
    uniforms.uNoise.value = noise;
    uniforms.uSmoke.value = target.texture;
    const mat = new THREE.ShaderMaterial({ vertexShader: bgVert, fragmentShader: bgFrag, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(quad);
    return { target, noise, mat, quad, scene, camera: new THREE.Camera() };
  }, [gl, uniforms]);
  useEffect(() => {
    heroJobs.set("smoke", { object: smoke.scene, camera: smoke.camera, target: smoke.target });
    return () => {
      smoke.target.dispose();
      smoke.noise.dispose();
      smoke.mat.dispose();
      smoke.quad.geometry.dispose();
    };
  }, [smoke]);
  // the pointer's smoke trail: a new puff every time it has moved far enough
  const trail = useMemo(() => ({ pts: [], last: null }), []);
  const tmp = useMemo(() => ({ c: new THREE.Vector2() }), []);

  useFrame((state) => {
    const u = uniforms;
    const w = size.width;
    const h = size.height;
    u.uTime.value = state.clock.elapsedTime;
    u.uAspect.value = w / h;
    u.uMouse.value.lerp(scroll.mouse, 0.05);
    // the hero palette gives way to the story palette as the story begins
    const a = ease(seg(scroll.story, 0, 0.4));
    const b = ease(seg(scroll.dive, 0, 0.12));
    ["uDeep", "uMid", "uHot"].forEach((k, i) => {
      u[k].value.copy(palette.hero[i]).lerp(palette.story[i], a).lerp(palette.dive[i], b);
    });
    u.uWarp.value = b;
    u.uHero.value = 1 - ease(seg(scroll.story, 0, 0.16));
    // the vortex sits behind David's head in the hero, then moves to centre stage
    const L = heroLayout(w, h);
    const hx = ((L.left + L.bw * 0.5) / w - 0.5) * (w / h);
    const hy = 0.5 - (L.top + L.bh * 0.3) / h;
    const k = ease(seg(scroll.heroLeave, 0.2, 0.9));
    tmp.c.set(hx * (1 - k), hy * (1 - k));
    u.uCenter.value.lerp(tmp.c, 0.08);

    const now = state.clock.elapsedTime;
    const mx = scroll.mouse.x * 0.5 * u.uAspect.value;
    const my = scroll.mouse.y * 0.5;
    const lp = trail.last;
    if (!lp || Math.hypot(mx - lp.x, my - lp.y) > 0.035) {
      trail.last = { x: mx, y: my };
      if (lp) trail.pts.push({ x: mx, y: my, t: now });
      if (trail.pts.length > 10) trail.pts.shift();
    }
    u.uTrail.value.forEach((v, i) => {
      const pt = trail.pts[i];
      if (pt) v.set(pt.x, pt.y, now - pt.t);
      else v.set(0, 0, -1);
    });

    // (inside the room the walls hide it: it holds its last picture)
    if (scroll.dive > DESK.enter + 0.03) return;
    const sw = Math.max(2, Math.round(w * SMOKE_SCALE));
    const sh = Math.max(2, Math.round(h * SMOKE_SCALE));
    if (smoke.target.width !== sw || smoke.target.height !== sh) smoke.target.setSize(sw, sh);
    const prev = gl.getRenderTarget();
    gl.setRenderTarget(smoke.target);
    gl.render(smoke.scene, smoke.camera);
    gl.setRenderTarget(prev);
  });

  // Built by hand so the material keeps these exact uniform objects
  // (passing them as a JSX prop copies them, and the updates never arrive).
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: bgVert,
        fragmentShader: bgShowFrag,
        uniforms,
        depthTest: false,
        depthWrite: false,
      }),
    [uniforms]
  );

  return (
    <mesh frustumCulled={false} renderOrder={-10} material={material}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */
/* Paper leaf + smoke                                                   */
/* ------------------------------------------------------------------ */
function Paper({ paperRef, uniforms }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: paperVert,
        fragmentShader: paperFrag,
        uniforms,
        side: THREE.DoubleSide,
        transparent: true,
      }),
    [uniforms]
  );
  return (
    <mesh ref={paperRef} visible={false} material={material}>
      <planeGeometry args={[PAPER_W, PAPER_H, 48, 96]} />
    </mesh>
  );
}

// A few puffs, each fairly dense, read from a sheet worked out once (shaders.js), and no puff grows
// past about half the screen: the column climbs past the camera, and hundreds of screen-sized
// puffs, each working its noise out per pixel, stall the page. (The same on every screen.)
const PUFFS = 150;

function Smoke({ smokeRef, uniforms }) {
  const gl = useThree((s) => s.gl);
  const geo = useMemo(() => {
    const n = PUFFS;
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) {
      pos[i] = (Math.random() - 0.5) * 0.08;
      seed[i] = Math.random();
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    return g;
  }, []);
  const atlas = useMemo(() => {
    const { cols, rows, tile } = SMOKE_ATLAS;
    return new THREE.WebGLRenderTarget(cols * tile, rows * tile, { depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  }, []);
  const material = useMemo(() => {
    uniforms.uAtlas = { value: atlas.texture };
    uniforms.uMaxSize = { value: 400 };
    uniforms.uBoost = { value: 260 / PUFFS };
    return new THREE.ShaderMaterial({
      vertexShader: smokeVert,
      fragmentShader: smokeFragPhone,
      defines: { CAP: "" },
      uniforms,
      transparent: true,
      depthWrite: false,
    });
  }, [uniforms, atlas]);
  // work the puffs' noise out once, into the sheet
  useEffect(() => {
    const mat = new THREE.ShaderMaterial({ vertexShader: smokeBakeVert, fragmentShader: smokeBakeFrag, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    const sc = new THREE.Scene();
    sc.add(quad);
    const prev = gl.getRenderTarget();
    gl.setRenderTarget(atlas);
    gl.render(sc, new THREE.Camera());
    gl.setRenderTarget(prev);
    mat.dispose();
    quad.geometry.dispose();
    return () => atlas.dispose();
  }, [atlas, gl]);
  useFrame(() => {
    if (uniforms.uMaxSize) uniforms.uMaxSize.value = gl.domElement.height * 0.55;
  });
  return <points ref={smokeRef} geometry={geo} material={material} frustumCulled={false} visible={false} />;
}

/* ------------------------------------------------------------------ */
/* Hero: the real logo in 3D                                            */
/* ------------------------------------------------------------------ */
/* A few leaves hanging at the edges of the frame, well clear of the copy and the logo.
   Each one runs the whole ritual on a loop: folded as it left the pack, opens flat,
   rolls itself up, lets go again. */
const LEAF_SPOTS = [
  { pos: [7.0, 3.0, -3.0], rot: [0.3, -0.5, -0.35], scale: 0.62 },
  { pos: [-0.4, 3.9, -4.6], rot: [0.45, 0.25, 0.2], scale: 0.66 },
  { pos: [0.6, -3.5, -3.4], rot: [-0.4, 0.3, -0.18], scale: 0.6 },
  { pos: [8.4, -0.5, -4.4], rot: [0.2, -0.65, 0.55], scale: 0.7 },
];

function HeroLeaves() {
  const group = useRef();
  const leaves = useMemo(
    () =>
      LEAF_SPOTS.map((spot, i) => {
        const uniforms = paperUniforms();
        uniforms.uWave.value = 1;
        // only a light haze, so distant leaves stay cream rather than going grey
        uniforms.uFade.value = Math.min(0.26, Math.max(0, (-spot.pos[2] - 2) * 0.1));
        uniforms.uFogCol.value.set("#4a3c86");
        return {
          ...spot,
          uniforms,
          offset: i / LEAF_SPOTS.length,
          material: new THREE.ShaderMaterial({ vertexShader: paperVert, fragmentShader: paperFrag, uniforms, side: THREE.DoubleSide }),
        };
      }),
    []
  );
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    group.current.children.forEach((m, i) => {
      const d = leaves[i];
      const c = (t * 0.045 + d.offset) % 1; // one full ritual every ~22s
      m.visible = state.viewport.aspect >= 1.25; // tall screens have no spare room for them
      const letGo = ease(seg(c, 0.86, 1));
      d.uniforms.uTime.value = t + i * 3.1;
      d.uniforms.uFold.value = (1 - ease(seg(c, 0.08, 0.26))) * (1 - letGo) + ease(seg(c, 0.93, 1));
      d.uniforms.uRoll.value = ease(seg(c, 0.3, 0.74)) * (1 - letGo) * 0.96;
      m.position.set(
        d.pos[0] + Math.sin(t * 0.21 + i * 1.9) * 0.22,
        d.pos[1] + Math.cos(t * 0.17 + i * 2.3) * 0.2,
        d.pos[2]
      );
      m.rotation.set(
        d.rot[0] + Math.sin(t * 0.23 + i) * 0.2,
        d.rot[1] + Math.sin(t * 0.19 + i * 1.3) * 0.24,
        d.rot[2] + Math.sin(t * 0.13 + i * 0.7) * 0.1
      );
    });
  });
  return (
    <group ref={group}>
      {leaves.map((d, i) => (
        <mesh key={i} material={d.material} scale={d.scale}>
          <planeGeometry args={[PAPER_W, PAPER_H, 32, 110]} />
        </mesh>
      ))}
    </group>
  );
}

/* Embers rising slowly through the scene. */
function Embers() {
  const geo = useMemo(() => {
    const n = 160;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 18;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 10;
      pos[i * 3 + 2] = -6 + Math.random() * 5;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);
  useFrame((state, dt) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let y = p.getY(i) + dt * (0.14 + (i % 7) * 0.04);
      if (y > 5) y = -5;
      p.setY(i, y);
    }
    p.needsUpdate = true;
  });
  return (
    <points geometry={geo} frustumCulled={false}>
      <pointsMaterial color="#ff9a4d" size={0.035} sizeAttenuation transparent opacity={0.8} depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

/* ------------------------------------------------------------------ */
/* Director: maps scroll → every object + the camera                    */
/* ------------------------------------------------------------------ */
/* The camera's shot list for the story. `s` is story scroll (0..1); between two entries the
   camera glides from one to the next. Positions are world units; the leaf floats at z = 1.25. */
const SHOTS = [
  { s: 0.0, pos: [0, 0, 7], look: [0, 0, 0] }, // hero framing
  { s: 0.1, pos: [-3.0, -1.3, 5.4], look: [0, 0, 0] }, // low three-quarter on the pack
  { s: 0.17, pos: [2.6, 1.9, 5.2], look: [0, 0.35, 0] }, // over the shoulder as the cover opens
  { s: 0.24, pos: [0.4, 1.5, 6.1], look: [0, 0.45, 0.2] }, // looking into the open pack
  { s: 0.33, pos: [3.3, 0.5, 3.4], look: [0, 0.15, 0.8] }, // side-on as the leaf lifts past
  { s: 0.41, pos: [-0.7, 0.15, 4.5], look: [-0.2, 0, 1.25] }, // macro: watermark and gum strip
  { s: 0.47, pos: [3.9, -0.25, 1.35], look: [0, 0, 1.25] }, // edge-on: how thin it is
  { s: 0.53, pos: [1.3, 0.5, -1.9], look: [0, 0, 1.25] }, // behind it: light shining through
  { s: 0.565, pos: [-3.8, 0.5, 1.0], look: [0, 0, 1.25] }, // swing round the far end
  { s: 0.6, pos: [-1.6, 0.6, 4.6], look: [0, 0, 1.2] }, // back in front, ready to roll
  { s: 0.7, pos: [3.4, 0.9, 3.2], look: [0.2, 0, 1.2] }, // down the barrel of the roll
  { s: 0.79, pos: [-0.5, 0.3, 4.6], look: [0, 0, 1.2] }, // front-on as it tightens
  { s: 0.84, pos: [-2.6, 0.2, 3.3], look: [-1.0, 0, 1.2] }, // close on the tip
  { s: 0.92, pos: [2.9, 0.9, 3.3], look: [1.4, 0.35, 1.2] }, // close on the ember
  { s: 1.0, pos: [2.7, 1.2, 3.7], look: [1.5, 1.45, 1.3] }, // tilt up into the smoke
];
const WORLD_LIGHT = new THREE.Vector3(0.3, 0.6, 0.9).normalize();
// During the dive the camera rides up the smoke column, relative to the lit tip.
const DIVE_POS = new THREE.Vector3(0.25, 2.3, 0.7);
const DIVE_LOOK = new THREE.Vector3(0, 4.6, -0.4);

function Director() {
  const pack = useRef();
  const cover = useRef();
  const top = useRef();
  const flap = useRef();
  const tab = useRef();
  const slotLeaf = useRef();
  const paper = useRef();
  const smoke = useRef();
  const rig = useRef();
  const hero = useRef();
  const stage = useRef();
  const logo = useRef();
  const tip = useMemo(() => new THREE.Vector3(), []);
  const cam = useMemo(
    () => ({
      pos: new THREE.Vector3(),
      look: new THREE.Vector3(),
      tmp: new THREE.Vector3(),
      tmp2: new THREE.Vector3(),
    }),
    []
  );
  const { camera, viewport, gl } = useThree();

  const paperU = useMemo(paperUniforms, []);
  const smokeU = useMemo(
    () => ({ uTime: { value: 0 }, uAlpha: { value: 0 }, uPixelRatio: { value: 1 } }),
    []
  );

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const s = scroll.story;
    const d = scroll.dive;
    const mx = scroll.mouse.x;
    const my = scroll.mouse.y;

    // fit the hero objects to narrow screens
    const fit = Math.min(1, (viewport.aspect * 6.5) / 4.8);
    rig.current.scale.setScalar(fit);

    /* --- hero: logo, leaves and rings leave as the story starts --- */
    // the logo leaves as the hero scrolls away (and is long gone by the time the story starts)
    const heroOut = Math.max(ease(seg(s, 0, 0.08)), ease(seg(scroll.heroLeave, 0.1, 0.8)));
    // wide screens: the logo sits right of centre, below David's speech bubble, like the poster;
    // tall screens: centred near the top, with the copy under it and David at the bottom
    const narrow = viewport.aspect < 1.25;
    // squarer screens (5:4 to 16:10) push the logo further right, clear of David's bubble
    const compact = !narrow && viewport.aspect < 1.6;
    const stageX = narrow ? 0 : ((compact ? 0.6 : 0.61) * viewport.width) / 2 / fit;
    const stageY = narrow ? 1.35 / fit : ((compact ? 0.38 : 0.1) * viewport.height) / 2 / fit;
    const stageScale = narrow ? 0.43 / fit : compact ? 0.4 : Math.min(0.52, 0.12 * viewport.aspect + 0.32);
    scroll.stage.set((stageX * fit) / 6.53, (stageY * fit) / 6.53);
    // the hero has the logo in the nav and on its sticker, so the 3D logo stays hidden
    hero.current.visible = false;
    hero.current.position.y = heroOut * 7;
    hero.current.scale.setScalar(1 - heroOut * 0.5);
    // entrance: the logo spins up and grows into place as the gate clears
    const intro = ease(scroll.intro);
    stage.current.position.set(stageX, stageY + Math.sin(t * 0.8) * 0.07 - (1 - intro) * 0.6, 0);
    stage.current.scale.setScalar(stageScale * lerp(0.5, 1, intro));
    logo.current.rotation.set(-my * 0.14 + Math.sin(t * 0.45) * 0.05 - 0.05, mx * 0.26 + Math.sin(t * 0.5) * 0.18 - (1 - intro) * 2.4, Math.sin(t * 0.35) * 0.012);

    /* --- pack --- */
    const face = ease(seg(s, 0.0, 0.1)); // grows in and turns to face the camera
    // cracking it open, as the real one opens: the tab comes out of the slot on the back, the
    // flap unwraps, and the cover swings open on the bottom spine. The inside is printed to be
    // read with that spine at the top, so the pack turns round as it opens.
    const untuck = ease(seg(s, 0.1, 0.135));
    const unwrap = ease(seg(s, 0.115, 0.16));
    const spin = ease(seg(s, 0.1, 0.17));
    const open = ease(seg(s, 0.14, 0.23));
    const drop = ease(seg(s, 0.3, 0.4)); // box falls away once the leaf is out
    if (cover.current) {
      const fold = -Math.PI / 2;
      tab.current.rotation.x = fold * (1 - untuck);
      flap.current.rotation.x = fold * (1 - unwrap) * (1 - 0.15 * untuck);
      top.current.rotation.x = fold * (1 - open * 0.92);
      cover.current.rotation.x = open * 2.85 + Math.sin(t * 2.2) * 0.02 * open;
      // the next leaf's edge, up through the slot in the pocket, until it is pulled
      slotLeaf.current.visible = open > 0.01 && s < 0.245;
      slotLeaf.current.scale.y = Math.max(0.001, open);
      slotLeaf.current.position.y = PACK.T / 2 - 0.012 + open * 0.05;
    }
    const p = pack.current;
    p.rotation.x = lerp(0.55 + Math.sin(t * 0.7) * 0.12 + my * 0.15, Math.PI / 2, face);
    p.rotation.y = lerp(Math.sin(t * 0.45) * 0.55 + mx * 0.3, 0, face) + Math.PI * spin;
    p.rotation.z = lerp(-0.28, 0, face) - drop * 0.7;
    p.position.set(0, -drop * 8, -drop * 3);
    p.scale.setScalar(lerp(0.001, 1.15, face));
    p.visible = drop < 0.999;

    /* --- paper leaf --- */
    const out = ease(seg(s, 0.24, 0.36)); // leaf lifts out of the open box
    const roll = seg(s, 0.6, 0.78); // slow, linear: scroll speed = roll speed
    const tight = ease(seg(s, 0.78, 0.84)); // twists into a cone
    const lit = ease(seg(s, 0.86, 0.96));
    const E = DESK.enter;
    const inRoom = d >= E;
    const leaf = paper.current;
    // it slides out of the slot in the pocket: it starts as the strip showing there
    const grow = ease(seg(s, 0.24, 0.29));
    leaf.visible = s > 0.24 && !inRoom;
    rig.current.visible = !inRoom;
    const peel = Math.sin(out * Math.PI); // tilts while it is being pulled
    leaf.position.set(0, lerp(0, 0.1, lit) + peel * 0.35, lerp(0.22, 1.25, out));
    leaf.rotation.set(
      -peel * 0.55 + lerp(0, -0.2, tight) + Math.sin(t * 0.8) * 0.04 * out,
      lerp(0, 0.5, lit) + Math.sin(t * 0.5) * 0.03 * out,
      lerp(0, 0.02, out) + lerp(0, 0.3, lit) + Math.sin(t * 0.6) * 0.02 * out
    );
    const sc = lerp(1, 1.12, out);
    leaf.scale.set(sc, sc * lerp(0.08, 1, grow), sc);
    paperU.uRoll.value = roll;
    paperU.uTight.value = tight;
    paperU.uWave.value = out * (1 - roll);
    paperU.uFold.value = 0.35 * out * (1 - ease(seg(s, 0.56, 0.62)));
    paperU.uEmber.value = lit;
    paperU.uTime.value = t;
    paperU.uOpacity.value = 1;

    /* --- smoke from the lit tip --- */
    const sm = smoke.current;
    sm.visible = lit > 0.01 && !inRoom;
    if (sm.visible) {
      leaf.updateWorldMatrix(true, false);
      tip.set(PAPER_W / 2, 0, 0);
      leaf.localToWorld(tip);
      sm.position.copy(tip);
    }
    smokeU.uTime.value = t;
    // a light wisp off the tip, which thins away as the dive starts (no screen-filling smoke)
    smokeU.uAlpha.value = lit * 0.55 * (1 - ease(seg(d, 0, E * 0.6)));
    smokeU.uPixelRatio.value = gl.domElement.height / 900;

    /* --- camera --- */
    let fov = 50;
    if (d <= 0) {
      // the story: glide from one shot to the next
      let i = 0;
      while (i < SHOTS.length - 2 && s > SHOTS[i + 1].s) i++;
      const a = SHOTS[i];
      const b = SHOTS[i + 1];
      const k = ease(seg(s, a.s, b.s));
      // the pointer nudges the camera round the subject, more so once the story is under way
      const orbit = 0.35 + 0.4 * ease(seg(s, 0.06, 0.16)) * (1 - ease(seg(s, 0.94, 1)));
      cam.pos.set(
        lerp(a.pos[0], b.pos[0], k) + mx * orbit,
        lerp(a.pos[1], b.pos[1], k) + my * orbit * 0.6,
        lerp(a.pos[2], b.pos[2], k)
      );
      // subjects shrink with the rig on narrow screens, so aim at where they actually are
      cam.look.set(lerp(a.look[0], b.look[0], k), lerp(a.look[1], b.look[1], k), lerp(a.look[2], b.look[2], k)).multiplyScalar(fit);
    } else if (!inRoom) {
      // the dive: from the last story shot, a gentle drift up off the ember into the dark
      const a = SHOTS[SHOTS.length - 1];
      const k = ease(seg(d, 0, E)) * 0.4;
      cam.pos.set(...a.pos).lerp(cam.tmp.copy(tip).add(DIVE_POS), k);
      cam.look.set(...a.look).multiplyScalar(fit).lerp(cam.tmp2.copy(tip).add(DIVE_LOOK), k);
      fov = lerp(50, 72, k);
    } else {
      // the lounge: round the table
      fov = roomCamera(d, viewport.aspect, cam);
      // in from the dark higher and further back, then settling onto the first shot
      const back = 1 - ease(seg(d, E, E + 0.09));
      if (back > 0) {
        cam.pos.sub(cam.look).multiplyScalar(1 + 0.45 * back).add(cam.look);
        cam.pos.y += 1.6 * back;
      }
    }
    camera.position.copy(cam.pos);
    camera.lookAt(cam.look);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    // the key light lives in the world, so walking behind the leaf really does backlight it
    paperU.uL1.value.copy(WORLD_LIGHT).transformDirection(camera.matrixWorldInverse);

    /* --- feature callouts: project each anchor on the leaf to the screen --- */
    leaf.updateWorldMatrix(true, false);
    CALLOUTS.forEach((c, n) => {
      const slot = scroll.callouts[n];
      const o = d > 0 ? 0 : ease(seg(s, c.from, c.from + 0.015)) * (1 - ease(seg(s, c.to - 0.015, c.to)));
      if (o <= 0) {
        slot.o = 0;
        return;
      }
      cam.tmp.set(c.anchor[0], c.anchor[1], c.anchor[2]).applyMatrix4(leaf.matrixWorld).project(camera);
      slot.x = cam.tmp.x * 0.5 + 0.5;
      slot.y = -cam.tmp.y * 0.5 + 0.5;
      slot.o = cam.tmp.z < 1 ? o : 0;
    });

  });

  return (
    <>
      <group ref={rig}>
        <Suspense fallback={<group ref={pack} />}>
          <Booklet packRef={pack} coverRef={cover} topRef={top} flapRef={flap} tabRef={tab} leafRef={slotLeaf} />
        </Suspense>
        <Paper paperRef={paper} uniforms={paperU} />
        <group ref={hero}>
          <group ref={stage}>
            <group ref={logo}>
              <Suspense fallback={null}>
                <Logo3D />
              </Suspense>
            </group>
          </group>
        </group>
      </group>
      <Smoke smokeRef={smoke} uniforms={smokeU} />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Into the lounge: the screen dims to the night colour as the camera   */
/* drifts up off the ember, and lifts again on the room. One flat       */
/* colour: nothing to work out per pixel.                               */
/* ------------------------------------------------------------------ */
const fadeFrag = /* glsl */ `
  uniform float uAmount;
  uniform vec3 uCol;
  void main(){ gl_FragColor = vec4(uCol, uAmount); }
`;
function DiveFade() {
  const mesh = useRef();
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: veilVert,
        fragmentShader: fadeFrag,
        uniforms: { uAmount: { value: 0 }, uCol: { value: new THREE.Color("#07050d") } },
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    []
  );
  useFrame(() => {
    const d = scroll.dive;
    const E = DESK.enter;
    const amount = d < E ? ease(seg(d, E * 0.4, E * 0.97)) : 1 - ease(seg(d, E + 0.004, E + 0.07));
    material.uniforms.uAmount.value = amount;
    mesh.current.visible = amount > 0.001;
  });
  return (
    <mesh ref={mesh} frustumCulled={false} renderOrder={1000} material={material}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  );
}

// The story's lights, dimmed once the room's own lighting takes over.
function StoryLights() {
  const amb = useRef();
  const dir = useRef();
  const pt = useRef();
  useFrame(() => {
    const room = ease(seg(scroll.dive, DESK.enter - 0.01, DESK.enter + 0.01));
    amb.current.intensity = lerp(1.5, 0.3, room);
    dir.current.intensity = lerp(2.2, 0.15, room);
    pt.current.intensity = lerp(30, 0, room);
  });
  return (
    <>
      <ambientLight ref={amb} intensity={1.5} />
      <directionalLight ref={dir} position={[3, 5, 6]} intensity={2.2} />
      <pointLight ref={pt} position={[-4, -2, 3]} intensity={30} color={C.coral} />
    </>
  );
}

// Tells the page how loading is going, so the age gate can double as a loader, and holds the
// drawing back until there is something ready to draw:
//   - until the hero's pictures are in and its shaders have compiled (in the background, so the
//     gate stays smooth) nothing is drawn: drawing too early would make the page wait for them
//   - then a few frames are drawn, which hands everything over to the graphics chip, and the
//     gate is told it can open
//   - and drawing stops again, hidden behind the gate, until the gate starts to clear
function ReadySignal({ setLoop }) {
  const { gl, scene, camera } = useThree();
  const frames = useRef(0);
  const sent = useRef(false);
  useEffect(() => {
    const m = THREE.DefaultLoadingManager;
    let busy = 0;
    const prev = { onStart: m.onStart, onLoad: m.onLoad, onProgress: m.onProgress };
    m.onStart = (...a) => {
      busy = 1;
      prev.onStart?.(...a);
    };
    m.onLoad = (...a) => {
      busy = 0;
      prev.onLoad?.(...a);
    };
    m.onProgress = (url, loaded, total) => {
      window.dispatchEvent(new CustomEvent("scene:progress", { detail: total ? loaded / total : 1 }));
      prev.onProgress?.(url, loaded, total);
    };
    let stop = () => {};
    let quiet = 0;
    const id = setInterval(() => {
      // (twice in a row, so what has just loaded has had time to be put in the scene)
      quiet = !busy && heroJobs.has("david") && heroJobs.has("smoke") ? quiet + 1 : 0;
      if (quiet < 2) return;
      clearInterval(id);
      stop = warmPrograms(gl, [{ object: scene, camera }, ...heroJobs.values()], () => setLoop("always"));
    }, 40);
    // the gate is opening: draw, whatever happened
    const open = () => {
      sent.current = true;
      setLoop("always");
    };
    window.addEventListener("gate:open", open);
    return () => {
      clearInterval(id);
      stop();
      window.removeEventListener("gate:open", open);
      Object.assign(m, prev);
    };
  }, [gl, scene, camera, setLoop]);
  useFrame(() => {
    if (sent.current || ++frames.current < 4) return;
    sent.current = true;
    window.__sceneReady = true;
    performance.mark("scene-ready");
    window.dispatchEvent(new Event("scene:ready"));
    setLoop("never");
  });
  return null;
}

// The lounge is only seen at the end of the dive, so it isn't built while the loader is up:
// it loads and mounts once the visitor is in and the hero has settled (or as soon as they scroll
// on), as a transition, so React builds it in slices between frames.
function AfterIntro({ children }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let id = 0;
    const go = () => {
      clearInterval(id);
      startTransition(() => setOn(true));
    };
    // David takes a few seconds to gather: leave him the graphics chip until he has
    const settle = () => {
      const t0 = performance.now();
      id = setInterval(() => (performance.now() - t0 > 2200 || scroll.heroLeave > 0.15) && go(), 100);
    };
    if (window.__siteIn) go();
    else window.addEventListener("site:in", settle, { once: true });
    return () => {
      clearInterval(id);
      window.removeEventListener("site:in", settle);
    };
  }, []);
  return on ? children : null;
}

// Phones have sharp screens (2 to 3 pixels to every point), so the 3D is drawn at up to 2 pixels
// per point: the bust, the pack and its print, and the table's products stay crisp. Only the dive,
// a screen of soft smoke, draws lighter. AdaptiveDpr eases off a little if a phone falls behind,
// but never below about 1.3 (a blocky, smeared picture costs more than a few frames).
// (The canvas takes it as its own setting, so the page re-rendering never puts it back.)
const PHONE_SHARP = [1.5, 2];
const phoneCap = () => {
  const d = scroll.dive;
  const want = d <= 0.004 ? 2 : d < DESK.enter ? 1.25 : 1.75;
  return Math.min(window.devicePixelRatio || 1, want);
};

// Laptops and desktops: as sharp as the screen up to 1.75 pixels per point, easing off when the
// graphics chip falls behind: never below the page's own size for David and the pack, a little
// under it in the lounge, which is dark, soft and by far the most to draw.
const DESK_STEPS = [1, 0.88, 0.76, 0.64];
const deskFloor = () => (scroll.dive > DESK.enter * 0.5 ? 0.8 : 1);
const noFloor = () => 0;
const deskCap = () => Math.min(window.devicePixelRatio || 1, LOW ? 1.25 : 1.75);

// Once the story and the drop cover the canvas there is nothing to draw: the page says when
// (Site.jsx, "scene:pause" / "scene:resume") and the render loop stops until it is seen again.
function Pause({ setLoop }) {
  useEffect(() => {
    const off = () => setLoop("never");
    const on = () => setLoop("always");
    window.addEventListener("scene:pause", off);
    window.addEventListener("scene:resume", on);
    return () => {
      window.removeEventListener("scene:pause", off);
      window.removeEventListener("scene:resume", on);
    };
  }, [setLoop]);
  return null;
}

export default function Scene() {
  // Pointer events come from the whole page, not just the canvas, because the page's
  // sections sit on top of it. Desk.jsx ignores events aimed at the page's own buttons.
  const source = typeof document !== "undefined" ? document.getElementById("site-root") : undefined;
  const [dpr, setDpr] = useState(PHONE ? PHONE_SHARP : LOW ? [1, 1.25] : [1, 1.75]);
  // (the canvas takes this as its own setting too, so nothing else puts it back)
  const [loop, setLoop] = useState("never");
  return (
    <Canvas
      flat
      shadows
      frameloop={loop}
      onCreated={({ gl }) => {
        // asking the driver for each shader's error report makes the page wait for it to compile
        if (process.env.NODE_ENV === "production") gl.debug.checkShaderErrors = false;
      }}
      dpr={dpr}
      camera={{ fov: 50, near: 0.05, far: 220, position: [0, 0, 7] }}
      gl={{ antialias: PHONE || !LOW, powerPreference: "high-performance" }}
      eventSource={source || undefined}
      eventPrefix="client"
    >
      <fog attach="fog" args={["#07050d", 12, 62]} />
      <StoryLights />
      <Background />
      <Director />
      <Suspense fallback={null}>
        <HeroParticles />
      </Suspense>
      <AfterIntro>
        <Suspense fallback={null}>
          <Lounge />
        </Suspense>
      </AfterIntro>
      <DiveFade />
      <ReadySignal setLoop={setLoop} />
      <Pause setLoop={setLoop} />
      <AdaptiveDpr grains cap={PHONE ? phoneCap : deskCap} steps={PHONE ? undefined : DESK_STEPS} floor={PHONE ? noFloor : deskFloor} onChange={setDpr} />
    </Canvas>
  );
}
