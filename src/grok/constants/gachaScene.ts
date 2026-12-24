import { CAPSULE_PALETTES } from "@/grok/constants/gachaGifts";
import { IS_TOUCH_DEVICE } from "@/lib/device";

/** 잔디 언덕의 정확한 높이. 중앙(r <= 4.2)은 기존과 완전히 동일하게 유지하고 바깥쪽은 멀리까지 완만하게 굽이쳐 지평선으로 사라진다. */
export function getGroundHeight(x: number, z: number): number {
  const r = Math.hypot(x, z + 0.4);
  const backHill = Math.exp(-((z + 2.8) * (z + 2.8)) / 9.5) * 0.16;
  const gentleWave = Math.sin(x * 0.45) * 0.025 * Math.cos(z * 0.35);

  if (r <= 4.2) {
    return backHill + gentleWave;
  }

  // 중앙 활동 반경 바깥은 완만한 언덕 굴곡과 함께 서서히 낮아져 밤안개 속으로 자연스럽게 녹아든다.
  const outside = r - 4.2;
  const smoothDrop = -Math.min(4.6, Math.pow(outside, 1.28) * 0.095);
  const distantRoll =
    Math.sin(x * 0.16 + 0.6) * Math.cos(z * 0.14 - 0.3) * Math.min(0.85, outside * 0.065) +
    Math.sin(x * 0.09 - z * 0.11) * Math.min(0.55, outside * 0.035);
  const ridgeLift = z < -6.5 ? Math.min(1.6, Math.pow((-z - 6.5) / 14, 1.55) * 1.45) : 0;

  return backHill + gentleWave + smoothDrop + distantRoll + ridgeLift;
}

/** 우사기 이동 가능 반경과 장애물 충돌 원 (중심 x, z, 반지름). */
export const GACHA_COLLIDERS = {
  walkRadius: 3.7,
  machine: { x: 1.32, z: -0.15, radius: 1.02 },
  tree: { x: -2.15, z: -1.65, radius: 1.2 },
} as const;

export const GACHA_LAYOUT = {
  // 컨셉 영상 구도 그대로: 왼쪽 벚꽃 크리스마스 트리 · 중앙 우사기(+캡슐) · 오른쪽 가챠 머신
  machine: [1.32, getGroundHeight(1.32, -0.15), -0.15] as const,
  machineRotationY: -0.22,
  usagi: [-0.38, getGroundHeight(-0.38, 0.35), 0.35] as const,
  usagiRotationY: 0.2,
  tree: [-2.15, getGroundHeight(-2.15, -1.65), -1.65] as const,
  capsuleStart: [1.06, getGroundHeight(1.06, 0.4) + 0.38, 0.4] as const,
  capsuleRest: [0.22, getGroundHeight(0.22, 0.85) + 0.27, 0.85] as const,
  capsuleOpen: [0.16, 1.18, 1.12] as const,
  meadowRadius: 34,
} as const;

/** 우사기 발밑 기준 카메라 추적 타겟 높이 오프셋. */
export const GACHA_FOLLOW_TARGET_HEIGHT = 0.65;

export const GACHA_CAMERA = {
  fov: 42,
  // 초기부터 우사기 스폰 위치를 타겟으로 삼고, 위쪽에서 약간 내려다보는 하이앵글 구도
  position: [GACHA_LAYOUT.usagi[0], GACHA_LAYOUT.usagi[1] + 4.3, GACHA_LAYOUT.usagi[2] + 6.4] as const,
  target: [GACHA_LAYOUT.usagi[0], GACHA_LAYOUT.usagi[1] + GACHA_FOLLOW_TARGET_HEIGHT, GACHA_LAYOUT.usagi[2]] as const,
  minDistance: 3.2,
  maxDistance: 11.5,
  maxPolarAngle: Math.PI / 2 - 0.05,
} as const;

/** 머신 로컬 기준 다이얼(흰색 손잡이) 중심 위치. */
export const GACHA_DIAL_LOCAL = [-0.22, 0.86, 0.65] as const;

/** 다이얼 중심의 월드 좌표 (머신 위치 + Y회전 반영). */
export function getGachaDialWorldPosition(): [number, number, number] {
  const [mx, my, mz] = GACHA_LAYOUT.machine;
  const [lx, ly, lz] = GACHA_DIAL_LOCAL;
  const c = Math.cos(GACHA_LAYOUT.machineRotationY);
  const s = Math.sin(GACHA_LAYOUT.machineRotationY);
  return [mx + lx * c + lz * s, my + ly, mz - lx * s + lz * c];
}

/** 머신 정면(+Z) 방향의 월드 단위 벡터. */
export function getGachaMachineFrontNormal(): [number, number, number] {
  return [Math.sin(GACHA_LAYOUT.machineRotationY), 0, Math.cos(GACHA_LAYOUT.machineRotationY)];
}

export const GACHA_EXPOSURE = 0.94;

