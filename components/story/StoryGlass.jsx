"use client";

// The story of Toasted: a ticket on a red wall, and in front of it a lit joint and a hand, both
// made of glass.
//   - the ticket: the story printed as a poster on the cotton stock of the pass in the hero, with
//     its perforated edges, running nearly edge to edge (components/story/posterArt.js). It's drawn into a texture so the glass in front
//     can bend it, and slides up the wall as you scroll, like the page itself.
//   - the joint (components/story/joint.js): rolled glass paper, its seam winding up it, a frosted
//     crutch in the end, the far end charred and burning orange under a cap of ash, smoke rising
//     off it. It hangs in the middle, turning slowly, leaning after the pointer.
//   - the hand (components/story/handMesh.js, built in a worker): as the story scrolls on it
//     reaches in from the right with its first two fingers open, slides them round the joint and
//     closes on it; the ember flares, as if on a drag, and a puff of smoke rolls up. The hand
//     lifts it, holds it there while you read, and at the end draws it away.
// Everything glass bends, splits and blurs what's behind it (drei's MeshTransmissionMaterial).
// It only renders while the section is on screen.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, MeshTransmissionMaterial } from "@react-three/drei";
import * as THREE from "three";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { gripFrame } from "./handMesh";
import { LEN, buildJoint, paperGrain, emberMaterial, charMaterial, softDot, smokePuff } from "./joint";
import { drawPoster, posterShadow } from "./posterArt";
import { STORY_RED } from "./storyCopy";
import AdaptiveDpr from "../scene/AdaptiveDpr";
import { warmGently } from "@/lib/warm";
import { DiscardMaterial } from "@react-three/drei/materials/DiscardMaterial";
import { whenNearOrQuiet } from "@/lib/glkit";

const FOV = 30;
const CAM_Z = 10;
const DEPTH = 1.8; // how far in front of the wall the joint and the hand are
const HOLD_Y = 0.16; // where along the joint the fingers take it (on the crutch)
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const easeOut = (t) => 1 - (1 - t) ** 3;

/* ------------------------------------------------------------------ */
/* Layout                                                              */
/* ------------------------------------------------------------------ */
function useLayout() {
  const { size } = useThree();
  return useMemo(() => {
    const W = size.width;
    const H = size.height;
    const upp = (2 * Math.tan(((FOV / 2) * Math.PI) / 180) * CAM_Z) / H; // world units per css px, on the wall
    const near = (CAM_Z - DEPTH) / CAM_Z; // the same, at the glass's depth
    const phone = W < 760;
    // the ticket runs nearly edge to edge: only a thin bezel of the red wall shows either side
    const pw = W - 2 * (phone ? 12 : Math.max(22, W * 0.03));
    // the joint's length on screen, and where its middle is held
    const lj = phone ? W * 0.58 : Math.min(H * 0.52, W * 0.32);
    const k = (lj * upp * near) / LEN; // world units per hand / joint unit (10 cm)
    const at = (sx, sy) => new THREE.Vector3((sx - W / 2) * upp * near, (H / 2 - sy) * upp * near, DEPTH);
    const centre = phone ? at(W * 0.42, H * 0.4) : at(W * 0.47, H * 0.43);
    return { W, H, upp, near, phone, pw, k, centre, worldW: W * upp * near, worldH: H * upp * near };
  }, [size.width, size.height]);
}

// the hand's bearing: fingers reaching left and a little up, the back of the hand turned up
// toward us, so the joint between its fingers leans up and to the left
const HAND_Q = (() => {
  const X = new THREE.Vector3(-0.93, 0.3, -0.2).normalize();
  const Y = new THREE.Vector3(-0.2, 0.75, 0.6);
  Y.addScaledVector(X, -Y.dot(X)).normalize();
  const Z = new THREE.Vector3().crossVectors(X, Y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
})();
const ARM_IN = new THREE.Vector3(0.93, -0.3, 0.2).normalize(); // back along the arm
const GRIP = (() => {
  const g = gripFrame();
  const axis = new THREE.Vector3(...g.axis);
  return {
    point: new THREE.Vector3(...g.point),
    // the joint's own +y laid along the grip's axis, its seam turned a little toward us
    q: new THREE.Quaternion()
      .setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 2.2)),
  };
})();

