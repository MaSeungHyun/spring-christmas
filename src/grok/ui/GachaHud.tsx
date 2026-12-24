import { useEffect, useRef } from "react";
import type { PointerEvent } from "react";
import { GACHA_REFILL_CODES } from "@/grok/constants/gachaGifts";
import { useGachaStore } from "@/grok/stores/useGachaStore";
import { playUsagiJumpSound } from "@/grok/utils/gachaAudio";
import { IS_TOUCH_DEVICE } from "@/lib/device";
import { player, pressJump, setMoveInput } from "@/lib/player";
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
  const remainingChances = useGachaStore((state) => state.remainingChances);
  const resetCount = useGachaStore((state) => state.resetCount);
  const openCodeModal = useGachaStore((state) => state.openCodeModal);
  const codesLeft = resetCount < GACHA_REFILL_CODES.length;

  const allSpent = remainingChances <= 0 && !codesLeft;

  const musicOn = useMusicStore((state) => state.musicOn);
  const setMusicOn = useMusicStore((state) => state.setMusicOn);

  const soundEnabled = musicOn || sfxOn;
  const isNight = timeOfDay === "night";

  const handleToggleAllSound = () => {
    const next = !soundEnabled;
    setMusicOn(next);
    if (sfxOn !== next) toggleSfx();
  };

  const cranking = phase === "CRANKING";

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-safe">
      {/* 상단 우측 미니멀 글래스 아이콘 필 */}
      <header className="relative flex w-full items-start justify-between gap-2">
        {/* 남은 뽑기 기회 + 초기화(코드 입력) */}
        <div className="grok-pill pointer-events-auto flex items-center gap-1 rounded-full p-1 pl-3.5 text-sm text-text-primary">
          <span className="whitespace-nowrap py-1.5">
            {allSpent ? "모든 기회를 사용했어요" : `남은 기회 ${remainingChances}회`}
          </span>
          <button
            type="button"
            onClick={openCodeModal}
            className="rounded-full px-3 py-1.5 text-xs font-semibold text-brand-primary outline-none transition-opacity hover:opacity-90 active:scale-95 focus-visible:ring-2 focus-visible:ring-brand-primary"
          >
            초기화
          </button>
        </div>
        <div className="relative flex flex-col items-end gap-2">
          <div className="grok-pill pointer-events-auto flex items-center gap-1 rounded-full p-1">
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
      {cranking && (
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
        aria-hidden={cranking}
        className={cn(
          "flex w-full items-end justify-between gap-6 px-7 pb-8 transition-opacity duration-300 sm:px-9 sm:pb-9",
          cranking && "pointer-events-none invisible opacity-0",
        )}
      >
        <div className="flex flex-col items-start gap-2">
          {IS_TOUCH_DEVICE ? (
            <GlassJoystick />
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
            onPointerDown={(event) => {
              event.stopPropagation();
              if (!player.airborne) playUsagiJumpSound();
              pressJump();
            }}
            onPointerMove={(event) => event.stopPropagation()}
            onPointerUp={(event) => event.stopPropagation()}
            onPointerCancel={(event) => event.stopPropagation()}
            onClick={(event) => {
              if (event.detail === 0) {
                if (!player.airborne) playUsagiJumpSound();
                pressJump();
              }
            }}
            className="grok-btn-jump pointer-events-auto flex size-18 touch-none flex-col items-center justify-center gap-0.5 rounded-full text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-brand-primary sm:size-20 sm:text-sm"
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
function GlassJoystick() {
  const knobRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef<number | null>(null);
  useEffect(() => () => setMoveInput(0, 0), []);

  const moveKnob = (x: number, y: number) => {
    if (knobRef.current) knobRef.current.style.transform = `translate(${x}px, ${y}px)`;
  };
  const steer = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const travel = box.width * 0.31;
    const x = (event.clientX - box.left - box.width / 2) / travel;
    const y = (event.clientY - box.top - box.height / 2) / travel;
    const length = Math.hypot(x, y);
    const scale = length > 1 ? 1 / length : 1;
    moveKnob(x * scale * travel, y * scale * travel);
    if (length < JOYSTICK_DEAD_ZONE) setMoveInput(0, 0);
    else setMoveInput(x * scale, -y * scale);
  };
  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
    if (pointerRef.current !== null) return;
    pointerRef.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    steer(event);
  };
  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
    if (event.pointerId === pointerRef.current) steer(event);
  };
  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
  };
  const handleLostCapture = (event: PointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
    if (event.pointerId !== pointerRef.current) return;
    pointerRef.current = null;
    moveKnob(0, 0);
    setMoveInput(0, 0);
  };

  return (
    <div
      role="application"
      aria-label="끌어서 캐릭터 움직이기"
      className="grok-joystick pointer-events-auto flex size-32 touch-none items-center justify-center rounded-full sm:size-36"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onLostPointerCapture={handleLostCapture}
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
