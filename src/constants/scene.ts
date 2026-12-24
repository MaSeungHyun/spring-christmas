import type { TreeTier } from "@/types/scene";

/** 다른 탭에 있다 돌아왔을 때 움직임이 한꺼번에 건너뛰지 않게 하는 한 프레임의 최대 시간 (초). */
export const MAX_FRAME_SECONDS = 0.1;

export const NIGHT_COLOR = "#0b1626";
export const SNOW_COLOR = "#eef4fb";
export const GOLD_COLOR = "#ffc857";
export const SCARF_COLOR = "#c8374a";
export const HAT_COLOR = "#d63a48";

export const CAMERA_FOV = 45;
export const CAMERA_MIN_DISTANCE = 4;
/** 카메라가 바닥 아래로 내려가지 않는 최대 각도 (라디안). */
export const CAMERA_MAX_POLAR_ANGLE = Math.PI / 2 - 0.05;

/** 시작할 때 멀리서 돌아 들어오는 카메라. */
export const INTRO = { seconds: 3.2, distanceScale: 1.4, angle: 1.1 } as const;
export const BLOOM = { strength: 0.45, radius: 0.55, threshold: 0.9 } as const;

export const TREE_TIERS: readonly TreeTier[] = [
  { radius: 1.5, height: 1.3, baseY: 0.55 },
  { radius: 1.22, height: 1.2, baseY: 1.25 },
  { radius: 0.93, height: 1.1, baseY: 1.95 },
  { radius: 0.6, height: 1, baseY: 2.7 },
];
/** 트리에 불을 켜는 단계. 가지 단마다 하나씩, 마지막은 별이다. */
export const TREE_LIGHT_STEPS = TREE_TIERS.length + 1;
export const TREE_COLOR = "#1f6b45";
export const TRUNK_COLOR = "#6b432a";
export const STAR_Y = 3.85;

export const BULB_COLORS = ["#ff5a5f", "#ffc857", "#4fc3f7", "#8be28b"] as const;
export const BULB_RADIUS = 0.055;
/** 한 단에서 전구 줄을 두르는 높이 (0은 아래쪽 끝, 1은 꼭대기). */
export const BULB_RING_HEIGHTS: readonly number[] = [0.04, 0.34];
/** 이웃한 전구 사이의 거리. */
export const BULB_SPACING = 0.42;
export const BULB_TWINKLE = { base: 1.8, amplitude: 1.2, speed: 2.2 } as const;

/** 눈이 내리는 공간의 크기. */
export const SNOW_AREA = { width: 20, height: 10 } as const;
export const SNOW_SPEED = { min: 0.4, max: 1.1 } as const;
