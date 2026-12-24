import { useEffect, useRef } from "react";
import type { PointerEvent } from "react";
import { setMoveInput } from "@/lib/player";

/** 손잡이가 가운데에서 움직이는 최대 거리 (픽셀). */
const TRAVEL = 44;
/** 이보다 조금 움직인 것은 무시한다 (0~1). */
const DEAD_ZONE = 0.12;

/** 끌어서 캐릭터를 움직이는 조이스틱. */
export default function Joystick() {
  const knobRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef<number | null>(null);
  useEffect(() => () => setMoveInput(0, 0), []);

  const moveKnob = (x: number, y: number) => {
    if (knobRef.current) knobRef.current.style.transform = `translate(${x}px, ${y}px)`;
  };
  const steer = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left - box.width / 2) / TRAVEL;
    const y = (event.clientY - box.top - box.height / 2) / TRAVEL;
    const length = Math.hypot(x, y);
    const scale = length > 1 ? 1 / length : 1;
    moveKnob(x * scale * TRAVEL, y * scale * TRAVEL);
    if (length < DEAD_ZONE) setMoveInput(0, 0);
    else setMoveInput(x * scale, -y * scale);
  };
  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (pointerRef.current !== null) return;
    pointerRef.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    steer(event);
  };
  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerId === pointerRef.current) steer(event);
  };
  // 손을 떼거나 전화가 와서 끊겨도 반드시 불린다.
  const handleLostCapture = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== pointerRef.current) return;
    pointerRef.current = null;
    moveKnob(0, 0);
    setMoveInput(0, 0);
  };

  return (
    <div
      role="application"
      aria-label="끌어서 캐릭터 움직이기"
      className="pointer-events-auto flex size-32 touch-none items-center justify-center rounded-full border border-line bg-surface-1/60"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onLostPointerCapture={handleLostCapture}
    >
      <div ref={knobRef} className="size-14 rounded-full bg-brand-primary/90 shadow-lg" />
    </div>
  );
}
