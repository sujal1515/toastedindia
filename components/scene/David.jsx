"use client";

// The hero's David, in 3D. His cut-out photo is laid over a finely divided surface and pushed
// out by a depth map (public/hero/david-depth.png: a rounded dome for the head, with the
// marble's own light and shade lifting the nose, brow and curls), then lit by a light that
// follows the pointer. He is pinned to the screen like the poster (bottom-left on wide screens,
// along the bottom on tall ones), turns his head towards the pointer, his red eyes smoulder,
// and his speech bubble floats in front of him on its own layer.
import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { scroll, ease, lerp } from "@/lib/store";

// layout of the original poster cut-out, in its own pixels (1603 × 1080)
const ART = { w: 1603, h: 1080, davidW: 1558, bubble: { x: 922, y: 140, w: 681, h: 340 } };
// the point he turns around: the middle of his head, as fractions of the David image
const PIVOT = { u: 0.3, v: 0.6 };
// his eyes, as fractions of the David image (v from the bottom)
const EYES = [
  [0.2377, 0.567],
  [0.4095, 0.554],
];

const vert = /* glsl */ `
  uniform sampler2D uDepth;
  uniform float uDepthAmt;
  varying vec2 vUv;
  void main(){
    vUv = uv;
    vec3 p = position;
    p.z += (texture2D(uDepth, uv).r - 0.08) * uDepthAmt;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const frag = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uDepth;
  uniform vec2 uTexel;
  uniform vec2 uLight;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uAspect;
  uniform vec2 uEye0;
  uniform vec2 uEye1;
  varying vec2 vUv;
  float D(vec2 o){ return texture2D(uDepth, vUv + o).r; }
  void main(){
    vec4 tex = texture2D(uMap, vUv);
    if (tex.a < 0.45) discard;
    // surface normal from the depth map
    float dx = D(vec2(uTexel.x * 2.0, 0.0)) - D(vec2(-uTexel.x * 2.0, 0.0));
    float dy = D(vec2(0.0, uTexel.y * 2.0)) - D(vec2(0.0, -uTexel.y * 2.0));
    vec3 n = normalize(vec3(-dx * 4.5, -dy * 4.5, 1.0));
    vec3 L = normalize(vec3(uLight, 0.85));
    float diff = max(dot(n, L), 0.0);
    // the photo already has its marble shading: the light only adds the turn of the form
    vec3 col = tex.rgb * (0.84 + 0.26 * diff);
    // a cool violet rim where the surface turns away, as if lit by the purple room
    float rim = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.2);
    col += vec3(0.42, 0.34, 0.95) * rim * 0.35;
    // red eyes that smoulder
    float pulse = 0.65 + 0.35 * sin(uTime * 1.8);
    vec2 a = vec2(uAspect, 1.0);
    float e = exp(-pow(length((vUv - uEye0) * a) / 0.022, 2.0)) + exp(-pow(length((vUv - uEye1) * a) / 0.022, 2.0));
    col += vec3(1.0, 0.18, 0.15) * e * 0.55 * pulse;
    gl_FragColor = vec4(col, uOpacity);
  }
`;

const backOut = (k) => {
  const s = 2.2;
  const x = k - 1;
  return 1 + (s + 1) * x * x * x + s * x * x;
};

