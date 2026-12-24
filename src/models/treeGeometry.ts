import { BufferGeometry, Color, Float32BufferAttribute, MathUtils } from "three";
import { SNOW_COLOR, TREE_COLOR, TREE_TIERS } from "@/constants/scene";
import type { TreeTier } from "@/types/scene";
import { pointOnTier } from "@/utils/treeLayout";

/** 겉면을 나누는 칸. 가지 수(11)의 배수로 두어 가지마다 모양이 같게 한다. */
const DETAIL = { near: { rows: 12, columns: 88 }, far: { rows: 6, columns: 44 } } as const;

/** 가지의 굴곡이 있는 한 단. 가지 끝으로 갈수록 눈이 쌓인 색이 된다. */
export function createTierGeometry(tier: TreeTier, detail: keyof typeof DETAIL): BufferGeometry {
  const { rows, columns } = DETAIL[detail];
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const leaf = new Color(TREE_COLOR);
  const snow = new Color(SNOW_COLOR);
  const color = new Color();

  for (let row = 0; row <= rows; row += 1) {
    const height = row / rows;
    color.copy(leaf).lerp(snow, 1 - MathUtils.smoothstep(height, 0.02, 0.2));
    for (let column = 0; column < columns; column += 1) {
      positions.push(...pointOnTier(tier, height, (column / columns) * Math.PI * 2));
      colors.push(color.r, color.g, color.b);
      if (row === rows) continue;
      const current = row * columns + column;
      const next = row * columns + ((column + 1) % columns);
      indices.push(current, current + columns, next, next, current + columns, next + columns);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** 가운데 트리의 것. 앱이 떠 있는 동안 유지한다. */
export const TIER_GEOMETRIES = TREE_TIERS.map((tier) => createTierGeometry(tier, "near"));
/** 작게 보이는 나무의 것. */
export const SMALL_TIER_GEOMETRIES = TREE_TIERS.map((tier) => createTierGeometry(tier, "far"));
