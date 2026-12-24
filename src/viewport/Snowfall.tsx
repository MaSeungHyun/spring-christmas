import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { MathUtils } from "three";
import type { BufferAttribute } from "three";
import { SNOW_COUNT } from "@/constants/quality";
import { MAX_FRAME_SECONDS, SNOW_AREA, SNOW_COLOR, SNOW_SPEED } from "@/constants/scene";

export default function Snowfall() {
  const positionRef = useRef<BufferAttribute>(null);
  const { positions, speeds } = useMemo(() => createSnowflakes(SNOW_COUNT), []);

  useFrame((_, delta) => {
    const attribute = positionRef.current;
    if (!attribute) return;
    const seconds = Math.min(delta, MAX_FRAME_SECONDS);
    for (let index = 0; index < speeds.length; index += 1) {
      const y = attribute.getY(index) - speeds[index] * seconds;
      attribute.setY(index, y < 0 ? y + SNOW_AREA.height : y);
    }
    attribute.needsUpdate = true;
  });

  return (
    <points frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute ref={positionRef} attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color={SNOW_COLOR} size={0.05} transparent opacity={0.85} depthWrite={false} />
    </points>
  );
}

function createSnowflakes(count: number) {
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  for (let index = 0; index < count; index += 1) {
    positions[index * 3] = MathUtils.randFloatSpread(SNOW_AREA.width);
    positions[index * 3 + 1] = MathUtils.randFloat(0, SNOW_AREA.height);
    positions[index * 3 + 2] = MathUtils.randFloatSpread(SNOW_AREA.width);
    speeds[index] = MathUtils.randFloat(SNOW_SPEED.min, SNOW_SPEED.max);
  }
  return { positions, speeds };
}
