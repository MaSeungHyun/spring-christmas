import { useMemo, useRef } from "react";
import type { RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { MathUtils } from "three";
import type { BufferAttribute } from "three";
import { GLOBE, GLOBE_SNOW } from "@/constants/globe";
import { GLOBE_SNOW_COUNT } from "@/constants/quality";
import { MAX_FRAME_SECONDS, SNOW_COLOR } from "@/constants/scene";
import { useSceneStore } from "@/stores/useSceneStore";

/** 눈송이가 유리에 닿지 않게 두는 안쪽 반지름. */
const INNER_RADIUS = GLOBE.radius - 0.08;
const FLOOR_Y = 0.02;

interface GlobeSnowProps {
  /** 지난 프레임부터 유리구를 흔든 세기 (1이면 힘껏). 읽고 나면 0으로 되돌린다. */
  agitationRef: RefObject<number>;
}

/** 유리구 안의 눈. 천천히 내리다가 흔들면 소용돌이치며 떠오른다. */
export default function GlobeSnow({ agitationRef }: GlobeSnowProps) {
  const snowing = useSceneStore((state) => state.snowing);
  const positionRef = useRef<BufferAttribute>(null);
  const { positions, velocities } = useMemo(createFlakes, []);

  useFrame((_, delta) => {
    const attribute = positionRef.current;
    if (!attribute) return;
    const seconds = Math.min(delta, MAX_FRAME_SECONDS);
    if (agitationRef.current > 0) {
      stir(velocities, Math.min(agitationRef.current, 1));
      agitationRef.current = 0;
    }
    const damping = Math.exp(-GLOBE_SNOW.drag * seconds);

    for (let offset = 0; offset < positions.length; offset += 3) {
      velocities[offset] *= damping;
      velocities[offset + 1] = (velocities[offset + 1] + GLOBE_SNOW.fallSpeed) * damping - GLOBE_SNOW.fallSpeed;
      velocities[offset + 2] *= damping;
      let x = positions[offset] + velocities[offset] * seconds;
      let y = positions[offset + 1] + velocities[offset + 1] * seconds;
      let z = positions[offset + 2] + velocities[offset + 2] * seconds;

      if (y < FLOOR_Y) {
        y = FLOOR_Y;
        // 바닥에 쌓인 눈은 가끔씩만 위에서 다시 내려, 한꺼번에 떨어지지 않게 한다.
        if (snowing && Math.random() < seconds * 0.5) {
          x = MathUtils.randFloatSpread(INNER_RADIUS * 1.6);
          y = GLOBE.centerY + INNER_RADIUS * 0.9;
          z = MathUtils.randFloatSpread(INNER_RADIUS * 1.6);
        }
      }

      const height = y - GLOBE.centerY;
      const distance = Math.hypot(x, height, z);
      if (distance > INNER_RADIUS) {
        const scale = INNER_RADIUS / distance;
        x *= scale;
        y = GLOBE.centerY + height * scale;
        z *= scale;
      }
      positions[offset] = x;
      positions[offset + 1] = y;
      positions[offset + 2] = z;
    }
    attribute.needsUpdate = true;
  });

  return (
    <points frustumCulled={false} raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute ref={positionRef} attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color={SNOW_COLOR} size={0.055} transparent opacity={0.9} depthWrite={false} />
    </points>
  );
}

function createFlakes() {
  const positions = new Float32Array(GLOBE_SNOW_COUNT * 3);
  const velocities = new Float32Array(GLOBE_SNOW_COUNT * 3);
  for (let offset = 0; offset < positions.length; offset += 3) {
    const angle = MathUtils.randFloat(0, Math.PI * 2);
    const y = MathUtils.randFloat(FLOOR_Y, GLOBE.centerY + INNER_RADIUS * 0.9);
    const radius = Math.sqrt(INNER_RADIUS ** 2 - (y - GLOBE.centerY) ** 2) * Math.sqrt(Math.random());
    positions[offset] = Math.cos(angle) * radius;
    positions[offset + 1] = y;
    positions[offset + 2] = Math.sin(angle) * radius;
  }
  return { positions, velocities };
}

function stir(velocities: Float32Array, strength: number) {
  for (let offset = 0; offset < velocities.length; offset += 3) {
    velocities[offset] += MathUtils.randFloatSpread(GLOBE_SNOW.swirl) * strength;
    velocities[offset + 1] += MathUtils.randFloat(GLOBE_SNOW.liftMin, GLOBE_SNOW.liftMax) * strength;
    velocities[offset + 2] += MathUtils.randFloatSpread(GLOBE_SNOW.swirl) * strength;
  }
}
