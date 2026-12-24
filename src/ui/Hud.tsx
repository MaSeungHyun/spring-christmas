import Button from "@/components/Button";
import { GREETINGS } from "@/constants/celebration";
import { CONCEPT_SETTINGS } from "@/constants/concepts";
import { TREE_LIGHT_STEPS } from "@/constants/scene";
import { useBackgroundMusic } from "@/hooks/useBackgroundMusic";
import { useKeyboardMovement } from "@/hooks/useKeyboardMovement";
import { IS_TOUCH_DEVICE } from "@/lib/device";
import { pressJump } from "@/lib/player";
import { useCelebrationStore } from "@/stores/useCelebrationStore";
import { useMusicStore } from "@/stores/useMusicStore";
import { useSceneStore } from "@/stores/useSceneStore";
import { CONCEPTS } from "@/types/scene";
import Joystick from "@/ui/Joystick";
import LetterDialog from "@/ui/LetterDialog";
import LoadingNotice from "@/ui/LoadingNotice";
import ModelCredit from "@/ui/ModelCredit";

/** 장면 위에 겹치는 제목, 인사말, 조작 버튼. 빈 곳의 드래그는 캔버스로 넘긴다. */
export default function Hud() {
  const concept = useSceneStore((state) => state.concept);
  const lightsOn = useSceneStore((state) => state.lightsOn);
  const snowing = useSceneStore((state) => state.snowing);
  const setConcept = useSceneStore((state) => state.setConcept);
  const character = useSceneStore((state) => state.character);
  const setCharacter = useSceneStore((state) => state.setCharacter);
  const toggleLights = useSceneStore((state) => state.toggleLights);
  const toggleSnow = useSceneStore((state) => state.toggleSnow);
  const musicOn = useMusicStore((state) => state.musicOn);
  const setMusicOn = useMusicStore((state) => state.setMusicOn);
  const count = useCelebrationStore((state) => state.count);
  useBackgroundMusic();
  useKeyboardMovement();
  const greeting = count === 0 ? CONCEPT_SETTINGS[concept].hint : GREETINGS[(count - 1) % GREETINGS.length];

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-between p-safe text-center">
      <header className="flex flex-col items-center gap-2">
        <h1 className="text-2xl font-semibold sm:text-3xl">Merry Christmas</h1>
        <p aria-live="polite" className="text-base break-keep text-brand-primary sm:text-lg">
          {greeting}
        </p>
        <div role="group" aria-label="장면" className="pointer-events-auto flex gap-2">
          {CONCEPTS.map((option) => (
            <Button key={option} pressed={option === concept} onClick={() => setConcept(option)}>
              {CONCEPT_SETTINGS[option].label}
            </Button>
          ))}
        </div>
        <div role="group" aria-label="켜고 끄기" className="pointer-events-auto flex gap-2">
          <Button pressed={lightsOn} onClick={toggleLights}>
            전구
          </Button>
          <Button pressed={snowing} onClick={toggleSnow}>
            눈
          </Button>
          <Button pressed={musicOn} onClick={() => setMusicOn(!musicOn)}>
            음악
          </Button>
          <Button pressed={character === "sori"} onClick={() => setCharacter(character === "sori" ? "usagi" : "sori")}>
            솔이
          </Button>
        </div>
        <LoadingNotice />
      </header>
      <footer className="flex w-full flex-col items-center gap-2">
        {IS_TOUCH_DEVICE ? (
          <div className="flex w-full items-end justify-between gap-2">
            <Joystick />
            <MainAction />
            <JumpButton />
          </div>
        ) : (
          <>
            <MainAction />
            <p className="text-sm text-text-secondary">WASD로 걷고 스페이스바로 점프해요.</p>
          </>
        )}
        {character === "usagi" && <ModelCredit />}
      </footer>
      <LetterDialog />
    </div>
  );
}

/** 손이 닿는 순간 뛰도록 클릭이 아니라 누름에 반응한다. */
function JumpButton() {
  return (
    <button
      type="button"
      className="pointer-events-auto size-20 shrink-0 touch-none rounded-full border border-line bg-surface-1/60 text-base font-semibold outline-none focus-visible:ring-2 focus-visible:ring-brand-primary active:bg-brand-primary active:text-surface-0"
      onPointerDown={pressJump}
      onClick={(event) => {
        // 글쇠로 누르면 누름 이벤트 없이 클릭만 온다.
        if (event.detail === 0) pressJump();
      }}
    >
      점프
    </button>
  );
}

/** 장면마다 하는 일이 다른 가장 큰 버튼. */
function MainAction() {
  const concept = useSceneStore((state) => state.concept);
  const litSteps = useSceneStore((state) => state.litSteps);
  const openedGifts = useSceneStore((state) => state.openedGifts);
  const openGift = useSceneStore((state) => state.openGift);
  const celebrate = useCelebrationStore((state) => state.celebrate);
  const nextGift = concept === "room" && CONCEPT_SETTINGS.room.gifts.find(({ id }) => !openedGifts.includes(id));

  let label = "흔들기";
  if (concept === "forest") label = litSteps < TREE_LIGHT_STEPS ? "불 켜기" : "불꽃놀이";
  if (concept === "room") label = nextGift ? "선물 열기" : "축하하기";

  return (
    <Button
      className="pointer-events-auto min-w-28 sm:min-w-36 border-brand-primary bg-brand-primary text-base font-semibold text-surface-0 hover:text-surface-0"
      onClick={() => (nextGift ? openGift(nextGift.id) : celebrate())}
    >
      {label}
    </Button>
  );
}
