"use client";

import { useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  ContactShadows,
  Float,
  RoundedBox,
  Sparkles,
} from "@react-three/drei";

type GiftProps = { animate: boolean };

function Gift({ animate }: GiftProps) {
  const ref = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    if (!ref.current || !animate) return;
    ref.current.rotation.y += delta * 0.3;
    const targetX = state.pointer.x * 0.35;
    const targetTilt = -state.pointer.y * 0.25;
    ref.current.position.x = THREE.MathUtils.lerp(
      ref.current.position.x,
      targetX,
      0.05,
    );
    ref.current.rotation.x = THREE.MathUtils.lerp(
      ref.current.rotation.x,
      targetTilt,
      0.05,
    );
  });

  const ribbon = "#ff5c8a";

  return (
    <Float
      speed={animate ? 1.6 : 0}
      rotationIntensity={0.25}
      floatIntensity={0.9}
    >
      <group ref={ref}>
        {/* Box body */}
        <RoundedBox
          args={[1.6, 1.3, 1.6]}
          radius={0.08}
          smoothness={4}
          position={[0, -0.15, 0]}
        >
          <meshPhysicalMaterial
            color="#6d5dfc"
            roughness={0.28}
            metalness={0.15}
            clearcoat={0.8}
            clearcoatRoughness={0.2}
          />
        </RoundedBox>

        {/* Lid */}
        <RoundedBox
          args={[1.78, 0.36, 1.78]}
          radius={0.06}
          smoothness={4}
          position={[0, 0.68, 0]}
        >
          <meshPhysicalMaterial
            color="#8b78ff"
            roughness={0.25}
            metalness={0.15}
            clearcoat={0.8}
          />
        </RoundedBox>

        {/* Ribbons */}
        <mesh position={[0, 0.2, 0]}>
          <boxGeometry args={[0.26, 1.74, 1.8]} />
          <meshStandardMaterial color={ribbon} roughness={0.45} />
        </mesh>
        <mesh position={[0, 0.2, 0]}>
          <boxGeometry args={[1.8, 1.74, 0.26]} />
          <meshStandardMaterial color={ribbon} roughness={0.45} />
        </mesh>

        {/* Bow */}
        <mesh position={[-0.3, 1.08, 0]} rotation={[0, 0.35, 0.15]}>
          <torusGeometry args={[0.22, 0.08, 16, 32]} />
          <meshStandardMaterial color={ribbon} roughness={0.4} />
        </mesh>
        <mesh position={[0.3, 1.08, 0]} rotation={[0, -0.35, -0.15]}>
          <torusGeometry args={[0.22, 0.08, 16, 32]} />
          <meshStandardMaterial color={ribbon} roughness={0.4} />
        </mesh>
        <mesh position={[0, 1.0, 0]}>
          <sphereGeometry args={[0.13, 24, 24]} />
          <meshStandardMaterial color={ribbon} roughness={0.4} />
        </mesh>
      </group>
    </Float>
  );
}

type BalloonProps = {
  position: [number, number, number];
  color: string;
  speed: number;
  animate: boolean;
};

function Balloon({ position, color, speed, animate }: BalloonProps) {
  return (
    <Float
      speed={animate ? speed : 0}
      rotationIntensity={0.35}
      floatIntensity={1.4}
    >
      <group position={position}>
        <mesh scale={[0.5, 0.62, 0.5]}>
          <sphereGeometry args={[1, 32, 32]} />
          <meshPhysicalMaterial
            color={color}
            roughness={0.15}
            metalness={0.05}
            clearcoat={1}
            clearcoatRoughness={0.1}
          />
        </mesh>
        <mesh position={[0, -0.68, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.08, 0.14, 8]} />
          <meshStandardMaterial color={color} />
        </mesh>
        <mesh position={[0, -1.4, 0]}>
          <cylinderGeometry args={[0.006, 0.006, 1.4, 6]} />
          <meshStandardMaterial color="#d1d5db" />
        </mesh>
      </group>
    </Float>
  );
}

function Orb({
  position,
  color,
  size,
  animate,
}: {
  position: [number, number, number];
  color: string;
  size: number;
  animate: boolean;
}) {
  return (
    <Float speed={animate ? 2 : 0} rotationIntensity={0} floatIntensity={2}>
      <mesh position={position}>
        <sphereGeometry args={[size, 24, 24]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.6}
          roughness={0.3}
        />
      </mesh>
    </Float>
  );
}

/** Scales the whole scene to fit narrow viewports (phones). */
function ResponsiveRig({ children }: { children: React.ReactNode }) {
  const { viewport } = useThree();
  const scale = Math.min(1, viewport.width / 6.5);
  return <group scale={scale}>{children}</group>;
}

export default function HeroScene({ animate = true }: { animate?: boolean }) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0.4, 7], fov: 38 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      frameloop={animate ? "always" : "demand"}
      aria-hidden
      style={{ background: "transparent" }}
    >
      <ambientLight intensity={0.55} />
      <directionalLight position={[4, 6, 5]} intensity={1.6} color="#ffffff" />
      <pointLight position={[-5, -2, 3]} intensity={18} color="#ff5c8a" />
      <pointLight position={[5, 3, -3]} intensity={14} color="#6d5dfc" />
      <pointLight position={[0, 4, 2]} intensity={6} color="#ffd166" />

      <ResponsiveRig>
        <Gift animate={animate} />

        <Balloon position={[-2.4, 1.1, -0.8]} color="#ff5c8a" speed={1.4} animate={animate} />
        <Balloon position={[2.5, 1.5, -1.2]} color="#ffd166" speed={1.1} animate={animate} />
        <Balloon position={[2.0, -0.9, 0.6]} color="#8b78ff" speed={1.7} animate={animate} />
        <Balloon position={[-2.1, -1.0, 0.8]} color="#5eead4" speed={1.3} animate={animate} />

        <Orb position={[-1.4, 2.2, -1.5]} color="#ffd166" size={0.1} animate={animate} />
        <Orb position={[1.6, 2.4, -0.6]} color="#ff9bb8" size={0.08} animate={animate} />
        <Orb position={[0.4, -2.1, 1.2]} color="#c9c3ff" size={0.09} animate={animate} />

        <Sparkles
          count={animate ? 140 : 40}
          scale={[9, 6, 4]}
          size={3}
          speed={animate ? 0.5 : 0}
          opacity={0.7}
          color="#ffe08a"
        />

        <ContactShadows
          position={[0, -2.1, 0]}
          opacity={0.45}
          scale={9}
          blur={2.6}
          far={3.5}
          color="#1b1740"
        />
      </ResponsiveRig>
    </Canvas>
  );
}