/* ------------------------------------------------------------------ */
/* The ticket                                                          */
/* ------------------------------------------------------------------ */
// One sheet, drawn by its own shader: the paper with the ink multiplied into it, piece by piece.
//   - as the section comes up it rises gently into place on the wall, flat, and the light sweeps it
//   - each piece of type is typed out as it nears the middle of the screen: letter after letter,
//     line after line, a small red cursor running ahead; the rules are drawn across
const MAXB = 24;
const posterVert = /* glsl */ `
  uniform float uCurl; uniform float uWave; uniform float uTime; uniform float uTopY; uniform float uR;
  varying vec2 vUv; varying float vShade; varying vec2 vW;
  float lift(vec3 w) {
    float d = max(uTopY - w.y, 0.0);
    float c = 1.0 - smoothstep(0.0, uR, d);
    float z = uCurl * 0.6 * uR * c * c;
    z += uWave * 0.035 * sin(w.y * 2.4 - uTime * 6.0 + sin(w.x * 1.1 + uTime) * 0.9);
    return z;
  }
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    float z = lift(w.xyz);
    float dx = (lift(w.xyz + vec3(0.02, 0.0, 0.0)) - z) / 0.02;
    float dy = (lift(w.xyz + vec3(0.0, 0.02, 0.0)) - z) / 0.02;
    // lit from the top left, as the ticket in the hero is
    vShade = clamp(1.0 + 0.32 * (0.8 * dx - dy), 0.84, 1.08);
    w.z += z;
    vW = w.xy;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const posterFrag = /* glsl */ `
  #define MAXB ${MAXB}
  uniform sampler2D uPaper; uniform sampler2D uInk;
  uniform vec4 uRects[MAXB]; uniform float uE[MAXB]; uniform float uKind[MAXB];
  uniform float uRows[MAXB]; uniform float uN[MAXB];
  uniform float uSheen; uniform float uSheenA; uniform float uSoft;
  varying vec2 vUv; varying float vShade; varying vec2 vW;
  void main() {
    vec4 paper = texture2D(uPaper, vUv);
    if (paper.a < 0.5) discard;
    // which piece of type this is, and where in it to read the ink from
    vec2 q = vUv;
    float a = 0.0;
    vec2 gOff = vec2(0.0);
    float gA = 0.0;
    float cur = 0.0;
    for (int i = 0; i < MAXB; i++) {
      vec4 r = uRects[i];
      if (vUv.x >= r.x && vUv.x <= r.z && vUv.y >= r.y && vUv.y <= r.w) {
        float e = uE[i];
        float lx = (vUv.x - r.x) / (r.z - r.x);
        if (uKind[i] < 0.5) {
          // typed out: line after line, letter after letter from the left, each letter inking
          // in softly as it drops the last hair into place; a red cursor runs just ahead
          float rows = max(uRows[i], 1.0);
          float n = max(uN[i], 1.0);
          float bh = r.w - r.y;
          float ly = clamp((r.w - vUv.y) / bh, 0.0, 0.9999);
          float row = floor(ly * rows);
          float rp = clamp(e * rows - row, 0.0, 1.0);
          float ch = rp * (n + 1.0);
          float la = clamp(ch - floor(lx * n), 0.0, 1.0);
          la = la * la * (3.0 - 2.0 * la);
          q.y -= (1.0 - la) * (bh / rows) * 0.1;
          a = la;
          float rl = fract(ly * rows);
          float cx = min(ch, n) / n;
          cur = step(0.001, rp) * (1.0 - step(0.999, rp))
              * (1.0 - smoothstep(0.05 / n, 0.09 / n, abs(lx - cx - 0.07 / n)))
              * step(0.14, rl) * step(rl, 0.9);
        } else if (uKind[i] > 1.5) {
          // the mark: inks in, settling down the last hair
          a = smoothstep(0.0, 1.0, e);
          q.y -= (1.0 - a) * (r.w - r.y) * 0.06;
        } else {
          // drawn across from the left
          float ew = 1.0 - pow(1.0 - e, 3.0);
          a = 1.0 - smoothstep(ew - 0.02, ew, lx);
        }
        break;
      }
    }
    vec3 ink = mix(vec3(1.0), texture2D(uInk, q).rgb, a);
    vec3 g = texture2D(uInk, q + gOff).rgb;
    float gInk = (1.0 - dot(g, vec3(0.333))) * gA;
    ink *= mix(vec3(1.0), vec3(0.77, 0.12, 0.16), gInk);
    vec3 col = paper.rgb * ink * vShade;
    col = mix(col, vec3(0.77, 0.12, 0.16) * vShade, cur);
    // a sweep of light across the stock (when it lands, and now and then)
    float band = exp(-pow((vW.x + vW.y * 0.55 - uSheen) / 0.9, 2.0));
    col += vec3(1.0, 0.96, 0.88) * band * uSheenA * 0.16 * dot(paper.rgb * ink, vec3(0.333));
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

function Poster({ st, L, onPoster }) {
  const land = useRef(null);
  const group = useRef(null);
  const shadowM = useRef(null);
  const [sheet, setSheet] = useState(null);
  const { gl } = useThree();
  const shadow = useMemo(() => {
    const t = new THREE.CanvasTexture(posterShadow());
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uPaper: { value: null }, uInk: { value: null },
          uRects: { value: Array.from({ length: MAXB }, () => new THREE.Vector4(-1, -1, -1, -1)) },
          uE: { value: new Array(MAXB).fill(0) }, uKind: { value: new Array(MAXB).fill(0) },
          uRows: { value: new Array(MAXB).fill(1) }, uN: { value: new Array(MAXB).fill(1) },
          uCurl: { value: 1 }, uWave: { value: 0 }, uTime: { value: 0 }, uTopY: { value: 0 }, uR: { value: 1 },
          uSheen: { value: -99 }, uSheenA: { value: 0 }, uSoft: { value: L.phone ? 1 : 0 },
        },
        vertexShader: posterVert,
        fragmentShader: posterFrag,
        toneMapped: false,
      }),
    [],
  );
  // each piece of type: when it started coming in (or not yet)
  const rev = useRef([]);
  // when it landed (-1: still coming), and when the light last swept it
  const fx = useRef({ landed: -1, sweep: -99 });

  useEffect(() => {
    let dead = false;
    drawPoster(L.pw, window.devicePixelRatio || 1).then(({ paper, ink, blocks, cssH }) => {
      if (dead) return;
      const tex = (c, mips) => {
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = gl.capabilities.getMaxAnisotropy();
        t.generateMipmaps = mips;
        t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
        return t;
      };
      const u = mat.uniforms;
      u.uPaper.value?.dispose();
      u.uInk.value?.dispose();
      u.uPaper.value = tex(paper, true);
      u.uInk.value = tex(ink, true);
      const bs = blocks.slice(0, MAXB);
      u.uRects.value.forEach((r, i) => (bs[i] ? r.set(bs[i].u0, bs[i].v0, bs[i].u1, bs[i].v1) : r.set(-1, -1, -1, -1)));
      u.uKind.value = u.uKind.value.map((_, i) => (bs[i] ? bs[i].kind : 0));
      u.uRows.value = u.uRows.value.map((_, i) => (bs[i] ? bs[i].rows : 1));
      u.uN.value = u.uN.value.map((_, i) => (bs[i] ? bs[i].n : 1));
      // how long each takes: a line types at an easy pace, a paragraph line after line
      const dur = (b) => (b.kind === 1 ? 0.9 : b.kind === 2 ? 0.8 : b.rows > 1 ? b.rows * 0.42 : Math.min(1.6, Math.max(0.6, 0.25 + b.n * 0.055)));
      rev.current = bs.map((b) => ({ top: b.top, kind: b.kind, dur: dur(b), start: -1 }));
      setSheet({ cssH, segY: Math.min(220, Math.max(24, Math.round((cssH / L.pw) * 28))) });
      onPoster?.(L.pw, cssH);
    });
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [L.pw]);
  useEffect(() => () => {
    mat.uniforms.uPaper.value?.dispose();
    mat.uniforms.uInk.value?.dispose();
    mat.dispose();
  }, [mat]);

  const ph = sheet ? sheet.cssH : L.pw * 2;
  useFrame((state) => {
    const g = group.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    // its top starts just under the top of the screen and its foot ends just above the bottom:
    // it travels the difference as the section scrolls
    const top0 = L.H * 0.08;
    const top1 = Math.min(top0, L.H * 0.93 - ph);
    const top = top0 + (top1 - top0) * st.ps;
    g.position.y = (L.H / 2 - (top + ph / 2)) * L.upp;

    // landing on the wall as the section comes up
    const e = easeOut(st.es);
    const lg = land.current;
    const X = fx.current;
    if (X.landed < 0 && st.es > 0.96) {
      // it settles onto the wall, and the light sweeps it
      X.landed = t;
      X.sweep = t + 0.25;
    } else if (X.landed >= 0 && st.es < 0.6) X.landed = -1;
    // it rises a little way into place, flat and square to the screen: no turn, no curl, no
    // ripple, however fast the page is scrolled
    lg.position.y = -(1 - e) * L.H * 0.06 * L.upp;
    lg.rotation.z = 0;
    lg.scale.setScalar(0.985 + 0.015 * e);
    const u = mat.uniforms;
    u.uCurl.value = 0;
    u.uR.value = L.H * 0.32 * L.upp;
    u.uTopY.value = lg.position.y + g.position.y + (ph * L.upp) / 2;
    u.uWave.value = 0;
    u.uTime.value = t;
    // the light: once as it lands, then every few seconds while it's up
    if (X.landed >= 0 && t - X.sweep > 7.5) X.sweep = t;
    const sw = (t - X.sweep) / 1.6;
    const half = (L.W * L.upp) / 2 + L.H * L.upp * 0.55;
    u.uSheen.value = -half - 1 + (2 * half + 2) * sw;
    u.uSheenA.value = sw >= 0 && sw <= 1 ? Math.sin(sw * Math.PI) : 0;
    if (shadowM.current) {
      shadowM.current.opacity = 0.55 + 0.25 * (1 - e);
    }

    // the type, piece by piece, as it comes up the screen (where the canvas itself is, while the
    // section is still coming up, counts)
    const canvasTop = (1 - st.enter) * L.H;
    let batch = 0;
    rev.current.forEach((b, i) => {
      const y = canvasTop + top + b.top;
      // lines that come up together are typed one after another, each starting as the one
      // before is well under way
      if (b.start < 0 && y < L.H * 0.86 && st.enter > 0.55) b.start = t + 0.38 * batch++ + (b.kind === 1 ? 0.12 : 0);
      else if (b.start >= 0 && y > L.H * 1.02) b.start = -1;
      u.uE.value[i] = b.start < 0 ? 0 : Math.min(1, Math.max(0, (t - b.start) / b.dur));
    });
  });

  const sx = L.pw * L.upp, sy = ph * L.upp;
  return (
    <group ref={land}>
      <group ref={group}>
        {/* a soft shadow on the wall, down and to the right */}
        <mesh position={[sx * 0.02, -sy * 0.012, -0.02]} scale={[sx * 1.24, sy * 1.12, 1]}>
          <planeGeometry />
          <meshBasicMaterial ref={shadowM} map={shadow} transparent depthWrite={false} opacity={0.55} toneMapped={false} />
        </mesh>
        {sheet ? (
          <mesh scale={[sx, sy, 1]} material={mat}>
            <planeGeometry args={[1, 1, 28, sheet.segY]} />
          </mesh>
        ) : (
          <mesh scale={[sx, sy, 1]}>
            <planeGeometry />
            <meshBasicMaterial color="#f4f0e4" toneMapped={false} />
          </mesh>
        )}
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Glass                                                               */
/* ------------------------------------------------------------------ */
function Glass({ q, ...p }) {
  return (
    <MeshTransmissionMaterial
      transmission={1}
      roughness={0.04}
      ior={1.46}
      thickness={0.4}
      backside
      backsideThickness={0.2}
      chromaticAberration={0.04}
      anisotropicBlur={0.08}
      distortion={0}
      temporalDistortion={0}
      clearcoat={1}
      clearcoatRoughness={0.04}
      attenuationColor="#fff7f0"
      attenuationDistance={2.5}
      color="#ffffff"
      samples={q.samples}
      resolution={q.res}
      {...p}
    />
  );
}

/* ------------------------------------------------------------------ */
/* The joint, the hand, the ember and the smoke, moved together        */
/* ------------------------------------------------------------------ */
const SMOKE_N = 44;
const SMOKE_LIFE = 3.4;
const SPARK_N = 40;

function Piece({ st, L, q }) {
  const joint = useMemo(buildJoint, []);
  const grain = useMemo(paperGrain, []);
  const ember = useMemo(emberMaterial, []);
  const char = useMemo(charMaterial, []);
  const glowTex = useMemo(() => softDot("rgba(255,150,60,1)", "rgba(255,60,0,0)"), []);
  const puffTex = useMemo(smokePuff, []);
  const smokeMats = useMemo(
    () =>
      Array.from({ length: SMOKE_N }, () =>
        new THREE.SpriteMaterial({ map: puffTex, color: "#aeb1ba", transparent: true, depthWrite: false, opacity: 0 }),
      ),
    [puffTex],
  );
  // each puff: when it left the ember (the first ones staggered), where from, and its wander
  const smoke = useRef(
    Array.from({ length: SMOKE_N }, (_, i) => ({
      born: (i / SMOKE_N) * SMOKE_LIFE,
      live: false,
      o: new THREE.Vector3(),
      spin: 0,
      drift: 0,
      thick: 1,
      sprite: null,
    })),
  );

  // sparks, thrown off the ember when it catches and on the drag
  const sparkMats = useMemo(
    () =>
      Array.from({ length: SPARK_N }, () =>
        new THREE.SpriteMaterial({ map: glowTex, color: "#ffb25a", blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, opacity: 0 }),
      ),
    [glowTex],
  );
  const sparks = useRef(
    Array.from({ length: SPARK_N }, () => ({ born: -99, life: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), sprite: null })),
  );
  // when it was lit (-1: not yet), and what to throw off this frame
  const fire = useRef({ on: -1, burst: 0, power: 1, drag: 0 });

  const [hand, setHand] = useState(null);
  useEffect(() => {
    const w = new Worker(new URL("./hand.worker.js", import.meta.url));
    w.onmessage = (e) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(e.data.position, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(e.data.normal, 3));
      g.setIndex(new THREE.BufferAttribute(e.data.index, 1));
      g.morphAttributes.position = [new THREE.BufferAttribute(e.data.closedPosition, 3)];
      g.morphAttributes.normal = [new THREE.BufferAttribute(e.data.closedNormal, 3)];
      g.computeBoundingSphere();
      g.boundingSphere.radius *= 1.3;
      setHand(g);
      w.terminate();
    };
    w.postMessage({ cell: L.phone ? 0.026 : 0.018 });
    return () => w.terminate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const root = useRef(null);
  const handG = useRef(null);
  const handMesh = useRef(null);
  const jointG = useRef(null);
  const light = useRef(null);
  const glow = useRef(null);
  const glow2 = useRef(null);
  useLayoutEffect(() => {
    handMesh.current?.updateMorphTargets();
    if (hand) st.hand = true; // (Compile waits for it)
  }, [hand, st]);

  // scratch
  const T = useMemo(
    () => ({
      ph: new THREE.Vector3(), qh: new THREE.Quaternion(), qj: new THREE.Quaternion(), qf: new THREE.Quaternion(),
      pj: new THREE.Vector3(), pf: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(),
      tip: new THREE.Vector3(), spinQ: new THREE.Quaternion(), yAxis: new THREE.Vector3(0, 1, 0),
      zAxis: new THREE.Vector3(0, 0, 1), xAxis: new THREE.Vector3(1, 0, 0),
    }),
    [],
  );

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const p = st.ps;
    const { k, centre } = L;

    // the story's beats, along the scroll
    const reach = easeOut(smooth(0.03, 0.42, p)); // the hand comes in
    const align = smooth(0.12, 0.4, p); // the joint stops turning, ready to be taken
    const take = smooth(0.36, 0.46, p); // from here it goes where the hand goes
    const grip = smooth(0.4, 0.5, p); // the fingers close on it
    const drag = smooth(0.49, 0.55, p) * (1 - smooth(0.6, 0.72, p)); // the ember flares
    const lift = smooth(0.5, 0.78, p); // the hand lifts it up toward us
    const away = smooth(0.86, 1.0, p); // and at the end takes it away

    // it comes up with the section, cold, and catches as the section settles: a flare, a burst
    // of sparks; scroll back out and it goes out again
    const F = fire.current;
    if (F.on < 0 && st.es > 0.9) {
      F.on = t;
      F.burst = 14;
      F.power = 0.8;
    } else if (F.on >= 0 && st.es < 0.45) F.on = -1;
    const since = t - F.on;
    const litK = F.on < 0 ? 0 : smooth(0, 0.8, since);
    const flare = F.on < 0 ? 0 : Math.exp(-since * 2.2) * smooth(0, 0.12, since);
    if (drag > 0.5 && F.drag <= 0.5) {
      F.burst = 8;
      F.power = 0.7;
    }
    F.drag = drag;

    // the hand, placed so the joint it holds has its middle on `centre`, then moved by the scroll
    const breathe = Math.sin(t * 0.7);
    T.qh.copy(HAND_Q);
    T.q.setFromAxisAngle(T.zAxis, (1 - reach) * -0.35 + lift * 0.12 + breathe * 0.012);
    T.qh.premultiply(T.q);
    T.q.setFromAxisAngle(T.xAxis, lift * -0.22 + Math.sin(t * 0.5) * 0.01);
    T.qh.premultiply(T.q);
    T.qj.copy(T.qh).multiply(GRIP.q);
    T.v.set(0, LEN * 0.5 - HOLD_Y, 0).applyQuaternion(T.qj).multiplyScalar(k);
    T.ph.copy(GRIP.point).applyQuaternion(T.qh).multiplyScalar(k).add(T.v);
    T.ph.subVectors(centre, T.ph);
    T.ph.addScaledVector(ARM_IN, (1 - reach) * L.worldW * 0.95);
    T.ph.y += lift * k * 0.32 + breathe * k * 0.012;
    T.ph.z += lift * k * 0.25;
    T.ph.addScaledVector(ARM_IN, away * L.worldW * 0.62);
    T.ph.y -= away * k * 0.4;
    const hg = handG.current;
    hg.position.copy(T.ph);
    hg.quaternion.copy(T.qh);
    hg.scale.setScalar(k);
    if (handMesh.current?.morphTargetInfluences) handMesh.current.morphTargetInfluences[0] = grip;

    // where the hand holds the joint (with the hand where it is now)
    T.pj.copy(GRIP.point).applyQuaternion(T.qh).multiplyScalar(k).add(T.ph);
    T.v.set(0, -HOLD_Y, 0).applyQuaternion(T.qj).multiplyScalar(k);
    T.pj.add(T.v);
    // where it floats on its own: in the hand's final place, bobbing, turning on its length
    T.qf.copy(HAND_Q).multiply(GRIP.q);
    // (it sways gently on its length rather than spinning round and round)
    T.spinQ.setFromAxisAngle(T.yAxis, Math.sin(t * 0.45) * 0.3);
    T.q.copy(T.qf).multiply(T.spinQ);
    T.q.slerp(T.qf, align);
    T.spinQ.setFromAxisAngle(T.zAxis, Math.sin(t * 0.9) * (1 - take) * 0.05);
    T.q.premultiply(T.spinQ);
    T.v.set(0, -LEN * 0.5, 0).applyQuaternion(T.q).multiplyScalar(k);
    T.pf.copy(centre).add(T.v);
    T.pf.y += Math.sin(t * 0.8) * k * 0.05 * (1 - take);
    const jg = jointG.current;
    jg.position.lerpVectors(T.pf, T.pj, take);
    jg.quaternion.slerpQuaternions(T.q, T.qj, take);
    jg.scale.setScalar(k);

    // the whole piece leans a little after the pointer
    const r = root.current;
    const ent = easeOut(st.es);
    r.position.y = -(1 - ent) * L.worldH * 0.6;
    r.rotation.z = (1 - ent) * 0.1;
    // (phones: a finger on the screen is scrolling, not pointing, so it holds still)
    if (!L.phone) {
      r.rotation.x += (st.my * 0.12 - r.rotation.x) * Math.min(1, dt * 3);
      r.rotation.y += (st.mx * 0.18 - r.rotation.y) * Math.min(1, dt * 3);
    }

    // the ember: its heat, its glow and the light it throws
    // (it smoulders, breathing slowly, rather than flickering)
    const flick = 0.95 + 0.05 * Math.sin(t * 1.6);
    const heat = (1 + 0.12 * Math.sin(t * 0.9) + 2.1 * drag + 2.6 * flare) * flick;
    ember.uniforms.uTime.value = t;
    ember.uniforms.uHeat.value = heat;
    char.uniforms.uTime.value = t;
    char.uniforms.uHeat.value = heat;
    ember.uniforms.uLit.value = litK;
    char.uniforms.uLit.value = litK;
    jg.updateWorldMatrix(true, false);
    T.tip.set(0, 1.075, 0).applyMatrix4(jg.matrixWorld);
    light.current.position.copy(T.tip);
    light.current.intensity = 1.6 * heat * litK;
    glow.current.position.copy(T.tip);
    glow.current.scale.setScalar(k * (0.34 + 0.1 * heat));
    glow.current.material.opacity = Math.min(1, 0.22 + 0.14 * heat) * litK;
    glow2.current.position.copy(T.tip);
    glow2.current.scale.setScalar(k * (0.9 + 0.35 * heat));
    glow2.current.material.opacity = Math.min(0.45, 0.06 + 0.07 * heat) * litK;

    // smoke: puffs leave the ember and rise, curling, spreading and thinning out; thicker on
    // the drag
    for (let i = 0; i < SMOKE_N; i++) {
      const s = smoke.current[i];
      const sp = s.sprite;
      if (!sp) continue;
      let age = t - s.born;
      if (age < 0) {
        sp.material.opacity = 0;
        continue;
      }
      if (!s.live || age > SMOKE_LIFE) {
        s.live = true;
        s.born = t;
        age = 0;
        s.o.copy(T.tip);
        s.spin = Math.random() * 6.28;
        s.drift = Math.random() * 6.28;
        s.thick = 1 + 1.6 * drag;
      }
      const a = age / SMOKE_LIFE;
      sp.position.set(
        s.o.x + (Math.sin(age * 1.3 + s.drift) * 0.12 * a - a * 0.25) * k,
        s.o.y + (age * 0.42 + age * age * 0.05) * k,
        s.o.z + Math.cos(age * 1.1 + s.drift) * 0.06 * k * a,
      );
      sp.scale.setScalar(k * (0.05 + 0.75 * a ** 0.8) * Math.sqrt(s.thick));
      sp.material.rotation = s.spin + age * 0.4;
      sp.material.opacity = 0.3 * smooth(0, 0.12, a) * (1 - smooth(0.35, 1, a)) * s.thick * litK;
    }

    // sparks: thrown up and out of the ember, slowing, falling, fading
    const S = sparks.current;
    if (F.burst > 0) {
      let n = F.burst;
      for (let i = 0; i < SPARK_N && n > 0; i++) {
        const sk = S[i];
        if (t - sk.born < sk.life) continue;
        sk.born = t;
        sk.life = 0.45 + Math.random() * 0.75;
        sk.p.copy(T.tip);
        const ang = Math.random() * Math.PI * 2;
        const out = 0.3 + Math.random() * 1.1;
        sk.v.set(Math.cos(ang) * out, 0.5 + Math.random() * 1.5, Math.sin(ang) * out * 0.5).multiplyScalar(k * F.power * 1.3);
        n--;
      }
      F.burst = 0;
    }
    const fall = Math.exp(-dt * 1.8);
    for (let i = 0; i < SPARK_N; i++) {
      const sk = S[i];
      const sp = sk.sprite;
      if (!sp) continue;
      const a = (t - sk.born) / sk.life;
      if (a >= 1 || a < 0) {
        sp.visible = false;
        continue;
      }
      sp.visible = true;
      sk.v.y -= k * 1.8 * dt;
      sk.v.multiplyScalar(fall);
      sk.p.addScaledVector(sk.v, dt);
      sp.position.copy(sk.p);
      sp.scale.setScalar(k * (0.012 + 0.035 * (1 - a)));
      sp.material.opacity = (1 - a) ** 1.4;
    }
  });

  return (
    <>
      <group ref={root}>
        <group ref={handG}>
          {hand && (
            <mesh ref={handMesh} geometry={hand}>
              <Glass q={q} thickness={0.7} backsideThickness={0.35} chromaticAberration={0.035} anisotropicBlur={0.06} roughness={0.025} />
            </mesh>
          )}
        </group>
        <group ref={jointG}>
          <mesh geometry={joint.body}>
            <Glass q={q} thickness={0.32} normalMap={grain} normalScale={[0.14, 0.14]} roughness={0.05} />
          </mesh>
          <mesh geometry={joint.crutch}>
            <meshStandardMaterial color="#f6f1e8" roughness={0.65} transparent opacity={0.88} />
          </mesh>
          <mesh geometry={joint.char} material={char} />
          <mesh geometry={joint.ash} material={ember} />
        </group>
      </group>
      {/* the ember's light, and its glow */}
      <pointLight ref={light} color="#ff8a3d" intensity={1.6} distance={0} decay={2} />
      <sprite ref={glow} renderOrder={5}>
        <spriteMaterial map={glowTex} blending={THREE.AdditiveBlending} transparent depthWrite={false} depthTest={false} toneMapped={false} />
      </sprite>
      <sprite ref={glow2} renderOrder={4}>
        <spriteMaterial map={glowTex} color="#ff6a1a" blending={THREE.AdditiveBlending} transparent depthWrite={false} depthTest={false} toneMapped={false} />
      </sprite>
      {sparkMats.map((m, i) => (
        <sprite key={"s" + i} material={m} renderOrder={6} visible={false} ref={(s) => (sparks.current[i].sprite = s)} />
      ))}
      {smokeMats.map((m, i) => (
        <sprite key={i} material={m} renderOrder={3} ref={(s) => (smoke.current[i].sprite = s)} />
      ))}
    </>
  );
}

