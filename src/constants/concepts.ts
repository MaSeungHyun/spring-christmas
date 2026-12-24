import { GLOBE_FLOOR_RADIUS, GLOBE_LAMP, GLOBE_PINES } from "@/constants/globe";
import type { Concept, ConceptSettings } from "@/types/scene";

export const CONCEPT_SETTINGS: Record<Concept, ConceptSettings> = {
  globe: {
    label: "스노우볼",
    hint: "스노우볼을 잡고 흔들어 보세요.",
    background: "#2a0f1c",
    fog: { near: 26, far: 60 },
    camera: { position: [0, 3.6, 14.5], target: [0, 1.9, 0], maxAzimuth: Infinity, maxDistance: 34, fitAspect: 0.68 },
    light: { sky: 0.6, sun: 1.5 },
    usagi: [-0.6, 0, 1.3],
    tree: [0.5, 0, -1],
    treeScale: 0.78,
    walk: {
      area: { kind: "circle", radius: GLOBE_FLOOR_RADIUS - 0.5 },
      speed: 2,
      obstacles: [
        { ...GLOBE_LAMP, radius: 0.08, height: Infinity },
        ...GLOBE_PINES.map(({ x, z }) => ({ x, z, radius: 0.25, height: Infinity })),
      ],
    },
    gifts: [
      { id: "red", position: [0.75, 0, 1.45], rotationY: 0.4, size: [0.5, 0.45, 0.5], color: "#c8374a", ribbonColor: "#fff3d6" },
      { id: "blue", position: [1.4, 0, 0.95], rotationY: -0.3, size: [0.55, 0.32, 0.42], color: "#2f6fb0", ribbonColor: "#ffc857" },
    ],
  },
  forest: {
    label: "밤 숲",
    hint: "캐릭터를 눌러 트리에 불을 켜 보세요.",
    background: "#0b1626",
    fog: { near: 20, far: 52 },
    camera: { position: [0, 2.7, 10], target: [0, 2.3, 0], maxAzimuth: Infinity, maxDistance: 16, fitAspect: 0.68 },
    light: { sky: 0.55, sun: 1 },
    usagi: [0, 0, 2.6],
    tree: [0, 0, 0],
    treeScale: 1,
    walk: {
      area: { kind: "circle", radius: 7 },
      speed: 3.2,
      obstacles: [{ x: -2.3, z: 0.6, radius: 0.12, height: Infinity }],
    },
    gifts: [
      { id: "red", position: [-1.5, 0, 1.9], rotationY: 0.4, size: [0.7, 0.6, 0.7], color: "#c8374a", ribbonColor: "#fff3d6" },
      { id: "blue", position: [1.5, 0, 1.9], rotationY: -0.3, size: [0.9, 0.45, 0.6], color: "#2f6fb0", ribbonColor: "#ffc857" },
      { id: "cream", position: [1.15, 0, 2.8], rotationY: 0.15, size: [0.5, 0.5, 0.5], color: "#f3e3c3", ribbonColor: "#c8374a" },
    ],
  },
  room: {
    label: "거실",
    hint: "선물 상자를 하나씩 열어 보세요.",
    background: "#24120e",
    fog: { near: 30, far: 60 },
    camera: { position: [0.4, 2.9, 9.5], target: [0.4, 2.2, -0.5], maxAzimuth: 0.6, maxDistance: 22, fitAspect: 0.85 },
    light: { sky: 0.45, sun: 0.7 },
    usagi: [0.35, 0, 1.6],
    tree: [1.95, 0, -0.9],
    treeScale: 1,
    walk: { area: { kind: "box", minX: -2.7, maxX: 3.6, minZ: -1.6, maxZ: 4 }, speed: 2.8, obstacles: [] },
    gifts: [
      { id: "red", position: [1.5, 0, 1.05], rotationY: 0.4, size: [0.7, 0.6, 0.7], color: "#c8374a", ribbonColor: "#fff3d6" },
      { id: "blue", position: [2.55, 0, 1], rotationY: -0.3, size: [0.9, 0.45, 0.6], color: "#2f6fb0", ribbonColor: "#ffc857" },
      { id: "cream", position: [1.95, 0, 1.85], rotationY: 0.15, size: [0.45, 0.45, 0.45], color: "#f3e3c3", ribbonColor: "#c8374a" },
    ],
  },
};
