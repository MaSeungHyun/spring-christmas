import { Suspense, useEffect, useMemo, useRef } from "react";
import { Environment, Lightformer, OrbitControls, useGLTF } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  ACESFilmicToneMapping,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Matrix4,
  PerspectiveCamera,
  Quaternion,
  Vector3,
} from "three";
import type { DirectionalLight, FogExp2, HemisphereLight, InstancedMesh, MeshStandardMaterial, PointLight } from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { BLOOM_ENABLED, ENVIRONMENT_RESOLUTION, MAX_DPR, MIN_DPR, SHADOW_MAP_SIZE } from "@/constants/quality";
import { IS_TOUCH_DEVICE } from "@/lib/device";
import { MAX_FRAME_SECONDS } from "@/constants/scene";
import riggedUsagiUrl from "@/grok/assets/usagi_rigged.glb?url";
import {
  GACHA_CAMERA,
  GACHA_FOLLOW_TARGET_HEIGHT,
  GACHA_COLORS,
  GACHA_EXPOSURE,
  GACHA_LAYOUT,
  GACHA_PARTICLE_COUNTS,
  getGachaDialWorldPosition,
  getGachaMachineFrontNormal,
  getGroundHeight,
} from "@/grok/constants/gachaScene";
import GachaBloom from "@/grok/scene/GachaBloom";
import GachaCapsule from "@/grok/scene/GachaCapsule";
import GachaMachine from "@/grok/scene/GachaMachine";
import GachaSky from "@/grok/scene/GachaSky";
import GachaUsagi from "@/grok/scene/GachaUsagi";
import MiniTreeUsagis from "@/grok/scene/MiniTreeUsagis";
import { createGrassTextures, createGrassTuftGeometry } from "@/grok/scene/gachaTextures";
import SakuraChristmasTree from "@/grok/scene/SakuraChristmasTree";
import SakuraPetals from "@/grok/scene/SakuraPetals";
import { useGachaStore } from "@/grok/stores/useGachaStore";
import { usagiGrabState } from "@/grok/utils/usagiGrab";
import { player } from "@/lib/player";
import { AdaptiveResolution } from "@/viewport/AdaptiveQuality";
import ModelErrorBoundary from "@/viewport/ModelErrorBoundary";

useGLTF.preload(riggedUsagiUrl);

const DECOR_GIFTS = [
  { x: -1.42, z: -1.02, size: [0.34, 0.28, 0.34] as const, rot: 0.32, color: "#df92a8", ribbon: "#d4a24c" },
  { x: -2.92, z: -1.08, size: [0.32, 0.26, 0.32] as const, rot: -0.22, color: "#c85268", ribbon: "#d4a24c" },
  { x: -2.48, z: -0.78, size: [0.24, 0.2, 0.24] as const, rot: 0.18, color: "#8cc3ae", ribbon: "#efe4df" },
] as const;

function seeded(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return v - Math.floor(v);
}

