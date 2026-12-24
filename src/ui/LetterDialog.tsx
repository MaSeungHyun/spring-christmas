import * as Dialog from "@radix-ui/react-dialog";
import Button from "@/components/Button";
import { LETTERS } from "@/constants/letters";
import { useSceneStore } from "@/stores/useSceneStore";

/** 선물 상자를 열면 나오는 편지. */
export default function LetterDialog() {
  const readingGift = useSceneStore((state) => state.readingGift);
  const closeLetter = useSceneStore((state) => state.closeLetter);
  const letter = readingGift === null ? undefined : LETTERS[readingGift];

  return (
    <Dialog.Root open={letter !== undefined} onOpenChange={(open) => !open && closeLetter()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/45" />
        <Dialog.Content className="fixed top-1/2 left-1/2 flex w-[calc(100%-3rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-2xl bg-paper p-6 text-ink shadow-2xl outline-none">
          <Dialog.Title className="text-xl font-semibold">{letter?.title}</Dialog.Title>
          <Dialog.Description className="text-base leading-relaxed break-keep">{letter?.body}</Dialog.Description>
          <Dialog.Close asChild>
            <Button className="self-end border-ink/30 bg-transparent text-ink hover:text-ink">닫기</Button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
