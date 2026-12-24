import { useLayoutEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { MathUtils, Matrix4 } from "three";
import type { BufferAttribute, InstancedMesh } from "three";
import { BULB_COLORS, GOLD_COLOR, MAX_FRAME_SECONDS, SCARF_COLOR, SNOW_COLOR, TREE_COLOR } from "@/constants/scene";
import { createWoodTexture } from "@/lib/woodTexture";
import { useSceneStore } from "@/stores/useSceneStore";
import type { Vector3Tuple } from "@/types/scene";
import { ShadowThrottle } from "@/viewport/AdaptiveQuality";
import Confetti from "@/viewport/Confetti";
import Fire from "@/viewport/Fire";
import Glow from "@/viewport/Glow";

const WALL_Z = -3.2;
const COLORS = {
  floor: "#6b3b25",
  wall: "#8f4636",
  stone: "#cbb49a",
  mantel: "#5b2f1d",
  hearth: "#1c0c0a",
  frame: "#f0dcc0",
  night: "#1f3f73",
} as const;
const FIREPLACE: Vector3Tuple = [-0.95, 0, WALL_Z + 0.5];
const WINDOW: Vector3Tuple = [2.75, 4.5, WALL_Z + 0.06];
const WINDOW_SIZE = { width: 1.9, height: 2.3 } as const;
const WINDOW_FLAKES = 45;
const CANDLES = [
  { x: -1.35, height: 0.5 },
  { x: -1.1, height: 0.34 },
  { x: 1.25, height: 0.42 },
] as const;
/** 벽 위쪽에 늘어뜨린 전구 줄. */
const GARLAND = { y: 7, sag: 0.55, span: 3, swags: 4, bulbsPerSwag: 10 } as const;
const STOCKING_XS = [-0.75, 0, 0.75] as const;

interface RoomStageProps {
  children: ReactNode;
}

/** 벽난로가 있는 거실. */
export default function RoomStage({ children }: RoomStageProps) {
  const woodTexture = useMemo(createWoodTexture, []);

  return (
    <>
      <ShadowThrottle />
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[30, 44]} />
        <meshStandardMaterial color={COLORS.floor} map={woodTexture} roughness={0.6} />
      </mesh>
      <mesh position={[0, 8, WALL_Z]} receiveShadow>
        <planeGeometry args={[30, 16]} />
        <meshStandardMaterial color={COLORS.wall} roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.14, WALL_Z + 0.05]}>
        <boxGeometry args={[30, 0.28, 0.1]} />
        <meshStandardMaterial color={COLORS.frame} roughness={0.7} />
      </mesh>
      <mesh position={[0.2, 0.02, 1.2]} rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[2.6, 64]} />
        <meshStandardMaterial color={SCARF_COLOR} roughness={1} />
      </mesh>
      <mesh position={[0.2, 0.03, 1.2]} rotation-x={-Math.PI / 2} receiveShadow>
        <ringGeometry args={[2.2, 2.32, 64]} />
        <meshStandardMaterial color={COLORS.frame} roughness={1} />
      </mesh>
      <Fireplace />
      <Wreath />
      <Garland />
      <WindowFrame />
      {children}
      <Confetti />
    </>
  );
}

function Fireplace() {
  return (
    <group position={FIREPLACE}>
      {[-1.2, 1.2].map((x) => (
        <mesh key={x} position={[x, 1.2, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.6, 2.4, 0.9]} />
          <meshStandardMaterial color={COLORS.stone} roughness={0.95} />
        </mesh>
      ))}
      <mesh position={[0, 2.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.8, 0.7, 0.9]} />
        <meshStandardMaterial color={COLORS.stone} roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.85, -0.4]}>
        <boxGeometry args={[1.8, 1.7, 0.1]} />
        <meshStandardMaterial color={COLORS.hearth} roughness={1} />
      </mesh>
      <RoundedBox args={[3.4, 0.24, 1.2]} radius={0.05} position={[0, 2.52, 0.05]} castShadow receiveShadow>
        <meshStandardMaterial color={COLORS.mantel} roughness={0.6} />
      </RoundedBox>
      {STOCKING_XS.map((x) => (
        <Stocking key={x} x={x} />
      ))}
      {CANDLES.map((candle) => (
        <Candle key={candle.x} {...candle} />
      ))}
      <Fire />
    </group>
  );
}

interface StockingProps {
  x: number;
}

function Stocking({ x }: StockingProps) {
  return (
    <group position={[x, 2.1, 0.55]}>
      <RoundedBox args={[0.24, 0.5, 0.12]} radius={0.05} castShadow>
        <meshStandardMaterial color={SCARF_COLOR} roughness={1} />
      </RoundedBox>
      <RoundedBox args={[0.4, 0.2, 0.12]} radius={0.06} position={[0.08, -0.24, 0]} castShadow>
        <meshStandardMaterial color={SCARF_COLOR} roughness={1} />
      </RoundedBox>
      <RoundedBox args={[0.3, 0.14, 0.17]} radius={0.05} position={[0, 0.24, 0]} castShadow>
        <meshStandardMaterial color={SNOW_COLOR} roughness={1} />
      </RoundedBox>
    </group>
  );
}

