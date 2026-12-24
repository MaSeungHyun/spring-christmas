import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  ShaderMaterial,
  Vector3,
} from "three";
import type { Group, MeshBasicMaterial, MeshStandardMaterial, PointsMaterial } from "three";
import { MAX_FRAME_SECONDS } from "@/constants/scene";
import { GACHA_COLORS } from "@/grok/constants/gachaScene";
import { useGachaStore } from "@/grok/stores/useGachaStore";

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uGlow;
  uniform vec3 uFog;
  uniform vec3 uGlowDir;
  varying vec3 vWorldDir;

  void main() {
    float y = vWorldDir.y;
    float up = clamp(y, 0.0, 1.0);
    // 천정(#101433) → 중간 밤하늘(#26204b) → 산마루 위 연보라 로즈(#5d3c63)
    vec3 col = mix(uHorizon, uMid, smoothstep(-0.02, 0.28, up));
    col = mix(col, uZenith, smoothstep(0.22, 0.82, up));

    // 수평선 바로 위 따뜻한 블러시 광채
    float glowAlign = max(dot(normalize(vWorldDir), normalize(uGlowDir)), 0.0);
    float band = 1.0 - smoothstep(0.0, 0.34, abs(y - 0.03));
    float glowMask = (0.35 + 0.65 * pow(glowAlign, 2.2)) * band;
    col = mix(col, uGlow, glowMask * 0.56);

    // 지평선 아래는 안개 색과 완벽히 이어져 끊김 선을 없앤다.
    float lower = smoothstep(0.03, -0.14, y);
    col = mix(col, uFog, lower);

    gl_FragColor = vec4(col, 1.0);
  }
