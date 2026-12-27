import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import type * as THREE from "three";

const VERT = `
uniform float uTime;
uniform float uAmp;
varying vec3 vNormal;
varying vec3 vPos;
varying float vNoise;
float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float noise(vec3 p){
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i + vec3(0.0,0.0,0.0)), hash(i + vec3(1.0,0.0,0.0)), f.x),
        mix(hash(i + vec3(0.0,1.0,0.0)), hash(i + vec3(1.0,1.0,0.0)), f.x), f.y),
    mix(mix(hash(i + vec3(0.0,0.0,1.0)), hash(i + vec3(1.0,0.0,1.0)), f.x),
        mix(hash(i + vec3(0.0,1.0,1.0)), hash(i + vec3(1.0,1.0,1.0)), f.x), f.y),
    f.z);
}
void main(){
  vec3 p = position;
  float n = noise(normal * 2.1 + vec3(0.0, uTime * 0.32, uTime * 0.18));
  float n2 = noise(normal * 5.0 - vec3(uTime * 0.22));
  float disp = (n - 0.5) * 0.24 + (n2 - 0.5) * 0.08 + uAmp * 0.16 * sin(normal.y * 11.0 + uTime * 8.0);
  p += normal * disp;
  vNoise = n;
  vNormal = normalize(normalMatrix * normal);
  vPos = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const FRAG = `
uniform float uTime;
uniform float uAmp;
varying vec3 vNormal;
varying vec3 vPos;
varying float vNoise;
void main(){
  vec3 n = normalize(vNormal);
  float fres = pow(1.0 - abs(dot(n, vec3(0.0, 0.0, 1.0))), 2.1);
  float diff = max(dot(n, normalize(vec3(0.45, 0.8, 0.55))), 0.0);
  vec3 teal = vec3(0.16, 0.82, 0.74);
  vec3 blue = vec3(0.22, 0.42, 0.95);
  vec3 amber = vec3(0.98, 0.64, 0.14);
  vec3 ink = vec3(0.04, 0.06, 0.09);
  float t = clamp(vNoise * 1.15 + vPos.y * 0.28 + 0.12, 0.0, 1.0);
  vec3 col = mix(teal, blue, smoothstep(0.0, 0.62, t));
  col = mix(col, amber, smoothstep(0.52, 1.0, t) * 0.9);
  col = mix(ink, col, 0.3 + 0.7 * (1.0 - fres));
  col *= 0.5 + 0.75 * diff;
  col += vec3(1.0, 0.94, 0.82) * fres * 0.6;
  col += amber * uAmp * 0.3 * fres;
  gl_FragColor = vec4(col, 1.0);
}
`;

function Orb({ speaking }: { speaking: boolean }) {
  const mesh = useRef<THREE.Mesh>(null);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uAmp: { value: 0.15 } }), []);
  useFrame((state, delta) => {
    uniforms.uTime.value = state.clock.elapsedTime;
    const target = speaking ? 1 : 0.15;
    uniforms.uAmp.value += (target - uniforms.uAmp.value) * Math.min(1, delta * 4);
    if (mesh.current) {
      mesh.current.rotation.y += delta * 0.16;
      mesh.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.3) * 0.16;
    }
  });
  return (
    <mesh ref={mesh}>
      <icosahedronGeometry args={[1.12, 40]} />
      <shaderMaterial vertexShader={VERT} fragmentShader={FRAG} uniforms={uniforms} />
    </mesh>
  );
}

export default function VoiceOrb({ speaking = false }: { speaking?: boolean }) {
  return (
    <Canvas camera={{ position: [0, 0, 3.5], fov: 42 }} dpr={[1, 1.5]} gl={{ antialias: true, alpha: true }} style={{ width: "100%", height: "100%" }}>
      <Orb speaking={speaking} />
    </Canvas>
  );
}
