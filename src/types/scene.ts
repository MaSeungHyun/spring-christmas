import type { Obstacle, WalkArea } from "@/types/movement";

export type Vector3Tuple = [x: number, y: number, z: number];

export const CONCEPTS = ["globe", "forest", "room"] as const;
export type Concept = (typeof CONCEPTS)[number];

/** 직접 움직이는 캐릭터. */
export type Character = "usagi" | "sori";

/** 트리를 이루는 가지 한 단. `baseY`는 아래쪽 끝의 높이다. */
export interface TreeTier {
  radius: number;
  height: number;
  baseY: number;
}

export interface Gift {
  id: string;
  position: Vector3Tuple;
  rotationY: number;
  size: Vector3Tuple;
  color: string;
  ribbonColor: string;
}

/** 컨셉마다 달라지는 배치와 분위기. */
export interface ConceptSettings {
  label: string;
  /** 처음 들어왔을 때 보이는 안내. */
  hint: string;
  background: string;
  fog: { near: number; far: number };
  /** `fitAspect`보다 좁은 화면에서는 그만큼 뒤로 물러나 장면이 잘리지 않게 한다. */
  camera: { position: Vector3Tuple; target: Vector3Tuple; maxAzimuth: number; maxDistance: number; fitAspect: number };
  light: { sky: number; sun: number };
  usagi: Vector3Tuple;
  tree: Vector3Tuple;
  treeScale: number;
  /** 트리와 선물 말고도 막아야 할 것은 `obstacles`에 적는다. */
  walk: { area: WalkArea; speed: number; obstacles: readonly Obstacle[] };
  gifts: readonly Gift[];
}
