import { useEffect } from "react";
import "@/grok/grok.css";
import GachaScene from "@/grok/scene/GachaScene";
import { useGachaStore } from "@/grok/stores/useGachaStore";
import GachaCodeModal from "@/grok/ui/GachaCodeModal";
import GachaCollectionModal from "@/grok/ui/GachaCollectionModal";
import GachaHud from "@/grok/ui/GachaHud";
import GachaIntroOverlay from "@/grok/ui/GachaIntroOverlay";
import GachaStartOverlay from "@/grok/ui/GachaStartOverlay";
import GiftRevealModal from "@/grok/ui/GiftRevealModal";
import { unlockGachaAudio } from "@/grok/utils/gachaAudio";
import { useBackgroundMusic } from "@/hooks/useBackgroundMusic";
import { useKeyboardMovement } from "@/hooks/useKeyboardMovement";
import { useMusicStore } from "@/stores/useMusicStore";

/** /grok 라우트 전용 봄의 크리스마스 가챠 3D 페이지. */
export default function GrokGachaPage() {
  useBackgroundMusic();
  useKeyboardMovement();
  const gameStarted = useMusicStore((state) => state.gameStarted);

  useEffect(() => {
    const handleUnlock = () => unlockGachaAudio();
    window.addEventListener("pointerup", handleUnlock, { once: true });
    window.addEventListener("keydown", handleUnlock, { once: true });
    return () => {
      window.removeEventListener("pointerup", handleUnlock);
      window.removeEventListener("keydown", handleUnlock);
      useGachaStore.getState().clearPendingTimers();
    };
  }, []);

  return (
    <main className="relative h-dvh overflow-hidden">
      {/* 시작 전에는 3D 씬과 HUD 상호작용을 차단한다. */}
      <div className={gameStarted ? "" : "pointer-events-none"}>
        <GachaScene />
      </div>
      <GachaHud />
      <GiftRevealModal />
      <GachaCodeModal />
      <GachaCollectionModal />
      <GachaIntroOverlay />
      <GachaStartOverlay />
    </main>
  );
}
