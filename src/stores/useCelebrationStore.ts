import { create } from "zustand";

interface CelebrationState {
  /** 지금까지 축하한 횟수. 바뀔 때마다 폭죽이 터지고 인사말이 넘어간다. */
  count: number;
  celebrate: () => void;
}

export const useCelebrationStore = create<CelebrationState>((set) => ({
  count: 0,
  celebrate: () => set((state) => ({ count: state.count + 1 })),
}));
