import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Euler,
  Matrix4,
  Quaternion,
  TubeGeometry,
  Vector3,
} from "three";
import type { InstancedMesh, MeshStandardMaterial } from "three";
import {
  GACHA_COLORS,
  GACHA_LAYOUT,
  GACHA_PARTICLE_COUNTS,
  getGroundHeight,
} from "@/grok/constants/gachaScene";
import { createBarkTextures } from "@/grok/scene/gachaTextures";
import {
  create3DSakuraBlossomGeometry,
  createSakuraPetalGeometry,
  createStarTopperGeometry,
} from "@/grok/scene/sakuraGeometry";
import { useGachaStore } from "@/grok/stores/useGachaStore";
import { IS_TOUCH_DEVICE } from "@/lib/device";

const GOLDEN_ANGLE = 2.39996323;
const ORNAMENT_COLORS = ["#c84f67", "#d4a24c", "#8bc4b0"] as const;

const CONE_BASE_Y = 0.44;
const CONE_HEIGHT = 2.52;
const CONE_BASE_RADIUS = 1.18;
const CONE_TOP_RADIUS = 0.07;

function seeded(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return v - Math.floor(v);
}

interface BlossomInstance {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  spin: number;
  tiltX: number;
  tiltY: number;
  scale: number;
  color: string;
}

interface LightPoint {
  x: number;
  y: number;
  z: number;
  phase: number;
}

interface BgTreeSpec {
  x: number;
  z: number;
  height: number;
  tiltX: number;
  tiltZ: number;
  canopyRadius: number;
  canopyHeight: number;
  count: number;
  lights: number;
  seedOffset: number;
  scaleBoost: number;
}

// 컨셉 영상처럼 양옆 배경을 균형 있게 감싸며 중앙 하늘은 시원하게 비워 둔 배경 벚꽃나무 2그루
const BACKGROUND_TREES: readonly BgTreeSpec[] = [
  {
    x: -3.75,
    z: -3.15,
    height: 3.15,
    tiltX: 0.1,
    tiltZ: -0.32,
    canopyRadius: 2.05,
    canopyHeight: 1.45,
    count: IS_TOUCH_DEVICE ? 120 : 185,
    lights: 16,
    seedOffset: 4000,
    scaleBoost: 1.55,
  },
  {
    x: 3.65,
    z: -2.95,
    height: 2.75,
    tiltX: 0.06,
    tiltZ: 0.18,
    canopyRadius: 1.75,
    canopyHeight: 1.25,
    count: IS_TOUCH_DEVICE ? 100 : 150,
    lights: 10,
    seedOffset: 7000,
    scaleBoost: 1.42,
  },
];

/**
 * 360도 대칭 원뿔 실루엣의 입체 5꽃잎 벚꽃 크리스마스 트리와 균형 잡힌 좌우 배경 벚꽃나무.
 * 모든 꽃송이는 단 2개의 InstancedMesh(꽃잎 · 황금 수술 중심)로 통합해 모바일에서도 부드럽다.
 */
