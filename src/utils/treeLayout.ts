import type { TreeTier, Vector3Tuple } from "@/types/scene";

/** 한 단을 두르는 가지의 수와, 가지 끝이 튀어나오고 처지는 정도. */
const BRANCH_COUNT = 11;
const BRANCH_DEPTH = 0.1;
const BRANCH_DROOP = 0.09;

/** 단의 겉면 위 한 점. `height`는 0이 아래쪽 끝, 1이 꼭대기다. */
export function pointOnTier(tier: TreeTier, height: number, angle: number): Vector3Tuple {
  const spread = (1 - height) ** 2;
  const branch = Math.cos(angle * BRANCH_COUNT + tier.baseY * 3) * spread;
  const radius = tier.radius * (1 - height) * (1 + branch * BRANCH_DEPTH);
  const y = tier.baseY + tier.height * height - branch * BRANCH_DROOP;
  return [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
}

/** 겉면을 따라 전구 자리를 정하고, 색마다 한 묶음으로 나눈다. */
export function placeBulbs(
  tiers: readonly TreeTier[],
  ringHeights: readonly number[],
  spacing: number,
  groupCount: number,
): Vector3Tuple[][] {
  const groups: Vector3Tuple[][] = Array.from({ length: groupCount }, () => []);
  let index = 0;

  for (const tier of tiers) {
    for (const ringHeight of ringHeights) {
      const circumference = Math.PI * 2 * tier.radius * (1 - ringHeight);
      const count = Math.max(1, Math.round(circumference / spacing));
      for (let step = 0; step < count; step += 1) {
        groups[index % groupCount].push(pointOnTier(tier, ringHeight, (step / count) * Math.PI * 2));
        index += 1;
      }
    }
  }

  return groups;
}
