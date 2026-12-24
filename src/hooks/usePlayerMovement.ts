import { useEffect, useMemo, useRef } from "react";
import type { RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector3 } from "three";
import type { Group } from "three";
import { CONCEPT_SETTINGS } from "@/constants/concepts";
import { stepPlayer } from "@/domain/playerMovement";
import { isJumpPending, player, resetInput } from "@/lib/player";
import { useSceneStore } from "@/stores/useSceneStore";
import type { MoveIntent, PlayerState } from "@/types/movement";
import type { Concept } from "@/types/scene";
import { createWalkWorld } from "@/utils/walkWorld";

/** 한 번에 멀리 움직여 장애물을 뚫지 않게 하는 한 프레임의 최대 시간 (초). */
const MAX_STEP_SECONDS = 0.05;

/** 조이스틱과 키보드 입력으로 캐릭터를 옮긴다. 방향은 지금 카메라가 보는 쪽을 기준으로 한다. */
export function usePlayerMovement(groupRef: RefObject<Group | null>, concept: Concept) {
  const world = useMemo(() => createWalkWorld(concept), [concept]);
  const stateRef = useRef<PlayerState>(null);
  const intent = useRef<MoveIntent>({ x: 0, z: 0, jump: false });
  const view = useRef(new Vector3());
  stateRef.current ??= createPlayerState(concept);

  useEffect(() => {
    resetInput();
    return resetInput;
  }, []);

  useFrame(({ camera }, delta) => {
    const group = groupRef.current;
    const state = stateRef.current;
    if (!group || !state) return;
    camera.getWorldDirection(view.current);
    const length = Math.hypot(view.current.x, view.current.z) || 1;
    const forwardX = view.current.x / length;
    const forwardZ = view.current.z / length;
    // 편지를 읽는 동안에는 움직이지 않는다.
    const active = useSceneStore.getState().readingGift === null;
    const { x, y } = player.input;
    intent.current.x = active ? forwardX * y - forwardZ * x : 0;
    intent.current.z = active ? forwardZ * y + forwardX * x : 0;
    intent.current.jump = active && isJumpPending();

    const wasGrounded = state.grounded;
    stepPlayer(state, intent.current, world, Math.min(delta, MAX_STEP_SECONDS));
    if (wasGrounded && !state.grounded && intent.current.jump) player.jumpPressedAt = -Infinity;
    group.position.set(state.x, state.y, state.z);
    group.rotation.y = state.facing;
    player.position.copy(group.position);
    player.speed = Math.hypot(state.velocityX, state.velocityZ);
    player.airborne = !state.grounded;
    player.moving = player.airborne || player.speed > 0.02;
  });
}

function createPlayerState(concept: Concept): PlayerState {
  const [x, y, z] = CONCEPT_SETTINGS[concept].usagi;
  return { x, y, z, velocityX: 0, velocityY: 0, velocityZ: 0, facing: 0, grounded: true };
}
