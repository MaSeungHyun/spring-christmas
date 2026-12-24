import { useCallback, useEffect, useRef } from "react";
import type { PointerEvent } from "react";
import { useGachaStore } from "@/grok/stores/useGachaStore";
import { playUsagiJumpSound } from "@/grok/utils/gachaAudio";
import { IS_TOUCH_DEVICE } from "@/lib/device";
import { player, pressJump, resetInput, setMoveInput } from "@/lib/player";
import { cn } from "@/lib/style";
import { useMusicStore } from "@/stores/useMusicStore";

const JOYSTICK_DEAD_ZONE = 0.12;

/** 컨셉 목업에 맞춘 미니멀 글래스모피즘 야간 HUD와 모바일 엄지 최적화 컨트롤. */
export default function GachaHud() {
  const phase = useGachaStore((state) => state.phase);
  const timeOfDay = useGachaStore((state) => state.timeOfDay);
  const sfxOn = useGachaStore((state) => state.sfxOn);
  const cancelCrank = useGachaStore((state) => state.cancelCrank);
  const toggleTimeOfDay = useGachaStore((state) => state.toggleTimeOfDay);
  const toggleSfx = useGachaStore((state) => state.toggleSfx);
  const openManager = useGachaStore((state) => state.openManager);
  const couponCount = useGachaStore((state) => (state.collection.length > 0 ? 1 : 0));

  const musicOn = useMusicStore((state) => state.musicOn);
  const setMusicOn = useMusicStore((state) => state.setMusicOn);
  const gameStarted = useMusicStore((state) => state.gameStarted);

  const soundEnabled = musicOn || sfxOn;
  const isNight = timeOfDay === "night";

  const handleToggleAllSound = () => {
    const next = !soundEnabled;
    setMusicOn(next);
    if (sfxOn !== next) toggleSfx();
  };

  const cranking = phase === "CRANKING";
  // 조이스틱은 CRANKING/OPENING/REVEAL 단계에서만 잠그고, DROPPING/TURNING/IDLE에서는 사용 가능
  const controlsLocked = phase === "CRANKING" || phase === "OPENING" || phase === "REVEAL";
  const hudDisabled = !gameStarted;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-safe">
      {/* 상단 좌측 선물상자 보관함(0/1) · 우측 사운드/낮밤 토글 */}
      <header className="relative flex w-full items-start justify-between gap-2">
        <button
          type="button"
          aria-label={`쿠폰 보관함 열기 (보유 ${couponCount}개)`}
          onClick={() => openManager("collection")}
          disabled={hudDisabled}
          className={cn(
            "grok-pill flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold text-text-primary outline-none transition-opacity hover:opacity-90 active:scale-95 focus-visible:ring-2 focus-visible:ring-brand-primary",
            hudDisabled ? "pointer-events-none opacity-0" : "pointer-events-auto",
          )}
        >
          <GiftBoxIcon />
          <span className="tabular-nums">{couponCount}</span>
        </button>

        <div className="relative flex flex-col items-end gap-2">
          <div className={cn(
            "grok-pill flex items-center gap-1 rounded-full p-1",
            hudDisabled ? "pointer-events-none opacity-0" : "pointer-events-auto",
          )}>
            <button
              type="button"
              aria-label={soundEnabled ? "소리 끄기" : "소리 켜기"}
              aria-pressed={soundEnabled}
              onClick={handleToggleAllSound}
              className="flex size-10 items-center justify-center rounded-full text-text-primary outline-none transition-opacity hover:opacity-90 active:scale-95 focus-visible:ring-2 focus-visible:ring-brand-primary"
            >
              {soundEnabled ? <SpeakerOnIcon /> : <SpeakerOffIcon />}
            </button>
            <button
              type="button"
              aria-label={isNight ? "황혼 조명으로 전환" : "밤 조명으로 전환"}
              aria-pressed={isNight}
              onClick={toggleTimeOfDay}
              className="flex size-10 items-center justify-center rounded-full text-text-primary outline-none transition-opacity hover:opacity-90 active:scale-95 focus-visible:ring-2 focus-visible:ring-brand-primary"
            >
              {isNight ? <MoonIcon /> : <SunIcon />}
            </button>
          </div>
        </div>
      </header>

      {/* 다이얼 돌리기(CRANKING) 중 안내 필 + 취소 */}
      {cranking && !hudDisabled && (
        <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center px-4">
          <div className="grok-pill pointer-events-auto flex items-center gap-3 rounded-full py-1.5 pl-4 pr-1.5 text-sm text-text-primary">
            <span className="whitespace-nowrap">손잡이를 세 바퀴 돌려주세요</span>
            <button
              type="button"
              onClick={cancelCrank}
              className="rounded-full px-3 py-1 text-xs text-text-secondary outline-none transition-opacity hover:opacity-90 active:scale-95 focus-visible:ring-2 focus-visible:ring-brand-primary"
            >
              취소
            </button>
          </div>
        </div>
      )}

      {/* 하단 좌측 원형 글래스 조이스틱 · 우측 모바일 엄지 최적화 원형 점프 버튼 */}
      <footer
        aria-hidden={cranking || hudDisabled}
        className={cn(
          "flex w-full items-end justify-between gap-6 px-7 pb-8 transition-opacity duration-300 sm:px-9 sm:pb-9",
          (cranking || hudDisabled) && "pointer-events-none invisible opacity-0",
        )}
      >
        <div className="flex flex-col items-start gap-2">
          {IS_TOUCH_DEVICE ? (
            <GlassJoystick disabled={controlsLocked || hudDisabled} />
          ) : (
            <p className="grok-pill rounded-full px-3.5 py-1.5 text-xs text-text-secondary">
              WASD 이동 · Space 점프 · 다이얼 클릭
            </p>
          )}
        </div>

        <div className="mb-5 flex items-center justify-center sm:mb-6">
          <button
            type="button"
            aria-label="점프"
            disabled={hudDisabled}
            onPointerDown={(event) => {
              if (hudDisabled) return;
              event.stopPropagation();
              if (!player.airborne) playUsagiJumpSound();
              pressJump();
            }}
            onPointerMove={(event) => event.stopPropagation()}
            onPointerUp={(event) => event.stopPropagation()}
            onPointerCancel={(event) => event.stopPropagation()}
            onClick={(event) => {
              if (hudDisabled) return;
              if (event.detail === 0) {
                if (!player.airborne) playUsagiJumpSound();
                pressJump();
              }
            }}
            className={cn(
              "grok-btn-jump flex size-18 touch-none flex-col items-center justify-center gap-0.5 rounded-full text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-brand-primary sm:size-20 sm:text-sm",
              hudDisabled ? "pointer-events-none" : "pointer-events-auto",
            )}
          >
            <JumpHopIcon />
            <span>점프</span>
          </button>
        </div>
      </footer>
    </div>
  );
}

