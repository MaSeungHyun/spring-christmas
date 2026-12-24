import haaaUrl from "@/grok/assets/haaa.mp3";
import yaaaahaaaaaUrl from "@/grok/assets/yaaaahaaaaa.mp3";
import puriyahaUrl from "@/grok/assets/puriyaha.mp3";

/** Web Audio로 합성하는 가챠 효과음 모음. 오디오가 막혀 있어도 오류를 던지지 않는다. */
let audioCtx: AudioContext | null = null;
let audioRecoverySetup = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (audioCtx) return audioCtx;
  const AudioCtor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  try {
    audioCtx = new AudioCtor();
    setupAudioRecovery();
    return audioCtx;
  } catch {
    return null;
  }
}

/**
 * iOS Safari에서 탭 전환 시 AudioContext가 "interrupted" 또는 "suspended"로 전환된다.
 * "suspended"만 체크하면 "interrupted" 상태를 놓친다. running이 아니면 복구를 시도한다.
 */
function tryResumeAudioContext(): void {
  const ctx = audioCtx;
  if (!ctx || ctx.state === "running" || ctx.state === "closed") return;
  void ctx.resume().catch(() => {});
}

/**
 * visibilitychange와 사용자 제스처 이벤트에서 AudioContext 복구를 시도한다.
 * iOS Safari는 visibilitychange만으로 resume이 안 될 수 있으므로 사용자 제스처도 필요하다.
 * { once: true }를 쓰면 첫 상호작용 후 등록이 해제되어 이후 탭 전환에서 복구가 안 된다.
 */
function setupAudioRecovery(): void {
  if (typeof window === "undefined" || audioRecoverySetup) return;
  audioRecoverySetup = true;
  const handleVisibility = () => {
    if (!document.hidden) tryResumeAudioContext();
  };
  document.addEventListener("visibilitychange", handleVisibility);
  window.addEventListener("pageshow", tryResumeAudioContext);
  window.addEventListener("focus", tryResumeAudioContext);
  const gestureEvents = ["pointerdown", "touchstart", "click", "keydown"] as const;
  gestureEvents.forEach((event) => {
    window.addEventListener(event, tryResumeAudioContext, { passive: true });
  });
}

export function unlockGachaAudio() {
  const ctx = getAudioContext();
  if (!ctx) return;
  tryResumeAudioContext();
}

function playTone(
  ctx: AudioContext,
  frequency: number,
  startOffset: number,
  duration: number,
  volume: number,
  type: OscillatorType = "triangle",
  endFrequency?: number,
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);
  if (endFrequency !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFrequency), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.02, duration * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** 다이얼을 돌릴 때의 딸깍거리는 래칫 소리. */
export function playDialTurnSequence(enabled: boolean) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  unlockGachaAudio();
  const clicks = 8;
  for (let i = 0; i < clicks; i += 1) {
    const offset = i * 0.145;
    playTone(ctx, 560 + i * 32, offset, 0.055, 0.09, "square", 290);
    playTone(ctx, 1120 + i * 45, offset, 0.04, 0.035, "sine", 780);
  }
}

/** 손으로 다이얼을 돌릴 때 45도마다 나는 짧은 기계식 래칫 딸깍 소리. */
export function playDialTickSound(enabled: boolean, step = 0) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  unlockGachaAudio();
  const lift = (step % 4) * 26;
  playTone(ctx, 620 + lift, 0, 0.045, 0.085, "square", 300 + lift);
  playTone(ctx, 1240 + lift * 2, 0, 0.03, 0.03, "sine", 820);
}

/** 손잡이를 한 바퀴 다 돌렸을 때의 경쾌한 딸깍 + 반짝 차임. */
export function playCrankCompleteSound(enabled: boolean) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  unlockGachaAudio();
  playTone(ctx, 880, 0, 0.06, 0.1, "square", 360);
  playTone(ctx, 1046.5, 0.07, 0.16, 0.07, "sine");
  playTone(ctx, 1318.51, 0.14, 0.2, 0.065, "sine");
  playTone(ctx, 1567.98, 0.21, 0.26, 0.055, "triangle");
}

/** 캡슐이 배출구로 굴러 떨어질 때의 통통 소리. */
export function playCapsuleDropSound(enabled: boolean) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  unlockGachaAudio();
  playTone(ctx, 420, 0, 0.12, 0.12, "triangle", 170);
  playTone(ctx, 290, 0.28, 0.09, 0.08, "triangle", 140);
  playTone(ctx, 987.77, 0.42, 0.22, 0.06, "sine");
  playTone(ctx, 1318.51, 0.5, 0.28, 0.055, "sine");
}

/** 새 선물을 머신에 넣었을 때의 반짝이는 소리. */
export function playGiftInsertSound(enabled: boolean) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  unlockGachaAudio();
  playTone(ctx, 523.25, 0, 0.11, 0.08, "sine");
  playTone(ctx, 659.25, 0.08, 0.11, 0.08, "sine");
  playTone(ctx, 783.99, 0.16, 0.16, 0.085, "sine");
  playTone(ctx, 1046.5, 0.25, 0.28, 0.09, "triangle");
}

/** 캡슐을 열 때의 3박자 두근두근 상승 차임. */
export function playOpeningSuspenseSound(enabled: boolean) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  unlockGachaAudio();
  // 1박자 - 2박자 - 3박자 점점 높아지는 기대감
  playTone(ctx, 392.0, 0.0, 0.22, 0.075, "sine", 440);
  playTone(ctx, 493.88, 0.36, 0.26, 0.085, "sine", 587.33);
  playTone(ctx, 587.33, 0.72, 0.3, 0.095, "triangle", 783.99);
  playTone(ctx, 783.99, 1.05, 0.42, 0.11, "sine", 1318.51);
  playTone(ctx, 1046.5, 1.24, 0.24, 0.07, "triangle", 1567.98);
}

