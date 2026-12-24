import { Vector3 } from "three";

/** 눌러 둔 점프를 기억하는 시간 (밀리초). 땅에 닿기 직전에 눌러도 뛰게 한다. */
const JUMP_BUFFER_MILLISECONDS = 150;

/** 프레임마다 읽는 조작과 캐릭터의 자리. 화면을 다시 그리지 않도록 스토어에 두지 않는다. */
export const player = {
  /** 화면 기준으로 가려는 방향. x는 오른쪽, y는 화면 안쪽이 양수다. */
  input: { x: 0, y: 0 },
  jumpPressedAt: -Infinity,
  position: new Vector3(),
  moving: false,
  /** 바닥에서 걷는 속도 (m/s). */
  speed: 0,
  airborne: false,
};

export function setMoveInput(x: number, y: number) {
  player.input.x = x;
  player.input.y = y;
}

export function pressJump() {
  player.jumpPressedAt = performance.now();
}

export function isJumpPending(): boolean {
  return performance.now() - player.jumpPressedAt < JUMP_BUFFER_MILLISECONDS;
}

export function resetInput() {
  setMoveInput(0, 0);
  player.jumpPressedAt = -Infinity;
}