/** getGroundHeight(x, z)와 촘촘히 맞춘 넓은 언덕 지오메트리(UV 포함, 끝선이 밤안개 너머까지 뻗어 끊기지 않는다). */
function createMeadowGeometry(): BufferGeometry {
  const rings = 34;
  const segs = 72;
  const radius = GACHA_LAYOUT.meadowRadius;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let rIdx = 0; rIdx <= rings; rIdx += 1) {
    const t = rIdx / rings;
    const r = Math.pow(t, 1.38) * radius;
    for (let sIdx = 0; sIdx <= segs; sIdx += 1) {
      const a = (sIdx / segs) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      positions.push(x, getGroundHeight(x, z), z);
      uvs.push(x * 0.24 + 0.5, z * 0.24 + 0.5);
    }
  }

  const rowStride = segs + 1;
  for (let rIdx = 0; rIdx < rings; rIdx += 1) {
    for (let sIdx = 0; sIdx < segs; sIdx += 1) {
      const a = rIdx * rowStride + sIdx;
      const b = a + rowStride;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** 전경 잔디와 트리·머신 주변에 입체 풀포기를 단일 InstancedMesh로 풍성하게 심는다. */
function GrassField() {
  const tuftRef = useRef<InstancedMesh>(null);
  const tuftGeo = useMemo(() => createGrassTuftGeometry(), []);

  useEffect(() => () => tuftGeo.dispose(), [tuftGeo]);

  const tufts = useMemo(() => {
    const out: Array<{ x: number; y: number; z: number; rotY: number; sx: number; sy: number; color: string }> = [];
    const palette = ["#476335", "#5a7640", "#3a522d", "#6e874e", "#4d6738"];
    const targetCount = GACHA_PARTICLE_COUNTS.grassTufts;
    let attempt = 0;

    while (out.length < targetCount && attempt < targetCount * 6) {
      attempt += 1;
      const s = 700 + attempt * 5;
      const a = seeded(s) * Math.PI * 2;
      const dist = 0.55 + Math.pow(seeded(s + 1), 0.72) * 7.8;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist - 0.15;

      // 가챠 머신과 메인 트리 줄기, 우사기 초기 자리 바로 밑은 비워 둔다.
      if (Math.hypot(x - GACHA_LAYOUT.machine[0], z - GACHA_LAYOUT.machine[2]) < 0.92) continue;
      if (Math.hypot(x - GACHA_LAYOUT.tree[0], z - GACHA_LAYOUT.tree[2]) < 0.42) continue;
      if (Math.hypot(x - GACHA_LAYOUT.usagi[0], z - GACHA_LAYOUT.usagi[2]) < 0.55) continue;

      const scaleBase = 0.78 + seeded(s + 2) * 0.76;
      out.push({
        x,
        y: getGroundHeight(x, z) - 0.015,
        z,
        rotY: seeded(s + 3) * Math.PI * 2,
        sx: scaleBase * (0.85 + seeded(s + 4) * 0.45),
        sy: scaleBase * (0.7 + seeded(s + 5) * 0.65),
        color: palette[out.length % palette.length],
      });
    }
    return out;
  }, []);

  useEffect(() => {
    const mesh = tuftRef.current;
    if (!mesh) return;
    const mat = new Matrix4();
    const pos = new Vector3();
    const quat = new Quaternion();
    const yAxis = new Vector3(0, 1, 0);
    const scale = new Vector3();
    const color = new Color();

    tufts.forEach((t, idx) => {
      pos.set(t.x, t.y, t.z);
      quat.setFromAxisAngle(yAxis, t.rotY);
      scale.set(t.sx, t.sy, t.sx);
      mat.compose(pos, quat, scale);
      mesh.setMatrixAt(idx, mat);
      mesh.setColorAt(idx, color.set(t.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [tufts]);

  return (
    <instancedMesh ref={tuftRef} args={[tuftGeo, undefined, tufts.length]} receiveShadow>
      <meshStandardMaterial roughness={0.88} metalness={0.02} side={DoubleSide} />
    </instancedMesh>
  );
}

/** 달빛 밤 / 봄빛 황혼 조명과 이음새 없는 텍스처 잔디 언덕, 트리 꿀금빛·우사기 필라이트를 제어한다. */
function DayNightLighting() {
  const timeOfDay = useGachaStore((state) => state.timeOfDay);
  const scene = useThree((state) => state.scene);
  const hemiRef = useRef<HemisphereLight>(null);
  const keyRef = useRef<DirectionalLight>(null);
  const rimRef = useRef<DirectionalLight>(null);
  const treeLightRef = useRef<PointLight>(null);
  const treeGlowRef = useRef<PointLight>(null);
  const usagiLightRef = useRef<PointLight>(null);
  const grassMatRef = useRef<MeshStandardMaterial>(null);
  // 전환이 목표 색에 수렴하면 매 프레임 보간을 건너뛴다(timeOfDay가 바뀌면 다시 시작).
  const settledFor = useRef<string | null>(null);

  const meadowGeo = useMemo(() => createMeadowGeometry(), []);
  const grassTextures = useMemo(() => createGrassTextures(1, 1), []);
  useEffect(
    () => () => {
      meadowGeo.dispose();
      grassTextures.dispose();
    },
    [meadowGeo, grassTextures],
  );

  const targetColors = useMemo(
    () => ({
      fog: new Color(GACHA_COLORS[timeOfDay].fog),
      hemiSky: new Color(GACHA_COLORS[timeOfDay].hemiSky),
      hemiGround: new Color(GACHA_COLORS[timeOfDay].hemiGround),
      key: new Color(GACHA_COLORS[timeOfDay].keyColor),
      rim: new Color(GACHA_COLORS[timeOfDay].rimColor),
      grassTint: new Color(GACHA_COLORS[timeOfDay].grassTint),
    }),
    [timeOfDay],
  );

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, MAX_FRAME_SECONDS);
    const preset = GACHA_COLORS[timeOfDay];

    // 우사기가 이동해도 얼굴 앞 필라이트가 자연스럽게 따라가고, 트리 가까이에 가면 따뜻한 황금빛이 얼굴에 번지게 한다.
    if (usagiLightRef.current) {
      const [treeX, , treeZ] = GACHA_LAYOUT.tree;
      const distToTree = Math.hypot(player.position.x - treeX, player.position.z - treeZ);
      // 트리 반경 1.2~4.2m 사이에서 가까워질수록 0 -> 1로 부드럽게 증가
      const nearTree = Math.max(0, Math.min(1, (4.2 - distToTree) / 2.6));
      const smoothNear = nearTree * nearTree * (3 - 2 * nearTree);
      // 트리 방향과 정면 사이로 살짝 당겨 얼굴 쪽에 빛이 번지게 배치
      const toTreeX = distToTree > 0.01 ? (treeX - player.position.x) / distToTree : 0;
      const toTreeZ = distToTree > 0.01 ? (treeZ - player.position.z) / distToTree : 0;
      usagiLightRef.current.position.set(
        player.position.x + 0.12 * (1 - smoothNear) + toTreeX * 0.55 * smoothNear,
        player.position.y + 1.2 + 0.12 * smoothNear,
        player.position.z + 0.95 * (1 - smoothNear * 0.4) + toTreeZ * 0.55 * smoothNear,
      );
      const targetIntensity = preset.usagiFillIntensity + smoothNear * (timeOfDay === "night" ? 1.55 : 1.05);
      usagiLightRef.current.intensity += (targetIntensity - usagiLightRef.current.intensity) * (1 - Math.exp(-5 * dt));
    }

    if (settledFor.current === timeOfDay) return;
    const alpha = 1 - Math.exp(-3.2 * dt);

    const fog = scene.fog as FogExp2 | null;
    let settled = true;
    if (fog) {
      settled = fog.color.equals(targetColors.fog) && fog.density === preset.fogDensity && settled;
      fog.color.lerp(targetColors.fog, alpha);
      fog.density += (preset.fogDensity - fog.density) * alpha;
      if (scene.background instanceof Color) {
        scene.background.copy(fog.color);
      }
    }
    if (hemiRef.current) {
      settled =
        hemiRef.current.color.equals(targetColors.hemiSky) &&
        hemiRef.current.groundColor.equals(targetColors.hemiGround) &&
        hemiRef.current.intensity === preset.hemiIntensity &&
        settled;
      hemiRef.current.color.lerp(targetColors.hemiSky, alpha);
      hemiRef.current.groundColor.lerp(targetColors.hemiGround, alpha);
      hemiRef.current.intensity += (preset.hemiIntensity - hemiRef.current.intensity) * alpha;
    }
    if (keyRef.current) {
      settled =
        keyRef.current.color.equals(targetColors.key) && keyRef.current.intensity === preset.keyIntensity && settled;
      keyRef.current.color.lerp(targetColors.key, alpha);
      keyRef.current.intensity += (preset.keyIntensity - keyRef.current.intensity) * alpha;
    }
    if (rimRef.current) {
      settled =
        rimRef.current.color.equals(targetColors.rim) && rimRef.current.intensity === preset.rimIntensity && settled;
      rimRef.current.color.lerp(targetColors.rim, alpha);
      rimRef.current.intensity += (preset.rimIntensity - rimRef.current.intensity) * alpha;
    }
    if (treeLightRef.current) {
      settled = treeLightRef.current.intensity === preset.treeLightIntensity && settled;
      treeLightRef.current.intensity += (preset.treeLightIntensity - treeLightRef.current.intensity) * alpha;
    }
    if (treeGlowRef.current) {
      const targetGlow = timeOfDay === "night" ? 2.1 : 1.35;
      settled = Math.abs(treeGlowRef.current.intensity - targetGlow) < 0.005 && settled;
      treeGlowRef.current.intensity += (targetGlow - treeGlowRef.current.intensity) * alpha;
    }
    if (usagiLightRef.current) {
      usagiLightRef.current.intensity += (preset.usagiFillIntensity - usagiLightRef.current.intensity) * alpha;
      settled = usagiLightRef.current.intensity === preset.usagiFillIntensity && settled;
    }
    if (grassMatRef.current) {
      settled = grassMatRef.current.color.equals(targetColors.grassTint) && settled;
      grassMatRef.current.color.lerp(targetColors.grassTint, alpha);
    }
    // 이번 프레임 보간 뒤에도 직전 값과 완전히 같아졌다면(= float 정밀도상 목표에 도달) 다음 프레임부터 쉰다.
    if (settled) settledFor.current = timeOfDay;
  });

  const initial = GACHA_COLORS[timeOfDay];
  const [tx, ty, tz] = GACHA_LAYOUT.tree;
  const [ux, uy, uz] = GACHA_LAYOUT.usagi;

  return (
    <>
      <color attach="background" args={[initial.fog]} />
      <fogExp2 attach="fog" args={[initial.fog, initial.fogDensity]} />
      <hemisphereLight ref={hemiRef} args={[initial.hemiSky, initial.hemiGround, initial.hemiIntensity]} />

      {/* 은은한 달빛(또는 황혼 키라이트) */}
      <directionalLight
        ref={keyRef}
        position={[3.8, 7.6, 5.4]}
        color={initial.keyColor}
        intensity={initial.keyIntensity}
        castShadow
        shadow-mapSize={[SHADOW_MAP_SIZE, SHADOW_MAP_SIZE]}
        shadow-camera-left={-6.5}
        shadow-camera-right={6.5}
        shadow-camera-top={6.5}
        shadow-camera-bottom={-6.5}
        shadow-camera-near={1}
        shadow-camera-far={24}
        shadow-bias={-0.0005}
        shadow-normalBias={0.04}
      />
      <directionalLight ref={rimRef} position={[-5.4, 4.0, -4.0]} color={initial.rimColor} intensity={initial.rimIntensity} />

      {/* 벚꽃 크리스마스 트리 따뜻한 꿀금빛 로컬 조명 (머신까지 닿지 않도록 반경 제한) */}
      <pointLight
        ref={treeLightRef}
        position={[tx, ty + 3.42, tz + 0.25]}
        color="#ffd494"
        intensity={initial.treeLightIntensity}
        distance={3.1}
        decay={2}
      />
      {/* 트리 하단·중단에서 근처 우사기 얼굴 높이로만 번지는 따뜻한 전구빛 (머신과 비간섭) */}
      <pointLight
        ref={treeGlowRef}
        position={[tx + 0.1, ty + 1.35, tz + 0.4]}
        color="#ffcf88"
        intensity={1.35}
        distance={2.6}
        decay={1.8}
      />

      {/* 우사기 얼굴과 몸체만 부드럽게 살려 주는 근거리 필라이트 (트리·머신에 번지지 않게 좁은 반경) */}
      <pointLight
        ref={usagiLightRef}
        position={[ux + 0.15, uy + 1.35, uz + 1.45]}
        color="#ffe6c8"
        intensity={initial.usagiFillIntensity}
        distance={2.1}
        decay={2}
      />

      {/* 이음새 없이 밤안개로 굽이쳐 사라지는 텍스처 잔디 언덕 */}
      <mesh geometry={meadowGeo} receiveShadow>
        <meshStandardMaterial
          ref={grassMatRef}
          color={initial.grassTint}
          map={grassTextures.colorMap}
          bumpMap={grassTextures.bumpMap}
          bumpScale={0.085}
          roughnessMap={grassTextures.roughnessMap}
          roughness={0.95}
          metalness={0.02}
        />
      </mesh>
      <GrassField />
    </>
  );
}

function DecorativeGifts() {
  return (
    <group>
      {DECOR_GIFTS.map((gift, index) => {
        const y = getGroundHeight(gift.x, gift.z) + gift.size[1] / 2;
        return (
          <group key={index} position={[gift.x, y, gift.z]} rotation-y={gift.rot}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={gift.size} />
              <meshStandardMaterial color={gift.color} roughness={0.58} />
            </mesh>
            <mesh>
              <boxGeometry args={[gift.size[0] + 0.02, gift.size[1] + 0.01, 0.055]} />
              <meshStandardMaterial color={gift.ribbon} metalness={0.35} roughness={0.38} />
            </mesh>
            <mesh>
              <boxGeometry args={[0.055, gift.size[1] + 0.01, gift.size[2] + 0.02]} />
              <meshStandardMaterial color={gift.ribbon} metalness={0.35} roughness={0.38} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

const FOLLOW_TARGET_HEIGHT = GACHA_FOLLOW_TARGET_HEIGHT;
/** 가로(XZ) 추적 속도. 클수록 우사기에 빨리 붙는다. */
const FOLLOW_RATE_XZ = 6.5;
/** 세로(Y) 추적 속도. 언덕·들어올림에 카메라가 천천히 반응하도록 낮게 둔다. */
const FOLLOW_RATE_Y = 2.2;
/** 이보다 작은 세로 차이는 따라가지 않아 미세한 흔들림을 막는다 (m). */
const FOLLOW_Y_DEAD_ZONE = 0.015;

const INTRO_PULLBACK_SECONDS = 2.2;
const CRANK_ZOOM_IN_SECONDS = 0.78;
const CRANK_PAW_HIDE_SECONDS = 0.18;
const CRANK_ZOOM_OUT_SECONDS = 0.68;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function GachaControls() {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const phase = useGachaStore((state) => state.phase);
  const introDone = useGachaStore((state) => state.introDone);
  const setCrankZoomReady = useGachaStore((state) => state.setCrankZoomReady);
  const finishCrankZoomOut = useGachaStore((state) => state.finishCrankZoomOut);
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const viewSize = useThree((state) => state.size);

  // 타겟을 우사기 몸통(0.65)에 정확히 고정한 채, 프러스텀을 위로 시프트해 우사기가 화면 아래쪽에 자리 잡게 한다.
  // 다이얼 클로즈업(CRANKING) 중에는 오프셋을 해제해 손잡이가 화면 중앙에 오도록 맞춘다.
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const w = Math.max(1, viewSize.width);
    const h = Math.max(1, viewSize.height);
    if (phase === "CRANKING") {
      camera.clearViewOffset();
    } else {
      camera.setViewOffset(w, h, 0, -Math.round(h * 0.15), w, h);
    }
    camera.updateProjectionMatrix();
    return () => {
      camera.clearViewOffset();
      camera.updateProjectionMatrix();
    };
  }, [camera, phase, viewSize.width, viewSize.height]);

  // 처음 진입 시 위로 팬(pan)된 구도로 시작해 최대 거리(maxDistance)까지 부드럽게 뒤로 빠지는 오프닝 연출
  const introCam = useRef({
    active: true,
    warmupFrames: 2,
    t: 0,
    startPosition: new Vector3(...GACHA_CAMERA.position),
    startTarget: new Vector3(...GACHA_CAMERA.target),
    endTarget: new Vector3(...GACHA_CAMERA.target),
    endPosition: new Vector3(...GACHA_CAMERA.target).add(
      new Vector3(...GACHA_CAMERA.position)
        .sub(new Vector3(...GACHA_CAMERA.target))
        .normalize()
        .multiplyScalar(GACHA_CAMERA.maxDistance),
    ),
  });

  // 메인 우사기를 부드럽게 추적할 때 쓰는 재사용 벡터(매 프레임 할당 없음)
  const followCam = useRef({
    desiredTarget: new Vector3(...GACHA_CAMERA.target),
    delta: new Vector3(),
    /** 카메라가 따라가고 있는 기준 높이(우사기 발밑 지형 높이를 천천히 추적). */
    followY: GACHA_CAMERA.target[1],
    initialized: true,
  });

  // CRANKING 진입 시 사용자의 현재 구도를 저장해 두고, 끝나면 그 구도로 되돌린다.
  const crankCam = useRef({
    active: false,
    returning: false,
    returnDelay: 0,
    t: 0,
    savedPosition: new Vector3(),
    savedTarget: new Vector3(),
    fromPosition: new Vector3(),
    fromTarget: new Vector3(),
    dialPosition: new Vector3(),
    closePosition: new Vector3(),
    frontOffset: new Vector3(),
    sideOffset: new Vector3(),
  });

  useEffect(() => {
    if (player.position.lengthSq() === 0) {
      player.position.set(...GACHA_LAYOUT.usagi);
    }
    const controls = controlsRef.current;
    usagiGrabState.controls = controls;
    camera.position.set(...GACHA_CAMERA.position);
    if (controls) {
      controls.target.set(...GACHA_CAMERA.target);
      controls.enabled = false;
      controls.update();
    } else {
      camera.lookAt(...GACHA_CAMERA.target);
    }
    const cancelIntro = () => {
      if (!introCam.current.active) return;
      introCam.current.active = false;
      const ctrl = controlsRef.current;
      if (ctrl) {
        ctrl.enabled = true;
        ctrl.update();
        followCam.current.initialized = true;
        followCam.current.followY = ctrl.target.y;
      }
    };
    const dom = gl.domElement;
    // capture 단계에서 먼저 intro를 종료해 OrbitControls의 첫 pointerdown이 현재 카메라 상태 그대로 시작되게 한다.
    dom.addEventListener("pointerdown", cancelIntro, { passive: true, capture: true });
    dom.addEventListener("wheel", cancelIntro, { passive: true, capture: true });
    return () => {
      usagiGrabState.controls = null;
      dom.removeEventListener("pointerdown", cancelIntro, { capture: true });
      dom.removeEventListener("wheel", cancelIntro, { capture: true });
    };
  }, [gl, camera]);

  // 우사기를 누르거나 잡고 있는 동안, 그리고 다이얼 클로즈업(CRANKING)·복귀 중에는 카메라 회전을 잠근다.
  useFrame((_, rawDelta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const dt = Math.min(rawDelta, MAX_FRAME_SECONDS);
    const intro = introCam.current;
    const cam = crankCam.current;
    const cranking = phase === "CRANKING";

    if (intro.active) {
      if (cranking || phase === "OPENING" || usagiGrabState.orbitLocked || player.moving) {
        intro.active = false;
        controls.enabled = phase !== "OPENING" && !usagiGrabState.orbitLocked;
        controls.update();
        followCam.current.initialized = true;
        followCam.current.followY = controls.target.y;
      } else if (!introDone) {
        controls.enabled = false;
        camera.position.copy(intro.startPosition);
        controls.target.copy(intro.startTarget);
        camera.lookAt(controls.target);
        return;
      } else {
        controls.enabled = false;
        if (intro.warmupFrames > 0) {
          intro.warmupFrames -= 1;
          camera.position.copy(intro.startPosition);
          controls.target.copy(intro.startTarget);
          camera.lookAt(controls.target);
          return;
        }
        intro.t = Math.min(1, intro.t + dt / INTRO_PULLBACK_SECONDS);
        const e = easeOutCubic(intro.t);
        camera.position.lerpVectors(intro.startPosition, intro.endPosition, e);
        controls.target.lerpVectors(intro.startTarget, intro.endTarget, e);
        camera.lookAt(controls.target);
        if (intro.t >= 1) {
          intro.active = false;
          controls.enabled = true;
          controls.update();
          followCam.current.initialized = true;
          followCam.current.followY = controls.target.y;
        }
        return;
      }
    }

    if (cranking && !cam.active) {
      cam.active = true;
      cam.returning = false;
      cam.returnDelay = 0;
      cam.t = 0;
      cam.savedPosition.copy(camera.position);
      cam.savedTarget.copy(controls.target);
      cam.fromPosition.copy(camera.position);
      cam.fromTarget.copy(controls.target);
      setCrankZoomReady(false);
    } else if (!cranking && cam.active && !cam.returning) {
      cam.returning = true;
      cam.returnDelay = CRANK_PAW_HIDE_SECONDS;
      cam.t = 0;
      cam.fromPosition.copy(camera.position);
      cam.fromTarget.copy(controls.target);
      setCrankZoomReady(false);
    }

    if (cam.active) {
      controls.enabled = false;

      if (!cam.returning) {
        // 다이얼 바로 앞, 머신 정면 방향에서 살짝 오른쪽·위로 비스듬히 잡아 우사기 손이 들어오는 오른쪽 아래까지 보이게 한다.
        cam.dialPosition.set(...getGachaDialWorldPosition());
        const [nx, , nz] = getGachaMachineFrontNormal();
        const aspect = viewSize.width / Math.max(1, viewSize.height);
        const distance = aspect < 0.8 ? 1.62 : aspect < 1.2 ? 1.42 : 1.26;
        cam.closePosition
          .copy(cam.dialPosition)
          .add(cam.frontOffset.set(nx, 0, nz).multiplyScalar(distance))
          .add(cam.sideOffset.set(nz, 0, -nx).multiplyScalar(0.1));
        cam.closePosition.y += 0.07;

        cam.t = Math.min(1, cam.t + dt / CRANK_ZOOM_IN_SECONDS);
        const e = easeInOutCubic(cam.t);
        camera.position.lerpVectors(cam.fromPosition, cam.closePosition, e);
        controls.target.lerpVectors(cam.fromTarget, cam.dialPosition, e);
        if (cam.t >= 1) setCrankZoomReady(true);
      } else {
        if (cam.returnDelay > 0) {
          // 우사기 손이 완전히 빠진 뒤 카메라 줌아웃을 시작한다.
          cam.returnDelay = Math.max(0, cam.returnDelay - dt);
        } else {
          cam.t = Math.min(1, cam.t + dt / CRANK_ZOOM_OUT_SECONDS);
          const e = easeInOutCubic(cam.t);
          camera.position.lerpVectors(cam.fromPosition, cam.savedPosition, e);
          controls.target.lerpVectors(cam.fromTarget, cam.savedTarget, e);
          if (cam.t >= 1) {
            camera.position.copy(cam.savedPosition);
            controls.target.copy(cam.savedTarget);
            cam.active = false;
            cam.returning = false;
            finishCrankZoomOut();
          }
        }
      }
      camera.lookAt(controls.target);
      if (cam.active) return;
    }

    const enabled = phase !== "OPENING" && !usagiGrabState.orbitLocked;
    if (controls.enabled !== enabled) controls.enabled = enabled;

    // 일반 탐색 상태에서는 사용자의 회전·줌 구도를 유지한 채 카메라와 타깃을 함께 이동시켜 메인 우사기를 부드럽게 따라간다.
    const follow = followCam.current;
    if (!follow.initialized) {
      follow.initialized = true;
      follow.followY = controls.target.y;
    }

    if (enabled) {
      follow.desiredTarget.set(player.position.x, player.position.y + FOLLOW_TARGET_HEIGHT, player.position.z);
      const alphaXZ = 1 - Math.exp(-FOLLOW_RATE_XZ * dt);

      // 세로는 기준 높이(followY)만 천천히 옮기고, 그만큼 타깃과 카메라를 함께 이동시킨다.
      // 사용자가 회전으로 바꾼 상하 구도는 그대로 유지되고, 언덕을 오르내릴 때 덜컹이지 않는다.
      let dy = 0;
      const yDiff = follow.desiredTarget.y - follow.followY;
      if (Math.abs(yDiff) > FOLLOW_Y_DEAD_ZONE) {
        const alphaY = 1 - Math.exp(-FOLLOW_RATE_Y * dt);
        dy = yDiff * alphaY;
        follow.followY += dy;
      }

      follow.delta.set(
        (follow.desiredTarget.x - controls.target.x) * alphaXZ,
        dy,
        (follow.desiredTarget.z - controls.target.z) * alphaXZ,
      );
      controls.target.add(follow.delta);
      camera.position.add(follow.delta);
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={IS_TOUCH_DEVICE ? 0.11 : 0.08}
      rotateSpeed={IS_TOUCH_DEVICE ? 0.7 : 1}
      zoomSpeed={IS_TOUCH_DEVICE ? 0.85 : 1}
      minDistance={GACHA_CAMERA.minDistance}
      maxDistance={GACHA_CAMERA.maxDistance}
      maxPolarAngle={GACHA_CAMERA.maxPolarAngle}
      minPolarAngle={0.3}
      enableZoom={phase !== "OPENING" && phase !== "CRANKING"}
      enableRotate={phase !== "OPENING" && phase !== "CRANKING"}
      enabled={phase !== "OPENING" && phase !== "CRANKING"}
    />
  );
}

export default function GachaScene() {
  return (
    <Canvas
      shadows="percentage"
      dpr={[MIN_DPR, MAX_DPR]}
      camera={{
        fov: GACHA_CAMERA.fov,
        position: [...GACHA_CAMERA.position],
        near: 0.1,
        far: 120,
      }}
      gl={{
        powerPreference: "high-performance",
        toneMapping: ACESFilmicToneMapping,
        toneMappingExposure: GACHA_EXPOSURE,
      }}
    >
      <AdaptiveResolution />
      <GachaSky />
      <DayNightLighting />
      <Environment resolution={ENVIRONMENT_RESOLUTION} frames={1}>
        <Lightformer form="ring" intensity={0.48} position={[0, 7, 2]} rotation={[Math.PI / 2, 0, 0]} scale={14} color="#c8c4e8" />
        <Lightformer form="circle" intensity={0.38} position={[-6, 4, 4]} scale={6} color="#d9a4bc" />
        <Lightformer form="circle" intensity={0.46} position={[6, 3, -2]} scale={6} color="#ffd69c" />
      </Environment>

      <SakuraChristmasTree />
      <DecorativeGifts />
      <GachaMachine />
      <GachaCapsule />
      <ModelErrorBoundary>
        <Suspense fallback={null}>
          <GachaUsagi />
          <MiniTreeUsagis />
        </Suspense>
      </ModelErrorBoundary>
      <SakuraPetals />
      {/* 카메라 추적은 우사기 이동 뒤에 오도록 씬 오브젝트들 다음에 둔다. */}
      <GachaControls />
      {BLOOM_ENABLED && <GachaBloom />}
    </Canvas>
  );
}
