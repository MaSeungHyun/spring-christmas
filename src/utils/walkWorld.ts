import { CONCEPT_SETTINGS } from "@/constants/concepts";
import type { WalkWorld } from "@/types/movement";
import type { Concept } from "@/types/scene";

/** 가지 끝은 스쳐 지나갈 수 있게, 보이는 트리보다 좁게 막는다. */
const TREE_RADIUS = 1.1;

/** 그 컨셉에 놓인 트리와 선물을 장애물로 바꾼다. */
export function createWalkWorld(concept: Concept): WalkWorld {
  const { tree, treeScale, gifts, walk } = CONCEPT_SETTINGS[concept];
  return {
    area: walk.area,
    speed: walk.speed,
    obstacles: [
      { x: tree[0], z: tree[2], radius: TREE_RADIUS * treeScale, height: Infinity },
      ...gifts.map(({ position, size }) => ({
        x: position[0],
        z: position[2],
        radius: Math.max(size[0], size[2]) / 2,
        height: size[1],
      })),
      ...walk.obstacles,
    ],
  };
}
