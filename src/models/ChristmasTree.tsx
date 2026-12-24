import { useLayoutEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { DoubleSide, Matrix4, Shape } from "three";
import type { InstancedMesh, MeshStandardMaterial } from "three";
import {
  BULB_COLORS,
  BULB_RADIUS,
  BULB_RING_HEIGHTS,
  BULB_SPACING,
  BULB_TWINKLE,
  GOLD_COLOR,
  STAR_Y,
  TREE_LIGHT_STEPS,
  TREE_TIERS,
  TRUNK_COLOR,
} from "@/constants/scene";
import { TIER_GEOMETRIES } from "@/models/treeGeometry";
import { useSceneStore } from "@/stores/useSceneStore";
import type { Vector3Tuple } from "@/types/scene";
import { placeBulbs } from "@/utils/treeLayout";
import Glow from "@/viewport/Glow";

const BULB_GROUPS = placeBulbs(TREE_TIERS, BULB_RING_HEIGHTS, BULB_SPACING, BULB_COLORS.length);
/** 불을 켠 단계마다 색깔별로 보이는 전구의 수. 전구는 아래 단부터 차례로 놓여 있다. */
const LIT_BULB_COUNTS = Array.from({ length: TREE_LIGHT_STEPS + 1 }, (_, steps) =>
  placeBulbs(TREE_TIERS.slice(0, steps), BULB_RING_HEIGHTS, BULB_SPACING, BULB_COLORS.length).map(
    (positions) => positions.length,
  ),
);
const STAR_SHAPE = createStarShape(0.32, 0.14);
const STAR_EXTRUDE = { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 };

interface ChristmasTreeProps {
  /** 아래부터 불을 켠 단계. `TREE_LIGHT_STEPS`면 별까지 모두 켜진다. */
  litSteps: number;
}

export default function ChristmasTree({ litSteps }: ChristmasTreeProps) {
  return (
    <group>
      <mesh position-y={0.35} castShadow>
        <cylinderGeometry args={[0.2, 0.26, 0.7, 16]} />
        <meshStandardMaterial color={TRUNK_COLOR} roughness={0.9} />
      </mesh>
      {TIER_GEOMETRIES.map((geometry) => (
        <mesh key={geometry.uuid} geometry={geometry} castShadow receiveShadow>
          <meshStandardMaterial vertexColors side={DoubleSide} roughness={0.85} />
        </mesh>
      ))}
      {BULB_COLORS.map((color, index) => (
        <BulbGroup
          key={color}
          color={color}
          positions={BULB_GROUPS[index]}
          visibleCount={LIT_BULB_COUNTS[litSteps][index]}
          phase={(index / BULB_COLORS.length) * Math.PI * 2}
        />
      ))}
      <Star lit={litSteps === TREE_LIGHT_STEPS} />
    </group>
  );
}

interface BulbGroupProps {
  color: string;
  positions: Vector3Tuple[];
  visibleCount: number;
  /** 색마다 깜빡이는 때를 어긋나게 한다 (라디안). */
  phase: number;
}

/** 같은 색 전구 묶음. 재질 하나를 함께 써서 한 번에 깜빡인다. */
function BulbGroup({ color, positions, visibleCount, phase }: BulbGroupProps) {
  const lightsOn = useSceneStore((state) => state.lightsOn);
  const meshRef = useRef<InstancedMesh>(null);
  const materialRef = useRef<MeshStandardMaterial>(null);

  // 전구는 움직이지 않으므로 자리를 한 번만 쓴다.
  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const matrix = new Matrix4();
    positions.forEach((position, index) => mesh.setMatrixAt(index, matrix.makeTranslation(...position)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [positions]);

  useLayoutEffect(() => {
    if (meshRef.current) meshRef.current.count = visibleCount;
  }, [visibleCount]);

  useFrame(({ clock }) => {
    if (!materialRef.current) return;
    const twinkle = BULB_TWINKLE.base + Math.sin(clock.elapsedTime * BULB_TWINKLE.speed + phase) * BULB_TWINKLE.amplitude;
    materialRef.current.emissiveIntensity = lightsOn ? twinkle : 0;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, positions.length]}>
      <sphereGeometry args={[BULB_RADIUS, 16, 12]} />
      <meshStandardMaterial ref={materialRef} color={color} emissive={color} roughness={0.3} />
    </instancedMesh>
  );
}

interface StarProps {
  lit: boolean;
}

function Star({ lit }: StarProps) {
  const lightsOn = useSceneStore((state) => state.lightsOn) && lit;

  return (
    <>
      <mesh position-y={STAR_Y}>
        <extrudeGeometry args={[STAR_SHAPE, STAR_EXTRUDE]} />
        <meshStandardMaterial color={GOLD_COLOR} emissive={GOLD_COLOR} emissiveIntensity={lightsOn ? 1.6 : 0} roughness={0.35} />
      </mesh>
      {lightsOn && <Glow position={[0, STAR_Y, 0.1]} color={GOLD_COLOR} size={2.2} />}
    </>
  );
}

function createStarShape(outerRadius: number, innerRadius: number): Shape {
  const shape = new Shape();
  for (let point = 0; point < 10; point += 1) {
    const radius = point % 2 === 0 ? outerRadius : innerRadius;
    const angle = Math.PI / 2 + (point * Math.PI) / 5;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (point === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}
