import { useLayoutEffect, useRef } from "react";
import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Vector3 } from "three";
import { CONCEPT_SETTINGS } from "@/constants/concepts";
import {
  CAMERA_MIN_DISTANCE,
  CAMERA_MAX_POLAR_ANGLE,
  INTRO,
  MAX_FRAME_SECONDS,
} from "@/constants/scene";
import { PREFERS_REDUCED_MOTION } from "@/lib/device";
import type { Concept } from "@/types/scene";

const UP = new Vector3(0, 1, 0);

interface CameraControlsProps {
  concept: Concept;
}

/** 멀리서 돌아 들어와 장면 앞에 멈추고, 그 뒤로는 마우스로 돌려 본다. */
export default function CameraControls({ concept }: CameraControlsProps) {
  const get = useThree((state) => state.get);
  const { position, target, maxAzimuth, maxDistance, fitAspect } = CONCEPT_SETTINGS[concept].camera;
  const introSeconds = useRef(0);
  const center = useRef(new Vector3());
  const restOffset = useRef(new Vector3());

  useLayoutEffect(() => {
    const { camera, size } = get();
    const fit = Math.max(1, (fitAspect * size.height) / size.width);
    center.current.set(...target);
    restOffset.current.set(...position).sub(center.current).multiplyScalar(fit);
    camera.position.copy(center.current).add(restOffset.current);
    camera.lookAt(center.current);
    introSeconds.current = PREFERS_REDUCED_MOTION ? INTRO.seconds : 0;
  }, [get, position, target, fitAspect]);

  useFrame(({ camera }, delta) => {
    if (introSeconds.current >= INTRO.seconds) return;
    introSeconds.current += Math.min(delta, MAX_FRAME_SECONDS);
    const progress = Math.min(introSeconds.current / INTRO.seconds, 1);
    const remaining = (1 - progress) ** 3;
    camera.position
      .copy(restOffset.current)
      .multiplyScalar(1 + (INTRO.distanceScale - 1) * remaining)
      .applyAxisAngle(UP, INTRO.angle * remaining)
      .add(center.current);
    camera.lookAt(center.current);
  });

  const handleStart = () => {
    introSeconds.current = INTRO.seconds;
  };

  return (
    <OrbitControls
      key={concept}
      makeDefault
      target={target}
      enablePan={false}
      minDistance={CAMERA_MIN_DISTANCE}
      maxDistance={maxDistance}
      maxPolarAngle={CAMERA_MAX_POLAR_ANGLE}
      minAzimuthAngle={-maxAzimuth}
      maxAzimuthAngle={maxAzimuth}
      onStart={handleStart}
    />
  );
}