function Rig({ st }) {
  useFrame((state, dt) => {
    // (following the scroll softly: a finger or a wheel arrives in uneven steps)
    // (kept between 0 and 1 whatever the frame timing: when the canvas wakes up after being
    // off screen its first step can be odd, and these drive the sheet's place and size)
    const k = (r) => Math.min(1, Math.max(0, dt * r));
    st.ps = Math.min(1, Math.max(0, st.ps + (st.p - st.ps) * k(3.2)));
    st.es = Math.min(1, Math.max(0, st.es + (st.enter - st.es) * k(2.6)));
    st.vel *= Math.exp(-dt * 5);
    st.wave += (Math.min(1, st.vel / 2600) - st.wave) * Math.min(1, dt * 3);
    st.mx += (st.tx - st.mx) * Math.min(1, dt * 4);
    st.my += (st.ty - st.my) * Math.min(1, dt * 4);
  });
  return null;
}

function Stage({ st, onPoster }) {
  const L = useLayout();
  const q = L.phone ? { samples: 4, res: 256 } : { samples: 4, res: 512 };
  return (
    <>
      <color attach="background" args={[STORY_RED]} />
      <Rig st={st} />
      <Poster st={st} L={L} onPoster={onPoster} />
      <Piece st={st} L={L} q={q} />
      {/* studio light for the glass to catch: long softboxes above and to the sides, a ring in front */}
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={3} position={[0, 6, 2]} rotation-x={Math.PI / 2} scale={[12, 2, 1]} />
        <Lightformer form="rect" intensity={2.4} position={[-7, 1, 3]} rotation-y={Math.PI / 2} scale={[2.5, 10, 1]} />
        <Lightformer form="rect" intensity={2.4} position={[7, 1, 3]} rotation-y={-Math.PI / 2} scale={[2.5, 10, 1]} />
        <Lightformer form="ring" intensity={2} position={[2, 2, 8]} scale={2.5} />
        <Lightformer form="rect" intensity={0.8} color="#ffb3a8" position={[0, -5, 2]} rotation-x={-Math.PI / 2} scale={[12, 2, 1]} />
      </Environment>
    </>
  );
}