`;

function seeded(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return v - Math.floor(v);
}

/** 360도 전방위로 이어지는 부드러운 산 능선 링(어디로 돌려도 절단선이 보이지 않는다). */
function createMountainRingGeometry(
  radius: number,
  baseY: number,
  heightBase: number,
  amp1: number,
  amp2: number,
  freq1: number,
  freq2: number,
  phase: number,
): BufferGeometry {
  const segs = 128;
  const positions = new Float32Array((segs + 1) * 2 * 3);
  const indices: number[] = [];

  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const angle = t * Math.PI * 2;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const ridge =
      heightBase +
      Math.sin(angle * freq1 + phase) * amp1 +
      Math.sin(angle * freq2 - phase * 1.3) * amp2 +
      Math.sin(angle * (freq2 * 2 + 1) + phase * 0.5) * (amp2 * 0.35);

    const vi = i * 6;
    positions[vi] = x;
    positions[vi + 1] = baseY;
    positions[vi + 2] = z;
    positions[vi + 3] = x;
    positions[vi + 4] = baseY + Math.max(0.8, ridge);
    positions[vi + 5] = z;
  }

  for (let i = 0; i < segs; i += 1) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }

  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

interface BokehOrb {
  pos: [number, number, number];
  radius: number;
  color: string;
  phase: number;
}

const BOKEH_ORBS: readonly BokehOrb[] = Array.from({ length: 20 }, (_, i) => {
  const x = (seeded(i * 5 + 1) - 0.5) * 24;
  const y = 0.7 + seeded(i * 5 + 2) * 5.6;
  const z = -11 - seeded(i * 5 + 3) * 10;
  const radius = 0.14 + seeded(i * 5 + 4) * 0.28;
  const color = i % 3 === 0 ? "#ffe3b8" : i % 3 === 1 ? "#ffd0df" : "#fff1e2";
  return { pos: [x, y, z], radius, color, phase: seeded(i * 5 + 5) * Math.PI * 2 };
});

/** 깊은 밤하늘 그라데이션, 360도 3겹 안개 산 능선, 별빛, 보케 오브로 끊김 없는 배경을 그린다. */
export default function GachaSky() {
  const timeOfDay = useGachaStore((state) => state.timeOfDay);
  const starMatRef = useRef<PointsMaterial>(null);
  const brightStarMatRef = useRef<PointsMaterial>(null);
  const ridgeNearMatRef = useRef<MeshBasicMaterial>(null);
  const ridgeMidMatRef = useRef<MeshBasicMaterial>(null);
  const ridgeFarMatRef = useRef<MeshBasicMaterial>(null);
  const bokehRefs = useRef<Array<Group | null>>([]);
  const bokehMatsRef = useRef<Array<MeshStandardMaterial | null>>([]);
  // 하늘·산 색 전환이 수렴하면 색 보간만 건너뛴다(별 반짝임·보케 움직임은 계속 갱신).
  const settledFor = useRef<string | null>(null);

  const initial = GACHA_COLORS[timeOfDay];

  const skyMaterial = useMemo(
    () =>
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uZenith: { value: new Color(initial.skyZenith) },
          uMid: { value: new Color(initial.skyMid) },
          uHorizon: { value: new Color(initial.skyHorizon) },
          uGlow: { value: new Color(initial.skyGlow) },
          uFog: { value: new Color(initial.fog) },
          uGlowDir: { value: new Vector3(-0.18, 0.06, -1).normalize() },
        },
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
      }),
    // 초기 색은 한 번만 넣고 useFrame에서 부드럽게 보간한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // 작은 별 & 반짝이는 큰 별 두 레이어
  const [starGeo, brightStarGeo] = useMemo(() => {
    const buildLayer = (count: number, seedOffset: number, radius: number) => {
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i += 1) {
        const s = seedOffset + i * 3;
        const theta = seeded(s) * Math.PI * 2;
        const phi = 0.08 + seeded(s + 1) * 0.41 * Math.PI;
        positions[i * 3] = Math.cos(theta) * Math.sin(phi) * radius;
        positions[i * 3 + 1] = Math.cos(phi) * radius * 0.72 + 2.4;
        positions[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * radius;
      }
      const geo = new BufferGeometry();
      geo.setAttribute("position", new BufferAttribute(positions, 3));
      return geo;
    };
    return [buildLayer(240, 11, 36), buildLayer(68, 900, 34)];
  }, []);

  // 3겹 안개 산 능선 (근거리·중거리·원거리)
  const [ridgeNearGeo, ridgeMidGeo, ridgeFarGeo] = useMemo(
    () => [
      createMountainRingGeometry(24, -6.2, 5.2, 1.35, 0.75, 5, 11, 0.4),
      createMountainRingGeometry(33, -6.8, 7.6, 2.0, 1.05, 4, 9, 1.8),
      createMountainRingGeometry(43, -7.2, 10.2, 2.5, 1.3, 3, 7, 3.1),
    ],
    [],
  );

  useEffect(
    () => () => {
      skyMaterial.dispose();
      starGeo.dispose();
      brightStarGeo.dispose();
      ridgeNearGeo.dispose();
      ridgeMidGeo.dispose();
      ridgeFarGeo.dispose();
    },
    [skyMaterial, starGeo, brightStarGeo, ridgeNearGeo, ridgeMidGeo, ridgeFarGeo],
  );

  const targets = useMemo(
    () => ({
      zenith: new Color(GACHA_COLORS[timeOfDay].skyZenith),
      mid: new Color(GACHA_COLORS[timeOfDay].skyMid),
      horizon: new Color(GACHA_COLORS[timeOfDay].skyHorizon),
      glow: new Color(GACHA_COLORS[timeOfDay].skyGlow),
      fog: new Color(GACHA_COLORS[timeOfDay].fog),
      near: new Color(GACHA_COLORS[timeOfDay].mountainNear),
      midRidge: new Color(GACHA_COLORS[timeOfDay].mountainMid),
      farRidge: new Color(GACHA_COLORS[timeOfDay].mountainFar),
    }),
    [timeOfDay],
  );

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, MAX_FRAME_SECONDS);
    const alpha = 1 - Math.exp(-3.0 * dt);
    const preset = GACHA_COLORS[timeOfDay];
    const t = state.clock.elapsedTime;

    if (settledFor.current !== timeOfDay) {
      const u = skyMaterial.uniforms;
      const near = ridgeNearMatRef.current;
      const midRidge = ridgeMidMatRef.current;
      const farRidge = ridgeFarMatRef.current;
      const settled =
        (u.uZenith.value as Color).equals(targets.zenith) &&
        (u.uMid.value as Color).equals(targets.mid) &&
        (u.uHorizon.value as Color).equals(targets.horizon) &&
        (u.uGlow.value as Color).equals(targets.glow) &&
        (u.uFog.value as Color).equals(targets.fog) &&
        (!near || near.color.equals(targets.near)) &&
        (!midRidge || midRidge.color.equals(targets.midRidge)) &&
        (!farRidge || farRidge.color.equals(targets.farRidge));
      if (settled) settledFor.current = timeOfDay;
    }
    if (settledFor.current !== timeOfDay) {
    skyMaterial.uniforms.uZenith.value.lerp(targets.zenith, alpha);
    skyMaterial.uniforms.uMid.value.lerp(targets.mid, alpha);
    skyMaterial.uniforms.uHorizon.value.lerp(targets.horizon, alpha);
    skyMaterial.uniforms.uGlow.value.lerp(targets.glow, alpha);
    skyMaterial.uniforms.uFog.value.lerp(targets.fog, alpha);

    if (ridgeNearMatRef.current) ridgeNearMatRef.current.color.lerp(targets.near, alpha);
    if (ridgeMidMatRef.current) ridgeMidMatRef.current.color.lerp(targets.midRidge, alpha);
    if (ridgeFarMatRef.current) ridgeFarMatRef.current.color.lerp(targets.farRidge, alpha);
    }

    if (starMatRef.current) {
      const targetOp = preset.starOpacity * (0.86 + 0.14 * Math.sin(t * 1.1));
      starMatRef.current.opacity += (targetOp - starMatRef.current.opacity) * alpha;
    }
    if (brightStarMatRef.current) {
      const targetOp = preset.starOpacity * (0.72 + 0.28 * Math.sin(t * 2.1 + 1.2));
      brightStarMatRef.current.opacity += (targetOp - brightStarMatRef.current.opacity) * alpha;
    }

    BOKEH_ORBS.forEach((orb, idx) => {
      const grp = bokehRefs.current[idx];
      if (grp) grp.position.y = orb.pos[1] + Math.sin(t * 0.42 + orb.phase) * 0.16;
      const mat = bokehMatsRef.current[idx];
      if (mat) {
        const pulse = 0.72 + 0.28 * Math.sin(t * 1.15 + orb.phase);
        mat.opacity = preset.bokehOpacity * pulse;
      }
    });
  });

  return (
    <group>
      {/* 깊은 밤 / 황혼 그라데이션 하늘 돔 */}
      <mesh material={skyMaterial}>
        <sphereGeometry args={[52, 40, 28]} />
      </mesh>

      {/* 미세한 별빛 레이어 & 반짝이는 별 레이어 */}
      <points geometry={starGeo}>
        <pointsMaterial
          ref={starMatRef}
          color="#f6ecff"
          size={0.14}
          sizeAttenuation
          transparent
          opacity={initial.starOpacity}
          depthWrite={false}
          fog={false}
        />
      </points>
      <points geometry={brightStarGeo}>
        <pointsMaterial
          ref={brightStarMatRef}
          color="#fff4d6"
          size={0.28}
          sizeAttenuation
          transparent
          opacity={initial.starOpacity * 0.85}
          depthWrite={false}
          fog={false}
        />
      </points>

      {/* 3겹 360도 안개 산 능선 (멀수록 하늘 블러시색에 자연스럽게 녹아든다) */}
      <mesh geometry={ridgeFarGeo}>
        <meshBasicMaterial ref={ridgeFarMatRef} color={initial.mountainFar} side={DoubleSide} fog={false} />
      </mesh>
      <mesh geometry={ridgeMidGeo}>
        <meshBasicMaterial ref={ridgeMidMatRef} color={initial.mountainMid} side={DoubleSide} fog={false} />
      </mesh>
      <mesh geometry={ridgeNearGeo}>
        <meshBasicMaterial ref={ridgeNearMatRef} color={initial.mountainNear} side={DoubleSide} fog={false} />
      </mesh>

      {/* 원경 보케 조명 */}
      {BOKEH_ORBS.map((orb, idx) => (
        <group
          key={idx}
          position={orb.pos}
          ref={(node) => {
            bokehRefs.current[idx] = node;
          }}
        >
          <mesh>
            <circleGeometry args={[orb.radius, 16]} />
            <meshStandardMaterial
              ref={(mat) => {
                bokehMatsRef.current[idx] = mat;
              }}
              color={orb.color}
              emissive={orb.color}
              emissiveIntensity={0.95}
              transparent
              opacity={initial.bokehOpacity}
              depthWrite={false}
              fog={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}
