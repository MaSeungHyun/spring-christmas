import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { useGachaStore } from "@/grok/stores/useGachaStore";
import { IS_TOUCH_DEVICE } from "@/lib/device";
import { pressJump, setMoveInput } from "@/lib/player";
import { cn } from "@/lib/style";
import { useMusicStore } from "@/stores/useMusicStore";

const JOYSTICK_TRAVEL = 42;
const JOYSTICK_DEAD_ZONE = 0.12;

/** 컨셉 목업에 맞춘 미니멀 글래스모피즘 야간 HUD와 게임보이 A/B 스타일 컨트롤. */
export default function GachaHud() {
  const phase = useGachaStore((state) => state.phase);
  const timeOfDay = useGachaStore((state) => state.timeOfDay);
  const sfxOn = useGachaStore((state) => state.sfxOn);
  const nearMachine = useGachaStore((state) => state.nearMachine);
  const customCount = useGachaStore((state) => state.customGifts.length);
  const collectionCount = useGachaStore((state) => state.collection.length);
  const startTurn = useGachaStore((state) => state.startTurn);
  const startOpen = useGachaStore((state) => state.startOpen);
  const toggleTimeOfDay = useGachaStore((state) => state.toggleTimeOfDay);
  const toggleSfx = useGachaStore((state) => state.toggleSfx);
  const openManager = useGachaStore((state) => state.openManager);

  const musicOn = useMusicStore((state) => state.musicOn);
  const setMusicOn = useMusicStore((state) => state.setMusicOn);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const soundEnabled = musicOn || sfxOn;
  const isNight = timeOfDay === "night";
  const badgeCount = collectionCount + customCount;

  const handleToggleAllSound = () => {
    const next = !soundEnabled;
    setMusicOn(next);
    if (sfxOn !== next) toggleSfx();
  };

  const canInteract = phase === "IDLE" || phase === "DROPPING";
  const highlightInteract = phase === "DROPPING" || (phase === "IDLE" && nearMachine);

  const handleInteract = () => {
    if (phase === "DROPPING") startOpen();
    else if (phase === "IDLE") startTurn();
  };

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-safe">
      {/* 상단 좌·우 미니멀 글래스 아이콘 필 */}
      <header className="relative flex w-full items-start justify-between">
        <button
          type="button"
          aria-label="선물 보관함 및 추가"
          onClick={() => openManager(collectionCount > 0 ? "collection" : "add")}
          className="grok-pill pointer-events-auto relative flex size-12 items-center justify-center rounded-full text-text-primary outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-brand-primary"
        >
          <GiftIcon />
          {badgeCount > 0 && (
            <span className="grok-badge absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-semibold leading-none">
              {badgeCount > 99 ? "99+" : badgeCount}
            </span>
          )}
        </button>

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
              aria-label="설정 열기"
              aria-expanded={settingsOpen}
              onClick={() => setSettingsOpen((prev) => !prev)}
              className="flex size-10 items-center justify-center rounded-full text-text-primary outline-none transition-opacity hover:opacity-90 active:scale-95 focus-visible:ring-2 focus-visible:ring-brand-primary"
            >
              <SettingsIcon />
            </button>
          </div>

          {settingsOpen && (
            <div
              role="menu"
              aria-label="장면 설정"
              className="grok-popover pointer-events-auto flex w-48 flex-col gap-1 rounded-2xl p-2 text-left text-sm text-text-primary"
            >
              <button
                type="button"
                role="menuitem"
                onClick={toggleTimeOfDay}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 outline-none transition-colors hover:bg-text-primary/10 focus-visible:ring-2 focus-visible:ring-brand-primary"
              >
                <span>조명</span>
                <span className="text-xs font-medium text-brand-primary">
                  {isNight ? "밤 · 이브" : "황혼 · 봄빛"}
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => setMusicOn(!musicOn)}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 outline-none transition-colors hover:bg-text-primary/10 focus-visible:ring-2 focus-visible:ring-brand-primary"
              >
                <span>징글벨</span>
                <span className="text-xs text-text-secondary">{musicOn ? "켜짐" : "꺼짐"}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={toggleSfx}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 outline-none transition-colors hover:bg-text-primary/10 focus-visible:ring-2 focus-visible:ring-brand-primary"
              >
                <span>효과음</span>
                <span className="text-xs text-text-secondary">{sfxOn ? "켜짐" : "꺼짐"}</span>
              </button>
              <div className="my-1 border-t border-line/60" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setSettingsOpen(false);
                  openManager("add");
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 outline-none transition-colors hover:bg-text-primary/10 focus-visible:ring-2 focus-visible:ring-brand-primary"
              >
                <span>선물 넣기</span>
                <span className="text-xs text-text-secondary">{customCount}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setSettingsOpen(false);
                  openManager("collection");
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 outline-none transition-colors hover:bg-text-primary/10 focus-visible:ring-2 focus-visible:ring-brand-primary"
              >
                <span>보관함</span>
                <span className="text-xs text-text-secondary">{collectionCount}</span>
              </button>
              <a
                href="/"
                role="menuitem"
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-text-secondary outline-none transition-colors hover:bg-text-primary/10 hover:text-text-primary focus-visible:ring-2 focus-visible:ring-brand-primary"
              >
                <span>기본 장면으로</span>
                <span className="text-xs">↗</span>
              </a>
            </div>
          )}
        </div>
      </header>

      {/* 하단 좌측 원형 글래스 조이스틱 · 우측 대각선 게임보이 A/B 버튼 */}
      <footer className="flex w-full items-end justify-between gap-4 pb-1">
        <div className="flex flex-col items-start gap-2">
          {IS_TOUCH_DEVICE ? (
            <GlassJoystick />
          ) : (
            <p className="grok-pill rounded-full px-3.5 py-1.5 text-xs text-text-secondary">
              WASD 이동 · Space 점프 · 다이얼 클릭
            </p>
          )}
        </div>

        <div className="flex items-end gap-4 pb-1 pr-1">
          <button
            type="button"
            disabled={!canInteract}
            onClick={handleInteract}
            aria-label={phase === "DROPPING" ? "캡슐 열기" : "가챠 상호작용"}
            className={cn(
              "grok-btn-interact pointer-events-auto mb-5 flex h-28 w-20 flex-col items-center justify-center gap-1.5 rounded-full text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-brand-primary sm:h-30 sm:w-22",
              highlightInteract && "grok-btn-interact-ready",
            )}
          >
            <SparkleIcon />
            <span>{phase === "DROPPING" ? "열기" : "상호작용"}</span>
          </button>

          <button
            type="button"
            aria-label="점프"
            onPointerDown={pressJump}
            onClick={(event) => {
              if (event.detail === 0) pressJump();
            }}
            className="grok-btn-jump pointer-events-auto flex h-24 w-18 touch-none flex-col items-center justify-center gap-1 rounded-full text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-brand-primary sm:h-26 sm:w-20"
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
    const x = (event.clientX - box.left - box.width / 2) / JOYSTICK_TRAVEL;
    const y = (event.clientY - box.top - box.height / 2) / JOYSTICK_TRAVEL;
    const length = Math.hypot(x, y);
    const scale = length > 1 ? 1 / length : 1;
    moveKnob(x * scale * JOYSTICK_TRAVEL, y * scale * JOYSTICK_TRAVEL);
    if (length < JOYSTICK_DEAD_ZONE) setMoveInput(0, 0);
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
      className="grok-joystick pointer-events-auto flex size-32 touch-none items-center justify-center rounded-full"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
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
      <div ref={knobRef} className="grok-joystick-knob size-14 rounded-full" />
    </div>
  );
}

