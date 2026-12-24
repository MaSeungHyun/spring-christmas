/**
 * 우사기를 마우스·손가락으로 잡고 있는 동안 OrbitControls를 잠그기 위한 가벼운 공유 플래그.
 * React 리렌더 없이 GachaUsagi가 쓰고 GachaControls가 매 프레임 읽는다.
 */
export const usagiGrabState: {
  /** 우사기 위에서 포인터를 누르고 있는 동안(잡기 대기 포함) true → 카메라 회전 잠금. */
  orbitLocked: boolean;
  /** GachaControls가 등록하는 OrbitControls 인스턴스(누르는 즉시 잠그기 위해). */
  controls: { enabled: boolean } | null;
} = {
  orbitLocked: false,
  controls: null,
};

/** 잠금 플래그를 바꾸고, 등록된 OrbitControls에도 즉시 반영한다. */
export function setUsagiOrbitLocked(locked: boolean) {
  usagiGrabState.orbitLocked = locked;
  if (locked && usagiGrabState.controls) usagiGrabState.controls.enabled = false;
}
