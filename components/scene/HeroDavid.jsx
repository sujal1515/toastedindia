"use client";

// The hero's David, in the heat-map colours of the brand.
// He is a real mesh: the bust from the poster, given volume by public/hero/david-normal.webp
// (rounded at his outline, swelling towards the middle, with the relief of his brows, nose,
// lips and curls). The fine carving comes from the poster itself, so nothing about him changes:
// looking straight on he lines up with the poster to the pixel, and the depth only shows as he
// turns. His colour is a gradient map (night, violet, magenta, coral, gold, cream) laid over the
// poster's own light and shade, relit by the model, so the colours roll over his form as he moves:
//   - a key light up left drifts with the pointer, and he turns to look at it
//   - a soft cream sheen and a tight highlight where the light glances off, a hot pink rim, and a
//     cool back light on his far side; he casts a soft shadow on the smoke behind him
//   - the carving shadows itself as the light and his head move (soft shadows over the volume),
//     and its hollows and crevices take less light (./relief.js)
//   - every few seconds a warm glint sweeps across him
//   - heat slowly flows up through him, like a thermal camera watching him breathe
//   - he pours in molten from the bottom, and melts away as the hero scrolls off
// The poster cuts his crown off; public/hero/david-chrome.webp has it rebuilt (see
// scripts/hero-assets.mjs). Behind him a soft coral glow lifts him off the smoke. He is pinned
// to the screen (lib/heroLayout.js).
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { scroll, ease } from "@/lib/store";
import { heroLayout } from "@/lib/heroLayout";
import { RELIEF_GLSL } from "./relief";
import { LOW } from "@/lib/device";
import { THERMAL_GLSL, thermalUniforms, updateThermal } from "./thermal";

const DZ = 9; // distance in front of the camera: behind the logo
const DEPTH = 0.2323; // the volume map's full depth, as a fraction of the bust's height
const RELIEF = 0.8; // how much of it to use

const NOISE = /* glsl */ `
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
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
    // cancel the perspective swelling of the parts nearer the camera, so straight on he
    // matches the poster exactly; turning him still shows his depth
    mv.xy *= -mv.z / uDist;
    gl_Position = projectionMatrix * mv;
  }
`;

