"use client";

// The thinker, the second section's bust, as a real model like the hero's David: the photo of
// the marble head given volume by public/hero/thinker-normal.webp (scripts/thinker-assets.mjs).
// David is a thermal heat map; the thinker is moonlit marble lit by his own joint:
//   - he condenses out of smoke, starting from the lit end of the joint and spreading over his
//     head, as the smoke between the hero and this section clears
//   - a cool moonlight key from the upper left (it drifts with the pointer); violet in the shade.
//     The carving shadows itself (soft shadows over the volume), hollows and crevices take less
//     light, and the polished marble has a sheen and a tight highlight (./relief.js)
//   - the ember is a real point light: it warms his cheek, beard and moustache in orange, and
//     flickers; it burns hotter as the section is scrolled
//   - a violet rim where his surface turns away, and he turns to look at the pointer
// His box is the .tk-bust element in components/Thinker.jsx (the page lays him out), and he
// writes where the ember ends up on screen to `think.ember`, so the HTML glow and the smoke
// come off the right spot as he turns.
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { scroll, think } from "@/lib/store";
import { RELIEF_GLSL } from "./relief";
import { THERMAL_GLSL, thermalUniforms, updateThermal } from "./thermal";

const DZ = 9;
const DEPTH = 0.311; // depth/height of the volume map
const RELIEF = 0.5;
const EMBER = { x: 0.2218, y: 0.63, z: 0.647 }; // on the image, and its depth (of the full depth)

const NOISE = /* glsl */ `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.07 + 11.3; a *= 0.5; } return v; }
`;

const vert = /* glsl */ `
  uniform sampler2D uNrm;
  uniform float uDepth;
  uniform float uDist;
  varying vec2 vUv;
  void main(){
    vUv = uv;
    vec3 p = position;
    p.z += texture2D(uNrm, uv).b * uDepth;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    mv.xy *= -mv.z / uDist; // straight on he matches the photo; turning shows his depth
    gl_Position = projectionMatrix * mv;
  }
`;

