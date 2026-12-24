import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { AdditiveBlending, MathUtils } from "three";
import type { BufferAttribute, PointLight, ShaderMaterial, Texture } from "three";
import { MAX_FRAME_SECONDS } from "@/constants/scene";
import { useFireTexture } from "@/hooks/useFireTexture";
import Glow from "@/viewport/Glow";

const FLAME_SIZE = { width: 1.7, height: 1.6 } as const;
const FLAME_BOTTOM = 0.14;
const LIGHT_INTENSITY = 27;
const SPARK_COUNT = 26;
const LOGS = [
  { y: 0.12, z: -0.17, turn: 0.06 },
  { y: 0.12, z: 0.17, turn: -0.08 },
  { y: 0.3, z: 0, turn: 0.32 },
] as const;
const COALS = Array.from({ length: 13 }, (_, index) => ({
  x: (index - 6) * 0.1,
  z: 0.3 + Math.sin(index * 2.4) * 0.07,
  size: 0.055 + (index % 3) * 0.014,
}));

/** 벽난로의 장작불. 불길, 불티, 숯, 그리고 방을 비추는 일렁이는 빛. */
export default function Fire() {
  const texture = useFireTexture();
  const lightRef = useRef<PointLight>(null);

  useFrame(({ clock }) => {
    if (!lightRef.current) return;
    const seconds = clock.elapsedTime;
    const flicker = Math.sin(seconds * 9) * 0.09 + Math.sin(seconds * 17.3) * 0.06 + Math.sin(seconds * 31.7) * 0.04;
    lightRef.current.intensity = LIGHT_INTENSITY * (1 + flicker);
  });

  return (
    <>
      {LOGS.map(({ y, z, turn }) => (
        <mesh key={z} position={[0, y, z]} rotation={[0, turn, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.1, 0.12, 1.25, 14]} />
          <meshStandardMaterial color="#3a2015" emissive="#ff3b0a" emissiveIntensity={0.12} roughness={1} />
        </mesh>
      ))}
      {COALS.map(({ x, z, size }) => (
        <mesh key={x} position={[x, size * 0.6, z]}>
          <icosahedronGeometry args={[size, 0]} />
          <meshStandardMaterial color="#1a0b07" emissive="#ff4a12" emissiveIntensity={1.3} flatShading />
        </mesh>
      ))}
      {/* 뒤집은 불길을 뒤에 한 겹 더 두어 두께가 있어 보이게 한다. */}
      <Flames texture={texture} z={-0.12} mirrored opacity={0.5} />
      <Flames texture={texture} z={0.08} opacity={1} />
      <Sparks />
      <Glow position={[0, 0.65, 0.5]} color="#ff7a2e" size={3.2} opacity={0.3} />
      <pointLight ref={lightRef} position={[0, 0.9, 1]} color="#ff9a4d" intensity={LIGHT_INTENSITY} distance={12} />
    </>
  );
}

interface FlamesProps {
  texture: Texture | null;
  z: number;
  mirrored?: boolean;
  opacity: number;
}

function Flames({ texture, z, mirrored = false, opacity }: FlamesProps) {
  return (
    <mesh
      position={[0, FLAME_BOTTOM + FLAME_SIZE.height / 2, z]}
      scale-x={mirrored ? -1 : 1}
      renderOrder={1}
      raycast={() => null}
    >
      <planeGeometry args={[FLAME_SIZE.width, FLAME_SIZE.height]} />
      {texture ? (
        <meshBasicMaterial
          key="webgpu"
          map={texture}
          opacity={opacity}
          transparent
          depthWrite={false}
          fog={false}
          blending={AdditiveBlending}
        />
      ) : (
        <ShaderFlames key="shader" opacity={opacity} />
      )}
    </mesh>
  );
}

