import { create } from "zustand";
import { resetInput } from "@/lib/player";
import {
  GACHA_DEV_RESET_CODE,
  GACHA_INITIAL_CHANCES,
  GACHA_REFILL_CODES,
  GACHA_STORAGE_KEY,
  GACHA_TIMING,
  SEED_GIFTS,
  normalizeGachaCode,
  pickWeightedGift,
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
/** 로컬스토리지 저장용 가챠 진행 상태 (0: 그냥, 1: 뽑은 상태, 2: 연 상태). */
export type GachaStage = 0 | 1 | 2;

interface PersistedGachaData {
  customGifts: GachaGift[];
  collection: GachaCollectionEntry[];
  remainingChances: number;
  usedCodes: string[];
  /** 지금까지 성공한 초기화 횟수(0, 1, 2). 각 회차는 GACHA_REFILL_CODES[resetCount] 코드만 받는다. */
  resetCount: number;
  drawnCount: number;
  /** 0: 그냥, 1: 뽑은 상태(아직 안 연 캡슐 있음), 2: 연 상태(보관함에 쿠폰 있음). */
  gachaStage: GachaStage;
  /** gachaStage === 1일 때 확률로 뽑아둔 캡슐 선물(새로고침 후에도 그대로 열 수 있게 보존). */
  pendingGift: GachaGift | null;
}

export interface GachaCodeResult {
  ok: boolean;
  message: string;
  /** 이미 사용한 코드를 중복 입력했을 때 true(우사기 놀림 연출용). */
  duplicate?: boolean;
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
  /** 남은 뽑기 기회(처음 1회 + 코드 2개로 최대 3회). */
  remainingChances: number;
  /** 이미 사용한 초기화 코드(정규화된 대문자 형태). */
  usedCodes: string[];
  /** 지금까지 성공한 초기화 횟수(0 = 아직 없음, 1 = 1차 완료, 2 = 모두 완료). */
  resetCount: number;
  /** 지금까지 완료한 뽑기 횟수. */
  drawnCount: number;
  gachaStage: GachaStage;
  pendingGift: GachaGift | null;
  codeModalOpen: boolean;
  openCodeModal: () => void;
  closeCodeModal: () => void;
  redeemCode: (rawCode: string) => GachaCodeResult;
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

const EMPTY_PERSISTED: PersistedGachaData = {
  customGifts: [],
  collection: [],
  remainingChances: GACHA_INITIAL_CHANCES,
  usedCodes: [],
  resetCount: 0,
  drawnCount: 0,
  gachaStage: 0,
  pendingGift: null,
};

function loadPersistedData(): PersistedGachaData {
  if (typeof window === "undefined") return { ...EMPTY_PERSISTED };
  try {
    const raw = window.localStorage.getItem(GACHA_STORAGE_KEY);
    if (!raw) return { ...EMPTY_PERSISTED };
    // 이전 저장 형태({ customGifts, collection })도 그대로 읽어 기회 관련 값은 기본값으로 채운다.
    const parsed = JSON.parse(raw) as Partial<PersistedGachaData>;
    const collection = Array.isArray(parsed.collection) ? parsed.collection.slice(0, 1) : [];
    const usedCodes = Array.isArray(parsed.usedCodes)
      ? Array.from(
          new Set(
            parsed.usedCodes
              .filter((code): code is string => typeof code === "string")
              .map(normalizeGachaCode)
              .filter((code) => GACHA_REFILL_CODES.some((entry) => entry.code === code)),
          ),
        )
      : [];
    // resetCount가 없는 이전 저장 데이터는 사용한 코드 개수로 초기화 횟수를 복원한다.
    const resetCount =
      typeof parsed.resetCount === "number" && Number.isFinite(parsed.resetCount)
        ? Math.min(GACHA_REFILL_CODES.length, Math.max(0, Math.floor(parsed.resetCount)))
        : Math.min(GACHA_REFILL_CODES.length, usedCodes.length);
    const maxChances = GACHA_INITIAL_CHANCES + resetCount;
    const remainingChances =
      typeof parsed.remainingChances === "number" && Number.isFinite(parsed.remainingChances)
        ? Math.min(maxChances, Math.max(0, Math.floor(parsed.remainingChances)))
        : GACHA_INITIAL_CHANCES;
    const pendingGift =
      parsed.pendingGift && typeof parsed.pendingGift === "object" && typeof parsed.pendingGift.id === "string"
        ? parsed.pendingGift
        : null;
    let gachaStage: GachaStage =
      parsed.gachaStage === 0 || parsed.gachaStage === 1 || parsed.gachaStage === 2
        ? parsed.gachaStage
        : collection.length > 0
          ? 2
          : 0;
    // 뽑은 상태(1)인데 저장된 캡슐 선물이 없으면 안전하게 복원한다.
    if (gachaStage === 1 && !pendingGift) {
      gachaStage = collection.length > 0 ? 2 : 0;
    }
    return {
      customGifts: Array.isArray(parsed.customGifts) ? parsed.customGifts : [],
      collection,
      remainingChances,
      usedCodes,
      resetCount,
      drawnCount:
        typeof parsed.drawnCount === "number" && Number.isFinite(parsed.drawnCount)
          ? Math.max(0, Math.floor(parsed.drawnCount))
          : collection.length,
      gachaStage,
      pendingGift: gachaStage === 1 ? pendingGift : null,
    };
  } catch {
    return { ...EMPTY_PERSISTED };
  }
}

function savePersistedData(data: PersistedGachaData) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GACHA_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // 저장 공간 제한 환경에서도 가챠 동작은 유지한다.
  }
}

