import { create } from "zustand";

interface MusicState {
  /** 사용자가 음악을 켜 두었는가. 브라우저가 막아 실제로는 아직 나지 않을 수 있다. */
  musicOn: boolean;
  setMusicOn: (musicOn: boolean) => void;
}

export const useMusicStore = create<MusicState>((set) => ({
  musicOn: true,
  setMusicOn: (musicOn) => set({ musicOn }),
}));
