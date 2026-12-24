import { useEffect, useState, type FormEvent } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import Button from "@/components/Button";
import { GACHA_DEV_RESET_CODE, GACHA_REFILL_CODES } from "@/grok/constants/gachaGifts";
import { useGachaStore, type GachaCodeResult } from "@/grok/stores/useGachaStore";
import { cn } from "@/lib/style";

/** 전달받은 초기화 코드를 입력해 뽑기 기회를 1회 추가하는 글래스 모달. */
export default function GachaCodeModal() {
  const open = useGachaStore((state) => state.codeModalOpen);
  const closeCodeModal = useGachaStore((state) => state.closeCodeModal);
  const redeemCode = useGachaStore((state) => state.redeemCode);
  const resetCount = useGachaStore((state) => state.resetCount);
  const remainingChances = useGachaStore((state) => state.remainingChances);

  const [value, setValue] = useState("");
  const [result, setResult] = useState<GachaCodeResult | null>(null);

  useEffect(() => {
    if (!open) {
      setValue("");
      setResult(null);
    }
  }, [open]);

  const isDev = import.meta.env.DEV;
  const codesLeft = Math.max(0, GACHA_REFILL_CODES.length - resetCount);
  const allUsed = codesLeft === 0;
  const stepLabel = String(Math.min(resetCount + 1, GACHA_REFILL_CODES.length)) + "차 초기화";

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!value.trim()) {
      setResult({ ok: false, message: "코드를 입력해 주세요." });
      return;
    }
    const next = redeemCode(value);
    if (next.ok) {
      setValue("");
      closeCodeModal();
      return;
    }
    setResult(next);
  };

  return (
    <Dialog.Root open={open} onOpenChange={(nextOpen) => !nextOpen && closeCodeModal()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/45 backdrop-blur-xs" />
        <Dialog.Content className="grok-popover fixed inset-x-4 top-1/2 mx-auto flex max-w-sm -translate-y-1/2 flex-col gap-4 rounded-2xl p-6 text-center text-text-primary outline-none">
          <div className="flex flex-col items-center gap-2">
            <Dialog.Title className="text-xl font-semibold break-keep">뽑기 기회 초기화</Dialog.Title>
            <span className="inline-flex items-center rounded-full border border-brand-primary/50 px-3 py-0.5 text-xs font-semibold text-brand-primary">
              {allUsed ? "초기화 " + GACHA_REFILL_CODES.length + "회 모두 완료" : stepLabel + " (" + (resetCount + 1) + "/" + GACHA_REFILL_CODES.length + ")"}
            </span>
            <Dialog.Description className="text-sm leading-relaxed break-keep text-text-secondary">
              {allUsed
                ? remainingChances > 0
                  ? (
                    <>
                      코드를 모두 사용했어요.
                      <br />
                      남은 기회로 가챠를 즐겨 주세요!
                    </>
                  )
                  : (
                      <>
                        모든 기회를 사용했어요.
                        <br />
                        함께해 주셔서 고마워요!
                      </>
                    )
                : (
                      <>
                        {stepLabel}에 해당하는 코드를 입력하면 뽑기 기회가 1회 추가돼요.
                        <br />
                        (남은 코드 입력 가능 횟수: {codesLeft}회)
                      </>
                    )}
            </Dialog.Description>
          </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <input
                type="text"
                value={value}
                onChange={(event) => {
                  setValue(event.target.value);
                  if (result && !result.ok) setResult(null);
                }}
                placeholder="코드 입력"
                aria-label="초기화 코드"
                autoComplete="off"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="done"
                className="grok-code-input w-full rounded-full px-4 py-2.5 text-center text-base tracking-widest uppercase outline-none"
              />
              <Button
                type="submit"
                className="border-brand-primary bg-brand-primary font-semibold text-surface-0 hover:text-surface-0"
              >
                확인
              </Button>
            </form>

          {isDev && (
            <p className="text-xs break-keep text-text-secondary/80">
              DEV 전체 리셋 코드: <code className="font-mono font-semibold text-text-primary">{GACHA_DEV_RESET_CODE}</code>
            </p>
          )}

          {result && (
            result.duplicate ? (
              <div role="status" aria-live="polite" className="flex flex-col items-center gap-1.5 pt-1">
                <img
                  src="/favicon.png"
                  alt="우사기"
                  className="size-24 object-contain drop-shadow-md"
                />
                <p className="text-lg font-bold break-keep text-brand-primary">{result.message}</p>
                <p className="text-xs break-keep text-text-secondary">이미 사용한 코드예요!</p>
              </div>
            ) : (
              <p
                role="status"
                aria-live="polite"
                className={cn("text-sm break-keep", result.ok ? "text-brand-primary" : "text-text-secondary")}
              >
                {result.message}
              </p>
            )
          )}

          <div className="flex justify-center pt-1">
            <Dialog.Close asChild>
              <Button className="border-line bg-surface-1/60 text-text-secondary">
                {result?.ok || allUsed ? "닫기" : "취소"}
              </Button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
