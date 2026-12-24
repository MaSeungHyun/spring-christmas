import { useEffect, useRef } from "react";
import type { RefObject } from "react";
import { PerformanceMonitor } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { player } from "@/lib/player";
import { MAX_DPR, MIN_DPR } from "@/constants/quality";

/** 장면이 멈춰 있을 때 그림자를 다시 그리는 간격 (프레임). */
const IDLE_SHADOW_INTERVAL = 12;

/** 프레임이 떨어지면 해상도를 낮추고, 여유가 생기면 다시 올린다. */
export function AdaptiveResolution() {
  const setDpr = useThree((state) => state.setDpr);

  return (
    <PerformanceMonitor
      factor={1}
      onChange={({ factor }) => {
        const highest = Math.min(window.devicePixelRatio, MAX_DPR);
        const lowest = Math.min(MIN_DPR, highest);
        setDpr(lowest + (highest - lowest) * factor);
      }}
    />
  );
}

interface ShadowThrottleProps {
  movingRef?: RefObject<boolean>;
}

/** 그림자는 캐릭터가 움직이거나 `movingRef`가 켜져 있을 때만 매 프레임 그리고, 평소에는 가끔 그린다. */
export function ShadowThrottle({ movingRef }: ShadowThrottleProps) {
  const gl = useThree((state) => state.gl);
  const idleFrames = useRef(0);

  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl]);

  useFrame(() => {
    idleFrames.current += 1;
    if (!movingRef?.current && !player.moving && idleFrames.current < IDLE_SHADOW_INTERVAL) return;
    idleFrames.current = 0;
    gl.shadowMap.needsUpdate = true;
  });

  return null;
}
