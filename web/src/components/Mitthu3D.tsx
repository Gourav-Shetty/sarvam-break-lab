import { useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import type * as THREE from "three";

function Parrot({ speaking }: { speaking: boolean }) {
  const group = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const beak = useRef<THREE.Mesh>(null);
  const wingL = useRef<THREE.Mesh>(null);
  const wingR = useRef<THREE.Mesh>(null);
  const eyeL = useRef<THREE.Mesh>(null);
  const eyeR = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (group.current) {
      group.current.position.y = Math.sin(t * 1.6) * 0.06;
      group.current.rotation.y = Math.sin(t * 0.6) * 0.2;
    }
    if (head.current) head.current.rotation.z = Math.sin(t * 1.2) * 0.06;
    if (beak.current) beak.current.rotation.x = speaking ? 0.22 + Math.sin(t * 14) * 0.2 : 0.04;
    const wave = speaking ? Math.sin(t * 9) * 0.55 : Math.sin(t * 1.8) * 0.12;
    if (wingL.current) wingL.current.rotation.z = 0.5 + wave;
    if (wingR.current) wingR.current.rotation.z = -0.5 - wave;
    const blink = Math.sin(t * 0.9) > 0.985 ? 0.12 : 1;
    if (eyeL.current) eyeL.current.scale.y = blink;
    if (eyeR.current) eyeR.current.scale.y = blink;
  });

  return (
    <group ref={group} position={[0, -0.05, 0]} scale={1.08}>
      {/* body */}
      <mesh>
        <sphereGeometry args={[0.62, 32, 32]} />
        <meshStandardMaterial color="#22C55E" roughness={0.55} />
      </mesh>
      {/* belly */}
      <mesh position={[0, -0.08, 0.42]} scale={[0.72, 0.8, 0.5]}>
        <sphereGeometry args={[0.5, 24, 24]} />
        <meshStandardMaterial color="#FDE68A" roughness={0.6} />
      </mesh>
      {/* head */}
      <group ref={head} position={[0, 0.62, 0.05]}>
        <mesh>
          <sphereGeometry args={[0.42, 32, 32]} />
          <meshStandardMaterial color="#16A34A" roughness={0.5} />
        </mesh>
        {/* eyes */}
        <mesh ref={eyeL} position={[-0.16, 0.08, 0.36]}>
          <sphereGeometry args={[0.075, 16, 16]} />
          <meshStandardMaterial color="#FFFFFF" />
        </mesh>
        <mesh ref={eyeR} position={[0.16, 0.08, 0.36]}>
          <sphereGeometry args={[0.075, 16, 16]} />
          <meshStandardMaterial color="#FFFFFF" />
        </mesh>
        <mesh position={[-0.16, 0.08, 0.42]}>
          <sphereGeometry args={[0.035, 12, 12]} />
          <meshStandardMaterial color="#1F1A17" />
        </mesh>
        <mesh position={[0.16, 0.08, 0.42]}>
          <sphereGeometry args={[0.035, 12, 12]} />
          <meshStandardMaterial color="#1F1A17" />
        </mesh>
        {/* beak */}
        <mesh ref={beak} position={[0, -0.06, 0.42]} rotation={[0.04, 0, 0]}>
          <coneGeometry args={[0.11, 0.24, 16]} />
          <meshStandardMaterial color="#F59E0B" roughness={0.4} />
        </mesh>
        {/* crest */}
        <mesh position={[0, 0.4, 0]} rotation={[0.2, 0, 0]}>
          <coneGeometry args={[0.08, 0.22, 12]} />
          <meshStandardMaterial color="#F59E0B" />
        </mesh>
      </group>
      {/* wings */}
      <mesh ref={wingL} position={[-0.62, 0.05, 0]} rotation={[0, 0, 0.5]}>
        <sphereGeometry args={[0.3, 16, 16]} />
        <meshStandardMaterial color="#15803D" />
      </mesh>
      <mesh ref={wingR} position={[0.62, 0.05, 0]} rotation={[0, 0, -0.5]}>
        <sphereGeometry args={[0.3, 16, 16]} />
        <meshStandardMaterial color="#15803D" />
      </mesh>
      {/* tail */}
      <mesh position={[0, -0.55, -0.35]} rotation={[0.7, 0, 0]}>
        <coneGeometry args={[0.16, 0.6, 12]} />
        <meshStandardMaterial color="#15803D" />
      </mesh>
      {/* feet */}
      <mesh position={[-0.18, -0.72, 0.1]}>
        <cylinderGeometry args={[0.04, 0.04, 0.18, 8]} />
        <meshStandardMaterial color="#F59E0B" />
      </mesh>
      <mesh position={[0.18, -0.72, 0.1]}>
        <cylinderGeometry args={[0.04, 0.04, 0.18, 8]} />
        <meshStandardMaterial color="#F59E0B" />
      </mesh>
    </group>
  );
}

export default function Mitthu3D({ speaking = false }: { speaking?: boolean }) {
  return (
    <Canvas
      camera={{ position: [0, 0.2, 3.4], fov: 38 }}
      dpr={[1, 1.5]}
      gl={{ antialias: true, alpha: true }}
      style={{ width: "100%", height: "100%" }}
    >
      <ambientLight intensity={0.9} />
      <directionalLight position={[3, 4, 5]} intensity={1.6} />
      <directionalLight position={[-3, 1, -2]} intensity={0.5} color="#FDE68A" />
      <Parrot speaking={speaking} />
    </Canvas>
  );
}
