import { AdditiveBlending, CanvasTexture } from "three";
import type { Vector3Tuple } from "@/types/scene";

const TEXTURE_SIZE = 128;
/** 모든 빛 번짐이 함께 쓰며 앱이 떠 있는 동안 유지한다. */
const GLOW_TEXTURE = createGlowTexture();

interface GlowProps {
  position: Vector3Tuple;
  color: string;
  size: number;
  opacity?: number;
}

/** 후처리 없이 빛이 번져 보이게 하는, 늘 카메라를 보는 둥근 빛. */
export default function Glow({ position, color, size, opacity = 0.6 }: GlowProps) {
  return (
    <sprite position={position} scale={size} raycast={() => null}>
      <spriteMaterial
        map={GLOW_TEXTURE}
        color={color}
        opacity={opacity}
        transparent
        fog={false}
        depthWrite={false}
        blending={AdditiveBlending}
      />
    </sprite>
  );
}

function createGlowTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;
  const context = canvas.getContext("2d");
  if (context) {
    const center = TEXTURE_SIZE / 2;
    const gradient = context.createRadialGradient(center, center, 0, center, center, center);
    gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
    gradient.addColorStop(0.35, "rgba(255, 255, 255, 0.3)");
    gradient.addColorStop(1, "rgba(255, 255, 255, 0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
  }
  return new CanvasTexture(canvas);
}
