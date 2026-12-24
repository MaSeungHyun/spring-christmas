import { useEffect, useMemo, useRef, useState } from "react";
import { useCursor } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { Color, Matrix4, Quaternion, Vector3 } from "three";
import type { Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, PointLight } from "three";
import { placeBulbInstances, useBulbInstances } from "@/grok/scene/gachaBulbInstances";
import { MAX_FRAME_SECONDS } from "@/constants/scene";
import {
  DOME_CAPSULE_RADIUS,
  DOME_CAPSULE_SEEDS,
  DOME_CENTER_Y,
  DOME_RADIUS,
  GACHA_COLORS,
  GACHA_LAYOUT,
} from "@/grok/constants/gachaScene";
import { createMachineTextures } from "@/grok/scene/gachaTextures";
import { createSakuraBlossomGeometry } from "@/grok/scene/sakuraGeometry";
import { useGachaStore } from "@/grok/stores/useGachaStore";
import { playDialTickSound } from "@/grok/utils/gachaAudio";
import { player } from "@/lib/player";

const CLICK_TOLERANCE = 5;
const FAIRY_LIGHT_COUNT = 12;
const PROX_FAR = 2.65;
const PROX_NEAR = 1.15;
const CRANK_FULL_TURN = Math.PI * 2 * 3;
const CRANK_TICK_STEP = Math.PI / 4;
/** 다이얼 중심에서 이보다 가까운 포인터는 각도 계산이 튀므로 무시한다(px). */
const CRANK_MIN_RADIUS_PX = 14;

const BULB_MATERIAL = {
  color: "#fff1cc",
  emissive: "#ffcf78",
  emissiveIntensity: 1,
  toneMapped: false,
} as const;

const SIDE_BULB_POSITIONS: ReadonlyArray<readonly [number, number, number]> = [
  [-0.64, 1.24, 0.59],
  [-0.66, 0.96, 0.59],
  [-0.66, 0.68, 0.59],
  [-0.64, 0.4, 0.59],
  [-0.56, 0.24, 0.61],
  [0.64, 1.24, 0.59],
  [0.66, 0.96, 0.59],
  [0.66, 0.68, 0.59],
  [0.64, 0.4, 0.59],
  [0.56, 0.24, 0.61],
  [-0.36, 1.28, 0.62],
  [0.36, 1.28, 0.62],
];

