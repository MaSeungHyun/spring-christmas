export const GREETINGS = [
  "메리 크리스마스! 따뜻한 하루 보내세요.",
  "올 한 해도 정말 수고 많았어요.",
  "좋은 일이 눈처럼 소복소복 쌓이길 바라요.",
  "새해에는 웃을 일이 더 많아질 거예요.",
] as const;

export const CONFETTI_COLORS = ["#ff5a5f", "#ffc857", "#4fc3f7", "#8be28b", "#fff3d6"] as const;
export const CONFETTI_COUNT = 160;
export const CONFETTI_ORIGIN_Y = 2.2;
/** 처음 튀어 나가는 속도 (m/s). */
export const CONFETTI_SPEED = { side: 2.6, upMin: 2.5, upMax: 5.5 } as const;
export const CONFETTI_GRAVITY = 5;
/** 종잇조각이 천천히 내려오도록 떨어지는 속도에 두는 한계 (m/s). */
export const CONFETTI_MAX_FALL_SPEED = 1.3;

/** 모델의 라이선스(CC BY 4.0)가 출처 표시를 요구한다. */
export const MODEL_CREDIT = {
  title: "Usagi (Chiikawa)",
  author: "znkim",
  sourceUrl: "https://sketchfab.com/3d-models/usagi-chiikawa-4353fc3c1f664784bfd33608c6cff125",
  license: "CC BY 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
} as const;