/** 선물이 튀어나오는 순간의 축하 팝 & 오르골 팡파레. */
export function playRevealFanfareSound(enabled: boolean) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  unlockGachaAudio();
  // 밝은 팝 효과
  playTone(ctx, 320, 0, 0.09, 0.14, "triangle", 1200);
  // 징글벨 느낌의 반짝이는 아르페지오
  const notes = [659.25, 783.99, 1046.5, 1318.51, 1567.98];
  notes.forEach((freq, idx) => {
    playTone(ctx, freq, 0.05 + idx * 0.08, 0.45, 0.075, "sine");
  });
  playTone(ctx, 1046.5, 0.46, 0.65, 0.055, "triangle");
  playTone(ctx, 1318.51, 0.46, 0.65, 0.05, "triangle");
}

const JUMP_SOUND_VOLUME = 0.7;
const JUMP_SOUND_FALLBACK_DURATION_SEC = 3.336;
const JUMP_SOUND_DEDUPE_MS = 160;

let jumpAudio: HTMLAudioElement | null = null;
let jumpSoundStartedAt = 0;

function getJumpAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (!jumpAudio) {
    jumpAudio = new Audio(yaaaahaaaaaUrl);
    jumpAudio.preload = "auto";
    jumpAudio.volume = JUMP_SOUND_VOLUME;
  }
  return jumpAudio;
}

/** 점프를 누르자마자 우사기 yaaaahaaaaa 효과음을 0.7 볼륨으로 재생한다. */
export function playUsagiJumpSound() {
  const now = performance.now();
  if (now - jumpSoundStartedAt < JUMP_SOUND_DEDUPE_MS) return;
  jumpSoundStartedAt = now;

  const audio = getJumpAudio();
  if (!audio) return;
  audio.volume = JUMP_SOUND_VOLUME;
  audio.currentTime = 0;
  void audio.play().catch(() => {
    // 브라우저 자동 재생 정책으로 막힌 경우 무시
  });
}

/** 점프 효과음이 착지 구간 직전까지 아직 재생 중인지 판별한다. */
export function shouldHoldUsagiJump(descentSeconds: number): boolean {
  if (jumpSoundStartedAt <= 0) return false;
  const audio = jumpAudio;
  if (audio && audio.ended) return false;
  if (audio && !audio.paused && Number.isFinite(audio.duration) && audio.duration > 0) {
    return audio.duration - audio.currentTime > descentSeconds;
  }
  const elapsedSec = (performance.now() - jumpSoundStartedAt) / 1000;
  return elapsedSec < JUMP_SOUND_FALLBACK_DURATION_SEC - descentSeconds;
}

/** 현재 로드된 yaaaahaaaaa 효과음의 전체 길이(초)를 반환한다. */
export function getUsagiJumpSoundDuration(): number {
  const audio = jumpAudio;
  if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
    return audio.duration;
  }
  return JUMP_SOUND_FALLBACK_DURATION_SEC;
}

/** 우사기를 높이 떨어뜨려 잔디에 쿵 넘어졌을 때의 폭신한 쿵 + 말랑 보이잉 소리. */
export function playUsagiThudSound(enabled: boolean, strength = 1) {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  unlockGachaAudio();
  const s = Math.min(1.4, Math.max(0.5, strength));
  playTone(ctx, 150, 0, 0.16, 0.16 * s, "sine", 62);
  playTone(ctx, 330, 0.02, 0.2, 0.07 * s, "triangle", 210);
  playTone(ctx, 520, 0.07, 0.26, 0.045 * s, "sine", 760);
}

const GRAB_SOUND_VOLUME = 0.7;
let grabAudio: HTMLAudioElement | null = null;

function getGrabAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (!grabAudio) {
    grabAudio = new Audio(haaaUrl);
    grabAudio.preload = "auto";
    grabAudio.volume = GRAB_SOUND_VOLUME;
  }
  return grabAudio;
}

/** 우사기를 잡아 들어올릴 때 haaa 효과음을 0.7 볼륨으로 재생한다. */
export function playUsagiGrabSound() {
  const audio = getGrabAudio();
  if (!audio) return;
  audio.volume = GRAB_SOUND_VOLUME;
  audio.currentTime = 0;
  void audio.play().catch(() => {
    // 브라우저 자동 재생 정책으로 막힌 경우 무시
  });
}

const FALL_SOUND_VOLUME = 0.7;
let fallAudio: HTMLAudioElement | null = null;

function getFallAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (!fallAudio) {
    fallAudio = new Audio(puriyahaUrl);
    fallAudio.preload = "auto";
    fallAudio.volume = FALL_SOUND_VOLUME;
  }
  return fallAudio;
}

/** 잡고 있을 때 재생 중인 haaa 효과음을 멈춘다. */
export function stopUsagiGrabSound() {
  const audio = grabAudio;
  if (!audio) return;
  audio.pause();
  try {
    audio.currentTime = 0;
  } catch {
    // 아직 로드되지 않은 경우 무시
  }
}

/** 잡고 있던 우사기를 놓아 떨어질 때 puriyaha 효과음을 0.7 볼륨으로 재생한다. 재생 중이던 haaa는 먼저 멈춘다. */
export function playUsagiFallSound(enabled: boolean) {
  stopUsagiGrabSound();
  if (!enabled) return;
  const audio = getFallAudio();
  if (!audio) return;
  audio.volume = FALL_SOUND_VOLUME;
  audio.currentTime = 0;
  void audio.play().catch(() => {
    // 브라우저 자동 재생 정책으로 막힌 경우 무시
  });
}
