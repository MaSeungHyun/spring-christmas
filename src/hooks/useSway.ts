import { useMemo, useRef } from "react";
import type { RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { Quaternion, Vector3 } from "three";
import type { Object3D } from "three";

const STIFFNESS = 95;
const DAMPING = 6;
/** 움직임이 갑자기 바뀔 때 반대로 쏠리는 정도. */
const INERTIA = 0.85;
/** 끝이 밀려나는 최대 거리 (m)와, 순간 이동처럼 튀는 속도를 거르는 한계 (m/s). */
const MAX_OFFSET = 0.17;
const MAX_SPEED = 8;
const MAX_STEP_SECONDS = 0.033;

/**
 * 붙어 있는 것이 움직이면 뒤늦게 따라오며 출렁이는 거리. `anchorRef` 자신의 좌표로 돌려준다.
 * 프레임마다 바뀌므로 상태가 아니라 같은 벡터를 고쳐 쓴다.
 */
export function useSway(anchorRef: RefObject<Object3D | null>): Vector3 {
  const offset = useMemo(() => new Vector3(), []);
  const work = useRef({
    started: false,
    position: new Vector3(),
    previous: new Vector3(),
    velocity: new Vector3(),
    change: new Vector3(),
    swing: new Vector3(),
    rotation: new Quaternion(),
  });

  useFrame((_, delta) => {
    const anchor = anchorRef.current;
    if (!anchor || delta === 0) return;
    const { position, previous, velocity, change, swing, rotation } = work.current;
    anchor.getWorldPosition(position);
    if (!work.current.started) {
      previous.copy(position);
      work.current.started = true;
    }
    change.copy(position).sub(previous).divideScalar(delta).clampLength(0, MAX_SPEED);
    previous.copy(position);
    // 속도가 바뀐 만큼 반대쪽으로 밀린다.
    const nextVelocity = position.copy(change);
    change.sub(velocity).applyQuaternion(anchor.getWorldQuaternion(rotation).invert());
    velocity.copy(nextVelocity);

    const seconds = Math.min(delta, MAX_STEP_SECONDS);
    swing.addScaledVector(change, -INERTIA);
    swing.addScaledVector(offset, -STIFFNESS * seconds).multiplyScalar(Math.exp(-DAMPING * seconds));
    offset.addScaledVector(swing, seconds).clampLength(0, MAX_OFFSET);
  });

  return offset;
}
