"use client";

// The hero's David, in the heat-map colours of the brand.
// He is a real mesh: the bust from the poster, given volume by public/hero/david-normal.webp
// (rounded at his outline, swelling towards the middle, with the relief of his brows, nose,
// lips and curls). The fine carving comes from the poster itself, so nothing about him changes:
// looking straight on he lines up with the poster to the pixel, and the depth only shows as he
// turns. His colour is a gradient map (night, violet, magenta, coral, gold, cream) laid over the
// poster's own light and shade, relit by the model, so the colours roll over his form as he moves:
//   - a key light up left drifts with the pointer, and he turns to look at it
//   - a soft cream sheen where the light glances off, a hot pink rim at his edges
//   - every few seconds a warm glint sweeps across him
//   - heat slowly flows up through him, like a thermal camera watching him breathe
//   - he pours in molten from the bottom, and melts away as the hero scrolls off
// Behind him: a soft shadow, a coral glow and a thermal aura hugging his outline lift him off the
// smoke. He is pinned to the screen (lib/heroLayout.js).
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { scroll, ease } from "@/lib/store";
import { heroLayout } from "@/lib/heroLayout";

const DZ = 9; // distance in front of the camera: behind the logo
const DEPTH = 0.3481; // the volume map's full depth, as a fraction of the bust's height
const RELIEF = 0.55; // how much of it to use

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
  varying vec2 vUv;
  ${NOISE}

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
    vec2 slope = base - g1 * 0.45 - g2 * 0.5;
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
    float shade = lum * (0.79 + 0.32 * ndl);
    // a touch of extra crispness in the carving
    shade += (lum - lumAt(vUv, 2.5)) * 0.3;
    // heat flowing slowly up through him
    float flow = noise(vUv * vec2(5.0, 7.0) - vec2(uTime * 0.05, uTime * 0.32)) * 0.65
               + noise(vUv * vec2(13.0, 17.0) - vec2(0.0, uTime * 0.5)) * 0.35;
    shade += (flow - 0.5) * 0.07 * smoothstep(0.12, 0.55, lum);
    vec3 col = heat(pow(clamp(shade, 0.0, 1.0), 1.1));
    // a soft cream sheen where the light glances off
    col += vec3(1.0, 0.95, 0.85) * pow(max(dot(R, Lk), 0.0), 24.0) * 0.3;
    // a hot pink rim at his edges
    float fres = pow(1.0 - max(dot(nv, V), 0.0), 2.5);
    col = mix(col, vec3(1.0, 0.3, 0.56), fres * 0.4);
    // a warm glint sweeping across him every few seconds
    float ph = fract(uTime / 5.5);
    float pos = mix(-0.4, 1.6, smoothstep(0.0, 0.4, ph));
    float band = exp(-pow((vUv.x * 0.75 + vUv.y * 0.55 + nv.x * 0.12 - pos) / 0.04, 2.0));
    col += vec3(1.0, 0.9, 0.7) * band * 0.3 * smoothstep(0.1, 0.5, lum);

    // molten edges
    col = mix(col, vec3(1.0, 0.62, 0.3) * 1.5, hot * 0.85);
    col = mix(col, vec3(1.0, 0.45, 0.32) * 1.4, burn * 0.9);

    // the poster cuts the top of his head flat: there he drifts up as smoke
    float wisp = noise(vec2(vUv.x * 11.0, uTime * 0.5)) * 0.6 + noise(vec2(vUv.x * 29.0 - uTime * 0.3, uTime * 0.8)) * 0.4;
    float ty = vUv.y + (wisp - 0.5) * 0.13;
    float top = smoothstep(1.0, 0.82, ty);
    // the blown-out crown cools into the violet of the smoke first, then drifts off
    float cool = smoothstep(0.72, 0.93, ty);
    col = mix(col, heat(0.1 + wisp * 0.16 + lum * 0.1), cool * 0.92);
    a *= poured * kept * top;
    if (a < 0.02) discard;
    gl_FragColor = vec4(col, a);
  }
`;

// the soft shadow and the coral glow behind him
const backFrag = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uShow;
  uniform float uTime;
  varying vec2 vUv;
  void main(){
    vec2 uv = (vUv - 0.5) * 1.14 + 0.5;
    float inUv = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
    vec2 su = uv - vec2(0.028, -0.022);
    float inside = step(0.0, su.x) * step(su.x, 1.0) * step(0.0, su.y) * step(su.y, 1.0);
    float sh = texture2D(uMap, clamp(su, 0.0, 1.0), 4.5).a * inside * smoothstep(1.0, 0.85, su.y);
    float glow = exp(-pow(length((uv - vec2(0.5, 0.62)) * vec2(1.0, 1.2)) / 0.42, 2.0));
    vec4 c = vec4(vec3(1.0, 0.45, 0.35), glow * 0.26);
    c = mix(c, vec4(0.04, 0.02, 0.1, 1.0), sh * 0.6);
    c.a = max(c.a, sh * 0.6);
    // a thermal aura hugging his outline: magenta out to coral, breathing
    vec2 cu = clamp(uv, 0.0, 1.0);
    float halo = texture2D(uMap, cu, 5.5).a * inUv * smoothstep(1.0, 0.8, uv.y);
    float body = texture2D(uMap, cu, 1.5).a * inUv;
    float aura = halo * (1.0 - body) * (0.75 + 0.25 * sin(uTime * 1.6 + uv.y * 6.0));
    c.rgb = mix(c.rgb, mix(vec3(0.76, 0.13, 0.48), vec3(1.0, 0.42, 0.3), halo), aura * 0.8);
    c.a = max(c.a, aura * 0.55);
    gl_FragColor = vec4(c.rgb, c.a * uShow);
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
      uPtr: { value: new THREE.Vector2() },
    }),
    [map, nrm]
  );
  const material = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms, transparent: true }),
    [uniforms]
  );
  const backUniforms = useMemo(() => ({ uMap: { value: map }, uShow: { value: 0 }, uTime: { value: 0 } }), [map]);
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
    const yaw = lk.x * 0.3 + Math.sin(t * 0.33) * 0.1 + (1 - intro) * 0.5;
    const pitch = -lk.y * 0.12 + Math.sin(t * 0.27) * 0.035;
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

    uniforms.uTime.value = t;
    backUniforms.uTime.value = t;
    uniforms.uIntro.value = intro;
    uniforms.uLeave.value = leave;
    uniforms.uRot.value.setFromMatrix4(m4.makeRotationFromQuaternion(q));
    uniforms.uPtr.value.set(lk.x, lk.y);

  });

  return (
    <>
      <mesh ref={back} material={backMaterial} renderOrder={2}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={mesh} material={material} renderOrder={3}>
        <planeGeometry args={[1, 1, 270, 320]} />
      </mesh>
    </>
  );
}