/** 반투명 글래스 링 & 펄리 핑크 엄지 손잡이를 갖춘 원형 조이스틱. */
function GlassJoystick({ disabled }: { disabled: boolean }) {
  const padRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef<number | null>(null);
  const touchIdRef = useRef<number | null>(null);

  const moveKnob = useCallback((x: number, y: number) => {
    if (knobRef.current) knobRef.current.style.transform = `translate(${x}px, ${y}px)`;
  }, []);

  const steerAt = useCallback(
    (clientX: number, clientY: number) => {
      const pad = padRef.current;
      if (!pad) return;
      const box = pad.getBoundingClientRect();
      const travel = box.width * 0.31;
      const x = (clientX - box.left - box.width / 2) / travel;
      const y = (clientY - box.top - box.height / 2) / travel;
      const length = Math.hypot(x, y);
      const scale = length > 1 ? 1 / length : 1;
      moveKnob(x * scale * travel, y * scale * travel);
      if (length < JOYSTICK_DEAD_ZONE) setMoveInput(0, 0);
      else setMoveInput(x * scale, -y * scale);
    },
    [moveKnob],
  );

  const releaseJoystick = useCallback(() => {
    pointerRef.current = null;
    touchIdRef.current = null;
    moveKnob(0, 0);
    resetInput();
  }, [moveKnob]);

  useEffect(() => {
    if (disabled) releaseJoystick();
  }, [disabled, releaseJoystick]);

  // iOS Safari에서 안정적으로 작동하도록 touch 이벤트를 직접 처리한다.
  // touchstart에서 preventDefault로 브라우저 스크롤과 OrbitControls 간섭을 차단하고,
  // touch.identifier로 멀티터치 중에도 첫 터치만 정확히 추적한다.
  useEffect(() => {
    const pad = padRef.current;
    if (!pad) return;

    const handleTouchStart = (event: TouchEvent) => {
      if (disabled || touchIdRef.current !== null) return;
      event.preventDefault();
      event.stopPropagation();
      const touch = event.changedTouches[0];
      if (!touch) return;
      touchIdRef.current = touch.identifier;
      steerAt(touch.clientX, touch.clientY);
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (touchIdRef.current === null) return;
      event.preventDefault();
      event.stopPropagation();
      for (let i = 0; i < event.changedTouches.length; i++) {
        const touch = event.changedTouches[i];
        if (touch.identifier === touchIdRef.current) {
          steerAt(touch.clientX, touch.clientY);
          return;
        }
      }
    };

    const handleTouchEnd = (event: TouchEvent) => {
      if (touchIdRef.current === null) return;
      for (let i = 0; i < event.changedTouches.length; i++) {
        const touch = event.changedTouches[i];
        if (touch.identifier === touchIdRef.current) {
          event.stopPropagation();
          releaseJoystick();
          return;
        }
      }
    };

    pad.addEventListener("touchstart", handleTouchStart, { passive: false });
    window.addEventListener("touchmove", handleTouchMove, { capture: true, passive: false });
    window.addEventListener("touchend", handleTouchEnd, { capture: true });
    window.addEventListener("touchcancel", handleTouchEnd, { capture: true });

    return () => {
      pad.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove, { capture: true });
      window.removeEventListener("touchend", handleTouchEnd, { capture: true });
      window.removeEventListener("touchcancel", handleTouchEnd, { capture: true });
    };
  }, [disabled, releaseJoystick, steerAt]);

  // 마우스(데스크톱)용 pointer 이벤트 - 터치가 활성화되지 않은 경우에만 처리
  useEffect(() => {
    const onPointerMove = (event: globalThis.PointerEvent) => {
      if (pointerRef.current === null || event.pointerId !== pointerRef.current) return;
      if (touchIdRef.current !== null) return;
      event.stopPropagation();
      steerAt(event.clientX, event.clientY);
    };
    const onPointerEnd = (event: globalThis.PointerEvent) => {
      if (pointerRef.current === null || event.pointerId !== pointerRef.current) return;
      if (touchIdRef.current !== null) return;
      event.stopPropagation();
      releaseJoystick();
    };
    const onBlur = () => releaseJoystick();
    const onVisibility = () => {
      if (document.hidden) releaseJoystick();
    };
    window.addEventListener("pointermove", onPointerMove, { capture: true, passive: true });
    window.addEventListener("pointerup", onPointerEnd, { capture: true });
    window.addEventListener("pointercancel", onPointerEnd, { capture: true });
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pointermove", onPointerMove, { capture: true });
      window.removeEventListener("pointerup", onPointerEnd, { capture: true });
      window.removeEventListener("pointercancel", onPointerEnd, { capture: true });
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      releaseJoystick();
    };
  }, [releaseJoystick, steerAt]);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
    // 터치가 이미 활성화된 경우 pointer 이벤트 무시 (중복 방지)
    if (disabled || pointerRef.current !== null || touchIdRef.current !== null) return;
    // 마우스 포인터만 처리 (터치는 touchstart에서 처리)
    if (event.pointerType === "touch") return;
    pointerRef.current = event.pointerId;
    steerAt(event.clientX, event.clientY);
  };

  return (
    <div
      ref={padRef}
      role="application"
      aria-label="끌어서 캐릭터 움직이기"
      className="grok-joystick pointer-events-auto flex size-32 touch-none select-none items-center justify-center rounded-full sm:size-36"
      onPointerDown={handlePointerDown}
    >
      <span className="grok-joystick-ring" aria-hidden="true" />
      <span className="pointer-events-none absolute top-2 text-xs text-text-primary/55" aria-hidden="true">
        ⌃
      </span>
      <span className="pointer-events-none absolute bottom-2 rotate-180 text-xs text-text-primary/55" aria-hidden="true">
        ⌃
      </span>
      <span className="pointer-events-none absolute left-2.5 -rotate-90 text-xs text-text-primary/55" aria-hidden="true">
        ⌃
      </span>
      <span className="pointer-events-none absolute right-2.5 rotate-90 text-xs text-text-primary/55" aria-hidden="true">
        ⌃
      </span>
      <div ref={knobRef} className="grok-joystick-knob size-14 rounded-full sm:size-16" />
    </div>
  );
}

