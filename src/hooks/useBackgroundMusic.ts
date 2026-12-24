import { useEffect } from "react";
import bgmUrl from "@/assets/jinglebell.mp3";
import { useMusicStore } from "@/stores/useMusicStore";

const VOLUME = 0.5;
/**
 * 브라우저가 소리를 허락하는 동작. iOS Safari는 탭 전환 후 visibilitychange만으로
 * 재생이 안 될 수 있어 사용자 제스처가 필요하다. touchstart도 포함한다.
 */
const UNLOCK_EVENTS = ["pointerdown", "pointerup", "touchstart", "touchend", "click", "keydown"] as const;

/**
 * 배경 음악을 되풀이해 튼다. 사용자가 시작 화면을 누른 뒤에만 재생을 시도한다.
 * iOS Safari에서 탭 전환 후 돌아왔을 때 visibilitychange만으로 재생이 안 될 수 있으므로
 * 사용자 제스처 이벤트 리스너를 cleanup까지 유지하여 언제든 복구할 수 있도록 한다.
 */
export function useBackgroundMusic() {
  const musicOn = useMusicStore((state) => state.musicOn);
  const gameStarted = useMusicStore((state) => state.gameStarted);

  useEffect(() => {
    if (!musicOn || !gameStarted) return;
    const audio = new Audio();
    audio.preload = "auto";
    audio.loop = true;
    audio.volume = VOLUME;
    audio.src = bgmUrl;
    // iOS Safari 탭 전환 후 재생이 막혀 사용자 제스처가 필요한 상태인지
    let needsGestureToPlay = false;
    const tryPlay = () => {
      if (document.hidden) return;
      if (!audio.paused) return;
      audio.play().then(
        () => {
          needsGestureToPlay = false;
        },
        (error: unknown) => {
          // NotAllowedError: 사용자 제스처 필요 (탭 복귀 후 iOS Safari에서 흔함)
          // AbortError: 재생 중에 pause가 호출된 경우
          if (error instanceof DOMException && error.name === "NotAllowedError") {
            needsGestureToPlay = true;
            return;
          }
          if (error instanceof DOMException && error.name === "AbortError") {
            return;
          }
          console.error("배경 음악을 재생하지 못했습니다.", error);
          useMusicStore.getState().setMusicOn(false);
        }
      );
    };
    const handleGesture = () => {
      // 재생이 필요할 때만 시도하여 불필요한 play() 호출을 줄인다
      if (needsGestureToPlay || audio.paused) {
        tryPlay();
      }
    };
    const handleVisibility = () => {
      if (document.hidden) {
        // 탭이 숨겨지면 깨끗하게 일시정지하여 iOS가 강제로 죽이지 않도록 한다
        audio.pause();
      } else {
        // 탭 복귀 시 재생 시도. iOS Safari에서 실패하면 needsGestureToPlay가 true가 된다.
        tryPlay();
      }
    };
    const handlePageShow = (event: PageTransitionEvent) => {
      // bfcache(뒤로가기/앞으로가기 캐시)에서 복원됐을 때도 재생 시도
      if (event.persisted) tryPlay();
    };
    // 사용자 제스처 이벤트 리스너는 cleanup까지 유지한다.
    // { once: true }나 첫 성공 후 제거하면 탭 전환 후 복구가 안 된다.
    // iOS Safari에서 non-passive touchstart 리스너는 터치 이벤트를 지연시켜
    // pointerdown이 제대로 발생하지 않을 수 있으므로 passive: true를 반드시 넣는다.
    UNLOCK_EVENTS.forEach((name) => window.addEventListener(name, handleGesture, { passive: true }));
    audio.addEventListener("canplaythrough", tryPlay);
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pageshow", handlePageShow);
    window.addEventListener("focus", tryPlay);
    tryPlay();
    return () => {
      UNLOCK_EVENTS.forEach((name) => window.removeEventListener(name, handleGesture, { passive: true } as EventListenerOptions));
      audio.removeEventListener("canplaythrough", tryPlay);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pageshow", handlePageShow);
      window.removeEventListener("focus", tryPlay);
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    };
  }, [musicOn, gameStarted]);
}
