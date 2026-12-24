import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useCursor } from "@react-three/drei";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { Mesh, MeshStandardMaterial, Plane, Vector3 } from "three";
import type { Group } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { CONCEPT_SETTINGS } from "@/constants/concepts";
import { SCARF_COLOR } from "@/constants/scene";
import { usePlayerMovement } from "@/hooks/usePlayerMovement";
import { setupGltfLoader } from "@/lib/gltf";
import SantaHat from "@/models/usagi/SantaHat";
import { EAR_CUT_Y } from "@/models/usagi/santaHatShape";
import usagiModelUrl from "@/models/usagi/usagi_mobile.glb?url";
import type { Concept } from "@/types/scene";

/** 모델의 원점이 몸 가운데에 있어, 발이 바닥에 닿도록 올리는 높이. */
const FOOT_OFFSET = 1;
/** 모자 속의 귀를 자르는 면. 모델의 좌표로 적는다. */
const LOCAL_EAR_CUT = new Plane(new Vector3(0, -1, 0), EAR_CUT_Y);
/** 누른 채 이만큼(픽셀) 넘게 움직였으면 화면을 돌린 것으로 본다. */
const CLICK_TOLERANCE = 5;

interface UsagiProps {
  concept: Concept;
  onClick: () => void;
}

export default function Usagi({ concept, onClick }: UsagiProps) {
  const gl = useThree((state) => state.gl);
  const { scene } = useLoader(GLTFLoader, usagiModelUrl, (loader) => setupGltfLoader(loader, gl));
  const [hovered, setHovered] = useState(false);
  useCursor(hovered);

  const groupRef = useRef<Group>(null);
  usePlayerMovement(groupRef, concept);
  const modelRef = useRef<Group>(null);
  const earCut = useMemo(() => LOCAL_EAR_CUT.clone(), []);

  useLayoutEffect(() => {
    scene.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.castShadow = true;
      if (object.material instanceof MeshStandardMaterial) {
        object.material.clippingPlanes = [earCut];
        object.material.clipShadows = true;
      }
    });
  }, [scene, earCut]);

  // 자르는 면은 월드 좌표를 쓰므로, 스노우볼이 흔들려도 모델을 따라가게 한다.
  // 캔버스의 localClippingEnabled가 켜져 있어야 한다.
  useFrame(() => {
    const model = modelRef.current;
    if (!model) return;
    model.updateWorldMatrix(true, false);
    earCut.copy(LOCAL_EAR_CUT).applyMatrix4(model.matrixWorld);
  });

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta <= CLICK_TOLERANCE) onClick();
  };

  return (
    <group
      ref={groupRef}
      position={CONCEPT_SETTINGS[concept].usagi}
      onClick={handleClick}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      <group ref={modelRef} position-y={FOOT_OFFSET}>
        <primitive object={scene} />
        <SantaHat />
        <Scarf />
      </group>
    </group>
  );
}

/** 머리와 몸 사이에 두르는 목도리. */
function Scarf() {
  return (
    <group position-y={-0.45}>
      <mesh rotation-x={Math.PI / 2} castShadow>
        <torusGeometry args={[0.34, 0.075, 16, 48]} />
        <meshStandardMaterial color={SCARF_COLOR} roughness={0.95} />
      </mesh>
      <mesh position={[0.17, -0.18, 0.37]} rotation={[-0.08, 0.35, 0.12]} castShadow>
        <boxGeometry args={[0.13, 0.32, 0.05]} />
        <meshStandardMaterial color={SCARF_COLOR} roughness={0.95} />
      </mesh>
    </group>
  );
}
