import type { GachaGift } from "@/grok/constants/gachaGifts";
import { cn } from "@/lib/style";

function getUsagiHuntCount(gift: GachaGift | null | undefined): 0 | 1 | 2 | 3 {
  if (!gift) return 0;
  if (gift.id === "gift-usagi-hunt-1" || gift.title.includes("우사기 토벌 1")) return 1;
  if (gift.id === "gift-usagi-hunt-2" || gift.title.includes("우사기 토벌 2")) return 2;
  if (gift.id === "gift-usagi-hunt-3" || gift.title.includes("우사기 토벌 3")) return 3;
  return 0;
}

interface UsagiHuntStampProps {
  gift: GachaGift | null | undefined;
}

/** 우사기 토벌 쿠폰(1~3회)일 때 배경이 제거된 우사기 일러스트를 횟수만큼 겹쳐 표시한다. */
export default function UsagiHuntStamp({ gift }: UsagiHuntStampProps) {
  const count = getUsagiHuntCount(gift);
  if (count === 0) return null;

  const items =
    count === 1
      ? [{ key: "center", className: "z-10" }]
      : count === 2
        ? [
            { key: "left", className: "-rotate-6 translate-y-0.5" },
            { key: "right", className: "z-10 rotate-6 -translate-y-0.5" },
          ]
        : [
            { key: "left", className: "-rotate-12 translate-y-1.5" },
            { key: "center", className: "z-10 scale-105" },
            { key: "right", className: "rotate-12 translate-y-1.5" },
          ];

  return (
    <div
      className={cn(
        "flex items-end justify-center pt-1 pb-0.5 select-none pointer-events-none",
        count === 2 && "-space-x-6",
        count === 3 && "-space-x-7",
      )}
      aria-hidden="true"
    >
      {items.map((item) => (
        <img
          key={item.key}
          src="/usagi-tobeol.png"
          alt=""
          className={cn("h-24 w-auto object-contain drop-shadow-sm", item.className)}
        />
      ))}
    </div>
  );
}
