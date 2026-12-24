/** 손가락으로 쓰는 기기. 휴대폰에서는 무거운 효과를 끈다. */
export const IS_TOUCH_DEVICE = window.matchMedia("(pointer: coarse)").matches;

export const PREFERS_REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