/** 눈 쌓인 밤이 내다보이는 창문. */
function WindowFrame() {
  return (
    <group position={WINDOW}>
      <mesh>
        <planeGeometry args={[WINDOW_SIZE.width, WINDOW_SIZE.height]} />
        <meshBasicMaterial color={COLORS.night} />
      </mesh>
      <mesh position={[0, -0.95, 0.02]}>
        <planeGeometry args={[1.9, 0.4]} />
        <meshBasicMaterial color={SNOW_COLOR} />
      </mesh>
      <WindowSnow />
      {[-1, 0, 1].map((side) => (
        <mesh key={`v${side}`} position={[side * 0.95, 0, 0.06]} castShadow>
          <boxGeometry args={[side === 0 ? 0.07 : 0.14, 2.44, 0.12]} />
          <meshStandardMaterial color={COLORS.frame} roughness={0.7} />
        </mesh>
      ))}
      {[-1, 0, 1].map((side) => (
        <mesh key={`h${side}`} position={[0, side * 1.15, 0.06]} castShadow>
          <boxGeometry args={[2.04, side === 0 ? 0.07 : 0.14, 0.12]} />
          <meshStandardMaterial color={COLORS.frame} roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

/** 창밖으로 내리는 눈. */
function WindowSnow() {
  const snowing = useSceneStore((state) => state.snowing);
  const positionRef = useRef<BufferAttribute>(null);
  const positions = useMemo(() => {
    const result = new Float32Array(WINDOW_FLAKES * 3);
    for (let offset = 0; offset < result.length; offset += 3) {
      result[offset] = MathUtils.randFloatSpread(WINDOW_SIZE.width);
      result[offset + 1] = MathUtils.randFloatSpread(WINDOW_SIZE.height);
      result[offset + 2] = 0.03;
    }
    return result;
  }, []);

  useFrame((_, delta) => {
    if (!positionRef.current || !snowing) return;
    const seconds = Math.min(delta, MAX_FRAME_SECONDS);
    for (let offset = 1; offset < positions.length; offset += 3) {
      // 눈송이마다 조금씩 다른 빠르기로 내린다.
      positions[offset] -= (0.25 + (offset % 7) * 0.04) * seconds;
      if (positions[offset] < -WINDOW_SIZE.height / 2) positions[offset] += WINDOW_SIZE.height;
    }
    positionRef.current.needsUpdate = true;
  });

  return (
    <points visible={snowing} frustumCulled={false} raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute ref={positionRef} attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color={SNOW_COLOR} size={0.05} />
    </points>
  );
}

interface CandleProps {
  x: number;
  height: number;
}

/** 벽난로 선반 위의 촛불. */
function Candle({ x, height }: CandleProps) {
  return (
    <group position={[x, 2.64, 0.2]}>
      <mesh position-y={height / 2} castShadow>
        <cylinderGeometry args={[0.075, 0.075, height, 20]} />
        <meshStandardMaterial color={COLORS.frame} roughness={0.8} />
      </mesh>
      <mesh position-y={height + 0.08} scale={[0.6, 1.3, 0.6]}>
        <sphereGeometry args={[0.06, 12, 12]} />
        <meshBasicMaterial color="#ffd48a" />
      </mesh>
      <Glow position={[0, height + 0.08, 0.05]} color="#ffb04d" size={0.8} opacity={0.45} />
    </group>
  );
}

/** 벽난로 위에 건 리스. */
function Wreath() {
  return (
    <group position={[FIREPLACE[0], 4.4, WALL_Z + 0.2]}>
      <mesh castShadow>
        <torusGeometry args={[0.62, 0.17, 12, 48]} />
        <meshStandardMaterial color={TREE_COLOR} roughness={1} flatShading />
      </mesh>
      {Array.from({ length: 10 }, (_, index) => {
        const angle = (index / 10) * Math.PI * 2;
        return (
          <mesh key={index} position={[Math.cos(angle) * 0.62, Math.sin(angle) * 0.62, 0.16]}>
            <sphereGeometry args={[0.055, 14, 12]} />
            <meshStandardMaterial color={index % 2 === 0 ? SCARF_COLOR : GOLD_COLOR} roughness={0.35} />
          </mesh>
        );
      })}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.16, -0.62, 0.2]} rotation-z={side * 0.35} scale={[1, 0.65, 0.5]}>
          <torusGeometry args={[0.14, 0.05, 10, 24]} />
          <meshStandardMaterial color={SCARF_COLOR} roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

/** 색깔마다 한 번에 그리는 벽의 전구 줄. */
function Garland() {
  return BULB_COLORS.map((color, index) => <GarlandBulbs key={color} color={color} colorIndex={index} />);
}

interface GarlandBulbsProps {
  color: string;
  colorIndex: number;
}

function GarlandBulbs({ color, colorIndex }: GarlandBulbsProps) {
  const lightsOn = useSceneStore((state) => state.lightsOn);
  const meshRef = useRef<InstancedMesh>(null);
  const count = (GARLAND.swags * GARLAND.bulbsPerSwag) / BULB_COLORS.length;

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const matrix = new Matrix4();
    for (let index = 0; index < count; index += 1) {
      const progress = (index * BULB_COLORS.length + colorIndex) / GARLAND.bulbsPerSwag;
      const x = (progress - GARLAND.swags / 2) * GARLAND.span;
      const y = GARLAND.y - Math.sin((progress % 1) * Math.PI) * GARLAND.sag;
      mesh.setMatrixAt(index, matrix.makeTranslation(x, y, WALL_Z + 0.12));
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [colorIndex, count]);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <sphereGeometry args={[0.075, 14, 12]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={lightsOn ? 2 : 0} roughness={0.3} />
    </instancedMesh>
  );
}
