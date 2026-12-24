import { create } from "zustand";
import {
  GACHA_STORAGE_KEY,
  GACHA_TIMING,
  SEED_GIFTS,
  type GachaCapsuleColorId,
  type GachaCollectionEntry,
  type GachaGift,
  type GachaPhase,
  type GachaTimeOfDay,
} from "@/grok/constants/gachaGifts";
import {
  playCapsuleDropSound,
  playCrankCompleteSound,
  playGiftInsertSound,
  playOpeningSuspenseSound,
  playRevealFanfareSound,
  unlockGachaAudio,
} from "@/grok/utils/gachaAudio";

export type GachaManagerTab = "add" | "collection" | null;

interface PersistedGachaData {
  customGifts: GachaGift[];
  collection: GachaCollectionEntry[];
}

interface NewGiftInput {
  title: string;
  message: string;
  colorId: GachaCapsuleColorId;
}

interface GachaState {
  phase: GachaPhase;
  timeOfDay: GachaTimeOfDay;
  sfxOn: boolean;
  activeGift: GachaGift | null;
  customGifts: GachaGift[];
  collection: GachaCollectionEntry[];
  managerTab: GachaManagerTab;
  lastInsertAt: number;
  usagiTapAt: number;
  nearMachine: boolean;
  /** 오프닝 필기체 인트로가 끝나 3D 씬과 카메라 줌아웃을 시작할 준비가 됐는지 여부. */
  introDone: boolean;
  finishIntro: () => void;
  /** 사용자가 손으로 돌린 누적 각도(라디안, 0..2π). 머신 다이얼이 쓰고 진행 링·캡슐 소용돌이에 반영된다. */
  crankAngle: number;
  setCrankAngle: (angle: number) => void;
  /** 다이얼 클로즈업 줌인 애니메이션이 끝났는지 여부(완료된 뒤에만 우사기 손이 나타난다). */
  crankZoomReady: boolean;
  setCrankZoomReady: (ready: boolean) => void;
  /** 다이얼 클로즈업에서 원래 카메라로 빠져나오는 중인지 여부(복귀 완료 후 뽑기 연출 시작). */
  crankZoomingOut: boolean;
  finishCrankZoomOut: () => void;
  startTurn: () => void;
  startCrank: () => void;
  cancelCrank: () => void;
  completeCrank: () => void;
  startOpen: () => void;
  resetToIdle: () => void;
  turnAgain: () => void;
  addCustomGift: (input: NewGiftInput) => void;
  removeCustomGift: (id: string) => void;
  clearCollection: () => void;
  toggleTimeOfDay: () => void;
  toggleSfx: () => void;
  openManager: (tab: Exclude<GachaManagerTab, null>) => void;
  closeManager: () => void;
  tapUsagi: () => void;
  setNearMachine: (near: boolean) => void;
  clearPendingTimers: () => void;
}

let phaseTimer: number | null = null;

function clearPhaseTimer() {
  if (phaseTimer !== null) {
    window.clearTimeout(phaseTimer);
    phaseTimer = null;
  }
}

function loadPersistedData(): PersistedGachaData {
  if (typeof window === "undefined") {
    return { customGifts: [], collection: [] };
  }
  try {
    const raw = window.localStorage.getItem(GACHA_STORAGE_KEY);
    if (!raw) return { customGifts: [], collection: [] };
    const parsed = JSON.parse(raw) as Partial<PersistedGachaData>;
    return {
      customGifts: Array.isArray(parsed.customGifts) ? parsed.customGifts : [],
      collection: Array.isArray(parsed.collection) ? parsed.collection : [],
    };
  } catch {
    return { customGifts: [], collection: [] };
  }
}

function savePersistedData(customGifts: GachaGift[], collection: GachaCollectionEntry[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GACHA_STORAGE_KEY, JSON.stringify({ customGifts, collection }));
  } catch {
    // 저장 공간 제한 환경에서도 가챠 동작은 유지한다.
  }
}

function pickGift(customGifts: GachaGift[], collection: GachaCollectionEntry[]): GachaGift {
  const pool: GachaGift[] = [...customGifts, ...SEED_GIFTS];
  const drawnIds = new Set(collection.map((entry) => entry.gift.id));
  const freshPool = pool.filter((gift) => !drawnIds.has(gift.id));
  const targetPool = freshPool.length > 0 && Math.random() < 0.72 ? freshPool : pool;
  return targetPool[Math.floor(Math.random() * targetPool.length)];
}

function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

const initialData = loadPersistedData();

