import type { MoveIntent, Obstacle, PlayerState, WalkArea, WalkWorld } from "@/types/movement";

const BODY_RADIUS = 0.42;
const ACCELERATION = 10;
const TURN_SPEED = 12;
const JUMP_SPEED = 4.7;
const GRAVITY = 12;
/** 이만큼 모자라도 올라선 것으로 봐 준다. */
const STEP_TOLERANCE = 0.06;
/** 장애물 가장자리에서 이만큼 벗어나야 떨어진다. */
const FOOTING = 0.12;
/** 밀려난 자리가 다른 장애물과 겹칠 수 있어 몇 번 되풀이한다. */
const SOLVER_PASSES = 3;

/** 한 프레임만큼 캐릭터를 움직인다. `state`를 그 자리에서 고친다. */
export function stepPlayer(state: PlayerState, intent: MoveIntent, world: WalkWorld, seconds: number) {
  const blend = 1 - Math.exp(-ACCELERATION * seconds);
  state.velocityX += (intent.x * world.speed - state.velocityX) * blend;
  state.velocityZ += (intent.z * world.speed - state.velocityZ) * blend;
  state.x += state.velocityX * seconds;
  state.z += state.velocityZ * seconds;
  for (let pass = 0; pass < SOLVER_PASSES; pass += 1) {
    for (const obstacle of world.obstacles) pushOut(state, obstacle);
    clampToArea(state, world.area);
  }

  if (intent.x !== 0 || intent.z !== 0) {
    const turn = Math.atan2(intent.x, intent.z) - state.facing;
    const shortest = Math.atan2(Math.sin(turn), Math.cos(turn));
    state.facing += shortest * (1 - Math.exp(-TURN_SPEED * seconds));
  }

  const floor = floorHeight(state, world.obstacles);
  if (intent.jump && state.grounded) {
    state.velocityY = JUMP_SPEED;
    state.grounded = false;
  }
  if (state.grounded && state.y <= floor + STEP_TOLERANCE) {
    state.y = floor;
    return;
  }
  state.velocityY -= GRAVITY * seconds;
  state.y += state.velocityY * seconds;
  state.grounded = state.velocityY <= 0 && state.y <= floor;
  if (state.grounded) {
    state.y = floor;
    state.velocityY = 0;
  }
}

function pushOut(state: PlayerState, { x, z, radius, height }: Obstacle) {
  if (state.y >= height - STEP_TOLERANCE) return;
  const offsetX = state.x - x;
  const offsetZ = state.z - z;
  const distance = Math.hypot(offsetX, offsetZ);
  const reach = radius + BODY_RADIUS;
  if (distance >= reach) return;
  // 정확히 한가운데라면 앞쪽으로 내보낸다.
  const directionX = distance === 0 ? 0 : offsetX / distance;
  const directionZ = distance === 0 ? 1 : offsetZ / distance;
  state.x = x + directionX * reach;
  state.z = z + directionZ * reach;
}

function clampToArea(state: PlayerState, area: WalkArea) {
  if (area.kind === "box") {
    state.x = Math.min(Math.max(state.x, area.minX), area.maxX);
    state.z = Math.min(Math.max(state.z, area.minZ), area.maxZ);
    return;
  }
  const distance = Math.hypot(state.x, state.z);
  if (distance <= area.radius) return;
  state.x *= area.radius / distance;
  state.z *= area.radius / distance;
}

/** 발밑의 높이. 장애물 위에 있으면 그 윗면이다. */
function floorHeight(state: PlayerState, obstacles: readonly Obstacle[]): number {
  let floor = 0;
  for (const { x, z, radius, height } of obstacles) {
    if (state.y < height - STEP_TOLERANCE) continue;
    if (Math.hypot(state.x - x, state.z - z) < radius + FOOTING) floor = Math.max(floor, height);
  }
  return floor;
}
