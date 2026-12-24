import { useEffect } from "react";
import bgmUrl from "@/assets/jinglebell.mp3";
import { useMusicStore } from "@/stores/useMusicStore";

const VOLUME = 0.5;
/** 브라우저가 소리를 허락하는 동작. iOS는 손을 뗄 때에만 허락한다. */
const UNLOCK_EVENTS = ["pointerup", "touchend", "keydown"] as const;

/** 배경 음악을 되풀이해 튼다. 소리는 화면을 처음 건드릴 때부터 나고, 다른 앱으로 가면 멈춘다. */
export function useBackgroundMusic() {
  const musicOn = useMusicStore((state) => state.musicOn);

  useEffect(() => {
    if (!musicOn) return;
    const audio = new Audio();
    audio.preload = "none";
    audio.loop = true;
    audio.volume = VOLUME;
    audio.src = bgmUrl;

    const stopWaiting = () => UNLOCK_EVENTS.forEach((name) => window.removeEventListener(name, play));
    const play = () => {
      if (document.hidden) return;
      audio.play().then(stopWaiting, (error: unknown) => {
        // 아직 화면을 건드리지 않아 막힌 것과, 재생 중에 멈춘 것은 오류가 아니다.
        const expected = error instanceof DOMException && ["NotAllowedError", "AbortError"].includes(error.name);
        if (expected) return;
        console.error("배경 음악을 재생하지 못했습니다.", error);
        useMusicStore.getState().setMusicOn(false);
      });
    };
    const handleVisibility = () => {
      if (document.hidden) audio.pause();
      else play();
    };

    UNLOCK_EVENTS.forEach((name) => window.addEventListener(name, play));
    document.addEventListener("visibilitychange", handleVisibility);
    play();

    return () => {
      stopWaiting();
      document.removeEventListener("visibilitychange", handleVisibility);
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    };
  }, [musicOn]);
}