const frag = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uNrm;
  uniform vec2 uTexel;
  uniform float uTime;
  uniform float uShow;
  uniform float uHeat;
  uniform float uAspect;
  uniform float uDepth;
  uniform vec3 uEmber;
  uniform mat3 uRot;
  uniform vec2 uPtr;
  varying vec2 vUv;
  ${NOISE}
  ${RELIEF_GLSL}
  ${THERMAL_GLSL}
  float lumAt(vec2 uv, float bias){ return dot(texture2D(uMap, uv, bias).rgb, vec3(0.299, 0.587, 0.114)); }

  void main(){
    vec4 c = texture2D(uMap, vUv);
    float a = c.a;
    if (a < 0.01) discard;
    vec3 alb = c.rgb;
    float lum = dot(alb, vec3(0.299, 0.587, 0.114));

    // --- condensing out of the smoke, from the ember outwards ---
    vec2 ev = (vUv - uEmber.xy) * vec2(uAspect, 1.0);
    float sm = fbm(vUv * vec2(5.0, 6.0) + vec2(0.0, -uTime * 0.25));
    float field = length(ev) * 0.95 + sm * 0.45;
    float front = uShow * 1.55 - 0.05;
    float formed = smoothstep(front - 0.02, front - 0.12, field);
    float rim = smoothstep(front + 0.1, front - 0.02, field) - formed;

    // --- the surface ---
    vec3 nb = texture2D(uNrm, vUv).rgb * 2.0 - 1.0;
    vec2 e = uTexel * 1.6;
    vec2 g1 = vec2(lumAt(vUv + vec2(e.x, 0.0), 0.0) - lumAt(vUv - vec2(e.x, 0.0), 0.0),
                   lumAt(vUv + vec2(0.0, e.y), 0.0) - lumAt(vUv - vec2(0.0, e.y), 0.0));
    vec2 e2 = uTexel * 6.0;
    vec2 g2 = vec2(lumAt(vUv + vec2(e2.x, 0.0), 2.0) - lumAt(vUv - vec2(e2.x, 0.0), 2.0),
                   lumAt(vUv + vec2(0.0, e2.y), 2.0) - lumAt(vUv - vec2(0.0, e2.y), 2.0));
    vec2 slope = nb.xy * 0.5 - g1 * 0.4 - g2 * 0.45;
    vec3 nl = normalize(vec3(slope, max(0.25, sqrt(max(0.0, 1.0 - dot(nb.xy, nb.xy))))));
    vec3 nv = normalize(uRot * nl);
    vec3 V = vec3(0.0, 0.0, 1.0);

    // --- moonlight: cool, from the upper left, following the pointer a little ---
    vec3 Lk = normalize(vec3(-0.6 + uPtr.x * 0.45, 0.5 + uPtr.y * 0.3, 0.7));
    float ndl = dot(nv, Lk);
    // the carving shadows itself, hollows get less light, crevices are darker
    float shd = reliefShadow(uNrm, vUv, toLocal(uRot, Lk), uDepth, uAspect);
    float ao = reliefAO(uNrm, vUv, uDepth);
    float cav = clamp((lumAt(vUv, 3.0) - lum) * 1.6, 0.0, 0.3);
    float wrap = clamp(ndl * 0.6 + 0.4, 0.0, 1.0) * mix(0.3, 1.0, shd);
    vec3 shadeC = vec3(0.32, 0.26, 0.6);   // violet in the shade
    vec3 lightC = vec3(1.0, 0.97, 0.92);   // moon on marble
    vec3 col = alb * mix(shadeC, lightC, wrap) * (0.8 + 0.35 * lum);
    // marble is a little translucent: light bleeds warm just past the edge of a shadow
    col += alb * vec3(0.16, 0.08, 0.03) * smoothstep(0.12, 0.42, wrap) * (1.0 - smoothstep(0.42, 0.8, wrap));
    col *= ao * (1.0 - cav);
    // a little extra crispness in the carving
    col += (lum - lumAt(vUv, 2.5)) * 0.18;
    // polished marble: a soft sheen and a tight highlight where the moon glances off
    col += vec3(0.9, 0.9, 1.0) * reliefGloss(nv, Lk, 0.12, 0.2) * shd * smoothstep(0.25, 0.7, lum);

    // --- the ember: a warm point light just off his cheek ---
    float h = texture2D(uNrm, vUv).b;
    vec3 P = vec3((vUv.x - 0.5) * uAspect, vUv.y - 0.5, h * uDepth);
    vec3 E = vec3((uEmber.x - 0.5) * uAspect - 0.01, uEmber.y - 0.5, uEmber.z * uDepth + 0.035);
    vec3 Lv = E - P;
    float dE = length(Lv);
    float flick = 0.78 + 0.14 * noise(vec2(uTime * 7.0, 1.3)) + 0.08 * sin(uTime * 23.0);
    float diffE = clamp(dot(nl, Lv / dE) * 0.7 + 0.3, 0.0, 1.0);
    float att = 1.0 / (1.0 + pow(dE / (0.075 + 0.04 * uHeat), 2.0));
    vec3 emberC = mix(vec3(1.0, 0.34, 0.08), vec3(1.0, 0.62, 0.28), att);
    col += alb * emberC * diffE * att * (1.3 + 1.9 * uHeat) * flick;
    // the moonlit side keeps a faint warm bounce from it
    col += emberC * 0.04 * uHeat * smoothstep(0.6, 0.0, dE);

    // --- a violet rim where he turns away ---
    float fres = pow(1.0 - max(dot(nv, V), 0.0), 2.4);
    col = mix(col, vec3(0.62, 0.42, 1.0), fres * 0.45);
    // the thermal light, where the pointer is
    col = thermal(col, clamp(lum * (0.45 + 0.7 * wrap) * ao, 0.0, 1.0), nv, uTime);

    // --- the smoke he forms out of: a pale glowing edge, grainy, drifting ---
    float grain = noise(vUv * 180.0 + uTime * 3.0);
    col = mix(col, vec3(0.86, 0.8, 1.0) * 1.25, clamp(rim * 1.4, 0.0, 1.0));
    a *= clamp(formed + rim * (0.35 + 0.5 * grain), 0.0, 1.0);

    // a slow wisp where his neck fades out
    float wisp = noise(vec2(vUv.x * 11.0, uTime * 0.5)) * 0.6 + noise(vec2(vUv.x * 29.0 - uTime * 0.3, uTime * 0.8)) * 0.4;
    a *= smoothstep(0.0, 0.08, vUv.y + (wisp - 0.5) * 0.04);
    if (a < 0.02) discard;
    gl_FragColor = vec4(col, a);
  }
`;

// behind him: moonlit violet, warmer low down where the ember is. Radial, so no plane edges.
const backFrag = /* glsl */ `
  uniform float uShow;
  uniform float uTime;
  uniform float uHeat;
  varying vec2 vUv;
  void main(){
    vec2 d = (vUv - vec2(0.5, 0.55)) * vec2(1.0, 1.1);
    float r = length(d) / 0.48;
    float glow = pow(max(0.0, 1.0 - r * r), 2.4) * (0.88 + 0.12 * sin(uTime * 0.9));
    vec3 col = mix(vec3(0.42, 0.3, 0.85), vec3(1.0, 0.5, 0.3), smoothstep(0.7, 0.2, vUv.y) * 0.35 * uHeat);
    gl_FragColor = vec4(col, glow * 0.26 * uShow);
  }
`;
const backVert = /* glsl */ `
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

