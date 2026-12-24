import { create } from "zustand";
import { TREE_LIGHT_STEPS } from "@/constants/scene";
import type { Character, Concept } from "@/types/scene";

interface SceneState {
  concept: Concept;
  character: Character;
  /** 트리의 전구와 별이 켜져 있는가. */
  lightsOn: boolean;
  snowing: boolean;
  /** 밤 숲에서 아래부터 불을 켠 단계. 마지막 단계에 별이 켜진다. */
  litSteps: number;
  openedGifts: readonly string[];
  /** 지금 편지를 읽고 있는 선물. */
  readingGift: string | null;
  setConcept: (concept: Concept) => void;
  setCharacter: (character: Character) => void;
  toggleLights: () => void;
  toggleSnow: () => void;
  lightNextStep: () => void;
  openGift: (id: string) => void;
  closeLetter: () => void;
}

export const useSceneStore = create<SceneState>((set) => ({
  concept: "globe",
  character: "usagi",
  lightsOn: true,
  snowing: true,
  litSteps: 0,
  openedGifts: [],
  readingGift: null,
  setConcept: (concept) => set({ concept, litSteps: 0, openedGifts: [], readingGift: null }),
  setCharacter: (character) => set({ character }),
  toggleLights: () => set((state) => ({ lightsOn: !state.lightsOn })),
  toggleSnow: () => set((state) => ({ snowing: !state.snowing })),
  lightNextStep: () => set((state) => ({ lightsOn: true, litSteps: Math.min(state.litSteps + 1, TREE_LIGHT_STEPS) })),
  openGift: (id) =>
    set((state) => ({
      readingGift: id,
      openedGifts: state.openedGifts.includes(id) ? state.openedGifts : [...state.openedGifts, id],
    })),
  closeLetter: () => set({ readingGift: null }),
}));
