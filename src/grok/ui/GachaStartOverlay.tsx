import { useCallback, useEffect, useState } from "react";
import { Pointer } from "lucide-react";
import { useGachaStore } from "@/grok/stores/useGachaStore";
import { unlockGachaAudio } from "@/grok/utils/gachaAudio";
import { useMusicStore } from "@/stores/useMusicStore";

const FADE_IN_MS = 400;
const FADE_OUT_MS = 650;

/**
 * 인트로 "Merry Christmas" 필기체가 끝난 뒤 나타나는 시작 오버레이.
 * 사용자가 화면을 터치하거나 Enter/Space를 눌러야 음악이 시작되고 3D 씬 조작이 가능해진다.
 */
export default function GachaStartOverlay() {
  const introDone = useGachaStore((state) => state.introDone);
  const gameStarted = useMusicStore((state) => state.gameStarted);
  const startGame = useMusicStore((state) => state.startGame);

  const [visible, setVisible] = useState(false);
  const [fadingIn, setFadingIn] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const [unmounted, setUnmounted] = useState(false);

  useEffect(() => {
    if (!introDone || gameStarted) return;
    setVisible(true);
    const timer = window.setTimeout(() => setFadingIn(true), 50);
    return () => window.clearTimeout(timer);
  }, [introDone, gameStarted]);

  const handleStart = useCallback(() => {
    if (fadingOut || !visible) return;
    unlockGachaAudio();
    startGame();
    setFadingOut(true);
  }, [fadingOut, startGame, visible]);

  useEffect(() => {
    if (!visible || fadingOut) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        handleStart();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [visible, fadingOut, handleStart]);

  useEffect(() => {
    if (!fadingOut) return;
    const timer = window.setTimeout(() => setUnmounted(true), FADE_OUT_MS);
    return () => window.clearTimeout(timer);
  }, [fadingOut]);

  if (!visible || unmounted) return null;

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="터치하고 시작하기"
      onClick={handleStart}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          handleStart();
        }
      }}
      className={`grok-start-overlay absolute inset-0 z-40 flex cursor-pointer flex-col items-center justify-center px-6 outline-none select-none ${
        fadingIn && !fadingOut ? "grok-start-overlay-visible" : ""
      } ${fadingOut ? "grok-start-overlay-exit pointer-events-none" : ""}`}
      style={{
        transitionDuration: fadingOut ? `${FADE_OUT_MS}ms` : `${FADE_IN_MS}ms`,
      }}
    >
      <div className="grok-start-card flex max-w-md flex-col items-center gap-5 rounded-2xl px-8 py-10">
        <p className="text-center text-lg font-medium text-text-primary">
          갓챠를 돌려 선물을 뽑아보세요.
        </p>
        <div className="flex flex-col items-center gap-2 text-text-secondary">
          <Pointer className="grok-start-pulse size-8" aria-hidden="true" />
          <span className="grok-start-pulse text-sm">터치하고 시작하기</span>
        </div>
      </div>
    </div>
  );
}

