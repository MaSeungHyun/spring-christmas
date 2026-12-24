import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import { Stars } from "@react-three/drei";
import { MathUtils, Object3D } from "three";
import type { BufferGeometry, InstancedMesh } from "three";
import { PINE_COUNT, STAR_COUNT } from "@/constants/quality";
import { SNOW_COLOR, TREE_LIGHT_STEPS } from "@/constants/scene";
import { useCelebrationEffect } from "@/hooks/useCelebrationEffect";
import StreetLamp from "@/models/StreetLamp";
import { SMALL_TIER_GEOMETRIES } from "@/models/treeGeometry";
import { useSceneStore } from "@/stores/useSceneStore";
import { ShadowThrottle } from "@/viewport/AdaptiveQuality";
import Aurora from "@/viewport/Aurora";
import Fireworks from "@/viewport/Fireworks";
import Glow from "@/viewport/Glow";
import Snowfall from "@/viewport/Snowfall";

const GROUND_RADIUS = 70;
/** 카메라가 도는 자리(16)보다 바깥에만 나무를 세운다. */
const PINE_DISTANCE = { min: 19, max: 36 } as const;
const PINE_SCALE = { min: 1.3, max: 2.7 } as const;
const PINE_SEED = 20261224;
const MOUNDS = [
  { x: -4.6, z: -3.2, radius: 3, height: 0.7 },
  { x: 5, z: -4, radius: 3.6, height: 0.9 },
  { x: 0.5, z: -7, radius: 4, height: 0.8 },
] as const;

interface ForestStageProps {
  children: ReactNode;
}

/** 오로라가 뜬 숲속 빈터. 축하할 때마다 트리에 불이 하나씩 켜지고, 다 켜지면 불꽃이 터진다. */
export default function ForestStage({ children }: ForestStageProps) {
  const snowing = useSceneStore((state) => state.snowing);
  const lightNextStep = useSceneStore((state) => state.lightNextStep);
  const launchRef = useRef(false);
  useCelebrationEffect(() => {
    lightNextStep();
    if (useSceneStore.getState().litSteps === TREE_LIGHT_STEPS) launchRef.current = true;
  });

  return (
    <>
      <ShadowThrottle />
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[GROUND_RADIUS, 64]} />
        <meshStandardMaterial color={SNOW_COLOR} roughness={1} />
      </mesh>
      {MOUNDS.map(({ x, z, radius, height }) => (
        <mesh key={x} position={[x, 0, z]} scale={[radius, height, radius]} receiveShadow>
          <sphereGeometry args={[1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color={SNOW_COLOR} roughness={1} />
        </mesh>
      ))}
      {children}
      <group position={[-2.3, 0, 0.6]} scale={1.9}>
        <StreetLamp />
      </group>
      {SMALL_TIER_GEOMETRIES.map((geometry) => (
        <PineTier key={geometry.uuid} geometry={geometry} />
      ))}
      <mesh position={[9, 19, -44]}>
        <sphereGeometry args={[2.2, 32, 24]} />
        <meshBasicMaterial color="#fff4d8" fog={false} />
      </mesh>
      <Glow position={[9, 19, -44]} color="#fff0c8" size={14} opacity={0.4} />
      <Aurora />
      <Stars radius={60} depth={30} count={STAR_COUNT} factor={3} fade speed={0.5} />
      <Fireworks launchRef={launchRef} />
      {snowing && <Snowfall />}
    </>
  );
}

interface PineTierProps {
  geometry: BufferGeometry;
}

/** 모든 나무의 같은 단을 한 번에 그린다. 씨앗이 같아 단마다 자리가 맞는다. */
function PineTier({ geometry }: PineTierProps) {
  const meshRef = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new Object3D();
    MathUtils.seededRandom(PINE_SEED);
    for (let index = 0; index < PINE_COUNT; index += 1) {
      const angle = MathUtils.seededRandom() * Math.PI * 2;
      const distance = MathUtils.lerp(PINE_DISTANCE.min, PINE_DISTANCE.max, MathUtils.seededRandom());
      dummy.position.set(Math.cos(angle) * distance, 0, Math.sin(angle) * distance);
      dummy.rotation.y = angle;
      dummy.scale.setScalar(MathUtils.lerp(PINE_SCALE.min, PINE_SCALE.max, MathUtils.seededRandom()));
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);

  return (
    <instancedMesh ref={meshRef} args={[geometry, undefined, PINE_COUNT]}>
      <meshStandardMaterial vertexColors roughness={0.95} />
    </instancedMesh>
  );
}
