import { IS_TOUCH_DEVICE } from "@/lib/device";

/** 휴대폰은 화면이 작고 촘촘해서, 값을 낮춰도 차이가 거의 보이지 않는다. */
export const MAX_DPR = IS_TOUCH_DEVICE ? 1.5 : 2;
export const MIN_DPR = 1;
export const SHADOW_MAP_SIZE = IS_TOUCH_DEVICE ? 1024 : 2048;
export const ENVIRONMENT_RESOLUTION = IS_TOUCH_DEVICE ? 64 : 128;
export const GLOBE_SNOW_COUNT = IS_TOUCH_DEVICE ? 500 : 800;
export const SNOW_COUNT = IS_TOUCH_DEVICE ? 700 : 1200;
export const PINE_COUNT = IS_TOUCH_DEVICE ? 80 : 130;
export const STAR_COUNT = IS_TOUCH_DEVICE ? 700 : 1500;
/** 빛 번짐 후처리는 화면 전체를 여러 번 다시 그려서 휴대폰에서는 쓰지 않는다. */
export const BLOOM_ENABLED = !IS_TOUCH_DEVICE;
