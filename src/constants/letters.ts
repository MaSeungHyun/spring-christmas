/** 거실의 선물 상자에서 나오는 편지. 열쇠는 `concepts.ts`에 적은 선물의 id다. */
export const LETTERS: Record<string, { title: string; body: string }> = {
  red: {
    title: "첫 번째 선물, 따뜻함",
    body: "추운 날에도 마음만은 벽난로 앞처럼 포근하길 바라요. 오늘은 좋아하는 것만 하면서 푹 쉬어요.",
  },
  blue: {
    title: "두 번째 선물, 고마움",
    body: "올해 곁에 있어 줘서 고마워요. 덕분에 평범한 날도 오래 기억하고 싶은 날이 되었어요.",
  },
  cream: {
    title: "세 번째 선물, 내년",
    body: "다가오는 봄에는 더 자주 웃고, 더 맛있는 걸 먹고, 더 멀리 놀러 가요. 메리 크리스마스!",
  },
};