// Compiles everything in the scene without holding the page up (lib/warm.js), once the hand has come
// back from its worker and the studio light is up: both change which shaders are needed, and any
// that were missed would freeze the page when first drawn. (If the hand never comes, it goes ahead.)
function Compile({ st, onReady }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    let stop = () => {};
    // the glass also draws the scene, and its own far side, into a picture it then bends: each of
    // those needs its own version of the shaders
    const target = new THREE.WebGLRenderTarget(1, 1);
    const discard = new DiscardMaterial();
    const t0 = performance.now();
    let id = 0;
    const start = () => {
      if (!(st.hand && scene.environment) && performance.now() - t0 < 8000) {
        id = setTimeout(start, 100);
        return;
      }
      const jobs = [{ object: scene, camera }, { object: scene, camera, target }];
      scene.traverse((o) => {
        if (o.material?.anisotropicBlur === undefined) return;
        jobs.push({ object: o, camera, scene, target, side: THREE.BackSide });
        // (what stands in for it while the rest is drawn behind it)
        jobs.push({ object: new THREE.Mesh(o.geometry, discard), camera, scene, target });
      });
      stop = warmGently(gl, jobs, onReady);
    };
    id = setTimeout(start, 300);
    return () => {
      clearTimeout(id);
      stop();
      target.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera]);
  return null;
}