function snapshotPersisted(state: PersistedGachaData): PersistedGachaData {
  return {
    customGifts: state.customGifts,
    collection: state.collection,
    remainingChances: state.remainingChances,
    usedCodes: state.usedCodes,
    resetCount: state.resetCount,
    drawnCount: state.drawnCount,
    gachaStage: state.gachaStage,
    pendingGift: state.pendingGift,
  };
}

function pickGift(): GachaGift {
  return pickWeightedGift(SEED_GIFTS);
}

function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

const initialData = loadPersistedData();

export const useGachaStore = create<GachaState>((set, get) => ({
  phase: initialData.gachaStage === 1 && initialData.pendingGift ? "DROPPING" : "IDLE",
  timeOfDay: "day",
  sfxOn: true,
  activeGift: initialData.gachaStage === 1 ? initialData.pendingGift : null,
  customGifts: initialData.customGifts,
  collection: initialData.collection,
  managerTab: null,
  remainingChances: initialData.remainingChances,
  usedCodes: initialData.usedCodes,
  resetCount: initialData.resetCount,
  drawnCount: initialData.drawnCount,
  gachaStage: initialData.gachaStage,
  pendingGift: initialData.pendingGift,
  codeModalOpen: false,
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
    // 남은 기회가 없으면 돌리기 대신 코드 입력(초기화) 창을 띄운다.
    if (state.remainingChances <= 0) {
      set({ codeModalOpen: true, managerTab: null });
      return;
    }
    resetInput();
    unlockGachaAudio();
    clearPhaseTimer();
    const chosen = pickGift();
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
    // 손잡이를 끝까지 돌려 뽑기가 확정된 이 시점에만 기회를 1회 차감한다(CRANKING 중 취소하면 차감되지 않음).
    const remainingChances = Math.max(0, state.remainingChances - 1);
    const drawnCount = state.drawnCount + 1;
    const gachaStage: GachaStage = 1;
    const pendingGift = state.activeGift;
    savePersistedData({ ...snapshotPersisted(state), remainingChances, drawnCount, gachaStage, pendingGift });
    set({
      phase: "TURNING",
      crankAngle: Math.PI * 6,
      crankZoomReady: false,
      crankZoomingOut: true,
      remainingChances,
      drawnCount,
      gachaStage,
      pendingGift,
    });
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
    resetInput();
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
      const nextCollection = [entry];
      const gachaStage: GachaStage = 2;
      savePersistedData({ ...snapshotPersisted(current), collection: nextCollection, gachaStage, pendingGift: null });
      playRevealFanfareSound(current.sfxOn);
      set({ phase: "REVEAL", collection: nextCollection, gachaStage, pendingGift: null });
      phaseTimer = null;
    }, GACHA_TIMING.openingMs);
  },

  resetToIdle: () => {
    clearPhaseTimer();
    set({ phase: "IDLE", activeGift: null, crankZoomReady: false, crankZoomingOut: false });
  },

  turnAgain: () => {
    clearPhaseTimer();
    if (get().remainingChances <= 0) {
      // 남은 기회가 없으면 결과 창을 닫고 코드 입력(초기화) 창을 연다.
      set({ phase: "IDLE", activeGift: null, crankAngle: 0, crankZoomReady: false, codeModalOpen: true });
      return;
    }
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
    savePersistedData({ ...snapshotPersisted(state), customGifts: nextCustom });
    playGiftInsertSound(state.sfxOn);
    set({ customGifts: nextCustom, lastInsertAt: performance.now() });
  },

  removeCustomGift: (id) => {
    const state = get();
    const nextCustom = state.customGifts.filter((gift) => gift.id !== id);
    savePersistedData({ ...snapshotPersisted(state), customGifts: nextCustom });
    set({ customGifts: nextCustom });
  },

  clearCollection: () => {
    const state = get();
    savePersistedData({ ...snapshotPersisted(state), collection: [] });
    set({ collection: [] });
  },

  toggleTimeOfDay: () => set((state) => ({ timeOfDay: state.timeOfDay === "day" ? "night" : "day" })),
  toggleSfx: () => set((state) => ({ sfxOn: !state.sfxOn })),
  openManager: (tab) => set({ managerTab: tab }),
  closeManager: () => set({ managerTab: null }),
  tapUsagi: () => set({ usagiTapAt: performance.now() }),
  setNearMachine: (near) => set((state) => (state.nearMachine === near ? state : { nearMachine: near })),
  finishIntro: () => set({ introDone: true }),
  openCodeModal: () => set({ codeModalOpen: true }),
  closeCodeModal: () => set({ codeModalOpen: false }),
  // 초기화는 순서대로 진행된다: resetCount 회차에는 GACHA_REFILL_CODES[resetCount] 코드만 통과하며, 코드마다 한 번만 쓸 수 있다.
  redeemCode: (rawCode) => {
    const state = get();
    const code = normalizeGachaCode(rawCode);
    if (code === GACHA_DEV_RESET_CODE) {
      const fresh: PersistedGachaData = {
        customGifts: state.customGifts,
        collection: [],
        remainingChances: GACHA_INITIAL_CHANCES,
        usedCodes: [],
        resetCount: 0,
        drawnCount: 0,
        gachaStage: 0,
        pendingGift: null,
      };
      savePersistedData(fresh);
      playGiftInsertSound(state.sfxOn);
      set({
        ...fresh,
        activeGift: null,
        phase: "IDLE",
      });
      return { ok: true, message: "뽑기 기회·초기화 횟수·기록을 처음으로 리셋했어요!" };
    }
    if (!code) {
      return { ok: false, message: "올바른 코드가 아니에요. 다시 확인해 주세요." };
    }
    if (state.usedCodes.includes(code)) {
      return { ok: false, duplicate: true, message: "어딜~ㅋㅋ" };
    }
    const { resetCount } = state;
    if (resetCount >= GACHA_REFILL_CODES.length) {
      return { ok: false, message: "이미 모든 초기화 기회를 사용했어요." };
    }
    const expected = GACHA_REFILL_CODES[resetCount].code;
    if (code !== expected) {
      const matchesLaterStep = GACHA_REFILL_CODES.slice(resetCount + 1).some((entry) => entry.code === code);
      return {
        ok: false,
        message: matchesLaterStep ? "현재 회차에 맞는 코드가 아니에요." : "올바른 코드가 아니에요. 다시 확인해 주세요.",
      };
    }
    const remainingChances = state.remainingChances + 1;
    const usedCodes = [...state.usedCodes, code];
    const nextResetCount = resetCount + 1;
    savePersistedData({ ...snapshotPersisted(state), remainingChances, usedCodes, resetCount: nextResetCount });
    set({ remainingChances, usedCodes, resetCount: nextResetCount });
    return { ok: true, message: String(resetCount + 1) + "차 초기화 완료! 뽑기 기회 1회가 추가되었어요!" };
  },
  clearPendingTimers: () => clearPhaseTimer(),
}));
