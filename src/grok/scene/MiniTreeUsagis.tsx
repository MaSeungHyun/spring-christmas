import { useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import {
  Bone,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshPhysicalMaterial,
  SkinnedMesh,
  MeshStandardMaterial,
  RepeatWrapping,
  SphereGeometry,
  TorusGeometry,
} from "three";
import type { Group } from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { MAX_FRAME_SECONDS } from "@/constants/scene";
import riggedUsagiUrl from "@/grok/assets/usagi_rigged.glb?url";
import { GACHA_COLLIDERS, getGroundHeight } from "@/grok/constants/gachaScene";
import { player } from "@/lib/player";

/** GachaUsagi와 같은 정규화 값: 리깅 GLB 휴지 높이 2.1922 → 메인 우사기 키 1.66. */
const USAGI_REST_MIN_Y = -0.4853;
const USAGI_REST_HEIGHT = 2.1922;
const USAGI_TARGET_HEIGHT = 1.66;
const USAGI_MODEL_SCALE = USAGI_TARGET_HEIGHT / USAGI_REST_HEIGHT;
const USAGI_FOOT_OFFSET_Y = -USAGI_REST_MIN_Y * USAGI_MODEL_SCALE;

const TREE_GREEN = "#2f7a4b";
const TREE_GREEN_LIGHT = "#388a56";
const SANTA_RED = "#d82838";
const FUR_WHITE = "#f8f6f2";
const POMPOM_WHITE = "#ffffff";
const PAW_YELLOW = "#f6d27a";

/**
 * 초록 트리 코스튬 단면(반지름, 높이). 정규화된 우사기(키 1.66, 발바닥 y=0, 정면 +Z) 기준.
 * 실측: 팔 끝 |x| 0.525(y≈0.37), 머리 최대 반지름 0.556(y≈0.78), 귀 시작 y≈1.17, 정수리 y≈1.26.
 */
const TREE_PROFILE: ReadonlyArray<readonly [number, number]> = [
  [0.34, 0.0],
  [0.55, 0.012],
  [0.64, 0.05],
  [0.668, 0.13],
  [0.672, 0.26],
  [0.664, 0.4],
  [0.658, 0.54],
  [0.655, 0.68],
  [0.642, 0.82],
  [0.612, 0.96],
  [0.568, 1.09],
  [0.505, 1.21],
  [0.42, 1.32],
  [0.31, 1.42],
  [0.18, 1.5],
  [0.0, 1.56],
];
const TREE_FLUFF = 0.014;

/** 정면 얼굴 구멍(타원). 실측 얼굴 요소: |x| ≤ 0.304, y 0.654 ~ 1.044, 얼굴 앞면 z ≈ 0.49. */
const FACE_HOLE_CENTER_Y = 0.845;
const FACE_HOLE_RADIUS_X = 0.384;
const FACE_HOLE_RADIUS_Y = 0.246;

const HAT_BASE_Y = 1.44;
const HAT_TILT_Z = -0.26;
const HAT_TILT_X = -0.06;

const MINI_COUNT = 5;
const MINI_SCALES = [0.4, 0.37, 0.435, 0.385, 0.415] as const;
const MINI_STARTS = [
  { x: -2.35, z: 2.25, yaw: 0.4 },
  { x: 2.05, z: 2.45, yaw: -0.3 },
  { x: -3.55, z: 0.55, yaw: 1.2 },
  { x: 3.25, z: 1.15, yaw: -1.0 },
  { x: 0.35, z: 3.2, yaw: 0.1 },
] as const;

const ROAM_CENTER_Z = -0.35;
const ROAM_MIN_RADIUS = 1.4;
const ROAM_MAX_RADIUS = 5.6;
const MINI_BODY_RADIUS = 0.27;
const PLAYER_BODY_RADIUS = 0.36;

const WALK_SPEED = 0.46;
const TURN_RATE = 5.5;
const ARRIVE_DISTANCE = 0.16;

const GIFT_OBSTACLES = [
  { x: -1.42, z: -1.02, radius: 0.25 },
  { x: -2.92, z: -1.08, radius: 0.24 },
  { x: -2.48, z: -0.78, radius: 0.19 },
] as const;

const OBSTACLES = [
  { x: GACHA_COLLIDERS.machine.x, z: GACHA_COLLIDERS.machine.z, radius: GACHA_COLLIDERS.machine.radius },
  { x: GACHA_COLLIDERS.tree.x, z: GACHA_COLLIDERS.tree.z, radius: GACHA_COLLIDERS.tree.radius },
  ...GIFT_OBSTACLES,
] as const;

interface MiniRuntime {
  x: number;
  z: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  walking: boolean;
  timer: number;
  speed: number;
  phase: number;
  walkBlend: number;
  stuckTime: number;
}

function hashNoise(a: number, b: number): number {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return v - Math.floor(v);
}

function treeRadiusAt(y: number): number {
  for (let i = 0; i < TREE_PROFILE.length - 1; i += 1) {
    const [r0, y0] = TREE_PROFILE[i];
    const [r1, y1] = TREE_PROFILE[i + 1];
    if (y >= y0 && y <= y1) {
      const t = y1 > y0 ? (y - y0) / (y1 - y0) : 0;
      return r0 + (r1 - r0) * t;
    }
  }
  return 0;
}

const TREE_HEIGHT = TREE_PROFILE[TREE_PROFILE.length - 1][1];

/** 벨벳 미세 결(범프맵) 텍스처. */
function createVelvetBumpTexture(): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const n1 = hashNoise(x * 0.73, y * 0.73);
      const n2 = hashNoise(x * 0.25 + 11, y * 0.35 + 7);
      const v = Math.floor((0.35 + n1 * 0.45 + n2 * 0.2) * 255);
      const idx = (y * size + x) * 4;
      img.data[idx] = v;
      img.data[idx + 1] = v;
      img.data[idx + 2] = v;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new CanvasTexture(canvas);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 정면 얼굴 타원 구멍을 픽셀 단위로 완벽하게 뚫는 알파맵(u=0.5가 정면 +Z, v=y/TREE_HEIGHT).
 * 삼각형 제거 방식의 계단·삐죽삐죽 현상을 없애고 매끈한 타원 경계를 만든다.
 */
function createFaceHoleAlphaTexture(): CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const width = 512;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const img = ctx.createImageData(width, height);
  for (let py = 0; py < height; py += 1) {
    const v = 1 - (py + 0.5) / height;
    const y = v * TREE_HEIGHT;
    const radius = treeRadiusAt(y);
    const ey = (y - FACE_HOLE_CENTER_Y) / FACE_HOLE_RADIUS_Y;
    for (let px = 0; px < width; px += 1) {
      const u = (px + 0.5) / width;
      const angle = (u - 0.5) * Math.PI * 2;
      const z = Math.cos(angle) * radius;
      let alpha = 255;
      if (z > 0.02) {
        const x = Math.sin(angle) * radius;
        const ex = x / FACE_HOLE_RADIUS_X;
        const dist = Math.sqrt(ex * ex + ey * ey);
        // 0.985~1.015 구간을 부드럽게 전환해 alphaTest(0.5)에서 깔끔한 타원 경계가 나오게 한다.
        const edge = Math.min(1, Math.max(0, (dist - 0.985) / 0.03));
        alpha = Math.round(edge * 255);
      }
      const idx = (py * width + px) * 4;
      img.data[idx] = alpha;
      img.data[idx + 1] = alpha;
      img.data[idx + 2] = alpha;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 부드러운 벨벳 원뿔 트리 코스튬.
 * UV 이음매를 뒤쪽(-Z)에 두고 정면(+Z)이 u=0.5에 오도록 펼쳐 알파맵으로 매끈한 타원 얼굴 구멍을 뚫는다.
 */
function createTreeCostumeGeometry(): BufferGeometry {
  const segments = 64;
  const rings = 40;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const base = new Color(TREE_GREEN);
  const light = new Color(TREE_GREEN_LIGHT);
  const tmp = new Color();

  for (let ring = 0; ring < rings; ring += 1) {
    const v = ring / (rings - 1);
    const y = v * TREE_HEIGHT;
    const radius = treeRadiusAt(y);
    for (let s = 0; s <= segments; s += 1) {
      const u = s / segments;
      const angle = (u - 0.5) * Math.PI * 2;
      const sinA = Math.sin(angle);
      const cosA = Math.cos(angle);
      // 얼굴 구멍 주변은 울퉁불퉁함을 줄여 림과 딱 맞게 붙도록 한다.
      const ex = (sinA * radius) / (FACE_HOLE_RADIUS_X * 1.25);
      const ey = (y - FACE_HOLE_CENTER_Y) / (FACE_HOLE_RADIUS_Y * 1.25);
      const nearFace = cosA > 0 ? Math.min(1, Math.max(0, (Math.hypot(ex, ey) - 0.9) / 0.35)) : 1;
      const n1 = Math.sin(angle * 7 + v * 16) * Math.cos(angle * 3 - v * 11);
      const fluff = ring === 0 || ring === rings - 1 ? 0 : n1 * TREE_FLUFF * 0.65 * nearFace;
      const r = Math.max(0, radius + fluff);
      positions.push(sinA * r, y, cosA * r);
      uvs.push(u, v);
      const shade = 0.45 + 0.35 * Math.sin(angle * 5 + v * 12) + 0.2 * v;
      tmp.copy(base).lerp(light, Math.min(1, Math.max(0, shade)));
      colors.push(tmp.r, tmp.g, tmp.b);
    }
  }

  const stride = segments + 1;
  const indices: number[] = [];
  for (let ring = 0; ring < rings - 1; ring += 1) {
    for (let s = 0; s < segments; s += 1) {
      const a = ring * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** 얼굴 타원 경계를 따라 둥글게 말린 폭신한 벨벳 튜브 테두리(단면을 매끈하게 감싼다). */
function createFaceRimGeometry(): BufferGeometry {
  const pathSteps = 56;
  const radialSteps = 12;
  const tubeRadius = 0.024;
  const ringPoints: Array<[number, number, number]> = [];

  for (let i = 0; i < pathSteps; i += 1) {
    const t = (i / pathSteps) * Math.PI * 2;
    const x = Math.cos(t) * FACE_HOLE_RADIUS_X;
    const y = FACE_HOLE_CENTER_Y + Math.sin(t) * FACE_HOLE_RADIUS_Y;
    const surface = treeRadiusAt(y);
    const z = Math.sqrt(Math.max(0.0004, surface * surface - x * x)) + 0.003;
    ringPoints.push([x, y, z]);
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < pathSteps; i += 1) {
    const prev = ringPoints[(i - 1 + pathSteps) % pathSteps];
    const curr = ringPoints[i];
    const next = ringPoints[(i + 1) % pathSteps];
    // 접선 벡터
    let tx = next[0] - prev[0];
    let ty = next[1] - prev[1];
    let tz = next[2] - prev[2];
    const tLen = Math.hypot(tx, ty, tz) || 1;
    tx /= tLen;
    ty /= tLen;
    tz /= tLen;
    // 표면 바깥 방향(법선 근사)
    let nx = curr[0];
    let ny = (curr[1] - FACE_HOLE_CENTER_Y) * 0.25;
    let nz = curr[2];
    const nLen = Math.hypot(nx, ny, nz) || 1;
    nx /= nLen;
    ny /= nLen;
    nz /= nLen;
    // binormal = tangent × normal
    let bx = ty * nz - tz * ny;
    let by = tz * nx - tx * nz;
    let bz = tx * ny - ty * nx;
    const bLen = Math.hypot(bx, by, bz) || 1;
    bx /= bLen;
    by /= bLen;
    bz /= bLen;
    // 직교화된 normal = binormal × tangent
    nx = by * tz - bz * ty;
    ny = bz * tx - bx * tz;
    nz = bx * ty - by * tx;

    for (let j = 0; j < radialSteps; j += 1) {
      const phi = (j / radialSteps) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      positions.push(
        curr[0] + (nx * cosP + bx * sinP) * tubeRadius,
        curr[1] + (ny * cosP + by * sinP) * tubeRadius,
        curr[2] + (nz * cosP + bz * sinP) * tubeRadius,
      );
      uvs.push(i / pathSteps, j / radialSteps);
    }
  }

  for (let i = 0; i < pathSteps; i += 1) {
    const nextI = (i + 1) % pathSteps;
    for (let j = 0; j < radialSteps; j += 1) {
      const nextJ = (j + 1) % radialSteps;
      const a = i * radialSteps + j;
      const b = nextI * radialSteps + j;
      const c = i * radialSteps + nextJ;
      const d = nextI * radialSteps + nextJ;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** 살짝 휜 산타 모자 원뿔. */
function createSantaConeGeometry(): BufferGeometry {
  const height = 0.46;
  const radius = 0.27;
  const rows = 12;
  const segments = 28;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= rows; row += 1) {
    const t = row / rows;
    const bend = t * t * 0.12;
    const r = radius * Math.pow(1 - t, 0.92) + (row === rows ? 0 : 0.004);
    for (let s = 0; s <= segments; s += 1) {
      const angle = (s / segments) * Math.PI * 2;
      positions.push(Math.sin(angle) * r + bend, t * height, Math.cos(angle) * r);
    }
  }
  const stride = segments + 1;
  for (let row = 0; row < rows; row += 1) {
    for (let s = 0; s < segments; s += 1) {
      const a = row * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

interface CostumeAssets {
  tree: BufferGeometry;
  rim: BufferGeometry;
  hatCone: BufferGeometry;
  brim: TorusGeometry;
  pompom: SphereGeometry;
  paw: SphereGeometry;
  treeMaterial: MeshPhysicalMaterial;
  rimMaterial: MeshPhysicalMaterial;
  hatMaterial: MeshPhysicalMaterial;
  furMaterial: MeshPhysicalMaterial;
  pompomMaterial: MeshPhysicalMaterial;
  pawMaterial: MeshStandardMaterial;
}

let sharedAssets: CostumeAssets | null = null;

/** 5마리가 함께 쓰는 코스튬 지오메트리·벨벳 재질(한 번만 생성). */
function getCostumeAssets(): CostumeAssets {
  if (sharedAssets) return sharedAssets;
  const velvetBump = createVelvetBumpTexture();
  const faceAlphaMap = createFaceHoleAlphaTexture();
  sharedAssets = {
    tree: createTreeCostumeGeometry(),
    rim: createFaceRimGeometry(),
    hatCone: createSantaConeGeometry(),
    brim: new TorusGeometry(0.265, 0.072, 12, 36),
    pompom: new SphereGeometry(0.085, 16, 12),
    paw: new SphereGeometry(1, 14, 10),
    treeMaterial: new MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.86,
      metalness: 0,
      sheen: 1.0,
      sheenRoughness: 0.52,
      sheenColor: new Color("#84dfaa"),
      bumpMap: velvetBump,
      bumpScale: 0.012,
      alphaMap: faceAlphaMap,
      alphaTest: 0.5,
      side: DoubleSide,
    }),
    rimMaterial: new MeshPhysicalMaterial({
      color: TREE_GREEN_LIGHT,
      roughness: 0.86,
      metalness: 0,
      sheen: 1.0,
      sheenRoughness: 0.5,
      sheenColor: new Color("#92ebb4"),
      bumpMap: velvetBump,
      bumpScale: 0.01,
    }),
    hatMaterial: new MeshPhysicalMaterial({
      color: SANTA_RED,
      roughness: 0.78,
      metalness: 0,
      sheen: 0.9,
      sheenRoughness: 0.48,
      sheenColor: new Color("#ff8f9b"),
    }),
    furMaterial: new MeshPhysicalMaterial({
      color: FUR_WHITE,
      roughness: 0.96,
      metalness: 0,
      sheen: 0.65,
      sheenRoughness: 0.6,
      sheenColor: new Color("#ffffff"),
    }),
    pompomMaterial: new MeshPhysicalMaterial({
      color: POMPOM_WHITE,
      roughness: 0.96,
      metalness: 0,
      sheen: 0.65,
      sheenRoughness: 0.6,
      sheenColor: new Color("#ffffff"),
    }),
    pawMaterial: new MeshStandardMaterial({ color: PAW_YELLOW, roughness: 0.85, metalness: 0 }),
  };
  return sharedAssets;
}

function TreeCostume() {
  const assets = getCostumeAssets();
  return (
    <group>
      <mesh geometry={assets.tree} material={assets.treeMaterial} castShadow receiveShadow />
      <mesh geometry={assets.rim} material={assets.rimMaterial} castShadow />
      {/* 트리 아래 양옆으로 살짝 빼꼼 나온 노란 발 */}
      <mesh geometry={assets.paw} material={assets.pawMaterial} position={[-0.29, 0.045, 0.53]} scale={[0.1, 0.045, 0.12]} castShadow />
      <mesh geometry={assets.paw} material={assets.pawMaterial} position={[0.31, 0.045, 0.51]} scale={[0.1, 0.045, 0.12]} castShadow />
      <group position={[0, HAT_BASE_Y, 0]} rotation={[HAT_TILT_X, 0, HAT_TILT_Z]}>
        <mesh geometry={assets.hatCone} material={assets.hatMaterial} castShadow receiveShadow />
        <mesh geometry={assets.brim} material={assets.furMaterial} rotation-x={Math.PI / 2} position-y={0.01} castShadow receiveShadow />
        <mesh geometry={assets.pompom} material={assets.pompomMaterial} position={[0.12, 0.46, 0]} castShadow />
      </group>
    </group>
  );
}

function isBlocked(x: number, z: number, margin: number): boolean {
  for (const obstacle of OBSTACLES) {
    if (Math.hypot(x - obstacle.x, z - obstacle.z) < obstacle.radius + MINI_BODY_RADIUS + margin) return true;
  }
  return false;
}

function pickWaypoint(mini: MiniRuntime, seed: number): void {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const angle = hashNoise(seed + attempt * 3.1, mini.phase) * Math.PI * 2;
    const radius = ROAM_MIN_RADIUS + hashNoise(seed + attempt * 1.7, mini.phase + 9.3) * (ROAM_MAX_RADIUS - ROAM_MIN_RADIUS);
    const x = Math.cos(angle) * radius;
    const z = ROAM_CENTER_Z + Math.sin(angle) * radius;
    if (isBlocked(x, z, 0.25)) continue;
    if (Math.hypot(x - mini.x, z - mini.z) < 0.8) continue;
    mini.targetX = x;
    mini.targetZ = z;
    return;
  }
  mini.targetX = -mini.x * 0.6;
  mini.targetZ = ROAM_CENTER_Z - (mini.z - ROAM_CENTER_Z) * 0.6;
}

function wrapAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * 정적 자세 스켈레톤: 처음 두 번의 skeleton.update()만 수행해 본 텍스처를 채우고,
 * 이후 호출(렌더러가 매 프레임·그림자 패스마다 호출)은 무시한다.
 */
function freezeStaticSkeleton(mesh: SkinnedMesh): void {
  const skeleton = mesh.skeleton;
  const update = skeleton.update.bind(skeleton);
  let remaining = 2;
  skeleton.update = () => {
    if (remaining <= 0) return;
    remaining -= 1;
    update();
  };
}

function MiniTreeUsagi({ index, rootRef }: { index: number; rootRef: (group: Group | null) => void }) {
  const { scene } = useGLTF(riggedUsagiUrl);
  const model = useMemo(() => {
    const cloned = cloneSkinned(scene);
    cloned.traverse((object) => {
      if (object instanceof Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
      // 긴 귀는 트리 코스튬과 산타 모자 안에 숨도록 귀 뿌리 본을 아주 작게 줄인다.
      if (object instanceof Bone && /ear/i.test(object.name)) {
        object.scale.setScalar(0.001);
      }
    });
    // 미니 우사기는 본 애니메이션 없이 휴지 자세 그대로이고, 아장아장 움직임은 부모 그룹에만 적용된다.
    // 따라서 첫 렌더(귀 축소 반영) 이후에는 스켈레톤 행렬 재계산·본 텍스처 업로드를 건너뛰어도 모습이 같다.
    cloned.traverse((object) => {
      if (object instanceof SkinnedMesh) freezeStaticSkeleton(object);
    });
    cloned.scale.setScalar(USAGI_MODEL_SCALE);
    cloned.position.set(0, USAGI_FOOT_OFFSET_Y, 0);
    return cloned;
  }, [scene]);

  return (
    <group
      ref={rootRef}
      position={[MINI_STARTS[index].x, getGroundHeight(MINI_STARTS[index].x, MINI_STARTS[index].z), MINI_STARTS[index].z]}
      rotation-y={MINI_STARTS[index].yaw}
      scale={MINI_SCALES[index]}
    >
      <group name={"waddle-" + index}>
        {/* 원본 리깅 GLB의 정면(-Z)을 +Z로 돌린다. */}
        <group position={[0, 0, 0.04]} rotation-y={Math.PI}>
          <primitive object={model} />
        </group>
        <TreeCostume />
      </group>
    </group>
  );
}

/** 트리 옷을 입고 산타 모자를 쓴 미니 우사기 5마리가 잔디 언덕을 아장아장 돌아다닌다. */
export default function MiniTreeUsagis() {
  const roots = useRef<(Group | null)[]>(Array.from({ length: MINI_COUNT }, () => null));
  const rootSetters = useMemo(
    () => Array.from({ length: MINI_COUNT }, (_, i) => (group: Group | null) => {
      roots.current[i] = group;
    }),
    [],
  );

  const minis = useMemo<MiniRuntime[]>(
    () =>
      MINI_STARTS.map((start, i) => ({
        x: start.x,
        z: start.z,
        yaw: start.yaw,
        targetX: start.x,
        targetZ: start.z,
        walking: false,
        timer: 0.6 + i * 0.45,
        speed: 0,
        phase: hashNoise(i + 1, 2.5) * Math.PI * 2,
        walkBlend: 0,
        stuckTime: 0,
      })),
    [],
  );

  const clock = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, MAX_FRAME_SECONDS);
    clock.current += dt;
    const time = clock.current;

    for (let i = 0; i < MINI_COUNT; i += 1) {
      const mini = minis[i];
      const root = roots.current[i];

      mini.timer -= dt;
      if (!mini.walking) {
        if (mini.timer <= 0) {
          pickWaypoint(mini, time * 7.3 + i * 13.7);
          mini.walking = true;
          mini.stuckTime = 0;
        }
      }

      let dirX = 0;
      let dirZ = 0;
      const toTargetX = mini.targetX - mini.x;
      const toTargetZ = mini.targetZ - mini.z;
      const toTarget = Math.hypot(toTargetX, toTargetZ);
      if (mini.walking && toTarget > 0.0001) {
        dirX = toTargetX / toTarget;
        dirZ = toTargetZ / toTarget;
      }

      // 장애물(가챠 머신·벚꽃 트리·선물 상자) 회피
      for (const obstacle of OBSTACLES) {
        const dx = mini.x - obstacle.x;
        const dz = mini.z - obstacle.z;
        const dist = Math.hypot(dx, dz);
        const safe = obstacle.radius + MINI_BODY_RADIUS;
        const range = safe + 0.55;
        if (dist < range && dist > 0.0001) {
          const strength = (range - dist) / 0.55;
          dirX += (dx / dist) * strength * 1.6;
          dirZ += (dz / dist) * strength * 1.6;
          // 접선 방향으로 살짝 흘려 정면으로 막혔을 때 옆으로 돌아간다.
          dirX += (-dz / dist) * strength * 0.5;
          dirZ += (dx / dist) * strength * 0.5;
        }
      }

      // 서로 부드럽게 밀어내기
      for (let j = 0; j < MINI_COUNT; j += 1) {
        if (j === i) continue;
        const other = minis[j];
        const dx = mini.x - other.x;
        const dz = mini.z - other.z;
        const dist = Math.hypot(dx, dz);
        const range = MINI_BODY_RADIUS * 2 + 0.22;
        if (dist < range && dist > 0.0001) {
          const strength = (range - dist) / range;
          dirX += (dx / dist) * strength * 1.3;
          dirZ += (dz / dist) * strength * 1.3;
        }
      }

      // 플레이어 우사기에게 양보하며 비켜 가기
      {
        const dx = mini.x - player.position.x;
        const dz = mini.z - player.position.z;
        const dist = Math.hypot(dx, dz);
        const range = MINI_BODY_RADIUS + PLAYER_BODY_RADIUS + 0.45;
        if (dist < range && dist > 0.0001) {
          const strength = (range - dist) / 0.45;
          dirX += (dx / dist) * strength * 1.8;
          dirZ += (dz / dist) * strength * 1.8;
        }
      }

      // 활동 반경 안쪽으로 부드럽게 되돌리기
      const cx = mini.x;
      const cz = mini.z - ROAM_CENTER_Z;
      const centerDist = Math.hypot(cx, cz);
      if (centerDist > ROAM_MAX_RADIUS - 0.3 && centerDist > 0.0001) {
        const strength = (centerDist - (ROAM_MAX_RADIUS - 0.3)) / 0.3;
        dirX -= (cx / centerDist) * strength * 1.5;
        dirZ -= (cz / centerDist) * strength * 1.5;
      }

      const targetSpeed = mini.walking ? WALK_SPEED * (0.9 + MINI_SCALES[i] * 0.25) : 0;
      mini.speed += (targetSpeed - mini.speed) * (1 - Math.exp(-5 * dt));

      const dirLen = Math.hypot(dirX, dirZ);
      const prevX = mini.x;
      const prevZ = mini.z;
      if (dirLen > 0.0001 && mini.speed > 0.001) {
        mini.x += (dirX / dirLen) * mini.speed * dt;
        mini.z += (dirZ / dirLen) * mini.speed * dt;
      }

      // 단단한 충돌 보정: 장애물·플레이어 안으로 파고들지 않게 밀어낸다.
      for (const obstacle of OBSTACLES) {
        const dx = mini.x - obstacle.x;
        const dz = mini.z - obstacle.z;
        const dist = Math.hypot(dx, dz);
        const safe = obstacle.radius + MINI_BODY_RADIUS;
        if (dist < safe) {
          if (dist > 0.0001) {
            mini.x = obstacle.x + (dx / dist) * safe;
            mini.z = obstacle.z + (dz / dist) * safe;
          } else {
            mini.x = obstacle.x + safe;
          }
        }
      }
      {
        const dx = mini.x - player.position.x;
        const dz = mini.z - player.position.z;
        const dist = Math.hypot(dx, dz);
        const safe = MINI_BODY_RADIUS + PLAYER_BODY_RADIUS;
        if (dist < safe && dist > 0.0001) {
          mini.x = player.position.x + (dx / dist) * safe;
          mini.z = player.position.z + (dz / dist) * safe;
        }
      }
      {
        const rx = mini.x;
        const rz = mini.z - ROAM_CENTER_Z;
        const rd = Math.hypot(rx, rz);
        if (rd > ROAM_MAX_RADIUS) {
          mini.x = (rx / rd) * ROAM_MAX_RADIUS;
          mini.z = ROAM_CENTER_Z + (rz / rd) * ROAM_MAX_RADIUS;
        }
      }

      if (mini.walking) {
        const moved = Math.hypot(mini.x - prevX, mini.z - prevZ);
        mini.stuckTime = moved < mini.speed * dt * 0.25 ? mini.stuckTime + dt : 0;
        const reached = Math.hypot(mini.targetX - mini.x, mini.targetZ - mini.z) < ARRIVE_DISTANCE;
        if (reached || mini.stuckTime > 1.6) {
          mini.walking = false;
          mini.timer = 1.2 + hashNoise(time * 3.1 + i, i + 0.7) * 1.8;
        }
        const targetYaw = Math.atan2(dirX, dirZ);
        if (dirLen > 0.05) {
          mini.yaw += wrapAngle(targetYaw - mini.yaw) * (1 - Math.exp(-TURN_RATE * dt));
        }
      }

      const blendTarget = mini.walking ? 1 : 0;
      mini.walkBlend += (blendTarget - mini.walkBlend) * (1 - Math.exp(-6 * dt));

      if (root) {
        root.position.set(mini.x, getGroundHeight(mini.x, mini.z), mini.z);
        root.rotation.y = mini.yaw;
        const waddle = root.children[0];
        if (waddle) {
          const step = time * 9.2 + mini.phase;
          const hop = Math.abs(Math.sin(step));
          // 트리 옷과 우사기 본체가 한 몸(인형)처럼 아장아장 흔들리며 통통 튀게 해 몸이 절대 밖으로 삐져나오지 않게 한다.
          waddle.rotation.z = Math.sin(step) * 0.13 * mini.walkBlend;
          waddle.rotation.x = (0.045 + Math.sin(step * 2) * 0.022) * mini.walkBlend;
          waddle.position.y = hop * 0.055 * mini.walkBlend;
          const squashY = 1 + hop * 0.045 * mini.walkBlend + Math.sin(time * 2.4 + mini.phase) * 0.016 * (1 - mini.walkBlend);
          const squashXZ = 1 / Math.sqrt(squashY);
          waddle.scale.set(squashXZ, squashY, squashXZ);
        }
      }
    }
  });

  return (
    <group>
      {MINI_STARTS.map((_, index) => (
        <MiniTreeUsagi key={index} index={index} rootRef={rootSetters[index]} />
      ))}
    </group>
  );
}