const frag = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uNrm;
  uniform vec2 uTexel;
  uniform float uTime;
  uniform float uIntro;
  uniform float uLeave;
  uniform float uFlat;
  uniform mat3 uRot;
  uniform vec2 uPtr;
  uniform float uDepth;
  uniform float uAspect;
  varying vec2 vUv;
  ${NOISE}
  ${RELIEF_GLSL}
  ${THERMAL_GLSL}

  float lumAt(vec2 uv, float bias){ return dot(texture2D(uMap, uv, bias).rgb, vec3(0.299, 0.587, 0.114)); }
  // the heat map: night, violet, magenta, coral, gold, cream
  vec3 heat(float t){
    t = clamp(t, 0.0, 1.0) * 5.0;
    vec3 c0 = vec3(0.063, 0.047, 0.13), c1 = vec3(0.227, 0.184, 0.561), c2 = vec3(0.761, 0.125, 0.478);
    vec3 c3 = vec3(1.0, 0.302, 0.302), c4 = vec3(1.0, 0.824, 0.247), c5 = vec3(1.0, 0.965, 0.847);
    if (t < 1.0) return mix(c0, c1, t);
    if (t < 2.0) return mix(c1, c2, t - 1.0);
    if (t < 3.0) return mix(c2, c3, t - 2.0);
    if (t < 4.0) return mix(c3, c4, t - 3.0);
    return mix(c4, c5, t - 4.0);
  }

  void main(){
    vec4 c = texture2D(uMap, vUv);
    float a = c.a;
    float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));

    // --- pouring in / melting away ---
    float n1 = noise(vUv * vec2(7.0, 3.0) + vec2(0.0, uTime * 0.6));
    float front = uIntro * 1.3 - 0.15 + (n1 - 0.5) * 0.14;
    float poured = smoothstep(0.0, 0.012, front - vUv.y);
    float hot = (1.0 - smoothstep(0.0, 0.07, front - vUv.y)) * poured * (1.0 - step(0.999, uIntro));
    float n2 = noise(vUv * 9.0 + 3.0) * 0.7 + noise(vUv * 31.0) * 0.3;
    float melt = uLeave * 1.25 - 0.1;
    float kept = smoothstep(melt, melt + 0.02, n2);
    float burn = (1.0 - smoothstep(melt, melt + 0.07, n2)) * kept * step(0.001, uLeave);

    // --- the surface: the volume, plus the carving from the poster ---
    vec3 nb = texture2D(uNrm, vUv).rgb * 2.0 - 1.0;
    vec2 base = nb.xy * uFlat;
    vec2 e = uTexel * 1.6;
    vec2 g1 = vec2(lumAt(vUv + vec2(e.x, 0.0), 0.0) - lumAt(vUv - vec2(e.x, 0.0), 0.0),
                   lumAt(vUv + vec2(0.0, e.y), 0.0) - lumAt(vUv - vec2(0.0, e.y), 0.0));
    vec2 e2 = uTexel * 6.0;
    vec2 g2 = vec2(lumAt(vUv + vec2(e2.x, 0.0), 2.0) - lumAt(vUv - vec2(e2.x, 0.0), 2.0),
                   lumAt(vUv + vec2(0.0, e2.y), 2.0) - lumAt(vUv - vec2(0.0, e2.y), 2.0));
    vec2 slope = base - g1 * 0.62 - g2 * 0.55;
    // molten ripples while he pours in
    slope += (hot + burn) * vec2(sin(vUv.y * 90.0 + uTime * 9.0), cos(vUv.x * 80.0 - uTime * 7.0)) * 0.35;
    vec3 nl = normalize(vec3(slope, max(0.25, sqrt(max(0.0, 1.0 - dot(nb.xy, nb.xy))))));
    vec3 nv = normalize(uRot * nl);
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 R = reflect(-V, nv);

    // --- the heat map: the poster's light and shade, relit by the model ---
    // the key light sits up left and drifts with the pointer
    vec3 Lk = normalize(vec3(-0.55 + uPtr.x * 0.5, 0.55 + uPtr.y * 0.35, 0.75));
    float ndl = dot(nv, Lk);
    float shade = lum * (0.66 + 0.52 * ndl);
    // a touch of extra crispness in the carving
    shade += (lum - lumAt(vUv, 2.5)) * 0.42;
    // the carving shadows itself (curls over the brow, the nose over the lip), hollows take less
    // light, crevices are darker: in the heat map these cool to violet
    float shd = reliefShadow(uNrm, vUv, toLocal(uRot, Lk), uDepth, uAspect);
    float ao = reliefAO(uNrm, vUv, uDepth);
    float cav = clamp((lumAt(vUv, 3.0) - lum) * 2.0, 0.0, 0.35);
    shade *= mix(0.5, 1.0, shd) * mix(1.0, ao, 0.9) * (1.0 - cav);
    // heat flowing slowly up through him
    float flow = noise(vUv * vec2(5.0, 7.0) - vec2(uTime * 0.05, uTime * 0.32)) * 0.65
               + noise(vUv * vec2(13.0, 17.0) - vec2(0.0, uTime * 0.5)) * 0.35;
    shade += (flow - 0.5) * 0.07 * smoothstep(0.12, 0.55, lum);
    vec3 col = heat(pow(clamp(shade, 0.0, 1.0), 1.1));
    // a soft cream sheen where the light glances off
    col += vec3(1.0, 0.95, 0.85) * pow(max(dot(R, Lk), 0.0), 24.0) * 0.3 * shd;
    // and a tight polished highlight
    col += vec3(1.0, 0.97, 0.9) * reliefGloss(nv, Lk, 0.0, 0.28) * shd * smoothstep(0.2, 0.6, lum);
    // a hot pink rim at his edges
    float fres = pow(1.0 - max(dot(nv, V), 0.0), 2.5);
    col = mix(col, vec3(1.0, 0.3, 0.56), fres * 0.4);
    // a cool violet-blue back light on the side away from the key: it rounds him off and lifts
    // him out of the smoke
    vec3 Lb = normalize(vec3(-Lk.x * 1.2, -0.15, -0.35));
    float back = pow(max(dot(nv, Lb), 0.0), 1.6) * (0.4 + 0.6 * fres);
    col += vec3(0.35, 0.42, 1.0) * back * 0.55;
    // a warm glint sweeping across him every few seconds
    float ph = fract(uTime / 5.5);
    float pos = mix(-0.4, 1.6, smoothstep(0.0, 0.4, ph));
    float band = exp(-pow((vUv.x * 0.75 + vUv.y * 0.55 + nv.x * 0.12 - pos) / 0.04, 2.0));
    col += vec3(1.0, 0.9, 0.7) * band * 0.3 * smoothstep(0.1, 0.5, lum);

    // molten edges
    col = mix(col, vec3(1.0, 0.62, 0.3) * 1.5, hot * 0.85);
    col = mix(col, vec3(1.0, 0.45, 0.32) * 1.4, burn * 0.9);
    // the thermal light, where the pointer is
    col = thermal(col, clamp(shade, 0.0, 1.0), nv, uTime);

    // a slow ripple for the soft edge at his chest
    float wisp = noise(vec2(vUv.x * 11.0, uTime * 0.5)) * 0.6 + noise(vec2(vUv.x * 29.0 - uTime * 0.3, uTime * 0.8)) * 0.4;
    // where the frame cuts his chest he fades out, so he stands on his own
    float bottom = smoothstep(0.0, 0.07, vUv.y + (wisp - 0.5) * 0.03);
    a *= poured * kept * bottom;
    if (a < 0.02) discard;
    gl_FragColor = vec4(col, a);
  }