function GiftBoxIcon() {
  return (
    <svg className="size-5 text-brand-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="8" width="18" height="4" rx="1" fill="currentColor" fillOpacity="0.18" />
      <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
      <line x1="12" y1="8" x2="12" y2="21" />
      <path d="M12 8H8.5a2.25 2.25 0 1 1 0-4.5C10.8 3.5 12 8 12 8Z" />
      <path d="M12 8h3.5a2.25 2.25 0 1 0 0-4.5C13.2 3.5 12 8 12 8Z" />
    </svg>
  );
}

function SpeakerOnIcon() {
  return (
    <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" fillOpacity="0.25" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M18.8 5.8a9 9 0 0 1 0 12.4" />
    </svg>
  );
}

function SpeakerOffIcon() {
  return (
    <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" fillOpacity="0.15" />
      <line x1="22" y1="9" x2="16" y2="15" />
      <line x1="16" y1="9" x2="22" y2="15" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <line x1="12" y1="2.5" x2="12" y2="5" />
      <line x1="12" y1="19" x2="12" y2="21.5" />
      <line x1="4.9" y1="4.9" x2="6.7" y2="6.7" />
      <line x1="17.3" y1="17.3" x2="19.1" y2="19.1" />
      <line x1="2.5" y1="12" x2="5" y2="12" />
      <line x1="19" y1="12" x2="21.5" y2="12" />
      <line x1="4.9" y1="19.1" x2="6.7" y2="17.3" />
      <line x1="17.3" y1="6.7" x2="19.1" y2="4.9" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a6.8 6.8 0 0 0 11 11Z" />
    </svg>
  );
}

function JumpHopIcon() {
  return (
    <svg className="size-5 sm:size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4.5l5.5 5.5H14v5h-4v-5H6.5L12 4.5Z" fill="currentColor" fillOpacity="0.16" />
      <path d="M8.5 19h7" />
    </svg>
  );
}