// phones: sharp enough for the poster's print and the glass edges on a sharp screen
const glassCap = () => Math.min(window.devicePixelRatio || 1, 1.75);

export default function StoryGlass({ section, onPoster }) {
  const st = useRef({ p: 0, ps: 0, enter: 0, es: 0, vel: 0, wave: 0, tx: 0, ty: 0, mx: 0, my: 0 }).current;
  const [on, setOn] = useState(false);
  const wrap = useRef(null);

  useEffect(() => {
    const sec = section.current;
    const trig = ScrollTrigger.create({
      trigger: sec,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (self) => {
        st.p = self.progress;
        st.vel = Math.max(st.vel, Math.abs(self.getVelocity()));
      },
      onRefresh: (self) => (st.p = self.progress),
    });
    // the section coming up over the lounge, until it fills the screen
    const enter = ScrollTrigger.create({
      trigger: sec,
      start: "top bottom",
      end: "top top",
      onUpdate: (self) => {
        st.enter = self.progress;
        st.vel = Math.max(st.vel, Math.abs(self.getVelocity()));
      },
      onRefresh: (self) => (st.enter = self.progress),
    });
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { rootMargin: "120px 0px" });
    io.observe(wrap.current);
    const move = (e) => {
      st.tx = (e.clientX / window.innerWidth) * 2 - 1;
      st.ty = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      trig.kill();
      enter.kill();
      io.disconnect();
      window.removeEventListener("pointermove", move);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const phone = typeof window !== "undefined" && window.innerWidth < 760;
  // the glass draws as sharp as the machine can keep up with (scene/AdaptiveDpr.jsx)
  const [dpr, setDpr] = useState(phone ? [1.25, 1.75] : [1, 1.75]);
  // the canvas is only made once the lounge above is up and quiet (or the visitor is getting near),
  // never while the gate is loading. Its shaders compile in the background, then the glass and the
  // poster are drawn for a moment, so everything is ready and the red wall doesn't stall on its
  // way up
  const [made, setMade] = useState(false);
  const [compiled, setCompiled] = useState(false);
  const [warm, setWarm] = useState(false);
  useEffect(() => whenNearOrQuiet(wrap.current, () => setMade(true)), []);
  useEffect(() => {
    if (!compiled) return;
    setWarm(true);
    const id = setTimeout(() => setWarm(false), phone ? 900 : 500);
    return () => clearTimeout(id);
  }, [compiled, phone]);
  return (
    <div className="tstory-gl" ref={wrap} aria-hidden="true">
      {made && <Canvas
        frameloop={on || warm ? "always" : "never"}
        onCreated={({ gl }) => {
          if (process.env.NODE_ENV === "production") gl.debug.checkShaderErrors = false;
        }}
        dpr={dpr}
        camera={{ fov: FOV, near: 0.1, far: 60, position: [0, 0, CAM_Z] }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
      >
        <Stage st={st} onPoster={onPoster} />
        <AdaptiveDpr cap={glassCap} floor={phone ? 0 : 0.8} onChange={setDpr} />
        <Compile st={st} onReady={() => setCompiled(true)} />
      </Canvas>}
    </div>
  );
}