export function ThinkerBust() {
  const { camera, size } = useThree();
  const [map, nrm] = useTexture(["/hero/thinker-color.webp", "/hero/thinker-normal.webp"]);
  map.colorSpace = THREE.NoColorSpace;
  map.anisotropy = 8;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  nrm.colorSpace = THREE.NoColorSpace;
  nrm.minFilter = THREE.LinearMipmapLinearFilter;

  const mesh = useRef();
  const back = useRef();
  const box = useRef(null);
  const look = useRef({ x: 0, y: 0 });
  const th = useRef({});
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const euler = useMemo(() => new THREE.Euler(), []);
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  const ratio = map.image.width / map.image.height;

  const uniforms = useMemo(
    () => ({
      uMap: { value: map },
      uNrm: { value: nrm },
      uTexel: { value: new THREE.Vector2(1 / map.image.width, 1 / map.image.height) },
      uTime: { value: 0 },
      uShow: { value: 0 },
      uHeat: { value: 0.3 },
      uAspect: { value: ratio },
      uDepth: { value: DEPTH * RELIEF },
      uDist: { value: DZ },
      uEmber: { value: new THREE.Vector3(EMBER.x, 1 - EMBER.y, EMBER.z) },
      uRot: { value: new THREE.Matrix3() },
      ...thermalUniforms(),
      uPtr: { value: new THREE.Vector2() },
    }),
    [map, nrm, ratio]
  );
  const material = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms, transparent: true }),
    [uniforms]
  );
  const backUniforms = useMemo(() => ({ uShow: { value: 0 }, uTime: { value: 0 }, uHeat: { value: 0.3 } }), []);
  const backMaterial = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: backVert, fragmentShader: backFrag, uniforms: backUniforms, transparent: true, depthWrite: false }),
    [backUniforms]
  );
  useEffect(() => () => (material.dispose(), backMaterial.dispose()), [material, backMaterial]);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const W = size.width;
    const H = size.height;
    if (!box.current || !box.current.isConnected) box.current = document.querySelector(".tk-bust");
    const el = box.current;
    const r = el?.getBoundingClientRect();
    const show = think.show;
    const on = !!r && r.width > 0 && r.bottom > 0 && r.top < H && show > 0.001 && scroll.story < 0.2;
    mesh.current.visible = on;
    back.current.visible = on;
    think.ember.on = on;
    if (!on) return;

    const vh = 2 * DZ * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const k = vh / H;
    // the box keeps the photo's proportions; fit him to its height
    const bh = r.height;
    const bw = bh * ratio;
    const cxp = r.left + r.width / 2;
    const cyp = r.top + r.height / 2 + Math.sin(t * 0.7) * 0.005 * bh;

    // he turns to the pointer, with a slow idle sway
    const lk = look.current;
    const f = 1 - Math.exp(-dt * 2.5);
    lk.x += (scroll.mouse.x - lk.x) * f;
    lk.y += (scroll.mouse.y - lk.y) * f;
    const yaw = lk.x * 0.26 + Math.sin(t * 0.29) * 0.09 - (1 - show) * 0.35;
    const pitch = -lk.y * 0.1 + Math.sin(t * 0.23) * 0.03;
    euler.set(pitch, yaw, 0, "YXZ");
    q.setFromEuler(euler);

    const cx = (cxp - W / 2) * k;
    const cy = (H / 2 - cyp) * k;
    tmp.set(cx, cy, -DZ).applyQuaternion(camera.quaternion).add(camera.position);
    const m = mesh.current;
    m.position.copy(tmp);
    m.quaternion.copy(camera.quaternion).multiply(q);
    m.scale.set(bw * k, bh * k, bh * k);

    tmp.set(cx, cy, -DZ - 0.6).applyQuaternion(camera.quaternion).add(camera.position);
    const b = back.current;
    b.position.copy(tmp);
    b.quaternion.copy(camera.quaternion);
    const kb = ((DZ + 0.6) / DZ) * 1.25;
    b.scale.set(bw * k * kb, bh * k * kb, 1);

    // where the ember lands on screen, for the HTML glow and the smoke
    tmp.set((EMBER.x - 0.5) * bw, (0.5 - EMBER.y) * bh, EMBER.z * DEPTH * RELIEF * bh).applyQuaternion(q);
    think.ember.x = cxp + tmp.x;
    think.ember.y = cyp - tmp.y;
    think.ember.w = bw;

    updateThermal(th.current, uniforms, { left: cxp - bw / 2, top: cyp - bh / 2, width: bw, height: bh }, bh * 0.24, H, state.gl.getPixelRatio(), dt, t, show > 0.6);
    uniforms.uTime.value = t;
    uniforms.uShow.value = show;
    uniforms.uHeat.value = think.heat;
    uniforms.uRot.value.setFromMatrix4(m4.makeRotationFromQuaternion(q));
    uniforms.uPtr.value.set(lk.x, lk.y);
    backUniforms.uTime.value = t;
    backUniforms.uShow.value = show;
    backUniforms.uHeat.value = think.heat;
  });

  return (
    <>
      <mesh ref={back} material={backMaterial} renderOrder={2} visible={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={mesh} material={material} renderOrder={3} visible={false}>
        <planeGeometry args={[1, 1, 220, 280]} />
      </mesh>
    </>
  );
}
