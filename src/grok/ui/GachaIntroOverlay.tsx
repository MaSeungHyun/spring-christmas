import { useEffect, useState } from "react";
import { useProgress } from "@react-three/drei";
import type { CSSProperties } from "react";
import {
  INTRO_FLOURISH_PATH,
  INTRO_TITLE_GLYPHS,
  INTRO_TITLE_VIEWBOX,
} from "@/grok/constants/introTitlePaths";
import { useGachaStore } from "@/grok/stores/useGachaStore";
import { unlockGachaAudio } from "@/grok/utils/gachaAudio";

const INTRO_MIN_MS = 3100;
const INTRO_MAX_WAIT_MS = 6500;
const INTRO_FADE_MS = 850;

/**
 * 첫 진입 시 "Merry Christmas" 필기체 획이 써지는 동안 뒤에서 3D 씬·모델을 로드하고,
 * 완료되면 부드럽게 화면을 열어 오프닝 카메라 줌아웃으로 이어 주는 인트로 오버레이.
 */
export default function GachaIntroOverlay() {
  const { active } = useProgress();
  const introDone = useGachaStore((state) => state.introDone);
  const finishIntro = useGachaStore((state) => state.finishIntro);

  const [minElapsed, setMinElapsed] = useState(false);
  const [maxElapsed, setMaxElapsed] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const [unmounted, setUnmounted] = useState(false);

  useEffect(() => {
    const minTimer = window.setTimeout(() => setMinElapsed(true), INTRO_MIN_MS);
    const maxTimer = window.setTimeout(() => setMaxElapsed(true), INTRO_MAX_WAIT_MS);
    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, []);

  useEffect(() => {
    if (fadingOut || introDone) return;
    if ((minElapsed && !active) || maxElapsed) {
      setFadingOut(true);
      finishIntro();
    }
  }, [active, fadingOut, finishIntro, introDone, maxElapsed, minElapsed]);

  useEffect(() => {
    if (!fadingOut) return;
    const unmountTimer = window.setTimeout(() => setUnmounted(true), INTRO_FADE_MS);
    return () => window.clearTimeout(unmountTimer);
  }, [fadingOut]);

  if (unmounted) return null;

  return (
    <div
      role="status"
      aria-label="Merry Christmas"
      onPointerDown={() => unlockGachaAudio()}
      className={`grok-intro-overlay fixed inset-0 z-50 flex flex-col items-center justify-center px-6 select-none ${
        fadingOut ? "grok-intro-overlay-exit pointer-events-none" : ""
      }`}
    >
      <div className="grok-intro-card flex w-full max-w-2xl flex-col items-center gap-3">
        <svg
          viewBox={INTRO_TITLE_VIEWBOX}
          className="grok-intro-svg h-auto w-full overflow-visible"
          aria-hidden="true"
        >
          <g className="grok-intro-stroke-group">
            {INTRO_TITLE_GLYPHS.map((glyph) => (
              <path
                key={glyph.id}
                d={glyph.d}
                pathLength={1}
                className="grok-intro-glyph"
                style={{ "--glyph-delay": `${glyph.delay}s` } as CSSProperties}
              />
            ))}
            <path
              d={INTRO_FLOURISH_PATH}
              pathLength={1}
              className="grok-intro-flourish"
            />
          </g>
        </svg>

      </div>
    </div>
  );
}
