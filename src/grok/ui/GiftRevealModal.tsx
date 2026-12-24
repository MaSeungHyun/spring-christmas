import * as Dialog from "@radix-ui/react-dialog";
import Button from "@/components/Button";
import { CAPSULE_PALETTE_MAP, GACHA_REFILL_CODES } from "@/grok/constants/gachaGifts";
import { useGachaStore } from "@/grok/stores/useGachaStore";
import UsagiHuntStamp from "@/grok/ui/UsagiHuntStamp";
import { cn } from "@/lib/style";

/** 가챠 캡슐이 열린 뒤 당첨된 선물을 보여 주는 모달. */
export default function GiftRevealModal() {
  const phase = useGachaStore((state) => state.phase);
  const activeGift = useGachaStore((state) => state.activeGift);
  const resetToIdle = useGachaStore((state) => state.resetToIdle);
  const turnAgain = useGachaStore((state) => state.turnAgain);
  const openManager = useGachaStore((state) => state.openManager);
  const remainingChances = useGachaStore((state) => state.remainingChances);
  const resetCount = useGachaStore((state) => state.resetCount);
  const openCodeModal = useGachaStore((state) => state.openCodeModal);

  const open = phase === "REVEAL" && activeGift !== null;
  const palette = activeGift ? CAPSULE_PALETTE_MAP[activeGift.colorId] : undefined;

  const handleOpenCollection = () => {
    resetToIdle();
    openManager("collection");
  };

  const noChances = remainingChances <= 0;
  const codesLeft = resetCount < GACHA_REFILL_CODES.length;

  const handleOpenCodeModal = () => {
    resetToIdle();
    openCodeModal();
  };

  return (
    <Dialog.Root open={open} onOpenChange={(nextOpen) => !nextOpen && resetToIdle()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/45 backdrop-blur-xs" />
        <Dialog.Content className="fixed inset-x-4 top-1/2 mx-auto flex max-w-sm -translate-y-1/2 flex-col gap-4 rounded-2xl border border-line/40 bg-paper p-6 text-center text-ink shadow-2xl outline-none">
          <div className="flex flex-col items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-ink/10 px-3 py-1 text-xs font-semibold text-ink">
              <span className={cn("size-3 rounded-full border border-ink/20", palette?.swatchClass)} aria-hidden="true" />
              {activeGift?.badge}
            </span>
            <UsagiHuntStamp gift={activeGift} />
            <Dialog.Title className="text-2xl font-semibold break-keep">{activeGift?.title}</Dialog.Title>
          </div>

          {activeGift?.message ? (
            <Dialog.Description className="text-base leading-relaxed break-keep text-ink/90">
              {activeGift.message}
            </Dialog.Description>
          ) : (
            <Dialog.Description className="sr-only">당첨 선물 안내</Dialog.Description>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            {!noChances ? (
              <Button
                onClick={turnAgain}
                className="border-brand-primary bg-brand-primary font-semibold text-surface-0 hover:text-surface-0"
              >
                한 번 더 뽑기
              </Button>
            ) : codesLeft ? (
              <Button
                onClick={handleOpenCodeModal}
                className="border-brand-primary bg-brand-primary font-semibold text-surface-0 hover:text-surface-0"
              >
                초기화 (코드 입력)
              </Button>
            ) : null}
            <Button onClick={handleOpenCollection} className="border-ink/30 bg-transparent text-ink hover:text-ink">
              보관함
            </Button>
            <Dialog.Close asChild>
              <Button className="border-ink/30 bg-transparent text-ink hover:text-ink">
                {noChances && !codesLeft ? "확인" : "닫기"}
              </Button>
            </Dialog.Close>
          </div>

          {noChances && (
            <p className="text-xs break-keep text-ink/70">
              {codesLeft
                ? (
                      <>
                        남은 뽑기 기회를 모두 사용했어요.
                        <br />
                        전달받은 코드를 입력하면 한 번 더 뽑을 수 있어요.
                      </>
                    )
                : (
                    <>
                      모든 뽑기 기회를 사용했어요.
                      <br />
                      봄의 크리스마스를 함께해 주셔서 고마워요!
                    </>
                  )}
            </p>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