/** 컨셉 영상의 파스텔 로즈-핑크 새틴 & 브러시드 골드 3D 벚꽃 가챠 머신 (근접 시 은은한 로컬 조명 반응). */
export default function GachaMachine() {
  const phase = useGachaStore((state) => state.phase);
  const timeOfDay = useGachaStore((state) => state.timeOfDay);
  const lastInsertAt = useGachaStore((state) => state.lastInsertAt);
  const crankZoomReady = useGachaStore((state) => state.crankZoomReady);
  const crankZoomingOut = useGachaStore((state) => state.crankZoomingOut);
  const startTurn = useGachaStore((state) => state.startTurn);
  const hasChances = useGachaStore((state) => state.remainingChances > 0);
  const setNearMachine = useGachaStore((state) => state.setNearMachine);
  const [dialHovered, setDialHovered] = useState(false);
  const cranking = phase === "CRANKING";
  useCursor(dialHovered && (phase === "IDLE" || cranking), cranking ? "grab" : "pointer");
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);

  const machineRef = useRef<Group>(null);
  const dialGroupRef = useRef<Group>(null);
  const pawRef = useRef<Group>(null);
  const pawArmRef = useRef<Mesh>(null);
  const dialRef = useRef<Group>(null);
  const flapRef = useRef<Mesh>(null);
  const topCapsulesRef = useRef<InstancedMesh>(null);
  const bottomCapsulesRef = useRef<InstancedMesh>(null);
  const wreathRef = useRef<InstancedMesh>(null);
  const ringGlowRef = useRef<MeshStandardMaterial>(null);
  const idleRingRef = useRef<Mesh>(null);
  const idleRingMatRef = useRef<MeshBasicMaterial>(null);
  const fairyBulbsRef = useRef<InstancedMesh>(null);
  const sideBulbsRef = useRef<InstancedMesh>(null);
  const frontLightRef = useRef<PointLight>(null);
  const domeLightRef = useRef<PointLight>(null);
  const dialAngleRef = useRef(0);
  const swirlRef = useRef(0);
  const timeRef = useRef(0);
  const proximityRef = useRef(0);
  const nearFlagRef = useRef(false);

  // 사용자가 직접 돌리는 다이얼(CRANKING) 상태
  const crankRef = useRef({
    hover: false,
    dragging: false,
    pointerId: -1,
    lastPointerAngle: 0,
    progress: 0,
    visual: 0,
    tickIndex: 0,
    start: 0,
    done: false,
    paw: 0,
    grip: 0,
    centerX: 0,
    centerY: 0,
  });
  const crankProjectVec = useMemo(() => new Vector3(), []);

  // CRANKING에 들어갈 때 진행도 초기화
  useEffect(() => {
    const c = crankRef.current;
    if (phase === "CRANKING") {
      // 이전 뽑기에서 돌아간 손잡이 각도를 그대로 이어받아 튀지 않게 한다.
      const current = -dialAngleRef.current;
      c.start = current;
      c.progress = current;
      c.visual = current;
      c.tickIndex = 0;
      c.done = false;
      c.dragging = false;
    } else {
      c.dragging = false;
      c.hover = false;
    }
  }, [phase]);

  /** 다이얼 중심을 화면 픽셀 좌표로 투영한다. */
  const updateDialScreenCenter = () => {
    const group = dialGroupRef.current;
    if (!group) return;
    group.getWorldPosition(crankProjectVec).project(camera);
    const rect = gl.domElement.getBoundingClientRect();
    const c = crankRef.current;
    c.centerX = rect.left + ((crankProjectVec.x + 1) / 2) * rect.width;
    c.centerY = rect.top + ((1 - crankProjectVec.y) / 2) * rect.height;
  };

  const handleCrankPointerDown = (event: ThreeEvent<PointerEvent>) => {
    if (useGachaStore.getState().phase !== "CRANKING") return;
    event.stopPropagation();
    const c = crankRef.current;
    if (c.done || c.dragging) return;
    updateDialScreenCenter();
    const dx = event.clientX - c.centerX;
    const dy = event.clientY - c.centerY;
    c.dragging = true;
    c.hover = true;
    c.pointerId = event.pointerId;
    // 화면 y는 아래가 + 이므로, 다이얼 rotation.z와 같은 방향(반시계 +)이 되도록 -dy를 쓴다.
    c.lastPointerAngle = Math.atan2(-dy, dx);
    c.visual = c.progress;
  };

  // 드래그 중에는 window에서 이동·해제를 추적해 다이얼 밖으로 나가도 계속 돌릴 수 있게 한다.
  useEffect(() => {
    const handleMove = (event: PointerEvent) => {
      const c = crankRef.current;
      if (!c.dragging || event.pointerId !== c.pointerId || c.done) return;
      if (useGachaStore.getState().phase !== "CRANKING") {
        c.dragging = false;
        return;
      }
      updateDialScreenCenter();
      const dx = event.clientX - c.centerX;
      const dy = event.clientY - c.centerY;
      if (Math.hypot(dx, dy) < CRANK_MIN_RADIUS_PX) return;
      const angle = Math.atan2(-dy, dx);
      let delta = angle - c.lastPointerAngle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      c.lastPointerAngle = angle;

      // 양방향 모두 허용: 손가락이 돈 방향 그대로 손잡이가 따라 돌고, 순 회전량이 한 바퀴면 완료된다.
      c.progress += delta;
      if (delta === 0) return;

      // 캡슐은 돌린 만큼 돔 안에서 소용돌이친다.
      swirlRef.current += Math.abs(delta) * 0.9;

      const tickIndex = Math.trunc((c.progress - c.start) / CRANK_TICK_STEP);
      if (tickIndex !== c.tickIndex) {
        c.tickIndex = tickIndex;
        playDialTickSound(useGachaStore.getState().sfxOn, tickIndex);
      }

      if (Math.abs(c.progress - c.start) >= CRANK_FULL_TURN - 1e-4) {
        c.done = true;
        c.dragging = false;
        useGachaStore.getState().completeCrank();
      }
    };
    const handleUp = (event: PointerEvent) => {
      const c = crankRef.current;
      if (event.pointerId !== c.pointerId) return;
      c.dragging = false;
      if (event.pointerType !== "mouse") c.hover = false;
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, gl, crankProjectVec]);

  const fairyBulbs = useBulbInstances(0.036, 10, 8, BULB_MATERIAL, FAIRY_LIGHT_COUNT);
  const sideBulbs = useBulbInstances(0.028, 8, 8, BULB_MATERIAL, SIDE_BULB_POSITIONS.length);
  const fairyBulbPositions = useMemo(
    () =>
      Array.from({ length: FAIRY_LIGHT_COUNT }, (_, index) => {
        const angle = (index / FAIRY_LIGHT_COUNT) * Math.PI * 2;
        return { x: Math.cos(angle) * 0.81, y: 1.39, z: Math.sin(angle) * 0.81 };
      }),
    [],
  );
  const sideBulbPositions = useMemo(
    () => SIDE_BULB_POSITIONS.map(([x, y, z]) => ({ x, y, z })),
    [],
  );
  useEffect(() => {
    placeBulbInstances(fairyBulbsRef.current, fairyBulbPositions);
    placeBulbInstances(sideBulbsRef.current, sideBulbPositions);
  }, [fairyBulbs, sideBulbs, fairyBulbPositions, sideBulbPositions]);

  const wreathBlossomGeo = useMemo(() => createSakuraBlossomGeometry(0.068), []);
  const machineTextures = useMemo(() => createMachineTextures(), []);
  useEffect(
    () => () => {
      wreathBlossomGeo.dispose();
      machineTextures.dispose();
    },
    [wreathBlossomGeo, machineTextures],
  );

  const scratch = useMemo(
    () => ({
      matrix: new Matrix4(),
      pos: new Vector3(),
      quat: new Quaternion(),
      scale: new Vector3(1, 1, 1),
      spinQuat: new Quaternion(),
      axisY: new Vector3(0, 1, 0),
      axisX: new Vector3(1, 0, 0),
      xQuat: new Quaternion(),
      color: new Color(),
      pawHand: new Vector3(),
      pawRest: new Vector3(0.55, -0.62, 0.36),
      pawShoulder: new Vector3(0.74, -0.82, 0.24),
      pawDir: new Vector3(),
      pawQuat: new Quaternion(),
    }),
    [],
  );

  // 돔 안 28개 캡슐 색상 설정
  useEffect(() => {
    const topMesh = topCapsulesRef.current;
    const bottomMesh = bottomCapsulesRef.current;
    if (!topMesh || !bottomMesh) return;
    DOME_CAPSULE_SEEDS.forEach((seed, index) => {
      topMesh.setColorAt(index, scratch.color.set(seed.shellHex));
      bottomMesh.setColorAt(index, scratch.color.set(seed.accentHex));
    });
    if (topMesh.instanceColor) topMesh.instanceColor.needsUpdate = true;
    if (bottomMesh.instanceColor) bottomMesh.instanceColor.needsUpdate = true;
  }, [scratch]);

  // 미니 벚꽃 리스(10송이) 배치
  useEffect(() => {
    const wreath = wreathRef.current;
    if (!wreath) return;
    const count = 10;
    const mat = new Matrix4();
    const pos = new Vector3();
    const quat = new Quaternion();
    const scl = new Vector3(1, 1, 1);
    const col = new Color();
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2;
      pos.set(Math.cos(a) * 0.145, Math.sin(a) * 0.145, 0.015);
      quat.setFromAxisAngle(scratch.axisY, 0.18 * Math.sin(a));
      scl.setScalar(0.9 + (i % 2) * 0.2);
      mat.compose(pos, quat, scl);
      wreath.setMatrixAt(i, mat);
      wreath.setColorAt(i, col.set(GACHA_COLORS.sakuraBlossoms[i % GACHA_COLORS.sakuraBlossoms.length]));
    }
    wreath.instanceMatrix.needsUpdate = true;
    if (wreath.instanceColor) wreath.instanceColor.needsUpdate = true;
  }, [scratch]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, MAX_FRAME_SECONDS);
    timeRef.current += dt;
    const t = timeRef.current;

    // 우사기와 가챠 머신 사이의 실시간 거리 → 0..1 부드러운 근접 광도 (트리에 절대 닿지 않도록 엄격히 제한)
    const dist = Math.hypot(
      player.position.x - GACHA_LAYOUT.machine[0],
      player.position.z - GACHA_LAYOUT.machine[2],
    );
    const linearProx = Math.min(1, Math.max(0, (PROX_FAR - dist) / (PROX_FAR - PROX_NEAR)));
    const targetProx = linearProx * linearProx * (3 - 2 * linearProx);
    proximityRef.current += (targetProx - proximityRef.current) * (1 - Math.exp(-3.8 * dt));
    const prox = proximityRef.current;

    // 히스테리시스를 두어 모바일 '상호작용' 버튼 하이라이트가 경계에서 깜빡이지 않게 한다.
    if (!nearFlagRef.current && prox > 0.35) {
      nearFlagRef.current = true;
      setNearMachine(true);
    } else if (nearFlagRef.current && prox < 0.25) {
      nearFlagRef.current = false;
      setNearMachine(false);
    }

    const isNight = timeOfDay === "night";
    const isTurning = phase === "TURNING" && !crankZoomingOut;
    const isDropping = phase === "DROPPING";
    const isCranking = phase === "CRANKING";
    const crank = crankRef.current;
    const insertAge = lastInsertAt > 0 ? (performance.now() - lastInsertAt) / 1000 : 99;
    const insertPulse = insertAge < 0.7 ? Math.sin((insertAge / 0.7) * Math.PI) : 0;

    if (machineRef.current) {
      const targetScaleY = 1 + insertPulse * 0.06 + (isTurning ? Math.sin(t * 28) * 0.012 : 0);
      const xz = 1 / Math.sqrt(targetScaleY);
      machineRef.current.scale.set(xz, targetScaleY, xz);
    }

    if (isTurning) {
      dialAngleRef.current += dt * (Math.PI * 2) * 0.78;
      swirlRef.current += dt * 4.8;
    } else if (isCranking) {
      swirlRef.current *= Math.exp(-1.6 * dt);
    } else if (insertPulse > 0) {
      swirlRef.current += dt * 3.2;
    } else {
      swirlRef.current *= 0.9999;
    }
    if (isCranking) {
      // 손으로 돌린 각도를 살짝 부드럽게 따라가고, 그동안 자동 회전 누적값도 맞춰 둔다.
      crank.visual += (crank.progress - crank.visual) * (1 - Math.exp(-22 * dt));
      dialAngleRef.current = -crank.visual;
    } else if (phase === "IDLE" && Math.abs(crank.visual - crank.start) > 0.0005) {
      // 취소 시 손잡이를 원래 각도로 부드럽게 되돌린다.
      crank.visual += (crank.start - crank.visual) * (1 - Math.exp(-7 * dt));
      crank.progress = crank.visual;
      dialAngleRef.current = -crank.visual;
    } else if (!isCranking) {
      crank.visual = -dialAngleRef.current;
    }
    // IDLE 상태에서 4.2초마다 손잡이가 살짝(±8°) 까딱여 상호작용 가능함을 자연스럽게 암시
    let idleNudge = 0;
    if (phase === "IDLE") {
      const nudgeCycle = t % 4.2;
      if (nudgeCycle < 0.68) {
        const u = nudgeCycle / 0.68;
        idleNudge = Math.sin(u * Math.PI * 2) * Math.sin(u * Math.PI) * 0.14;
      }
    }
    if (dialRef.current) {
      dialRef.current.rotation.z = -dialAngleRef.current + idleNudge;
    }

    // IDLE 상태에서 다이얼 테두리에서 은은한 금빛 파동 링이 천천히 퍼진다.
    if (idleRingRef.current && idleRingMatRef.current) {
      const showIdleHint = phase === "IDLE";
      idleRingRef.current.visible = showIdleHint;
      if (showIdleHint) {
        const p = (t % 2.6) / 2.6;
        const easeOut = 1 - (1 - p) * (1 - p);
        const scale = 1 + easeOut * 0.52;
        idleRingRef.current.scale.setScalar(scale);
        // 남은 기회가 없으면 파동을 은은하게 낮춘다(다이얼을 누르면 코드 입력 창이 열린다).
        idleRingMatRef.current.opacity = Math.sin(p * Math.PI) * (1 - p * 0.55) * (hasChances ? 0.52 : 0.22);
      }
    }

    // 우사기 원통형 손: 줌인이 완료된 뒤 다이얼에 마우스를 올리거나 누르면 등장하며, 어깨는 오른쪽 아래에 고정되고 손끝만 손잡이를 따라 회전한다.
    const pawTarget = isCranking && crankZoomReady ? (crank.dragging || crank.hover ? 1 : 0) : 0;
    const pawRate = !isCranking ? 30 : pawTarget > crank.paw ? 11 : 10;
    crank.paw += (pawTarget - crank.paw) * (1 - Math.exp(-pawRate * dt));
    if (!isCranking && crank.paw < 0.03) crank.paw = 0;
    const gripTarget = isCranking && crankZoomReady && crank.dragging ? 1 : 0;
    crank.grip += (gripTarget - crank.grip) * (1 - Math.exp(-14 * dt));
    if (pawRef.current && pawArmRef.current) {
      const paw = crank.paw;
      const eased = paw * paw * (3 - 2 * paw);
      pawRef.current.visible = paw > 0.01;
      if (paw > 0.01) {
        const theta = dialRef.current ? dialRef.current.rotation.z : 0;
        const gripRadius = 0.125;
        const targetX = Math.cos(theta) * gripRadius;
        const targetY = Math.sin(theta) * gripRadius;
        const targetZ = 0.135 - 0.025 * crank.grip;
        // 대기 위치(화면 오른쪽 아래 밖)에서 손잡이 끝으로 미끄러져 들어온다.
        scratch.pawHand.set(targetX, targetY, targetZ).lerp(scratch.pawRest, 1 - eased);
        // 어깨(pawShoulder)는 고정, 손끝(pawHand)에서 어깨 방향으로 캡슐을 정렬한다.
        scratch.pawDir.subVectors(scratch.pawShoulder, scratch.pawHand).normalize();
        const capsuleLength = 1.15;
        pawArmRef.current.position
          .copy(scratch.pawHand)
          .addScaledVector(scratch.pawDir, capsuleLength * 0.5);
        scratch.pawQuat.setFromUnitVectors(scratch.axisY, scratch.pawDir);
        pawArmRef.current.quaternion.copy(scratch.pawQuat);
        const thickness = 1 + crank.grip * 0.04;
        pawArmRef.current.scale.set(thickness, 1, thickness);
      }
    }

    if (flapRef.current) {
      const targetRotX = isDropping ? -0.95 : -0.04;
      flapRef.current.rotation.x += (targetRotX - flapRef.current.rotation.x) * (1 - Math.exp(-10 * dt));
    }

    // 머신 주변 잔디·우사기만 은은하게 비추는 초근거리 포인트 라이트 (distance 2.3 이하로 트리 영향 ZERO)
    if (frontLightRef.current) {
      const base = isNight ? 0.56 : 0.24;
      const peak = isNight ? 1.48 : 0.68;
      const target = base + (peak - base) * prox + (isTurning ? 0.25 : 0);
      frontLightRef.current.intensity += (target - frontLightRef.current.intensity) * (1 - Math.exp(-6 * dt));
    }
    if (domeLightRef.current) {
      const base = isNight ? 0.36 : 0.14;
      const peak = isNight ? 1.02 : 0.42;
      const target = base + (peak - base) * prox + (isTurning ? 0.2 : 0);
      domeLightRef.current.intensity += (target - domeLightRef.current.intensity) * (1 - Math.exp(-6 * dt));
    }

    // 과한 블룸을 막으면서 근접 시 은은하게 깨어나는 다이얼 유도 링
    if (ringGlowRef.current) {
      const crankProgress = Math.min(1, Math.abs(crank.progress - crank.start) / CRANK_FULL_TURN);
      const baseEmissive = isCranking
        ? 0.55 + crankProgress * 1.9 + (crank.hover || crank.dragging ? 0.25 : Math.sin(t * 3.6) * 0.12)
        : phase === "IDLE"
          ? (dialHovered ? 1.1 : 0.34 + Math.sin(t * 3.2) * 0.14) + prox * 0.52
          : 0.12 + prox * 0.22;
      ringGlowRef.current.emissiveIntensity = baseEmissive;
    }

    const glowBase = GACHA_COLORS[timeOfDay].lampGlow * (1 + prox * 0.38);
    // 기존과 동일: emissiveIntensity = glowBase * wave. 기본 발광은 재질에, wave는 인스턴스 속성에 넣는다.
    const fairyBase = glowBase * (isTurning ? 1.2 : 1);
    if (fairyBulbs.material.emissiveIntensity !== fairyBase) fairyBulbs.material.emissiveIntensity = fairyBase;
    if (sideBulbs.material.emissiveIntensity !== glowBase) sideBulbs.material.emissiveIntensity = glowBase;
    const fairyPulse = fairyBulbs.pulse.array as Float32Array;
    for (let index = 0; index < FAIRY_LIGHT_COUNT; index += 1) {
      fairyPulse[index] = 0.76 + 0.24 * Math.sin(t * 3.1 + index * 0.85);
    }
    fairyBulbs.pulse.needsUpdate = true;
    const sidePulse = sideBulbs.pulse.array as Float32Array;
    for (let index = 0; index < SIDE_BULB_POSITIONS.length; index += 1) {
      sidePulse[index] = 0.76 + 0.24 * Math.sin(t * 2.8 + index * 1.1 + 0.5);
    }
    sideBulbs.pulse.needsUpdate = true;

    const topMesh = topCapsulesRef.current;
    const bottomMesh = bottomCapsulesRef.current;
    if (topMesh && bottomMesh) {
      DOME_CAPSULE_SEEDS.forEach((seed, index) => {
        const crankSwirl = isCranking ? Math.min(1, Math.abs(crank.progress - crank.start) / CRANK_FULL_TURN) : 0;
        const turnSpin = isTurning || isCranking ? swirlRef.current : 0;
        const bounce = isTurning
          ? Math.abs(Math.sin(t * 10 + seed.id * 1.3)) * 0.12
          : isCranking
            ? Math.abs(Math.sin(t * 9 + seed.id * 1.3)) * 0.1 * crankSwirl
          : insertPulse * Math.abs(Math.sin(t * 14 + seed.id)) * 0.14;
        const angle = seed.angle + turnSpin * (0.7 + (index % 3) * 0.22);
        const radialScale = isTurning || isCranking ? 1 - 0.08 * (isTurning ? 1 : crankSwirl) + Math.sin(t * 8 + seed.id) * 0.1 * (isTurning ? 1 : crankSwirl) : 1;
        scratch.pos.set(
          Math.cos(angle) * seed.radiusFromCenter * radialScale,
          DOME_CENTER_Y + seed.layerHeight + bounce,
          Math.sin(angle) * seed.radiusFromCenter * radialScale,
        );
        scratch.spinQuat.setFromAxisAngle(scratch.axisY, seed.rotY + turnSpin * 1.4);
        scratch.xQuat.setFromAxisAngle(scratch.axisX, seed.rotX + (isTurning ? t * 4.5 : isCranking ? swirlRef.current * 0.8 : 0));
        scratch.quat.multiplyQuaternions(scratch.spinQuat, scratch.xQuat);
        scratch.matrix.compose(scratch.pos, scratch.quat, scratch.scale);
        topMesh.setMatrixAt(index, scratch.matrix);
        bottomMesh.setMatrixAt(index, scratch.matrix);
      });
      topMesh.instanceMatrix.needsUpdate = true;
      bottomMesh.instanceMatrix.needsUpdate = true;
    }
  });

  const handleDialClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta <= CLICK_TOLERANCE && phase === "IDLE") {
      startTurn();
    }
  };

  const isNight = timeOfDay === "night";

  return (
    <group ref={machineRef} position={GACHA_LAYOUT.machine} rotation-y={GACHA_LAYOUT.machineRotationY}>
      {/* 머신 앞 잔디와 우사기만 부드럽게 비추는 로컬 포인트 라이트 (distance=2.3, 트리까지 닿지 않음) */}
      <pointLight
        ref={frontLightRef}
        position={[-0.28, 0.72, 0.92]}
        color="#ffd28e"
        intensity={isNight ? 0.56 : 0.24}
        distance={2.3}
        decay={2}
      />
      {/* 유리 돔 내부 캡슐을 은은하게 밝히는 초근거리 라이트 (distance=1.65) */}
      <pointLight
        ref={domeLightRef}
        position={[0, DOME_CENTER_Y - 0.08, 0.06]}
        color="#ffd89a"
        intensity={isNight ? 0.36 : 0.14}
        distance={1.65}
        decay={2}
      />

      {/* 하단 브러시드 골드 받침대 */}
      <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.48, 0.16, 1.32]} />
        <meshStandardMaterial
          color={GACHA_COLORS.machineGold}
          roughnessMap={machineTextures.goldRoughnessMap}
          metalness={0.68}
          roughness={0.82}
        />
      </mesh>

      {/* 벨벳 새틴 파스텔 핑크 본체 */}
      <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.34, 1.14, 1.18]} />
        <meshStandardMaterial
          color={GACHA_COLORS.machineBody}
          roughnessMap={machineTextures.pinkRoughnessMap}
          roughness={0.95}
          metalness={0.08}
        />
      </mesh>

      {/* 전면 장식 패널 */}
      <mesh position={[0, 0.76, 0.595]} receiveShadow>
        <boxGeometry args={[1.1, 0.94, 0.05]} />
        <meshStandardMaterial color={GACHA_COLORS.machineCream} roughness={0.62} />
      </mesh>

      {/* 상단 브러시드 골드 칼라 링 */}
      <mesh position={[0, 1.32, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.78, 0.84, 0.16, 36]} />
        <meshStandardMaterial
          color={GACHA_COLORS.machineGold}
          roughnessMap={machineTextures.goldRoughnessMap}
          metalness={0.68}
          roughness={0.8}
        />
      </mesh>

      {/* 유리 돔 하단 전구 띠 */}
      <instancedMesh
        ref={fairyBulbsRef}
        args={[fairyBulbs.geometry, fairyBulbs.material, FAIRY_LIGHT_COUNT]}
        frustumCulled={false}
      />

      {/* 본체 모서리를 따라 흐르는 따뜻한 마이크로 전구 */}
      <instancedMesh
        ref={sideBulbsRef}
        args={[sideBulbs.geometry, sideBulbs.material, SIDE_BULB_POSITIONS.length]}
        frustumCulled={false}
      />

      {/* 미니 벚꽃 리스 & 레드 리본 (정면 상단 우측) */}
      <group position={[0.31, 0.88, 0.635]}>
        <mesh>
          <torusGeometry args={[0.145, 0.026, 10, 24]} />
          <meshStandardMaterial color="#8fa875" roughness={0.85} />
        </mesh>
        <instancedMesh ref={wreathRef} args={[wreathBlossomGeo, undefined, 10]}>
          <meshStandardMaterial roughness={0.84} metalness={0} />
        </instancedMesh>
        <mesh position={[-0.06, 0.14, 0.025]} rotation-z={0.42}>
          <boxGeometry args={[0.095, 0.052, 0.036]} />
          <meshStandardMaterial color={GACHA_COLORS.ribbon} roughness={0.55} />
        </mesh>
        <mesh position={[0.06, 0.14, 0.025]} rotation-z={-0.42}>
          <boxGeometry args={[0.095, 0.052, 0.036]} />
          <meshStandardMaterial color={GACHA_COLORS.ribbon} roughness={0.55} />
        </mesh>
      </group>

      {/* 클릭 가능한 3D 황금 다이얼 */}
      <group
        ref={dialGroupRef}
        position={[-0.22, 0.86, 0.65]}
        onClick={handleDialClick}
        onPointerDown={handleCrankPointerDown}
        onPointerOver={(event) => {
          setDialHovered(true);
          if (event.pointerType === "mouse") crankRef.current.hover = true;
        }}
        onPointerMove={(event) => {
          if (event.pointerType === "mouse") crankRef.current.hover = true;
        }}
        onPointerOut={() => {
          setDialHovered(false);
          if (!crankRef.current.dragging) crankRef.current.hover = false;
        }}
      >
        {/* IDLE 상태 상호작용 힌트: 다이얼 테두리에서 퍼지는 은은한 금빛 파동 링 */}
        <mesh ref={idleRingRef} position={[0, 0, 0.025]} raycast={() => null}>
          <ringGeometry args={[0.255, 0.282, 40]} />
          <meshBasicMaterial ref={idleRingMatRef} color="#ffe09c" transparent opacity={0} depthWrite={false} />
        </mesh>
        {/* 모바일 손가락으로도 쉽게 잡을 수 있도록 다이얼 주변 넉넉한 투명 히트 영역 */}
        <mesh>
          <torusGeometry args={[0.24, 0.022, 12, 32]} />
          <meshStandardMaterial
            ref={ringGlowRef}
            color={GACHA_COLORS.machineGold}
            emissive="#ffcf78"
            emissiveIntensity={0.4}
            metalness={0.58}
            roughness={0.28}
          />
        </mesh>
        <mesh rotation-x={Math.PI / 2} receiveShadow>
          <cylinderGeometry args={[0.215, 0.235, 0.08, 32]} />
          <meshStandardMaterial color={GACHA_COLORS.machineAccent} roughness={0.4} metalness={0.16} />
        </mesh>
        <mesh position={[0, 0, 0.2]}>
          <circleGeometry args={[0.42, 32]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        <group ref={dialRef} position={[0, 0, 0.06]}>
          <mesh castShadow>
            <boxGeometry args={[0.35, 0.078, 0.072]} />
            <meshStandardMaterial color="#ffffff" metalness={0.05} roughness={0.26} />
          </mesh>
          <mesh rotation-x={Math.PI / 2} castShadow>
            <cylinderGeometry args={[0.068, 0.068, 0.085, 20]} />
            <meshStandardMaterial color="#f8f6f4" metalness={0.04} roughness={0.3} />
          </mesh>

        </group>

          {/* 오른쪽 아래 어깨에 고정된 채 손끝만 손잡이를 따라 도는 두툼한 단일 캡슐 우사기 손 */}
          <group ref={pawRef} visible={false}>
            <mesh ref={pawArmRef} castShadow>
              <capsuleGeometry args={[0.112, 1.15, 14, 24]} />
              <meshStandardMaterial color="#f6e9bc" roughness={0.78} metalness={0} />
            </mesh>
          </group>
      </group>

      {/* 캡슐 배출구 & 반투명 플랩 */}
      <group position={[-0.18, 0.34, 0.61]}>
        <mesh castShadow>
          <boxGeometry args={[0.56, 0.36, 0.09]} />
          <meshStandardMaterial
            color={GACHA_COLORS.machineGold}
            roughnessMap={machineTextures.goldRoughnessMap}
            metalness={0.64}
            roughness={0.8}
          />
        </mesh>
        <mesh position={[0, -0.02, 0.01]}>
          <boxGeometry args={[0.42, 0.26, 0.09]} />
          <meshStandardMaterial color={GACHA_COLORS.machineDark} roughness={0.96} />
        </mesh>
        <mesh ref={flapRef} position={[0, 0.1, 0.06]}>
          <boxGeometry args={[0.4, 0.22, 0.024]} />
          <meshPhysicalMaterial
            color={GACHA_COLORS.machineCream}
            transparent
            opacity={0.38}
            roughness={0.2}
            metalness={0.04}
          />
        </mesh>
      </group>

      {/* 돔 내부 28개 캡슐 */}
      <instancedMesh ref={topCapsulesRef} args={[undefined, undefined, DOME_CAPSULE_SEEDS.length]} castShadow>
        <sphereGeometry args={[DOME_CAPSULE_RADIUS, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshPhysicalMaterial roughness={0.24} clearcoat={0.58} clearcoatRoughness={0.2} />
      </instancedMesh>
      <instancedMesh ref={bottomCapsulesRef} args={[undefined, undefined, DOME_CAPSULE_SEEDS.length]} castShadow>
        <sphereGeometry args={[DOME_CAPSULE_RADIUS, 16, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
        <meshPhysicalMaterial roughness={0.32} clearcoat={0.44} clearcoatRoughness={0.24} />
      </instancedMesh>

      {/* 투명 글로시 유리 돔 */}
      <mesh position={[0, DOME_CENTER_Y, 0]}>
        <sphereGeometry args={[DOME_RADIUS, 40, 32]} />
        <meshPhysicalMaterial
          color="#fff4f7"
          transparent
          opacity={0.18}
          roughness={0.06}
          metalness={0.04}
          clearcoat={0.92}
          clearcoatRoughness={0.08}
          ior={1.48}
          depthWrite={false}
        />
      </mesh>

      {/* 유리 돔 상단 핑크 캡 & 브러시드 골드 꼭지 */}
      <mesh position={[0, DOME_CENTER_Y + DOME_RADIUS - 0.06, 0]} castShadow>
        <cylinderGeometry args={[0.38, 0.46, 0.12, 32]} />
        <meshStandardMaterial
          color={GACHA_COLORS.machineBody}
          roughnessMap={machineTextures.pinkRoughnessMap}
          roughness={0.86}
          metalness={0.08}
        />
      </mesh>
      <mesh position={[0, DOME_CENTER_Y + DOME_RADIUS + 0.04, 0]} castShadow>
        <sphereGeometry args={[0.095, 18, 14]} />
        <meshStandardMaterial
          color={GACHA_COLORS.machineGold}
          roughnessMap={machineTextures.goldRoughnessMap}
          metalness={0.74}
          roughness={0.72}
        />
      </mesh>
    </group>
  );
}
