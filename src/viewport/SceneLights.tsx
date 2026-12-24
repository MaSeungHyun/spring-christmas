import { Environment, Lightformer } from "@react-three/drei";
import { CONCEPT_SETTINGS } from "@/constants/concepts";
import { ENVIRONMENT_RESOLUTION, SHADOW_MAP_SIZE } from "@/constants/quality";
import { GOLD_COLOR, NIGHT_COLOR, SNOW_COLOR, TREE_LIGHT_STEPS } from "@/constants/scene";
import { useSceneStore } from "@/stores/useSceneStore";
import type { Concept } from "@/types/scene";

interface SceneLightsProps {
  concept: Concept;
}

/** 하늘빛과 주된 빛, 금속에 비치는 반사, 전구가 켜졌을 때 트리 둘레로 번지는 빛. */
export default function SceneLights({ concept }: SceneLightsProps) {
  const lightsOn = useSceneStore((state) => state.lightsOn);
  const litSteps = useSceneStore((state) => state.litSteps);
  const litRatio = concept === "forest" ? litSteps / TREE_LIGHT_STEPS : 1;
  const { light, tree } = CONCEPT_SETTINGS[concept];

  return (
    <>
      <hemisphereLight args={[SNOW_COLOR, NIGHT_COLOR, light.sky]} />
      <directionalLight
        position={[5, 8, 6]}
        intensity={light.sun}
        castShadow
        shadow-mapSize={[SHADOW_MAP_SIZE, SHADOW_MAP_SIZE]}
        shadow-normalBias={0.03}
      />
      {/* 빛의 개수가 바뀌면 재질을 다시 컴파일하므로 없애지 않고 밝기만 0으로 둔다. */}
      <pointLight
        position={[tree[0] - 1.8, 2.6, tree[2] + 3.4]}
        color={GOLD_COLOR}
        intensity={lightsOn ? 14 * litRatio : 0}
        distance={9}
      />
      <Environment resolution={ENVIRONMENT_RESOLUTION} frames={1} environmentIntensity={0.35}>
        <Lightformer position={[-5, 5, 5]} scale={[4, 4, 1]} intensity={3} color="#ffe2b8" target={[0, 0, 0]} />
        <Lightformer position={[6, 3, 2]} scale={[2, 6, 1]} intensity={2} color="#b8d4ff" target={[0, 0, 0]} />
      </Environment>
    </>
  );
}