const VERTEX_SHADER = `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const FRAGMENT_SHADER = `
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;

  float hash(vec2 p) {
    vec2 q = fract(p * vec2(0.1031, 0.1030));
    q += dot(q, q.yx + 33.33);
    return fract((q.x + q.y) * q.x);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }
  float layered(vec2 p) {
    float total = 0.0;
    float weight = 0.5;
    for (int octave = 0; octave < 4; octave++) {
      total += noise(p) * weight;
      p = p * 2.03 + vec2(17.1, 9.2);
      weight *= 0.5;
    }
    return total;
  }

  void main() {
    float x = vUv.x - 0.5;
    float y = vUv.y;
    // 노이즈로 좌표를 휘어 위로 갈수록 크게 일렁이게 한다.
    float sway = layered(vec2(x * 3.0, y * 2.0 - uTime * 1.3)) - 0.47;
    x += sway * 0.42 * y;
    float tongues = layered(vec2(x * 7.0, y * 2.6 - uTime * 2.3));
    float reach = 0.42 + 0.55 * noise(vec2(x * 7.5 + 11.0, uTime * 1.4));
    float width = smoothstep(0.4, 0.2, abs(x) + y * 0.16);
    float heat = width * clamp(1.25 - y / reach + (tongues - 0.47) * 1.9, 0.0, 1.15);

    vec3 color = vec3(
      smoothstep(0.02, 0.36, heat),
      pow(smoothstep(0.08, 0.72, heat), 1.35) * 0.86,
      pow(smoothstep(0.34, 1.05, heat), 2.0) * 0.62
    );
    float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x) * smoothstep(1.0, 0.86, y);
    // 화면에 보이는 색으로 정한 값이라 계산용 선형 값으로 바꿔 내보낸다.
    gl_FragColor = vec4(pow(color, vec3(2.2)) * edge * uOpacity, 1.0);
    #include <colorspace_fragment>
  }
`;

interface ShaderFlamesProps {
  opacity: number;
}

/** WebGPU를 쓸 수 없는 기기의 불길. 노이즈로 모양을 흉내 낸다. */
function ShaderFlames({ opacity }: ShaderFlamesProps) {
  const materialRef = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uOpacity: { value: opacity } }), [opacity]);

  useFrame(({ clock }) => {
    if (materialRef.current) materialRef.current.uniforms.uTime.value = clock.elapsedTime;
  });

  return (
    <shaderMaterial
      ref={materialRef}
      vertexShader={VERTEX_SHADER}
      fragmentShader={FRAGMENT_SHADER}
      uniforms={uniforms}
      transparent
      depthWrite={false}
      blending={AdditiveBlending}
    />
  );
}

/** 불길을 따라 올라가며 꺼지는 불티. */
function Sparks() {
  const positionRef = useRef<BufferAttribute>(null);
  const { positions, speeds } = useMemo(createSparks, []);

  useFrame(({ clock }, delta) => {
    if (!positionRef.current) return;
    const seconds = Math.min(delta, MAX_FRAME_SECONDS);
    for (let index = 0; index < SPARK_COUNT; index += 1) {
      const offset = index * 3;
      positions[offset] += Math.sin(clock.elapsedTime * 3 + index * 1.7) * 0.22 * seconds;
      positions[offset + 1] += speeds[index] * seconds;
      if (positions[offset + 1] > 1.65) {
        positions[offset] = MathUtils.randFloatSpread(0.9);
        positions[offset + 1] = 0.25;
      }
    }
    positionRef.current.needsUpdate = true;
  });

  return (
    <points frustumCulled={false} raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute ref={positionRef} attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color="#ffb35c" size={0.022} transparent depthWrite={false} blending={AdditiveBlending} />
    </points>
  );
}

function createSparks() {
  const positions = new Float32Array(SPARK_COUNT * 3);
  const speeds = new Float32Array(SPARK_COUNT);
  for (let index = 0; index < SPARK_COUNT; index += 1) {
    positions[index * 3] = MathUtils.randFloatSpread(0.9);
    positions[index * 3 + 1] = MathUtils.randFloat(0.25, 1.65);
    positions[index * 3 + 2] = MathUtils.randFloat(0, 0.25);
    speeds[index] = MathUtils.randFloat(0.45, 1.1);
  }
  return { positions, speeds };
}
