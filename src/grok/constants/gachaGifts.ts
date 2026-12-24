export type GachaPhase = "IDLE" | "CRANKING" | "TURNING" | "DROPPING" | "OPENING" | "REVEAL";

export type GachaTimeOfDay = "day" | "night";

export type GachaCapsuleColorId = "sakura" | "crimson" | "mint" | "gold" | "lavender" | "sky";

export interface GachaCapsulePalette {
  id: GachaCapsuleColorId;
  label: string;
  shellHex: string;
  accentHex: string;
  swatchClass: string;
}

export interface GachaGift {
  id: string;
  title: string;
  message: string;
  badge: string;
  colorId: GachaCapsuleColorId;
  isCustom?: boolean;
}

export interface GachaCollectionEntry {
  entryId: string;
  gift: GachaGift;
  drawnAt: string;
}

export const GACHA_STORAGE_KEY = "christmas-for-spring:grok-gacha:v1";

export const GACHA_TIMING = {
  turningMs: 1450,
  /** 손잡이 한 바퀴 완료 후 카메라가 빠지고 다이얼이 돌아가는 연출 시간(이후 캡슐 배출). */
  crankFinishMs: 1800,
  droppingMs: 950,
  openingMs: 1550,
} as const;

export const CAPSULE_PALETTES: readonly GachaCapsulePalette[] = [
  { id: "sakura", label: "벚꽃 핑크", shellHex: "#f7b2c4", accentHex: "#ffe6ee", swatchClass: "bg-rose-300" },
  { id: "crimson", label: "크리스마스 레드", shellHex: "#e05a6d", accentHex: "#ffd6dc", swatchClass: "bg-red-400" },
  { id: "mint", label: "스프링 민트", shellHex: "#9ee0c9", accentHex: "#e8fff6", swatchClass: "bg-emerald-300" },
  { id: "gold", label: "징글 골드", shellHex: "#ffc857", accentHex: "#fff2cc", swatchClass: "bg-brand-primary" },
  { id: "lavender", label: "라벤더", shellHex: "#c9b6f0", accentHex: "#f2ecff", swatchClass: "bg-violet-300" },
  { id: "sky", label: "겨울 하늘", shellHex: "#9fd6f5", accentHex: "#e8f7ff", swatchClass: "bg-sky-300" },
] as const;

export const CAPSULE_PALETTE_MAP: Record<GachaCapsuleColorId, GachaCapsulePalette> = {
  sakura: CAPSULE_PALETTES[0],
  crimson: CAPSULE_PALETTES[1],
  mint: CAPSULE_PALETTES[2],
  gold: CAPSULE_PALETTES[3],
  lavender: CAPSULE_PALETTES[4],
  sky: CAPSULE_PALETTES[5],
};

export const SEED_GIFTS: readonly GachaGift[] = [
  {
    id: "seed-sakura-snowglobe",
    title: "벚꽃 스노우볼 오르골",
    message: "징글벨 선율이 흐르면 유리볼 안으로 따뜻한 봄바람과 벚꽃잎이 흩날려요. 올겨울 가장 포근한 순간이 되길 바라요.",
    badge: "스페셜 오르골",
    colorId: "sakura",
  },
  {
    id: "seed-hot-choco",
    title: "마시멜로 딸기 핫초코",
    message: "달콤한 딸기 향과 폭신한 마시멜로가 올라간 겨울 한정 핫초코 쿠폰! 추운 날 두 손으로 꼭 감싸고 쉬어가세요.",
    badge: "따뜻한 한 잔",
    colorId: "crimson",
  },
  {
    id: "seed-spring-voucher",
    title: "봄 소풍 자유이용권",
    message: "꽃이 피는 날 가장 좋은 햇살을 골라 함께 나들이 떠나는 약속 티켓이에요. 돗자리와 간식은 우사기가 챙길게요!",
    badge: "설레는 약속",
    colorId: "mint",
  },
  {
    id: "seed-jingle-bell",
    title: "행운의 황금 징글벨",
    message: "딸랑! 울릴 때마다 기분 좋은 소식과 작은 행운이 찾아오는 반짝이는 황금 방울이에요. 야하!",
    badge: "럭키 참",
    colorId: "gold",
  },
  {
    id: "seed-knit-scarf",
    title: "라벤더 손뜨개 목도리",
    message: "차분한 라벤더 빛깔의 포근한 목도리처럼, 다가오는 계절도 부드럽고 따뜻하게 감싸 안아 줄게요.",
    badge: "포근한 겨울",
    colorId: "lavender",
  },
  {
    id: "seed-star-wish",
    title: "첫눈과 별빛 소원권",
    message: "트리 꼭대기 별에게 살짝 속삭여 두었던 소원이 봄이 오기 전에 반짝이며 이루어질 거예요.",
    badge: "반짝이는 소원",
    colorId: "sky",
  },
] as const;
