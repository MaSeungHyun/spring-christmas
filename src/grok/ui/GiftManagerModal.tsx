import { useState, type FormEvent } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import Button from "@/components/Button";
import { CAPSULE_PALETTES, CAPSULE_PALETTE_MAP, type GachaCapsuleColorId } from "@/grok/constants/gachaGifts";
import { useGachaStore } from "@/grok/stores/useGachaStore";
import { cn } from "@/lib/style";

function formatSeoulDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

/** 선물 넣기(커스텀 가챠 추가)와 보관함(뽑은 선물 기록) 모달. */
export default function GiftManagerModal() {
  const managerTab = useGachaStore((state) => state.managerTab);
  const customGifts = useGachaStore((state) => state.customGifts);
  const collection = useGachaStore((state) => state.collection);
  const openManager = useGachaStore((state) => state.openManager);
  const closeManager = useGachaStore((state) => state.closeManager);
  const addCustomGift = useGachaStore((state) => state.addCustomGift);
  const removeCustomGift = useGachaStore((state) => state.removeCustomGift);
  const clearCollection = useGachaStore((state) => state.clearCollection);

  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [colorId, setColorId] = useState<GachaCapsuleColorId>("sakura");
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const isOpen = managerTab !== null;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedMessage = message.trim();
    if (!trimmedTitle || !trimmedMessage) {
      setNotice("선물 이름과 따뜻한 메시지를 모두 입력해 주세요.");
      return;
    }
    addCustomGift({ title: trimmedTitle, message: trimmedMessage, colorId });
    setTitle("");
    setMessage("");
    setNotice(`"${trimmedTitle}" 선물을 가챠 머신에 쏙 넣었어요!`);
  };

  return (
    <Dialog.Root
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setNotice(null);
          setConfirmClear(false);
          closeManager();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-30 bg-black/50 backdrop-blur-xs" />
        <Dialog.Content className="fixed inset-x-4 top-1/2 z-30 mx-auto flex max-h-screen max-w-md -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-2xl border border-line bg-surface-1 p-5 text-text-primary shadow-2xl outline-none">
          <div className="flex items-center justify-between gap-2">
            <Dialog.Title className="text-lg font-semibold">
              {managerTab === "add" ? "가챠 머신에 선물 넣기" : "내 선물 보관함"}
            </Dialog.Title>
            <Dialog.Close asChild>
              <Button className="min-h-9 px-3 py-1 text-xs">닫기</Button>
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">
            새로운 가챠 선물을 추가하거나 지금까지 뽑은 선물을 확인합니다.
          </Dialog.Description>

          <div role="tablist" aria-label="선물 관리 탭" className="grid grid-cols-2 gap-2">
            <Button
              role="tab"
              aria-selected={managerTab === "add"}
              pressed={managerTab === "add"}
              onClick={() => {
                setConfirmClear(false);
                openManager("add");
              }}
            >
              선물 넣기 ({customGifts.length})
            </Button>
            <Button
              role="tab"
              aria-selected={managerTab === "collection"}
              pressed={managerTab === "collection"}
              onClick={() => {
                setNotice(null);
                openManager("collection");
              }}
            >
              보관함 ({collection.length})
            </Button>
          </div>

          {managerTab === "add" && (
            <div className="flex flex-col gap-4">
              <form onSubmit={handleSubmit} className="flex flex-col gap-3">
                <label className="flex flex-col gap-1 text-left text-sm">
                  <span className="text-text-secondary">선물 이름</span>
                  <input
                    type="text"
                    maxLength={40}
                    value={title}
                    onChange={(event) => {
                      setTitle(event.target.value);
                      if (notice) setNotice(null);
                    }}
                    placeholder="예: 주말 벚꽃 카페 데이트권"
                    className="rounded-xl border border-line bg-surface-0 px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary/60 outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
                  />
                </label>

                <label className="flex flex-col gap-1 text-left text-sm">
                  <span className="text-text-secondary">담을 메시지</span>
                  <textarea
                    rows={3}
                    maxLength={180}
                    value={message}
                    onChange={(event) => {
                      setMessage(event.target.value);
                      if (notice) setNotice(null);
                    }}
                    placeholder="캡슐을 열었을 때 보여 줄 따뜻한 한마디를 적어보세요."
                    className="resize-none rounded-xl border border-line bg-surface-0 px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary/60 outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
                  />
                </label>

                <div className="flex flex-col gap-1.5 text-left text-sm">
                  <span className="text-text-secondary">캡슐 색상</span>
                  <div className="flex flex-wrap gap-2">
                    {CAPSULE_PALETTES.map((palette) => (
                      <button
                        key={palette.id}
                        type="button"
                        onClick={() => setColorId(palette.id)}
                        aria-pressed={colorId === palette.id}
                        aria-label={palette.label}
                        className={cn(
                          "flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface-0 px-3 py-1 text-xs text-text-secondary outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand-primary",
                          colorId === palette.id && "border-brand-primary text-text-primary ring-1 ring-brand-primary",
                        )}
                      >
                        <span className={cn("size-3 rounded-full", palette.swatchClass)} aria-hidden="true" />
                        {palette.label}
                      </button>
                    ))}
                  </div>
                </div>

                {notice && (
                  <p role="status" className="text-sm text-brand-primary">
                    {notice}
                  </p>
                )}

                <Button
                  type="submit"
                  className="border-brand-primary bg-brand-primary font-semibold text-surface-0 hover:text-surface-0"
                >
                  머신에 넣기
                </Button>
              </form>

              {customGifts.length > 0 && (
                <div className="flex flex-col gap-2 border-t border-line pt-3">
                  <p className="text-left text-xs font-medium text-text-secondary">내가 넣은 선물 목록</p>
                  <ul className="flex max-h-40 flex-col gap-2 overflow-y-auto">
                    {customGifts.map((gift) => (
                      <li
                        key={gift.id}
                        className="flex items-start justify-between gap-2 rounded-xl border border-line/70 bg-surface-0/80 p-3 text-left"
                      >
                        <div className="flex flex-col gap-0.5">
                          <span className="flex items-center gap-1.5 text-sm font-medium text-text-primary">
                            <span
                              className={cn("size-2.5 shrink-0 rounded-full", CAPSULE_PALETTE_MAP[gift.colorId].swatchClass)}
                              aria-hidden="true"
                            />
                            {gift.title}
                          </span>
                          <span className="text-xs leading-relaxed break-keep text-text-secondary">{gift.message}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeCustomGift(gift.id)}
                          aria-label={`${gift.title} 삭제`}
                          className="shrink-0 cursor-pointer rounded-full px-2 py-1 text-xs text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-brand-primary"
                        >
                          삭제
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {managerTab === "collection" && (
            <div className="flex flex-col gap-3">
              {collection.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-xl border border-line/70 bg-surface-0/70 p-6 text-center">
                  <p className="text-sm text-text-secondary">아직 뽑은 선물이 없어요.</p>
                  <p className="text-xs text-text-secondary">가챠 머신을 돌려 첫 번째 봄의 크리스마스 선물을 만나 보세요!</p>
                </div>
              ) : (
                <>
                  <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto">
                    {collection.map((entry) => {
                      const palette = CAPSULE_PALETTE_MAP[entry.gift.colorId];
                      return (
                        <li
                          key={entry.entryId}
                          className="flex flex-col gap-1 rounded-xl border border-line/70 bg-surface-0/80 p-3 text-left"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-sm font-semibold text-text-primary">
                              <span className={cn("size-2.5 shrink-0 rounded-full", palette.swatchClass)} aria-hidden="true" />
                              {entry.gift.title}
                            </span>
                            <span className="shrink-0 text-xs text-text-secondary">
                              {formatSeoulDate(entry.drawnAt)}
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed break-keep text-text-secondary">{entry.gift.message}</p>
                        </li>
                      );
                    })}
                  </ul>

                  <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
                    {confirmClear ? (
                      <>
                        <span className="text-xs text-text-secondary">기록을 모두 비울까요?</span>
                        <Button
                          onClick={() => {
                            clearCollection();
                            setConfirmClear(false);
                          }}
                          className="min-h-9 border-brand-primary bg-brand-primary px-3 py-1 text-xs font-semibold text-surface-0 hover:text-surface-0"
                        >
                          비우기 확인
                        </Button>
                        <Button onClick={() => setConfirmClear(false)} className="min-h-9 px-3 py-1 text-xs">
                          취소
                        </Button>
                      </>
                    ) : (
                      <Button onClick={() => setConfirmClear(true)} className="min-h-9 px-3 py-1 text-xs">
                        보관함 비우기
                      </Button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
