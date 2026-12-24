import { useEffect, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { CanvasTexture, SRGBColorSpace } from "three";
import { createFireSimulation, FIRE_GRID } from "@/lib/fireSimulation";
import type { FireSimulation } from "@/lib/fireSimulation";

const STEP_SECONDS = 1 / 60;
/** 프레임이 떨어져도 한 번에 이만큼만 따라잡는다. */
const MAX_STEPS = 2;
/** 시뮬레이션 한 칸을 그리는 픽셀 수. */
const PIXELS_PER_CELL = 2;

interface Fire {
  simulation: FireSimulation;
  context: GPUCanvasContext;
  texture: CanvasTexture;
}

/** WebGPU로 계산한 불의 텍스처. 쓸 수 없는 기기이거나 준비 중이면 null이다. */
export function useFireTexture(): CanvasTexture | null {
  const [fire, setFire] = useState<Fire | null>(null);
  const elapsed = useRef(0);

  useEffect(() => {
    let cancelled = false;
    let release = () => {};

    const start = async () => {
      // WebGPU는 https나 localhost에서만 열린다.
      const adapter = "gpu" in navigator ? await navigator.gpu.requestAdapter() : null;
      if (!adapter || cancelled) return;
      const device = await adapter.requestDevice();
      if (cancelled) {
        device.destroy();
        return;
      }
      const canvas = document.createElement("canvas");
      canvas.width = FIRE_GRID.width * PIXELS_PER_CELL;
      canvas.height = FIRE_GRID.height * PIXELS_PER_CELL;
      const context = canvas.getContext("webgpu");
      if (!context) {
        device.destroy();
        return;
      }
      const format = navigator.gpu.getPreferredCanvasFormat();
      context.configure({ device, format, alphaMode: "opaque" });
      const simulation = createFireSimulation(device, format);
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      texture.generateMipmaps = false;

      release = () => {
        texture.dispose();
        simulation.destroy();
        device.destroy();
      };
      const fallBack = (reason: string) => {
        if (cancelled) return;
        console.warn("WebGPU 불을 멈추고 셰이더 불로 바꿉니다.", reason);
        setFire(null);
      };
      device.addEventListener("uncapturederror", (event) => fallBack(event.error.message));
      void device.lost.then((info) => fallBack(info.message));
      setFire({ simulation, context, texture });
    };
    start().catch((error: unknown) => console.warn("WebGPU를 시작하지 못해 셰이더 불을 씁니다.", error));

    return () => {
      cancelled = true;
      setFire(null);
      release();
    };
  }, []);

  useFrame((_, delta) => {
    if (!fire) return;
    elapsed.current = Math.min(elapsed.current + delta, STEP_SECONDS * MAX_STEPS);
    if (elapsed.current < STEP_SECONDS) return;
    const target = fire.context.getCurrentTexture().createView();
    while (elapsed.current >= STEP_SECONDS) {
      fire.simulation.step(STEP_SECONDS, target);
      elapsed.current -= STEP_SECONDS;
    }
    // 같은 프레임 안에서 WebGL이 이 캔버스를 읽어 간다.
    fire.texture.needsUpdate = true;
  });

  return fire?.texture ?? null;
}