export default function SakuraChristmasTree() {
  const timeOfDay = useGachaStore((state) => state.timeOfDay);
  const petalsInstRef = useRef<InstancedMesh>(null);
  const centersInstRef = useRef<InstancedMesh>(null);
  const ornamentsRef = useRef<InstancedMesh>(null);
  const fallenPetalsRef = useRef<InstancedMesh>(null);
  const starMatRef = useRef<MeshStandardMaterial>(null);
  const bulbMatsRef = useRef<Array<MeshStandardMaterial | null>>([]);
  const bgBulbMatsRef = useRef<Array<MeshStandardMaterial | null>>([]);

  const blossomGeo = useMemo(() => create3DSakuraBlossomGeometry(0.145), []);
  const petalGeo = useMemo(() => createSakuraPetalGeometry(1.0), []);
  const starGeo = useMemo(() => createStarTopperGeometry(0.28, 0.12), []);
  const barkTextures = useMemo(() => createBarkTextures(), []);

  // 원뿔 바깥 표면을 촘촘히 감싸는 금빛 전구 와이어 & 따뜻한 마이크로 전구
  const { garlandGeo, heroLights } = useMemo(() => {
    const wirePts: Vector3[] = [];
    const lights: LightPoint[] = [];
    const turns = 5.0;
    const steps = 110;
    for (let i = 0; i <= steps; i += 1) {
      const u = i / steps;
      const y = CONE_BASE_Y + 0.08 + u * (CONE_HEIGHT - 0.24);
      const r = CONE_BASE_RADIUS * (1 - u) + CONE_TOP_RADIUS * u + 0.085;
      const sag = Math.sin(u * Math.PI * 20) * 0.025;
      const a = u * Math.PI * 2 * turns;
      wirePts.push(new Vector3(Math.cos(a) * r, y + sag, Math.sin(a) * r));
    }
    const curve = new CatmullRomCurve3(wirePts);
    const tube = new TubeGeometry(curve, 140, 0.01, 6, false);

    const bulbCount = 54;
    for (let i = 0; i < bulbCount; i += 1) {
      const p = curve.getPoint(i / (bulbCount - 1));
      lights.push({ x: p.x, y: p.y, z: p.z, phase: i * 0.58 });
    }
    return { garlandGeo: tube, heroLights: lights };
  }, []);

  useEffect(
    () => () => {
      blossomGeo.dispose();
      petalGeo.dispose();
      starGeo.dispose();
      garlandGeo.dispose();
      barkTextures.dispose();
    },
    [blossomGeo, petalGeo, starGeo, garlandGeo, barkTextures],
  );

  // 메인 트리 + 좌우 배경 2그루의 모든 입체 5꽃잎 벚꽃 송이 좌표 계산
  const { allBlossoms, ornaments, bgLights } = useMemo(() => {
    const blossoms: BlossomInstance[] = [];
    const [tx, ty, tz] = GACHA_LAYOUT.tree;

    // 1) 메인 벚꽃 크리스마스 트리 (360도 대칭 골든 앵글 필로택시스 원뿔)
    const heroCount = IS_TOUCH_DEVICE ? 660 : 980;
    const heroScaleBoost = IS_TOUCH_DEVICE ? 1.18 : 1.04;
    const slope = (CONE_BASE_RADIUS - CONE_TOP_RADIUS) / CONE_HEIGHT;
    const normLen = Math.hypot(1, slope);
    const nyUnit = slope / normLen;
    const nrUnit = 1 / normLen;

    for (let i = 0; i < heroCount; i += 1) {
      // 아랫단에 면적이 넓으므로 sqrt 분포로 위아래 빈 틈 없이 고르게 채운다.
      const frac = i / (heroCount - 1);
      const u = 1 - Math.sqrt(1 - frac);
      const yLocal = CONE_BASE_Y + u * CONE_HEIGHT;
      const baseR = CONE_BASE_RADIUS * (1 - u) + CONE_TOP_RADIUS * u;
      // 미세한 꽃잎 단차로 자연스럽게 풍성한 질감을 만든다.
      const rJitter = (seeded(i * 7 + 1) - 0.5) * 0.095;
      const r = Math.max(0.03, baseR + rJitter);
      const angle = i * GOLDEN_ANGLE + (seeded(i * 7 + 2) - 0.5) * 0.14;

      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      // 아래쪽 끝은 약간 아래를 향해 자연스럽게 풍성한 스커트를 이룬다.
      const ny = u < 0.06 ? nyUnit - 0.25 : nyUnit;
      const colorRoll = seeded(i * 7 + 3);
      const color =
        rJitter < -0.02
          ? GACHA_COLORS.sakuraBlossoms[3]
          : colorRoll > 0.68
            ? GACHA_COLORS.sakuraBlossoms[0]
            : colorRoll > 0.28
              ? GACHA_COLORS.sakuraBlossoms[1]
              : GACHA_COLORS.sakuraBlossoms[2];

      blossoms.push({
        x: tx + cosA * r,
        y: ty + yLocal,
        z: tz + sinA * r,
        nx: cosA * nrUnit,
        ny,
        nz: sinA * nrUnit,
        spin: seeded(i * 7 + 4) * Math.PI * 2,
        tiltX: (seeded(i * 7 + 5) - 0.5) * 0.44,
        tiltY: (seeded(i * 7 + 6) - 0.5) * 0.44,
        scale: (1.2 - u * 0.58) * heroScaleBoost * (0.86 + seeded(i * 7 + 7) * 0.28),
        color,
      });
    }

    // 2) 좌·우 배경 벚꽃나무 2그루 (중앙 하늘은 시원하게 비움!)
    const extraLights: LightPoint[] = [];
    BACKGROUND_TREES.forEach((bt) => {
      const baseY = getGroundHeight(bt.x, bt.z);
      const crownX = bt.x - Math.sin(bt.tiltZ) * bt.height * 0.85;
      const crownY = baseY + bt.height * 0.96;
      const crownZ = bt.z + Math.sin(bt.tiltX) * bt.height * 0.85;

      for (let i = 0; i < bt.count; i += 1) {
        const s = bt.seedOffset + i * 11;
        const theta = i * GOLDEN_ANGLE + (seeded(s) - 0.5) * 0.3;
        const radNorm = Math.pow(seeded(s + 1), 0.58);
        const rad = radNorm * bt.canopyRadius;
        const hOff = (1 - radNorm * radNorm * 0.65) * bt.canopyHeight * (seeded(s + 2) * 0.95 - 0.22);

        const px = crownX + Math.cos(theta) * rad;
        const py = crownY + hOff;
        const pz = crownZ + Math.sin(theta) * rad;

        const dir = new Vector3(px - crownX, (py - crownY) * 0.9 + 0.35, pz - crownZ).normalize();
        const colorRoll = seeded(s + 3);
        const color =
          radNorm < 0.45 || hOff < 0.05
            ? GACHA_COLORS.sakuraBlossoms[3]
            : colorRoll > 0.65
              ? GACHA_COLORS.sakuraBlossoms[0]
              : colorRoll > 0.25
                ? GACHA_COLORS.sakuraBlossoms[1]
                : GACHA_COLORS.sakuraBlossoms[2];

        blossoms.push({
          x: px,
          y: py,
          z: pz,
          nx: dir.x,
          ny: dir.y,
          nz: dir.z,
          spin: seeded(s + 4) * Math.PI * 2,
          tiltX: (seeded(s + 5) - 0.5) * 0.5,
          tiltY: (seeded(s + 6) - 0.5) * 0.5,
          scale: bt.scaleBoost * (0.82 + seeded(s + 7) * 0.48),
          color,
        });
      }

      for (let i = 0; i < bt.lights; i += 1) {
        const s = bt.seedOffset + 900 + i * 7;
        const a = seeded(s) * Math.PI * 2;
        const rad = (0.35 + seeded(s + 1) * 0.65) * bt.canopyRadius;
        const hOff = (seeded(s + 2) * 0.85 - 0.1) * bt.canopyHeight;
        extraLights.push({
          x: crownX + Math.cos(a) * rad,
          y: crownY + hOff,
          z: crownZ + Math.sin(a) * rad,
          phase: seeded(s + 3) * Math.PI * 2,
        });
      }
    });

    // 3) 꽃송이 사이에 살짝 빛나는 작은 오너먼트
    const ornList: Array<{ x: number; y: number; z: number; color: string }> = [];
    const ornCount = 20;
    for (let i = 0; i < ornCount; i += 1) {
      const u = 0.08 + (i / ornCount) * 0.78;
      const y = CONE_BASE_Y + u * CONE_HEIGHT;
      const r = CONE_BASE_RADIUS * (1 - u) + CONE_TOP_RADIUS * u + 0.06;
      const a = i * 2.25 + 0.4;
      ornList.push({
        x: Math.cos(a) * r,
        y,
        z: Math.sin(a) * r,
        color: ORNAMENT_COLORS[i % ORNAMENT_COLORS.length],
      });
    }

    return { allBlossoms: blossoms, ornaments: ornList, bgLights: extraLights };
  }, []);

  // 언덕에 떨어진 곡면 벚꽃잎들
  const fallenPetals = useMemo(() => {
    return Array.from({ length: GACHA_PARTICLE_COUNTS.fallenPetals }, (_, i) => {
      const s = 1500 + i * 5;
      const a = seeded(s) * Math.PI * 2;
      const dist = 0.4 + Math.sqrt(seeded(s + 1)) * 4.7;
      const x = Math.cos(a) * dist;
      const z = -0.35 + Math.sin(a) * dist;
      return {
        x,
        y: getGroundHeight(x, z) + 0.014,
        z,
        rx: -Math.PI / 2 + (seeded(s + 2) - 0.5) * 0.2,
        ry: seeded(s + 3) * Math.PI * 2,
        rz: (seeded(s + 4) - 0.5) * 0.2,
        scale: 0.9 + seeded(s + 5) * 0.85,
        color: GACHA_COLORS.petalColors[i % GACHA_COLORS.petalColors.length],
      };
    });
  }, []);

  useEffect(() => {
    const pMesh = petalsInstRef.current;
    const cMesh = centersInstRef.current;
    if (pMesh && cMesh) {
      const matrix = new Matrix4();
      const quat = new Quaternion();
      const baseNormal = new Vector3(0, 0, 1);
      const targetNormal = new Vector3();
      const spinQuat = new Quaternion();
      const tiltQuat = new Quaternion();
      const euler = new Euler();
      const pos = new Vector3();
      const scale = new Vector3();
      const color = new Color();
      const centerColor = new Color("#f6d265");

      allBlossoms.forEach((b, index) => {
        targetNormal.set(b.nx, b.ny, b.nz).normalize();
        quat.setFromUnitVectors(baseNormal, targetNormal);
        euler.set(b.tiltX, b.tiltY, 0, "XYZ");
        tiltQuat.setFromEuler(euler);
        spinQuat.setFromAxisAngle(baseNormal, b.spin);
        quat.multiply(tiltQuat).multiply(spinQuat);

        pos.set(b.x, b.y, b.z);
        scale.setScalar(b.scale);
        matrix.compose(pos, quat, scale);
        pMesh.setMatrixAt(index, matrix);
        pMesh.setColorAt(index, color.set(b.color));

        // 작은 황금 꽃술 중심을 꽃잎 바로 앞쪽(로컬 +Z)에 정확히 붙인다.
        pos.addScaledVector(targetNormal, 0.018 * b.scale);
        scale.setScalar(b.scale);
        matrix.compose(pos, quat, scale);
        cMesh.setMatrixAt(index, matrix);
        cMesh.setColorAt(index, centerColor);
      });
      pMesh.instanceMatrix.needsUpdate = true;
      if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
      cMesh.instanceMatrix.needsUpdate = true;
      if (cMesh.instanceColor) cMesh.instanceColor.needsUpdate = true;
    }

    const oMesh = ornamentsRef.current;
    if (oMesh) {
      const matrix = new Matrix4();
      const quat = new Quaternion();
      const pos = new Vector3();
      const scale = new Vector3(1, 1, 1);
      const color = new Color();
      ornaments.forEach((o, i) => {
        pos.set(o.x, o.y, o.z);
        matrix.compose(pos, quat, scale);
        oMesh.setMatrixAt(i, matrix);
        oMesh.setColorAt(i, color.set(o.color));
      });
      oMesh.instanceMatrix.needsUpdate = true;
      if (oMesh.instanceColor) oMesh.instanceColor.needsUpdate = true;
    }

    const fpMesh = fallenPetalsRef.current;
    if (fpMesh) {
      const matrix = new Matrix4();
      const euler = new Euler();
      const quat = new Quaternion();
      const pos = new Vector3();
      const scale = new Vector3();
      const color = new Color();
      fallenPetals.forEach((fp, i) => {
        pos.set(fp.x, fp.y, fp.z);
        euler.set(fp.rx, fp.ry, fp.rz, "XYZ");
        quat.setFromEuler(euler);
        scale.setScalar(fp.scale);
        matrix.compose(pos, quat, scale);
        fpMesh.setMatrixAt(i, matrix);
        fpMesh.setColorAt(i, color.set(fp.color));
      });
      fpMesh.instanceMatrix.needsUpdate = true;
      if (fpMesh.instanceColor) fpMesh.instanceColor.needsUpdate = true;
    }
  }, [allBlossoms, ornaments, fallenPetals]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const preset = GACHA_COLORS[timeOfDay];
    if (starMatRef.current) {
      starMatRef.current.emissiveIntensity = preset.treeStarGlow * (0.9 + Math.sin(t * 2.4) * 0.14);
    }
    bulbMatsRef.current.forEach((mat, idx) => {
      if (!mat) return;
      const pulse = 0.72 + 0.28 * Math.sin(t * 2.6 + (heroLights[idx]?.phase ?? 0));
      mat.emissiveIntensity = preset.lampGlow * pulse;
    });
    bgBulbMatsRef.current.forEach((mat, idx) => {
      if (!mat) return;
      const pulse = 0.68 + 0.32 * Math.sin(t * 2.1 + (bgLights[idx]?.phase ?? 0));
      mat.emissiveIntensity = preset.lampGlow * 0.9 * pulse;
    });
  });

  return (
    <group>
      {/* 모든 나무의 입체 5꽃잎 벚꽃 송이 (단 2 draw call: 꽃잎 · 황금 수술 중심!) */}
      <instancedMesh
        ref={petalsInstRef}
        args={[blossomGeo, undefined, allBlossoms.length]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial roughness={0.86} metalness={0} side={DoubleSide} />
      </instancedMesh>
      <instancedMesh
        ref={centersInstRef}
        args={[undefined, undefined, allBlossoms.length]}
      >
        <octahedronGeometry args={[0.022, 0]} />
        <meshStandardMaterial roughness={0.62} metalness={0.08} />
      </instancedMesh>

      {/* 메인 360° 대칭 원뿔 벚꽃 크리스마스 트리 */}
      <group position={GACHA_LAYOUT.tree}>
        {/* 짧고 튼튼한 어두운 갈색 줄기 */}
        <mesh position={[0, 0.29, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.16, 0.25, 0.58, 16]} />
          <meshStandardMaterial color={GACHA_COLORS.trunk} map={barkTextures.colorMap} bumpMap={barkTextures.bumpMap} bumpScale={0.065} roughness={0.94} />
        </mesh>

        {/* 속이 비치지 않도록 살짝 안쪽에 둔 따뜻한 로즈빛 코어 원뿔 */}
        <mesh position={[0, CONE_BASE_Y + CONE_HEIGHT * 0.5, 0]} castShadow receiveShadow>
          <coneGeometry args={[CONE_BASE_RADIUS - 0.14, CONE_HEIGHT - 0.06, 28]} />
          <meshStandardMaterial color="#d4829a" roughness={0.92} />
        </mesh>

        {/* 꽃 사이에 살짝 빛나는 작은 오너먼트 */}
        <instancedMesh ref={ornamentsRef} args={[undefined, undefined, ornaments.length]}>
          <sphereGeometry args={[0.058, 12, 10]} />
          <meshStandardMaterial roughness={0.26} metalness={0.42} />
        </instancedMesh>

        {/* 원뿔을 매끈하게 감는 금빛 와이어 & 따뜻한 전구 */}
        <mesh geometry={garlandGeo}>
          <meshStandardMaterial color={GACHA_COLORS.machineGold} metalness={0.62} roughness={0.32} />
        </mesh>
        {heroLights.map((light, idx) => (
          <mesh key={idx} position={[light.x, light.y, light.z]}>
            <sphereGeometry args={[0.032, 10, 8]} />
            <meshStandardMaterial
              ref={(mat) => {
                bulbMatsRef.current[idx] = mat;
              }}
              color="#fff1cc"
              emissive="#ffcf78"
              emissiveIntensity={GACHA_COLORS[timeOfDay].lampGlow}
              toneMapped={false}
            />
          </mesh>
        ))}

        {/* 꼭대기에 선명하게 빛나는 5각 황금 별 */}
        <mesh geometry={starGeo} position={[0, CONE_BASE_Y + CONE_HEIGHT + 0.22, 0]} castShadow>
          <meshStandardMaterial
            ref={starMatRef}
            color="#fff0a8"
            emissive="#ffd269"
            emissiveIntensity={GACHA_COLORS[timeOfDay].treeStarGlow}
            metalness={0.38}
            roughness={0.22}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* 균형 잡힌 좌·우 배경 벚꽃나무 줄기 & 가지 */}
      {BACKGROUND_TREES.map((bt, idx) => {
        const baseY = getGroundHeight(bt.x, bt.z);
        return (
          <group key={idx} position={[bt.x, baseY, bt.z]} rotation={[bt.tiltX, 0, bt.tiltZ]}>
            <mesh position={[0, bt.height * 0.48, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.075, 0.2, bt.height * 1.02, 12]} />
              <meshStandardMaterial color={GACHA_COLORS.trunk} map={barkTextures.colorMap} bumpMap={barkTextures.bumpMap} bumpScale={0.065} roughness={0.94} />
            </mesh>
            <mesh position={[-0.32, bt.height * 0.84, 0.18]} rotation={[0.28, 0, 0.54]} castShadow>
              <cylinderGeometry args={[0.036, 0.085, 1.25, 8]} />
              <meshStandardMaterial color={GACHA_COLORS.trunk} map={barkTextures.colorMap} bumpMap={barkTextures.bumpMap} bumpScale={0.065} roughness={0.94} />
            </mesh>
            <mesh position={[0.36, bt.height * 0.86, -0.16]} rotation={[-0.24, 0, -0.58]} castShadow>
              <cylinderGeometry args={[0.034, 0.08, 1.2, 8]} />
              <meshStandardMaterial color={GACHA_COLORS.trunk} map={barkTextures.colorMap} bumpMap={barkTextures.bumpMap} bumpScale={0.065} roughness={0.94} />
            </mesh>
          </group>
        );
      })}

      {/* 배경 벚꽃나무의 은은한 전구 보케 포인트 */}
      {bgLights.map((light, idx) => (
        <mesh key={idx} position={[light.x, light.y, light.z]}>
          <sphereGeometry args={[0.038, 8, 8]} />
          <meshStandardMaterial
            ref={(mat) => {
              bgBulbMatsRef.current[idx] = mat;
            }}
            color="#fff0cc"
            emissive="#ffcf78"
            emissiveIntensity={GACHA_COLORS[timeOfDay].lampGlow * 0.9}
            toneMapped={false}
          />
        </mesh>
      ))}

      {/* 잔디 위에 떨어진 곡면 벚꽃잎 */}
      <instancedMesh ref={fallenPetalsRef} args={[petalGeo, undefined, fallenPetals.length]} receiveShadow>
        <meshStandardMaterial roughness={0.84} side={DoubleSide} />
      </instancedMesh>
    </group>
  );
}
