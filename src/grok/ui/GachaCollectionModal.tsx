import * as Dialog from "@radix-ui/react-dialog";
import Button from "@/components/Button";
import { CAPSULE_PALETTE_MAP, GACHA_REFILL_CODES } from "@/grok/constants/gachaGifts";
import { useGachaStore } from "@/grok/stores/useGachaStore";
import UsagiHuntStamp from "@/grok/ui/UsagiHuntStamp";
import { cn } from "@/lib/style";

function formatDrawnAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** 현재 보유 중인 최신 쿠폰 1장을 다시 확인하고 초기화 코드를 열 수 있는 보관함 모달. */
export default function GachaCollectionModal() {
  const open = useGachaStore((state) => state.managerTab === "collection");
  const closeManager = useGachaStore((state) => state.closeManager);
  const openCodeModal = useGachaStore((state) => state.openCodeModal);
  const collection = useGachaStore((state) => state.collection);
  const remainingChances = useGachaStore((state) => state.remainingChances);
  const resetCount = useGachaStore((state) => state.resetCount);

  const latest = collection[0] ?? null;
  const palette = latest ? CAPSULE_PALETTE_MAP[latest.gift.colorId] : undefined;
  const codesLeft = resetCount < GACHA_REFILL_CODES.length;
  const allSpent = remainingChances <= 0 && !codesLeft;

  const handleOpenCode = () => {
    closeManager();
    openCodeModal();
  };

  return (
    <Dialog.Root open={open} onOpenChange={(nextOpen) => !nextOpen && closeManager()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-30 bg-black/45 backdrop-blur-xs" />
        <Dialog.Content className="grok-popover fixed inset-x-4 top-1/2 z-30 mx-auto flex max-w-sm -translate-y-1/2 flex-col gap-4 rounded-2xl p-6 text-center text-text-primary outline-none">
          <div className="flex flex-col items-center gap-1.5">
            <Dialog.Title className="text-xl font-semibold break-keep">쿠폰 보관함</Dialog.Title>
            <Dialog.Description className="text-xs leading-relaxed break-keep text-text-secondary">
              {latest ? (
                <>
                  다시 뽑으면 기존 쿠폰은 사라지고
                  <br />
                  새 쿠폰으로 바뀌어요.
                </>
              ) : (
                <>
                  뽑은 쿠폰은 이곳에 보관되어
                  <br />
                  언제든 다시 볼 수 있어요.
                </>
              )}
            </Dialog.Description>
          </div>

          {latest ? (
            <div className="flex flex-col items-center gap-2.5 rounded-2xl border border-line/60 bg-paper p-5 text-ink shadow-md">
              <span className="inline-flex items-center gap-2 rounded-full bg-ink/10 px-3 py-1 text-xs font-semibold text-ink">
                <span className={cn("size-3 rounded-full border border-ink/20", palette?.swatchClass)} aria-hidden="true" />
                {latest.gift.badge}
              </span>
              <UsagiHuntStamp gift={latest.gift} />
              <p className="text-2xl font-semibold break-keep">{latest.gift.title}</p>
              {latest.drawnAt && <p className="text-xs text-ink/60">{formatDrawnAt(latest.drawnAt)} 획득</p>}
            </div>
          ) : (
            <div className="rounded-2xl border border-line/40 bg-surface-1/40 px-4 py-7 text-sm leading-relaxed break-keep text-text-secondary">
              아직 뽑은 쿠폰이 없어요.
              <br />
              가챠 머신 손잡이를 돌려 첫 쿠폰을 뽑아 보세요!
            </div>
          )}

          <p className="text-xs text-text-secondary">
            {allSpent ? "모든 뽑기 기회를 사용했어요" : `남은 뽑기 기회 ${remainingChances}회`}
          </p>

          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <Button onClick={handleOpenCode} className="border-brand-primary bg-brand-primary text-ink">
              다시 뽑기
            </Button>
            <Dialog.Close asChild>
              <Button className="border-line bg-surface-1/60 text-text-secondary">닫기</Button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
