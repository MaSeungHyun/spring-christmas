import { lazy, Suspense } from "react";
import type { ComponentType, ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import { CONCEPT_SETTINGS } from "@/constants/concepts";
import { BLOOM_ENABLED, MAX_DPR, MIN_DPR } from "@/constants/quality";
import { CAMERA_FOV } from "@/constants/scene";
import { useSceneStore } from "@/stores/useSceneStore";
import type { Concept } from "@/types/scene";
import { AdaptiveResolution } from "@/viewport/AdaptiveQuality";
import CameraControls from "@/viewport/CameraControls";
import ConceptProps from "@/viewport/ConceptProps";
import SceneLights from "@/viewport/SceneLights";
import GlobeStage from "@/viewport/stages/GlobeStage";

// 쓰지 않는 장면과 효과는 휴대폰이 내려받지 않게 따로 나눈다.
const Bloom = lazy(() => import("@/viewport/Bloom"));
const ForestStage = lazy(() => import("@/viewport/stages/ForestStage"));
const RoomStage = lazy(() => import("@/viewport/stages/RoomStage"));

const STAGES: Record<Concept, ComponentType<{ children: ReactNode }>> = {
  globe: GlobeStage,
  forest: ForestStage,
  room: RoomStage,
};

export default function SceneCanvas() {
  const concept = useSceneStore((state) => state.concept);
  const { background, fog } = CONCEPT_SETTINGS[concept];
  const Stage = STAGES[concept];

  return (
    <Canvas
      shadows="percentage"
      dpr={[MIN_DPR, MAX_DPR]}
      camera={{ fov: CAMERA_FOV }}
      gl={{ localClippingEnabled: true, powerPreference: "high-performance" }}
    >
      <AdaptiveResolution />
      <color attach="background" args={[background]} />
      <fog attach="fog" args={[background, fog.near, fog.far]} />
      <CameraControls concept={concept} />
      <SceneLights concept={concept} />
      <Suspense fallback={null}>
        <Stage>
          <ConceptProps concept={concept} />
        </Stage>
      </Suspense>
      <Suspense fallback={null}>{BLOOM_ENABLED && <Bloom />}</Suspense>
    </Canvas>
  );
}
