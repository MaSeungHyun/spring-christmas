import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { MathUtils } from "three";
import type { Group } from "three";
import { GLOBE_DRAG } from "@/constants/globe";
import { useCelebrationEffect } from "@/hooks/useCelebrationEffect";
import { useCelebrationStore } from "@/stores/useCelebrationStore";

/** 용수철 계산이 튀지 않게 하는 한 프레임의 최대 시간 (초). */
const MAX_SPRING_SECONDS = 0.033;

/** 유리구를 잡으면 카메라 대신 유리구가 손을 따라 기울고, 놓으면 흔들리며 제자리로 돌아온다. */
export function useGlobeShake(globeRef: RefObject<Group | null>, agitationRef: RefObject<number>) {
  const get = useThree((state) => state.get);
  const [grabbed, setGrabbed] = useState(false);
  const movingRef = useRef(false);
  const releaseRef = useRef<(() => void) | null>(null);
  const motion = useRef({ targetX: 0, targetZ: 0, velocityX: 0, velocityZ: 0, lift: 0, restY: 0, started: false });

  useEffect(() => () => releaseRef.current?.(), []);
  useCelebrationEffect(() => {
    agitationRef.current = 1;
    motion.current.velocityZ += GLOBE_DRAG.nudge;
  });

  useFrame((_, delta) => {
    const globe = globeRef.current;
    if (!globe) return;
    const state = motion.current;
    if (!state.started) {
      state.restY = globe.position.y;
      state.started = true;
    }
    const seconds = Math.min(delta, MAX_SPRING_SECONDS);
    const { stiffness, damping } = GLOBE_DRAG;
    state.velocityX += ((state.targetX - globe.rotation.x) * stiffness - state.velocityX * damping) * seconds;
    state.velocityZ += ((state.targetZ - globe.rotation.z) * stiffness - state.velocityZ * damping) * seconds;
    globe.rotation.x += state.velocityX * seconds;
    globe.rotation.z += state.velocityZ * seconds;
    globe.position.y = MathUtils.damp(globe.position.y, state.restY + state.lift, 10, seconds);
    movingRef.current = state.lift > 0 || Math.abs(state.velocityX) + Math.abs(state.velocityZ) > 0.002;
  });

  const handlePointerDown = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (releaseRef.current) return;
    const { camera, controls } = get();
    const { pointerId } = event.nativeEvent;
    const start = { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY };
    const last = { ...start };
    let travelled = 0;
    // 장면을 돌려 본 뒤에도 화면에서 끈 쪽으로 기울도록 카메라의 방향을 쓴다.
    const azimuth = Math.atan2(camera.position.x, camera.position.z);
    const setOrbiting = (enabled: boolean) => {
      if (controls && "enabled" in controls) controls.enabled = enabled;
    };

    const handleMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      const step = Math.hypot(moveEvent.clientX - last.x, moveEvent.clientY - last.y);
      last.x = moveEvent.clientX;
      last.y = moveEvent.clientY;
      travelled += step;
      agitationRef.current += step * GLOBE_DRAG.agitationPerPixel;
      const sideways = clampTilt((last.x - start.x) * GLOBE_DRAG.tiltPerPixel);
      const forward = clampTilt((last.y - start.y) * GLOBE_DRAG.tiltPerPixel);
      motion.current.targetX = forward * Math.cos(azimuth) - sideways * Math.sin(azimuth);
      motion.current.targetZ = -forward * Math.sin(azimuth) - sideways * Math.cos(azimuth);
    };
    const release = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
      releaseRef.current = null;
      Object.assign(motion.current, { targetX: 0, targetZ: 0, lift: 0 });
      setOrbiting(true);
      setGrabbed(false);
    };
    const handleUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== pointerId) return;
      release();
      if (upEvent.type === "pointercancel") return;
      if (travelled <= GLOBE_DRAG.clickTolerance || travelled >= GLOBE_DRAG.shakeDistance) {
        useCelebrationStore.getState().celebrate();
      }
    };

    releaseRef.current = release;
    motion.current.lift = GLOBE_DRAG.lift;
    setOrbiting(false);
    setGrabbed(true);
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
  };

  return { grabbed, movingRef, handlePointerDown };
}

function clampTilt(tilt: number): number {
  return MathUtils.clamp(tilt, -GLOBE_DRAG.maxTilt, GLOBE_DRAG.maxTilt);
}