function GiftIcon() {
  return (
    <svg className="size-6" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4" y="10" width="16" height="10" rx="2" fill="#e5788e" stroke="#fff3e6" strokeWidth="1.4" />
      <rect x="3" y="7" width="18" height="4" rx="1.2" fill="#f39ab0" stroke="#fff3e6" strokeWidth="1.4" />
      <rect x="10.8" y="7" width="2.4" height="13" fill="#ffd98a" />
      <path d="M12 7C10.5 4.2 7.2 4.2 7.4 6.2C7.6 7.4 10.2 7.2 12 7Z" stroke="#ffd98a" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M12 7C13.5 4.2 16.8 4.2 16.6 6.2C16.4 7.4 13.8 7.2 12 7Z" stroke="#ffd98a" strokeWidth="1.6" strokeLinecap="round" />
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

function SettingsIcon() {
  return (
    <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 .92-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

function SparkleIcon() {
  return (
    <svg className="size-8" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2.5L14.1 8.4L20 10.5L14.1 12.6L12 18.5L9.9 12.6L4 10.5L9.9 8.4L12 2.5Z" fill="#fff6d6" />
      <path d="M18.5 14L19.4 16.6L22 17.5L19.4 18.4L18.5 21L17.6 18.4L15 17.5L17.6 16.6L18.5 14Z" fill="#ffe5a3" />
    </svg>
  );
}

function JumpHopIcon() {
  return (
    <svg className="size-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4.5l5.5 5.5H14v5h-4v-5H6.5L12 4.5Z" fill="currentColor" fillOpacity="0.16" />
      <path d="M8.5 19h7" />
    </svg>
  );
}
