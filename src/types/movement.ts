/** 바닥에 놓인 장애물. `height`보다 높이 뛰면 넘어가거나 올라설 수 있다. */
export interface Obstacle {
  x: number;
  z: number;
  radius: number;
  height: number;
}

/** 걸어 다닐 수 있는 범위. 캐릭터의 가운데를 기준으로 잰다. */
export type WalkArea =
  | { kind: "circle"; radius: number }
  | { kind: "box"; minX: number; maxX: number; minZ: number; maxZ: number };

export interface WalkWorld {
  area: WalkArea;
  obstacles: readonly Obstacle[];
  speed: number;
}

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  velocityX: number;
  velocityY: number;
  velocityZ: number;
  /** 바라보는 방향 (라디안). 0이면 +z를 본다. */
  facing: number;
  grounded: boolean;
}

/** 월드 기준으로 가려는 방향. 길이는 1 이하. */
export interface MoveIntent {
  x: number;
  z: number;
  jump: boolean;
}