export function David() {
  const { camera, size } = useThree();
  const [map, depth, bubbleTex] = useTexture(["/hero/david-bust.webp", "/hero/david-depth.png", "/hero/bubble.webp"]);
  // raw colours in, raw colours out: the photo shows exactly as it is
  map.colorSpace = THREE.NoColorSpace;
  depth.colorSpace = THREE.NoColorSpace;
  bubbleTex.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const group = useRef();
  const head = useRef();
  const bubble = useRef();
  const look = useRef({ x: 0, y: 0 });
  const tmp = useMemo(() => ({ q: new THREE.Quaternion(), e: new THREE.Euler(), v: new THREE.Vector3() }), []);

  const aspect = ART.davidW / ART.h;
  const bubbleX = (ART.bubble.x + ART.bubble.w / 2) / ART.h - PIVOT.u * aspect;
  const uniforms = useMemo(
    () => ({
      uMap: { value: map },
      uDepth: { value: depth },
      uTexel: { value: new THREE.Vector2(1 / 780, 1 / 541) },
      uDepthAmt: { value: 0.2 },
      uLight: { value: new THREE.Vector2(-0.4, 0.5) },
      uOpacity: { value: 0 },
      uTime: { value: 0 },
      uAspect: { value: aspect },
      uEye0: { value: new THREE.Vector2(...EYES[0]) },
      uEye1: { value: new THREE.Vector2(...EYES[1]) },
    }),
    [map, depth, aspect]
  );
  const material = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms, transparent: true, depthWrite: true }),
    [uniforms]
  );
  // a unit-high surface, finely divided so the depth map has something to push
  const geometry = useMemo(() => new THREE.PlaneGeometry(aspect, 1, 220, 152), [aspect]);
  const bubbleGeo = useMemo(() => new THREE.PlaneGeometry(ART.bubble.w / ART.h, ART.bubble.h / ART.h), []);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const dz = 6;
    const vh = 2 * dz * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const vw = vh * (size.width / size.height);
    const narrow = size.width / size.height < 1.25;
    // the poster layout, matching the old CSS: tall screens get him along the bottom
    let H;
    let left;
    if (narrow) {
      const wc = Math.min(1.25 * vw, 0.66 * vh * (ART.w / ART.h));
      H = wc / (ART.w / ART.h);
      left = -vw / 2 - 0.2 * vw;
    } else if (size.width / size.height < 1.6) {
      // squarer screens: a little smaller, so the bubble stays clear of the logo on the right
      H = Math.min(0.94 * vh, 0.48 * vw);
      left = -vw / 2 - 0.06 * vw;
    } else {
      H = Math.min(0.94 * vh, 0.57 * vw);
      left = -vw / 2 - Math.min(0.03 * vw, (70 / size.width) * vw);
    }
    const intro = ease(scroll.intro);
    const pivotX = left + PIVOT.u * aspect * H;
    const pivotY = -vh / 2 + PIVOT.v * H - (1 - intro) * 0.22 * H + scroll.heroLeave * vh;

    // place the group in front of the camera, at the pivot, facing it
    tmp.v.set(pivotX, pivotY, -dz).applyQuaternion(camera.quaternion).add(camera.position);
    const g = group.current;
    g.position.copy(tmp.v);
    g.scale.setScalar(H);
    g.visible = scroll.heroLeave < 0.999;

    // he turns towards the pointer, with a slow idle sway
    const k = 1 - Math.exp(-3 * dt);
    look.current.x = lerp(look.current.x, scroll.mouse.x, k);
    look.current.y = lerp(look.current.y, scroll.mouse.y, k);
    const ry = look.current.x * 0.42 + Math.sin(t * 0.35) * 0.07 - (1 - intro) * 0.5;
    const rx = -look.current.y * 0.16 + Math.sin(t * 0.5) * 0.025;
    tmp.e.set(rx, ry, Math.sin(t * 0.3) * 0.01);
    g.quaternion.copy(camera.quaternion).multiply(tmp.q.setFromEuler(tmp.e));

    uniforms.uTime.value = t;
    uniforms.uOpacity.value = intro;
    uniforms.uLight.value.set(-0.45 + look.current.x * 0.7, 0.45 + look.current.y * 0.5);

    // the bubble pops in from its tail once he has arrived, then bobs
    const b = bubble.current;
    const kb = Math.min(1, Math.max(0, (scroll.intro - 0.45) / 0.4));
    const s = kb <= 0 ? 0.0001 : backOut(kb);
    // on tall screens the bubble is a touch smaller and kept inside the right edge
    const bs = narrow ? 0.8 : 1;
    b.scale.setScalar(s * bs);
    if (narrow) {
      const half = ((ART.bubble.w / ART.h) * bs * H) / 2;
      b.position.x = (vw / 2 - 0.07 * vw - half - pivotX) / H;
    } else b.position.x = bubbleX;
    b.position.y = (ART.h - ART.bubble.y - ART.bubble.h / 2) / ART.h - PIVOT.v + Math.sin(t * 1.5) * 0.008;
    b.rotation.z = Math.sin(t * 1.2) * 0.02 + (1 - kb) * 0.25;
    b.material.opacity = intro;

  });

  // positions inside the group are in "poster heights" (the group is scaled by H)
  const meshX = aspect * (0.5 - PIVOT.u);
  const meshY = 0.5 - PIVOT.v;

  return (
    <group ref={group}>
      <group ref={head}>
        <mesh geometry={geometry} material={material} position={[meshX, meshY, 0]} renderOrder={2} />
      </group>
      <mesh ref={bubble} geometry={bubbleGeo} position={[bubbleX, 0, 0.16]} renderOrder={3}>
        <meshBasicMaterial map={bubbleTex} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}