`;

// a soft coral glow behind him, breathing. Purely radial, and it reaches zero well inside its
// plane, so it never shows the plane's edges.
const backFrag = /* glsl */ `
  uniform float uShow;
  uniform float uTime;
  uniform sampler2D uMap;
  uniform vec2 uShadow;
  varying vec2 vUv;
  void main(){
    vec2 d = (vUv - vec2(0.5, 0.56)) * vec2(1.0, 1.15);
    float r = length(d) / 0.46;
    float glow = pow(max(0.0, 1.0 - r * r), 2.2) * (0.85 + 0.15 * sin(uTime * 1.3));
    vec3 col = mix(vec3(0.76, 0.13, 0.48), vec3(1.0, 0.45, 0.35), glow);
    float ga = glow * 0.3;
    // his shadow, cast onto the smoke behind him, away from the light (soft: a blurred mip)
    vec2 su = (vUv - 0.5) * 1.14 + 0.5 - uShadow;
    float inside = step(0.0, su.x) * step(su.x, 1.0) * step(0.0, su.y) * step(su.y, 1.0);
    float sh = texture2D(uMap, su, 4.0).a * inside * smoothstep(0.02, 0.2, su.y) * 0.55;
    col = mix(col, vec3(0.03, 0.02, 0.07), sh / max(ga + sh, 0.001));
    gl_FragColor = vec4(col, max(ga, sh) * uShow);
  }
`;
const backVert = /* glsl */ `
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