export const GACHA_COLORS = {
  day: {
    background: "#5c507d",
    fog: "#7e607c",
    fogDensity: 0.015,
    skyZenith: "#4a4678",
    skyMid: "#7d6396",
    skyHorizon: "#d88b92",
    skyGlow: "#f0b39e",
    mountainNear: "#5b466a",
    mountainMid: "#74597d",
    mountainFar: "#94718e",
    hemiSky: "#d9b4c4",
    hemiGround: "#3b4a2b",
    hemiIntensity: 0.46,
    keyColor: "#ffd6a8",
    keyIntensity: 1.38,
    rimColor: "#f09db8",
    rimIntensity: 0.48,
    grassTint: "#9eb57e",
    treeLightIntensity: 0.36,
    machineLightIntensity: 0.34,
    usagiFillIntensity: 0.32,
    lampGlow: 1.55,
    treeStarGlow: 1.85,
    starOpacity: 0.55,
    bokehOpacity: 0.3,
  },
  night: {
    background: "#101433",
    fog: "#2f244c",
    fogDensity: 0.044,
    skyZenith: "#101433",
    skyMid: "#26204b",
    skyHorizon: "#5d3c63",
    skyGlow: "#8d5a76",
    mountainNear: "#261f42",
    mountainMid: "#392b54",
    mountainFar: "#563b63",
    hemiSky: "#8886c4",
    hemiGround: "#201a33",
    hemiIntensity: 0.58,
    keyColor: "#c9cff2",
    keyIntensity: 0.72,
    rimColor: "#d992b5",
    rimIntensity: 0.62,
    grassTint: "#99a888",
    treeLightIntensity: 0.72,
    machineLightIntensity: 0.65,
    usagiFillIntensity: 0.85,
    lampGlow: 2.25,
    treeStarGlow: 2.35,
    starOpacity: 0.95,
    bokehOpacity: 0.48,
  },
  machineBody: "#e496ac",
  machineAccent: "#c84f67",
  machineCream: "#f3e6e2",
  machineGold: "#d4a24c",
  machineDark: "#3e1d29",
  ribbon: "#c93f56",
  trunk: "#7a5b4e",
  sakuraBlossoms: ["#ffe4ec", "#f9b8cb", "#eba0b8", "#d6809c"] as const,
  petalColors: ["#ffd2e0", "#f5a5be", "#ffe8f0", "#eb8fab"] as const,
} as const;

export const GACHA_PARTICLE_COUNTS = {
  sakuraPetals: IS_TOUCH_DEVICE ? 105 : 200,
  fallenPetals: IS_TOUCH_DEVICE ? 95 : 175,
  grassTufts: IS_TOUCH_DEVICE ? 220 : 420,
  sparkles: IS_TOUCH_DEVICE ? 22 : 42,
  burstPetals: IS_TOUCH_DEVICE ? 28 : 50,
  burstStars: IS_TOUCH_DEVICE ? 12 : 20,
  domeCapsules: 28,
} as const;

export const GACHA_BLOOM = {
  strength: 0.21,
  radius: 0.32,
  threshold: 1.12,
} as const;

export const DOME_CENTER_Y = 2.02;
export const DOME_RADIUS = 0.78;
export const DOME_CAPSULE_RADIUS = 0.145;

export interface DomeCapsuleSeed {
  id: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  radiusFromCenter: number;
  angle: number;
  layerHeight: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  shellHex: string;
  accentHex: string;
}

function seededUnit(seed: number): number {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return value - Math.floor(value);
}

/** 돔 내부에 안정적으로 쌓이는 28개의 캡슐 위치·색상 시드 (렌더마다 고정). */
export const DOME_CAPSULE_SEEDS: readonly DomeCapsuleSeed[] = Array.from(
  { length: GACHA_PARTICLE_COUNTS.domeCapsules },
  (_, index) => {
    const palette = CAPSULE_PALETTES[index % CAPSULE_PALETTES.length];
    const layer = index < 11 ? 0 : index < 21 ? 1 : 2;
    const layerIndex = layer === 0 ? index : layer === 1 ? index - 11 : index - 21;
    const layerTotal = layer === 0 ? 11 : layer === 1 ? 10 : 7;
    const layerHeight = layer === 0 ? -0.44 : layer === 1 ? -0.17 : 0.1;
    const maxRingRadius = layer === 0 ? 0.43 : layer === 1 ? 0.48 : 0.3;
    const ringFactor = 0.35 + seededUnit(index * 7 + 1) * 0.65;
    const radiusFromCenter = maxRingRadius * ringFactor;
    const angle = (layerIndex / layerTotal) * Math.PI * 2 + seededUnit(index * 7 + 2) * 0.35;

    return {
      id: index,
      baseX: Math.cos(angle) * radiusFromCenter,
      baseY: DOME_CENTER_Y + layerHeight + (seededUnit(index * 7 + 3) - 0.5) * 0.06,
      baseZ: Math.sin(angle) * radiusFromCenter,
      radiusFromCenter,
      angle,
      layerHeight,
      rotX: seededUnit(index * 7 + 4) * Math.PI,
      rotY: seededUnit(index * 7 + 5) * Math.PI,
      rotZ: seededUnit(index * 7 + 6) * Math.PI,
      shellHex: palette.shellHex,
      accentHex: palette.accentHex,
    };
  },
);
