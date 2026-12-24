/** 유리구. 바닥의 눈은 높이 0에 있고, 구의 아래쪽은 받침 속에 묻힌다. */
export const GLOBE = { radius: 3.2, centerY: 2.3 } as const;
/** 높이 0에서 잰 유리구 안쪽의 반지름. */
export const GLOBE_FLOOR_RADIUS = Math.sqrt(GLOBE.radius ** 2 - GLOBE.centerY ** 2);

export const BASE = { topY: -0.1, height: 1.25, topRadius: 2.42, bottomRadius: 2.85 } as const;
export const PLATE = { topOffset: 0.35, height: 0.6, angle: 1, text: "Merry Christmas" } as const;
export const WOOD_COLOR = "#7a4326";
export const DESK_COLOR = "#3a1c17";

export const GLOBE_SNOW = { fallSpeed: 0.35, drag: 1.1, liftMin: 2.5, liftMax: 7, swirl: 5 } as const;

/** 유리구를 잡고 흔들 때. 기울기는 용수철처럼 손을 따라가고, 놓으면 흔들리며 제자리로 돌아온다. */
export const GLOBE_DRAG = {
  tiltPerPixel: 0.0022,
  maxTilt: 0.38,
  lift: 0.35,
  stiffness: 140,
  damping: 7,
  /** 축하할 때 옆으로 미는 세기. */
  nudge: 1.7,
  /** 이만큼(픽셀)도 움직이지 않았으면 클릭으로 본다. */
  clickTolerance: 5,
  /** 이만큼(픽셀) 넘게 흔들었으면 놓을 때 인사말이 넘어간다. */
  shakeDistance: 250,
  agitationPerPixel: 0.004,
} as const;

/** 유리구 안의 작은 나무. 가운데 트리와 겹치지 않는 왼쪽과 뒤쪽에 둔다. */
export const GLOBE_PINES = [
  { x: -1.5, z: -1.15, scale: 0.32 },
  { x: -1.95, z: -0.4, scale: 0.24 },
  { x: -0.85, z: -1.8, scale: 0.34 },
] as const;
export const GLOBE_LAMP = { x: -1.75, z: 0.85 } as const;
export const GLOBE_MOUNDS = [
  { x: -1.4, z: -1.1, radius: 0.7, height: 0.16 },
  { x: 1.35, z: -0.9, radius: 0.75, height: 0.2 },
  { x: 0.2, z: -1.5, radius: 0.65, height: 0.14 },
] as const;