export const useGachaStore = create<GachaState>((set, get) => ({
  phase: "IDLE",
  timeOfDay: "day",
  sfxOn: true,
  activeGift: null,
  customGifts: initialData.customGifts,
  collection: initialData.collection,
  managerTab: null,
  lastInsertAt: 0,
  usagiTapAt: 0,
  nearMachine: false,
  introDone: false,
  crankAngle: 0,
  crankZoomReady: false,
  crankZoomingOut: false,

  setCrankAngle: (angle) => {
    set((state) => (state.crankAngle === angle ? state : { crankAngle: angle }));
  },

  setCrankZoomReady: (ready) => {
    set((state) => (state.crankZoomReady === ready ? state : { crankZoomReady: ready }));
  },

  // 뽑기 시작: 바로 돌리지 않고 다이얼 클로즈업(CRANKING)으로 들어가 사용자가 직접 손잡이를 돌리게 한다.
  startTurn: () => {
    get().startCrank();
  },

  startCrank: () => {
    const state = get();
    if (state.phase !== "IDLE") return;
    unlockGachaAudio();
    clearPhaseTimer();
    const chosen = pickGift(state.customGifts, state.collection);
    set({ phase: "CRANKING", activeGift: chosen, managerTab: null, crankAngle: 0, crankZoomReady: false });
  },

  cancelCrank: () => {
    if (get().phase !== "CRANKING") return;
    clearPhaseTimer();
    set({ phase: "IDLE", activeGift: null, crankAngle: 0, crankZoomReady: false });
  },

  // 한 바퀴 완료: 먼저 손이 사라지고 카메라가 원래 시점으로 완전히 빠진 뒤(finishCrankZoomOut) 뽑기 연출과 캡슐 배출을 시작한다.
  completeCrank: () => {
    const state = get();
    if (state.phase !== "CRANKING") return;
    clearPhaseTimer();
    playCrankCompleteSound(state.sfxOn);
    set({ phase: "TURNING", crankAngle: Math.PI * 6, crankZoomReady: false, crankZoomingOut: true });
  },

  finishCrankZoomOut: () => {
    const state = get();
    if (!state.crankZoomingOut) return;
    set({ crankZoomingOut: false });
    if (state.phase !== "TURNING") return;
    clearPhaseTimer();
    phaseTimer = window.setTimeout(() => {
      const current = get();
      if (current.phase !== "TURNING") return;
      playCapsuleDropSound(current.sfxOn);
      set({ phase: "DROPPING" });
      phaseTimer = null;
    }, GACHA_TIMING.crankFinishMs);
  },

  startOpen: () => {
    const state = get();
    if (state.phase !== "DROPPING" || !state.activeGift) return;
    unlockGachaAudio();
    clearPhaseTimer();
    playOpeningSuspenseSound(state.sfxOn);
    set({ phase: "OPENING" });

    phaseTimer = window.setTimeout(() => {
      const current = get();
      if (current.phase !== "OPENING" || !current.activeGift) return;
      const entry: GachaCollectionEntry = {
        entryId: createId("entry"),
        gift: current.activeGift,
        drawnAt: new Date().toISOString(),
      };
      const nextCollection = [entry, ...current.collection];
      savePersistedData(current.customGifts, nextCollection);
      playRevealFanfareSound(current.sfxOn);
      set({ phase: "REVEAL", collection: nextCollection });
      phaseTimer = null;
    }, GACHA_TIMING.openingMs);
  },

  resetToIdle: () => {
    clearPhaseTimer();
    set({ phase: "IDLE", activeGift: null, crankZoomReady: false, crankZoomingOut: false });
  },

  turnAgain: () => {
    clearPhaseTimer();
    // 같은 동기 구간에서 IDLE → CRANKING으로 바뀌므로 화면에는 CRANKING만 반영된다.
    set({ phase: "IDLE", activeGift: null, crankAngle: 0, crankZoomReady: false });
    get().startCrank();
  },

  addCustomGift: ({ title, message, colorId }) => {
    const trimmedTitle = title.trim();
    const trimmedMessage = message.trim();
    if (!trimmedTitle || !trimmedMessage) return;
    const state = get();
    const nextGift: GachaGift = {
      id: createId("custom"),
      title: trimmedTitle,
      message: trimmedMessage,
      badge: "내가 넣은 선물",
      colorId,
      isCustom: true,
    };
    const nextCustom = [nextGift, ...state.customGifts];
    savePersistedData(nextCustom, state.collection);
    playGiftInsertSound(state.sfxOn);
    set({ customGifts: nextCustom, lastInsertAt: performance.now() });
  },

  removeCustomGift: (id) => {
    const state = get();
    const nextCustom = state.customGifts.filter((gift) => gift.id !== id);
    savePersistedData(nextCustom, state.collection);
    set({ customGifts: nextCustom });
  },

  clearCollection: () => {
    const state = get();
    savePersistedData(state.customGifts, []);
    set({ collection: [] });
  },

  toggleTimeOfDay: () => set((state) => ({ timeOfDay: state.timeOfDay === "day" ? "night" : "day" })),
  toggleSfx: () => set((state) => ({ sfxOn: !state.sfxOn })),
  openManager: (tab) => set({ managerTab: tab }),
  closeManager: () => set({ managerTab: null }),
  tapUsagi: () => set({ usagiTapAt: performance.now() }),
  setNearMachine: (near) => set((state) => (state.nearMachine === near ? state : { nearMachine: near })),
  finishIntro: () => set({ introDone: true }),
  clearPendingTimers: () => clearPhaseTimer(),
}));
