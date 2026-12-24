import { create } from "zustand";

interface MusicState {
  /** 사용자가 음악을 켜 두었는가. 브라우저가 막아 실제로는 아직 나지 않을 수 있다. */
  musicOn: boolean;
  /** 사용자가 시작 화면을 눌러 게임(음악 포함)을 시작했는가. */
  gameStarted: boolean;
  setMusicOn: (musicOn: boolean) => void;
  startGame: () => void;
}

export const useMusicStore = create<MusicState>((set) => ({
  musicOn: true,
  gameStarted: false,
  setMusicOn: (musicOn) => set({ musicOn }),
  startGame: () => set({ gameStarted: true }),
}));
