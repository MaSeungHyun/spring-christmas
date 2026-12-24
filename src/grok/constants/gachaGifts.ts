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

export interface WeightedGachaGift extends GachaGift {
  /** 추첨 가중치(전체 합 대비 비율이 곧 당첨 확률). */
  weight: number;
}

/** 가챠 선물 4종과 정확한 당첨 확률(합계 100). */
export const SEED_GIFTS: readonly WeightedGachaGift[] = [
  {
    id: "gift-usagi-hunt-1",
    title: "우사기 토벌 1회",
    message: "깡총! 우사기를 한 번 콕 잡을 수 있는 토벌권이에요. 귀는 살살, 마음은 따뜻하게 잡아 주세요.",
    badge: "토벌권 · 50%",
    colorId: "sakura",
    weight: 50,
  },
  {
    id: "gift-usagi-hunt-2",
    title: "우사기 토벌 2회",
    message: "한 번으로는 아쉬우셨죠? 우사기를 두 번이나 잡을 수 있는 든든한 토벌권이에요. 두 번째엔 꼭 안아 주세요!",
    badge: "토벌권 · 30%",
    colorId: "mint",
    weight: 30,
  },
  {
    id: "gift-usagi-hunt-3",
    title: "우사기 토벌 3회",
    message: "무려 세 번! 우사기가 도망쳐도 끝까지 찾아낼 수 있는 특별한 토벌권이에요. 야하!",
    badge: "토벌권 · 15%",
    colorId: "lavender",
    weight: 15,
  },
  {
    id: "gift-wish-ticket",
    title: "소원 1회권",
    message: "벚꽃 트리 아래 별에게 소원 하나를 살짝 빌 수 있는 반짝이는 황금 티켓이에요. 마음속 소원을 꼭 이루어 드릴게요.",
    badge: "레어 · 5%",
    colorId: "gold",
    weight: 5,
  },
] as const;

/** 가중치에 따라 선물을 하나 뽑는다(50% / 30% / 15% / 5%). */
export function pickWeightedGift<T extends { weight: number }>(gifts: readonly T[]): T {
  const totalWeight = gifts.reduce((sum, gift) => sum + Math.max(0, gift.weight), 0);
  let roll = Math.random() * totalWeight;
  for (const gift of gifts) {
    roll -= Math.max(0, gift.weight);
    if (roll < 0) return gift;
  }
  return gifts[gifts.length - 1];
}

/** 처음 방문했을 때 주어지는 뽑기 기회. */
export const GACHA_INITIAL_CHANCES = 1;

/**
 * 뽑기 기회 초기화(추가) 코드 2개. 각 코드는 한 번씩만 쓸 수 있어 총 3회까지 뽑을 수 있다.
 * 코드를 바꾸고 싶으면 이 배열의 code 값만 수정하면 된다(대소문자 구분 없음).
 */
export const GACHA_REFILL_CODES: readonly { code: string; label: string }[] = [
  { code: "USAGI-SPRING", label: "봄의 우사기" },
  { code: "MERRY-YAAAHA", label: "메리 야하!" },
] as const;

/** 개발·배포 환경 모두에서 뽑기·초기화 상태를 처음으로 되돌리는 관리자 테스트 코드(안내 문구는 DEV에서만 표시). */
export const GACHA_DEV_RESET_CODE = "DEV-RESET";

/** 코드 입력값을 비교 가능한 형태로 정리한다(앞뒤 공백 제거 + 대문자). */
export function normalizeGachaCode(raw: string): string {
  return raw.trim().toUpperCase();
}