export function HeroDavid() {
  const { camera, size } = useThree();
  const [map, nrm] = useTexture(["/hero/david-chrome.webp", "/hero/david-normal.webp"]);
  map.colorSpace = THREE.NoColorSpace;
  map.anisotropy = 8;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  nrm.colorSpace = THREE.NoColorSpace;
  nrm.minFilter = THREE.LinearMipmapLinearFilter;

  const mesh = useRef();
  const back = useRef();
  const look = useRef({ x: 0, y: 0 });
  const th = useRef({});
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const euler = useMemo(() => new THREE.Euler(), []);
  const m4 = useMemo(() => new THREE.Matrix4(), []);

  const uniforms = useMemo(
    () => ({
      uMap: { value: map },
      uNrm: { value: nrm },
      uTexel: { value: new THREE.Vector2(1 / map.image.width, 1 / map.image.height) },
      uTime: { value: 0 },
      uIntro: { value: 0 },
      uLeave: { value: 0 },
      uDepth: { value: DEPTH * RELIEF },
      uFlat: { value: RELIEF },
      uDist: { value: DZ },
      uRot: { value: new THREE.Matrix3() },
      ...thermalUniforms(),
      uPtr: { value: new THREE.Vector2() },
      uAspect: { value: map.image.width / map.image.height },
    }),
    [map, nrm]
  );
  const material = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms, transparent: true }),
    [uniforms]
  );
  const backUniforms = useMemo(() => ({ uShow: { value: 0 }, uTime: { value: 0 }, uMap: { value: map }, uShadow: { value: new THREE.Vector2(0.05, -0.02) } }), [map]);
  const backMaterial = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: backVert, fragmentShader: backFrag, uniforms: backUniforms, transparent: true, depthWrite: false }),
    [backUniforms]
  );
  useEffect(() => () => (material.dispose(), backMaterial.dispose()), [material, backMaterial]);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const W = size.width;
    const H = size.height;
    const vh = 2 * DZ * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const k = vh / H; // world units per CSS px at this depth
    const L = heroLayout(W, H);
    const leave = scroll.heroLeave;
    const intro = Math.min(1, ease(Math.max(0, scroll.intro * 1.1 - 0.05)));

    // he turns to look at the pointer, with a slow idle sway
    const lk = look.current;
    const f = 1 - Math.exp(-dt * 3);
    lk.x += (scroll.mouse.x - lk.x) * f;
    lk.y += (scroll.mouse.y - lk.y) * f;
    const yaw = lk.x * 0.42 + Math.sin(t * 0.33) * 0.13 + (1 - intro) * 0.5;
    const pitch = -lk.y * 0.17 + Math.sin(t * 0.27) * 0.045;
    euler.set(pitch, yaw, 0, "YXZ");
    q.setFromEuler(euler);

    // pinned to his box, rising out with the page as the hero scrolls
    const cx = (L.left + L.bw / 2 - W / 2) * k;
    const cy = (H / 2 - (L.top + L.bh / 2)) * k + leave * vh + Math.sin(t * 0.8) * 0.006 * L.bh * k;
    tmp.set(cx, cy, -DZ).applyQuaternion(camera.quaternion).add(camera.position);
    const m = mesh.current;
    m.position.copy(tmp);
    m.quaternion.copy(camera.quaternion).multiply(q);
    m.scale.set(L.bw * k, L.bh * k, L.bh * k);
    m.visible = leave < 0.999;

    // the shadow and glow stay flat behind him
    tmp.set(cx, cy, -DZ - 0.6).applyQuaternion(camera.quaternion).add(camera.position);
    const b = back.current;
    b.position.copy(tmp);
    b.quaternion.copy(camera.quaternion);
    const kb = (DZ + 0.6) / DZ;
    b.scale.set(L.bw * k * kb * 1.14, L.bh * k * kb * 1.14, 1);
    b.visible = m.visible;
    backUniforms.uShow.value = Math.min(1, intro * 1.3) * (1 - leave);

    updateThermal(th.current, uniforms, { left: L.left, top: L.top - leave * H, width: L.bw, height: L.bh }, L.bh * 0.3, H, state.gl.getPixelRatio(), dt, t, leave < 0.6 && intro > 0.5);
    uniforms.uTime.value = t;
    backUniforms.uTime.value = t;
    uniforms.uIntro.value = intro;
    uniforms.uLeave.value = leave;
    uniforms.uRot.value.setFromMatrix4(m4.makeRotationFromQuaternion(q));
    uniforms.uPtr.value.set(lk.x, lk.y);
    // the shadow falls away from the key light, which drifts with the pointer
    backUniforms.uShadow.value.set(0.055 - lk.x * 0.035, -0.025 - lk.y * 0.015);

  });

  return (
    <>
      <mesh ref={back} material={backMaterial} renderOrder={2}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={mesh} material={material} renderOrder={3}>
        <planeGeometry args={LOW ? [1, 1, 170, 200] : [1, 1, 270, 320]} />
      </mesh>
    </>
  );
}
