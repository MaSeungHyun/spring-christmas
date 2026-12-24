import { useMemo, useRef } from "react";
import type { RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { AdditiveBlending, Color, MathUtils } from "three";
import type { BufferAttribute, Points } from "three";
import { MAX_FRAME_SECONDS } from "@/constants/scene";

const SPARKS_PER_BURST = 70;
const BURST_SECONDS = 2.2;
const GRAVITY = 1.1;
const DRAG = 1.3;
/** 차례로 터지는 불꽃. 트리 뒤쪽 하늘에 둔다. */
const BURSTS = [
  { x: -2.6, y: 6.2, z: -3, delay: 0, color: "#ff6b7a" },
  { x: 2.4, y: 7, z: -4, delay: 0.45, color: "#ffd27a" },
  { x: -0.4, y: 8, z: -4, delay: 0.95, color: "#7fd4ff" },
  { x: 3, y: 5.4, z: -3, delay: 1.5, color: "#a5f0b5" },
  { x: -3, y: 7.6, z: -4, delay: 1.9, color: "#ffb3e0" },
] as const;
const SPARK_COUNT = SPARKS_PER_BURST * BURSTS.length;
const TOTAL_SECONDS = Math.max(...BURSTS.map(({ delay }) => delay)) + BURST_SECONDS;

interface FireworksProps {
  /** 터뜨릴 때 true로 바꾼다. 읽고 나면 false로 되돌린다. */
  launchRef: RefObject<boolean>;
}

export default function Fireworks({ launchRef }: FireworksProps) {
  const pointsRef = useRef<Points>(null);
  const positionRef = useRef<BufferAttribute>(null);
  const colorRef = useRef<BufferAttribute>(null);
  const seconds = useRef(Infinity);
  const { positions, colors, directions } = useMemo(createSparks, []);
  const burstColors = useMemo(() => BURSTS.map(({ color }) => new Color(color)), []);

  useFrame((_, delta) => {
    if (!pointsRef.current || !positionRef.current || !colorRef.current) return;
    if (launchRef.current) {
      launchRef.current = false;
      seconds.current = 0;
    }
    pointsRef.current.visible = seconds.current < TOTAL_SECONDS;
    if (!pointsRef.current.visible) return;
    seconds.current += Math.min(delta, MAX_FRAME_SECONDS);

    BURSTS.forEach((burst, burstIndex) => {
      const age = seconds.current - burst.delay;
      const life = age / BURST_SECONDS;
      const brightness = life < 0 || life > 1 ? 0 : (1 - life) ** 1.5;
      const travel = age > 0 ? (1 - Math.exp(-DRAG * age)) / DRAG : 0;
      const fall = age > 0 ? (GRAVITY * age * age) / 2 : 0;
      const color = burstColors[burstIndex];
      for (let spark = 0; spark < SPARKS_PER_BURST; spark += 1) {
        const offset = (burstIndex * SPARKS_PER_BURST + spark) * 3;
        positions[offset] = burst.x + directions[offset] * travel;
        positions[offset + 1] = burst.y + directions[offset + 1] * travel - fall;
        positions[offset + 2] = burst.z + directions[offset + 2] * travel;
        colors[offset] = color.r * brightness;
        colors[offset + 1] = color.g * brightness;
        colors[offset + 2] = color.b * brightness;
      }
    });
    positionRef.current.needsUpdate = true;
    colorRef.current.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} visible={false} frustumCulled={false} raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute ref={positionRef} attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute ref={colorRef} attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.13} vertexColors fog={false} transparent depthWrite={false} blending={AdditiveBlending} />
    </points>
  );
}

function createSparks() {
  const directions = new Float32Array(SPARK_COUNT * 3);
  for (let offset = 0; offset < directions.length; offset += 3) {
    const angle = MathUtils.randFloat(0, Math.PI * 2);
    const vertical = MathUtils.randFloat(-1, 1);
    const horizontal = Math.sqrt(1 - vertical * vertical);
    const speed = MathUtils.randFloat(2.2, 3.2);
    directions[offset] = Math.cos(angle) * horizontal * speed;
    directions[offset + 1] = vertical * speed;
    directions[offset + 2] = Math.sin(angle) * horizontal * speed;
  }
  return { positions: new Float32Array(SPARK_COUNT * 3), colors: new Float32Array(SPARK_COUNT * 3), directions };
}
