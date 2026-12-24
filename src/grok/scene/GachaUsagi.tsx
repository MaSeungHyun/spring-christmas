import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAnimations, useCursor, useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import {
  Bone,
  Euler,
  LoopOnce,
  LoopRepeat,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Plane,
  Quaternion,
  Raycaster,
  Vector2,
  Vector3,
} from "three";
import type { Group } from "three";
import { MAX_FRAME_SECONDS } from "@/constants/scene";
import riggedUsagiUrl from "@/grok/assets/usagi_rigged.glb?url";
import { GACHA_COLLIDERS, GACHA_LAYOUT, getGroundHeight } from "@/grok/constants/gachaScene";
import { useGachaStore } from "@/grok/stores/useGachaStore";
import { getUsagiJumpSoundDuration, playUsagiJumpSound, playUsagiThudSound, playUsagiGrabSound, playUsagiFallSound } from "@/grok/utils/gachaAudio";
import { setUsagiOrbitLocked } from "@/grok/utils/usagiGrab";
import { isJumpPending, player, resetInput } from "@/lib/player";
import SantaHat from "@/models/usagi/SantaHat";
import UsagiDustPuffs from "@/grok/scene/UsagiDustPuffs";
import type { UsagiDustPuffsHandle } from "@/grok/scene/UsagiDustPuffs";

const CLICK_TOLERANCE = 5;
/** python3로 실제 스키닝된 정점 전체에서 측정한 정확한 휴지 높이 및 발바닥 최하단 Y. */
const USAGI_REST_MIN_Y = -0.4853;
const USAGI_REST_HEIGHT = 2.1922;
const USAGI_TARGET_HEIGHT = 1.66;
const USAGI_MODEL_SCALE = USAGI_TARGET_HEIGHT / USAGI_REST_HEIGHT;
const USAGI_FOOT_OFFSET_Y = -USAGI_REST_MIN_Y * USAGI_MODEL_SCALE;

const MOVE_SPEED = 2.65;
const TURN_RATE = 10;
const CROSSFADE_SECONDS = 0.16;
const JUMP_CROUCH_START_MS = 300;
const JUMP_WINDUP_END_MS = 1200;
const JUMP_CLIP_START_TIME = 0.08;
const JUMP_CLIP_DURATION = 0.85;
const JUMP_EXTRA_HEIGHT = 1.15;

// 컨셉 영상처럼 우사기의 오른쪽(보는 방향 기준 오른쪽 귀 옆)에 살짝 기울어진 산타 모자
const HAT_OFFSET_FROM_HEAD = new Vector3(-0.18, 0.46, 0.02);
const HAT_SCALE = 0.52;

// ── 마이크로덕 스타일: 잡은 부위에 따라 다르게 반응하는 잡기·들어올리기·던지기 물리 ──
const GRAB_MOVE_THRESHOLD_PX = 6;
const GRAB_HOLD_MS = 160;
const GRAB_HEAD_MIN_Y = 1.05;
const GRAB_FEET_MAX_Y = 0.42;
const GRAB_ARM_MIN_X = 0.18;
const GRAB_MIN_CLEARANCE = 0.02;
const GRAB_MAX_LIFT = 5.5;
const GRAB_BODY_RADIUS = 0.3;
const GRAB_FLAIL_TIMESCALE = 1.9;
const GRAB_FOLLOW_RATE = 26;
const THROW_MAX_SPEED = 9;
const FALL_GRAVITY = -18;
const KNOCK_HEIGHT = 0.45;
const KNOCK_IMPACT_SPEED = 3.2;
const KNOCKED_SECONDS = 0.95;
const GETUP_SECONDS = 0.45;
const SOFT_LAND_SECONDS = 0.22;
const IMPACT_BOUNCE_RATIO = 0.25;
const IMPACT_BOUNCE_MIN_SPEED = 1.6;
const GRASS_SLIDE_FRICTION = 4.6;
const COLLAPSE_RATE = 4.2;
const DAZED_IDLE_TIMESCALE = 0.3;

type GrabZone = "head" | "armLeft" | "armRight" | "feet" | "torso";
type GrabPhase = "none" | "held" | "falling" | "knocked" | "gettingUp" | "softLand";

interface GrabRuntime {
  phase: GrabPhase;
  zone: GrabZone;
  pointerId: number | null;
  pending: boolean;
  downAt: number;
  downX: number;
  downY: number;
  clientX: number;
  clientY: number;
  suppressTap: boolean;
  /** 우사기 루트 로컬 기준 잡은 지점. */
  anchorLocal: Vector3;
  plane: Plane;
  planeOffset: Vector3;
  desiredAnchor: Vector3;
  prevPointer: Vector3;
  pointerVel: Vector3;
  hasPrevPointer: boolean;
  vel: Vector3;
  angVel: Vector3;
  swing: Vector2;
  swingVel: Vector2;
  phaseTime: number;
  peakClearance: number;
  fallSide: number;
  fallFace: number;
  knockedRotX: number;
  knockedRotZ: number;
  getUpFromX: number;
  getUpFromZ: number;
  getUpFromY: number;
  detach: (() => void) | null;
  bounced: boolean;
  grounded: boolean;
  collapseTarget: Quaternion;
  getUpFromQuat: Quaternion;
}

function createGrabRuntime(): GrabRuntime {
  return {
    phase: "none",
    zone: "torso",
    pointerId: null,
    pending: false,
    downAt: 0,
    downX: 0,
    downY: 0,
    clientX: 0,
    clientY: 0,
    suppressTap: false,
    anchorLocal: new Vector3(),
    plane: new Plane(),
    planeOffset: new Vector3(),
    desiredAnchor: new Vector3(),
    prevPointer: new Vector3(),
    pointerVel: new Vector3(),
    hasPrevPointer: false,
    vel: new Vector3(),
    angVel: new Vector3(),
    swing: new Vector2(),
    swingVel: new Vector2(),
    phaseTime: 0,
    peakClearance: 0,
    fallSide: 1,
    fallFace: 1,
    knockedRotX: 0,
    knockedRotZ: 0,
    getUpFromX: 0,
    getUpFromZ: 0,
    getUpFromY: 0,
    detach: null,
    bounced: false,
    grounded: false,
    collapseTarget: new Quaternion(),
    getUpFromQuat: new Quaternion(),
  };
}

type AnimClipName = "Idle" | "Run" | "Jump";

/** 베이크된 Idle / Run / Jump GLB 애니메이션으로 모바일·데스크톱 이동과 점프를 자연스럽게 수행하는 우사기. */
export default function GachaUsagi() {
  const { scene, animations } = useGLTF(riggedUsagiUrl);
  const camera = useThree((state) => state.camera);
  const phase = useGachaStore((state) => state.phase);
  const tapUsagi = useGachaStore((state) => state.tapUsagi);
  const usagiTapAt = useGachaStore((state) => state.usagiTapAt);
  const [hovered, setHovered] = useState(false);
  useCursor(hovered);

  const rootRef = useRef<Group>(null);
  const poseRef = useRef<Group>(null);
  const modelWrapRef = useRef<Group>(null);
  const animRootRef = useRef<Group>(null);
  const hatRef = useRef<Group>(null);
  const headBoneRef = useRef<Bone | null>(null);
  const currentClipRef = useRef<AnimClipName>("Idle");
  const jumpingRef = useRef(false);
  const jumpTimerRef = useRef<number | null>(null);
  const windupStartAtRef = useRef<number | null>(null);
  const launchStartAtRef = useRef<number | null>(null);
  const jumpAirDurationRef = useRef(2.136);
  const prevPhaseRef = useRef(phase);
  const prevTapAtRef = useRef(usagiTapAt);
  const dustRef = useRef<UsagiDustPuffsHandle>(null);
  const grabRef = useRef<GrabRuntime | null>(null);
  if (grabRef.current === null) grabRef.current = createGrabRuntime();
  const gl = useThree((state) => state.gl);

  const { actions, mixer } = useAnimations(animations, animRootRef);

  // 매 프레임 GC 할당을 없애기 위한 임시 수학 객체
  const scratch = useMemo(
    () => ({
      forward: new Vector3(),
      right: new Vector3(),
      moveDir: new Vector3(),
      up: new Vector3(0, 1, 0),
      invRoot: new Matrix4(),
      headLocalMat: new Matrix4(),
      headPos: new Vector3(),
      headQuat: new Quaternion(),
      headScale: new Vector3(),
      hatOffset: new Vector3(),
      raycaster: new Raycaster(),
      ndc: new Vector2(),
      camDir: new Vector3(),
      camRight: new Vector3(),
      camUp: new Vector3(),
      hit: new Vector3(),
      anchorWorld: new Vector3(),
      sample: new Vector3(),
      tmp: new Vector3(),
      poseEuler: new Euler(),
      poseQuatRoll: new Quaternion(),
      poseQuatPitch: new Quaternion(),
      poseQuatTwist: new Quaternion(),
      bodyUp: new Vector3(),
      lieDir: new Vector3(),
      // 머리 본(+Z가 뒤, -Z가 정면) 기준 Y 180도 회전해 폼폼이 오른쪽으로 흘러내리고, 눈썹이 보이게 살짝 젖혀 머리 곡선에 맞춘다.
      hatTiltQuat: new Quaternion()
        .setFromEuler(new Euler(0, Math.PI, 0))
        .multiply(new Quaternion().setFromEuler(new Euler(-0.06, 0, -0.4))),
    }),
    [],
  );

  // 정확한 발바닥 접지 보정 및 그림자·재질 설정
  useLayoutEffect(() => {
    let foundHead: Bone | null = null;
    scene.traverse((object) => {
      if (object instanceof Mesh) {
        object.castShadow = true;
        object.receiveShadow = false;
        if (object.material instanceof MeshStandardMaterial) {
          object.material.roughness = 0.96;
          object.material.metalness = 0;
          object.material.envMapIntensity = 0.28;
        }
      }
      if (!foundHead && object instanceof Bone && /head/i.test(object.name)) {
        foundHead = object;
      }
    });
    headBoneRef.current = foundHead;
    scene.scale.setScalar(USAGI_MODEL_SCALE);
    scene.position.set(0, USAGI_FOOT_OFFSET_Y, 0);
  }, [scene]);

  // 초기 위치·플레이어 상태 동기화
  useEffect(() => {
    player.position.set(...GACHA_LAYOUT.usagi);
    return () => {
      resetInput();
    };
  }, []);

  // 애니메이션 재생·전환 헬퍼
  const playClip = useMemo(
    () => (name: AnimClipName, forceRestart = false) => {
      const next = actions[name];
      if (!next) return;
      const prevName = currentClipRef.current;
      if (prevName === name && !forceRestart) return;
      const prev = actions[prevName];
      if (prev && prev !== next) {
        prev.fadeOut(CROSSFADE_SECONDS);
      }
      if (name === "Jump") {
        next.setLoop(LoopOnce, 1);
        next.clampWhenFinished = false;
      } else {
        next.setLoop(LoopRepeat, Infinity);
      }
      next.paused = false;
      next.timeScale = name === "Jump" ? (JUMP_CLIP_DURATION - JUMP_CLIP_START_TIME) / Math.max(0.5, jumpAirDurationRef.current) : 1;
      next.reset().fadeIn(CROSSFADE_SECONDS).play();
      currentClipRef.current = name;
    },
    [actions],
  );

  // 시작 시 Idle 재생 & Jump 종료 시 자동으로 Run/Idle 복귀
  useEffect(() => {
    const idleAction = actions.Idle;
    if (idleAction) {
      idleAction.setLoop(LoopRepeat, Infinity);
      idleAction.reset().fadeIn(0.1).play();
      currentClipRef.current = "Idle";
    }

    const handleFinished = () => {
      jumpingRef.current = false;
      player.airborne = false;
      const moving = Math.hypot(player.input.x, player.input.y) > 0.12;
      playClip(moving ? "Run" : "Idle", true);
    };

    mixer.addEventListener("finished", handleFinished);
    return () => {
      if (jumpTimerRef.current !== null) {
        window.clearTimeout(jumpTimerRef.current);
        jumpTimerRef.current = null;
      }
      windupStartAtRef.current = null;
      launchStartAtRef.current = null;
      mixer.removeEventListener("finished", handleFinished);
      Object.values(actions).forEach((action) => action?.stop());
    };
  }, [actions, mixer, playClip]);

  // 가챠 단계 변경(TURNING / REVEAL)이나 우사기 클릭 시 자동 점프 트리거
  useEffect(() => {
    const enteringReveal = prevPhaseRef.current !== "REVEAL" && phase === "REVEAL";
    const tapped = usagiTapAt !== prevTapAtRef.current && usagiTapAt > 0;
    prevPhaseRef.current = phase;
    prevTapAtRef.current = usagiTapAt;

    if ((enteringReveal || tapped) && !jumpingRef.current && jumpTimerRef.current === null && grabRef.current?.phase === "none") {
      playUsagiJumpSound();
      windupStartAtRef.current = performance.now();
      launchStartAtRef.current = null;
      jumpTimerRef.current = window.setTimeout(() => {
        jumpTimerRef.current = null;
        windupStartAtRef.current = null;
        const remainingSec = Math.max(0.75, getUsagiJumpSoundDuration() - JUMP_WINDUP_END_MS / 1000);
        jumpAirDurationRef.current = remainingSec;
        launchStartAtRef.current = performance.now();
        jumpingRef.current = true;
        player.airborne = true;
        playClip("Jump", true);
        const jumpAction = actions.Jump;
        if (jumpAction) jumpAction.time = JUMP_CLIP_START_TIME;
      }, JUMP_WINDUP_END_MS);
    }
  }, [phase, usagiTapAt, playClip]);

  // ── 잡기 물리 헬퍼 ──────────────────────────────────────────────
  /** 화면 좌표의 포인터 광선과, 잡기 시작 시 고정한 카메라 정면 평면의 교점을 구한다. */
  const pointerOnPlane = (clientX: number, clientY: number, out: Vector3): boolean => {
    const g = grabRef.current!;
    const rect = gl.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    scratch.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    scratch.raycaster.setFromCamera(scratch.ndc, camera);
    return scratch.raycaster.ray.intersectPlane(g.plane, out) !== null;
  };

  /** 현재 포즈에서 잡은 지점(앵커)의 월드 위치. */
  const anchorWorldNow = (out: Vector3): Vector3 => {
    const g = grabRef.current!;
    const root = rootRef.current!;
    const pose = poseRef.current!;
    root.updateWorldMatrix(true, false);
    pose.updateWorldMatrix(true, false);
    out.copy(g.anchorLocal);
    pose.localToWorld(out);
    return out;
  };

  /** 포즈가 적용된 우사기 몸통 샘플 점들 중 가장 낮은 월드 Y. */
  const lowestBodyY = (): number => {
    const pose = poseRef.current!;
    pose.updateWorldMatrix(true, false);
    let minY = Infinity;
    const r = GRAB_BODY_RADIUS;
    const pts: Array<[number, number, number]> = [
      [0, 0, 0],
      [r, 0.05, 0],
      [-r, 0.05, 0],
      [0, 0.05, r],
      [0, 0.05, -r],
      [r * 0.9, 0.6, 0],
      [-r * 0.9, 0.6, 0],
      [0, 0.6, r * 0.9],
      [0, 0.6, -r * 0.9],
      [0, USAGI_TARGET_HEIGHT * 0.62, 0],
      [0, USAGI_TARGET_HEIGHT * 0.95, 0],
    ];
    for (const [x, y, z] of pts) {
      scratch.sample.set(x, y, z);
      pose.localToWorld(scratch.sample);
      if (scratch.sample.y < minY) minY = scratch.sample.y;
    }
    return minY;
  };

  /** 몸이 잔디 밑으로 꺼지지 않도록 루트를 들어 올리고, 활동 반경 안으로 가둔다. */
  const constrainRoot = (root: Group, liftForGround: boolean) => {
    for (const obstacle of [GACHA_COLLIDERS.machine, GACHA_COLLIDERS.tree]) {
      const dx = root.position.x - obstacle.x;
      const dz = root.position.z - obstacle.z;
      const dist = Math.hypot(dx, dz);
      const minDist = obstacle.radius + GRAB_BODY_RADIUS * 0.6;
      if (dist < minDist) {
        if (dist > 0.0001) {
          root.position.x = obstacle.x + (dx / dist) * minDist;
          root.position.z = obstacle.z + (dz / dist) * minDist;
        } else {
          root.position.x = obstacle.x + minDist;
        }
      }
    }
    const centerDist = Math.hypot(root.position.x, root.position.z + 0.35);
    if (centerDist > GACHA_COLLIDERS.walkRadius) {
      const scale = GACHA_COLLIDERS.walkRadius / centerDist;
      root.position.x *= scale;
      root.position.z = -0.35 + (root.position.z + 0.35) * scale;
    }
    const ground = getGroundHeight(root.position.x, root.position.z);
    if (liftForGround) {
      const low = lowestBodyY() - root.position.y;
      const minRootY = ground + GRAB_MIN_CLEARANCE - low;
      if (root.position.y < minRootY) root.position.y = minRootY;
    }
    if (root.position.y > ground + GRAB_MAX_LIFT) root.position.y = ground + GRAB_MAX_LIFT;
  };

  /** 진행 중이던 점프 도움닫기·점프를 취소한다. */
  const cancelJump = () => {
    if (jumpTimerRef.current !== null) {
      window.clearTimeout(jumpTimerRef.current);
      jumpTimerRef.current = null;
    }
    windupStartAtRef.current = null;
    launchStartAtRef.current = null;
    jumpingRef.current = false;
    player.airborne = false;
    player.jumpPressedAt = -Infinity;
    const jumpAction = actions.Jump;
    if (jumpAction && jumpAction.isRunning()) jumpAction.stop();
  };

  /** 충격 방향으로 잔디에 납작 쓰러지는 목표 자세를 계산한다(루트 로컬 기준). */
  const computeCollapseTarget = (g: GrabRuntime, root: Group, pose: Group) => {
    const horiz = Math.hypot(g.vel.x, g.vel.z);
    const yaw = root.rotation.y;
    let wx: number;
    let wz: number;
    if (horiz > 0.6) {
      wx = g.vel.x / horiz;
      wz = g.vel.z / horiz;
    } else {
      scratch.bodyUp.set(0, 1, 0).applyQuaternion(pose.quaternion);
      const bx = scratch.bodyUp.x * Math.cos(yaw) + scratch.bodyUp.z * Math.sin(yaw);
      const bz = -scratch.bodyUp.x * Math.sin(yaw) + scratch.bodyUp.z * Math.cos(yaw);
      const tilt = Math.hypot(bx, bz);
      if (tilt > 0.18) {
        wx = bx / tilt;
        wz = bz / tilt;
      } else if (g.zone === "feet") {
        const sign = scratch.bodyUp.y > 0 ? -1 : 1;
        wx = sign * Math.sin(yaw);
        wz = sign * Math.cos(yaw);
      } else {
        wx = g.fallSide * Math.cos(yaw);
        wz = -g.fallSide * Math.sin(yaw);
      }
    }
    scratch.lieDir.set(wx * Math.cos(yaw) - wz * Math.sin(yaw), 0, wx * Math.sin(yaw) + wz * Math.cos(yaw)).normalize();
    scratch.bodyUp.set(0, 1, 0);
    g.collapseTarget.setFromUnitVectors(scratch.bodyUp, scratch.lieDir);
  };

  const spawnDust = (root: Group, intensity: number) => {
    const ground = getGroundHeight(root.position.x, root.position.z);
    dustRef.current?.burst(root.position.x, ground + 0.08, root.position.z, intensity);
  };

  const beginGrab = () => {
    playUsagiGrabSound();
    const g = grabRef.current!;
    const root = rootRef.current;
    const pose = poseRef.current;
    if (!root || !pose || g.phase === "held") return;
    g.pending = false;
    g.suppressTap = true;
    cancelJump();

    // 넘어진 상태에서 다시 잡으면 현재 자세에서 이어서 들린다.
    g.phase = "held";
    g.phaseTime = 0;
    g.vel.set(0, 0, 0);
    g.angVel.set(0, 0, 0);
    g.swing.set(0, 0);
    g.swingVel.set(0, 0);
    g.pointerVel.set(0, 0, 0);
    g.hasPrevPointer = false;

    // 카메라 정면 평면(잡기 시작 시점의 잡은 지점을 지남)을 고정한다.
    camera.getWorldDirection(scratch.camDir);
    anchorWorldNow(scratch.anchorWorld);
    g.plane.setFromNormalAndCoplanarPoint(scratch.camDir, scratch.anchorWorld);
    if (pointerOnPlane(g.clientX, g.clientY, scratch.hit)) {
      g.planeOffset.copy(scratch.anchorWorld).sub(scratch.hit);
      g.prevPointer.copy(scratch.hit);
      g.hasPrevPointer = true;
    } else {
      g.planeOffset.set(0, 0, 0);
    }
    g.desiredAnchor.copy(scratch.anchorWorld);

    const run = actions.Run;
    playClip("Run", true);
    if (run) run.timeScale = g.zone === "feet" ? GRAB_FLAIL_TIMESCALE * 1.15 : GRAB_FLAIL_TIMESCALE;
  };

  const releaseGrab = () => {
    const g = grabRef.current!;
    g.pending = false;
    g.pointerId = null;
    setUsagiOrbitLocked(false);
    if (g.detach) {
      g.detach();
      g.detach = null;
    }
    if (g.phase !== "held") return;

    const root = rootRef.current;
    if (!root) {
      g.phase = "none";
      return;
    }
    // 던지기: 부드럽게 추적한 포인터 속도를 최대 속도로 제한해 초기 속도로 사용
    g.vel.copy(g.pointerVel);
    if (g.vel.length() > THROW_MAX_SPEED) g.vel.setLength(THROW_MAX_SPEED);
    g.vel.y *= 0.85;

    const speed = g.vel.length();
    const zoneSpin = g.zone === "feet" ? 2.4 : g.zone === "head" ? 0.8 : 1.3;
    g.angVel.set(
      (g.vel.z * 0.35 + (Math.random() - 0.5) * 0.8) * zoneSpin,
      g.vel.x * 0.25,
      (-g.vel.x * 0.45 + (Math.random() - 0.5) * 0.8) * zoneSpin,
    );
    if (speed < 0.6 && g.zone !== "feet") g.angVel.multiplyScalar(0.35);

    camera.getWorldDirection(scratch.camDir);
    scratch.camRight.crossVectors(scratch.camDir, scratch.up).normalize();
    g.fallSide = g.zone === "armLeft" ? -1 : g.zone === "armRight" ? 1 : Math.abs(g.vel.x) > 0.4 ? Math.sign(g.vel.x) : Math.random() < 0.5 ? -1 : 1;
    g.fallFace = g.zone === "feet" ? -1 : 1;

    const ground = getGroundHeight(root.position.x, root.position.z);
    g.peakClearance = Math.max(0, lowestBodyY() - ground);
    g.phase = "falling";
    g.phaseTime = 0;
    player.airborne = true;
  };

  const handlePointerDown = (event: ThreeEvent<PointerEvent>) => {
    const g = grabRef.current!;
    const root = rootRef.current;
    if (!root || g.pointerId !== null) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.stopPropagation();

    // 잡은 부위를 우사기 루트 로컬 좌표로 분류한다.
    root.updateWorldMatrix(true, false);
    const pose = poseRef.current;
    scratch.tmp.copy(event.point);
    root.worldToLocal(scratch.tmp);
    // 넘어진 상태에서는 포즈 회전이 들어가 있으므로 서 있는 기준 좌표로 되돌린다.
    if (pose && g.phase !== "none") {
      pose.updateMatrix();
      scratch.tmp.copy(event.point);
      pose.worldToLocal(scratch.tmp);
    }
    const lx = scratch.tmp.x;
    const ly = scratch.tmp.y;
    let zone: GrabZone;
    if (ly > GRAB_HEAD_MIN_Y) zone = "head";
    else if (ly < GRAB_FEET_MAX_Y) zone = "feet";
    else if (lx < -GRAB_ARM_MIN_X) zone = "armLeft";
    else if (lx > GRAB_ARM_MIN_X) zone = "armRight";
    else zone = "torso";
    g.zone = zone;
    // 앵커는 포즈 로컬 좌표로 저장한다(포즈 회전이 바뀌어도 같은 부위를 가리키도록).
    if (pose) {
      pose.updateWorldMatrix(true, false);
      g.anchorLocal.copy(event.point);
      pose.worldToLocal(g.anchorLocal);
    }

    g.pointerId = event.pointerId;
    g.pending = true;
    g.suppressTap = false;
    g.downAt = performance.now();
    g.downX = event.clientX;
    g.downY = event.clientY;
    g.clientX = event.clientX;
    g.clientY = event.clientY;
    setUsagiOrbitLocked(true);

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== g.pointerId) return;
      g.clientX = ev.clientX;
      g.clientY = ev.clientY;
      if (g.pending && Math.hypot(ev.clientX - g.downX, ev.clientY - g.downY) > GRAB_MOVE_THRESHOLD_PX) beginGrab();
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== g.pointerId) return;
      releaseGrab();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    g.detach = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  };

  useEffect(
    () => () => {
      const g = grabRef.current;
      if (g?.detach) g.detach();
      setUsagiOrbitLocked(false);
    },
    [],
  );

  // 우선순위 -0.5: OrbitControls 갱신(-1) 다음, 카메라 추적(0)보다 먼저 실행해
  // 같은 프레임에 움직인 우사기 위치를 카메라가 바로 따라가게 한다(1프레임 지연 방지).
  // 음수 우선순위는 R3F 자동 렌더링을 끄지 않는다.
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, MAX_FRAME_SECONDS);
    const root = rootRef.current;
    if (!root) return;
    const grab = grabRef.current!;
    const pose = poseRef.current;
    const wrapForGrab = modelWrapRef.current;

    // 0. 우사기 위에서 누른 채 160ms 이상 버티면 잡기로 진입
    if (grab.pending && performance.now() - grab.downAt > GRAB_HOLD_MS) beginGrab();

    if (pose && wrapForGrab && grab.phase !== "none") {
      grab.phaseTime += dt;
      const easeFast = 1 - Math.exp(-14 * dt);

      if (grab.phase === "held") {
        // 포인터가 가리키는 평면 위치로 앵커 목표를 갱신하고 포인터 속도를 부드럽게 추적
        if (pointerOnPlane(grab.clientX, grab.clientY, scratch.hit)) {
          grab.desiredAnchor.copy(scratch.hit).add(grab.planeOffset);
          if (grab.hasPrevPointer && dt > 0) {
            scratch.tmp.copy(scratch.hit).sub(grab.prevPointer).divideScalar(dt);
            grab.pointerVel.lerp(scratch.tmp, 1 - Math.exp(-12 * dt));
          }
          grab.prevPointer.copy(scratch.hit);
          grab.hasPrevPointer = true;
        }

        // 스프링 진자: 포인터를 흔들면 인형처럼 반대로 출렁인다.
        camera.getWorldDirection(scratch.camDir);
        scratch.camRight.crossVectors(scratch.camDir, scratch.up).normalize();
        scratch.camUp.crossVectors(scratch.camRight, scratch.camDir).normalize();
        const vRight = grab.pointerVel.dot(scratch.camRight);
        const swingStiff = grab.zone === "head" ? 34 : 46;
        const swingDrive = grab.zone === "head" ? 0.16 : grab.zone === "torso" ? 0.13 : 0.11;
        grab.swingVel.x += (-swingStiff * grab.swing.x - 6.5 * grab.swingVel.x - vRight * swingDrive * 20) * dt;
        const vUp = grab.pointerVel.dot(scratch.camUp);
        grab.swingVel.y += (-swingStiff * grab.swing.y - 6.5 * grab.swingVel.y - vUp * swingDrive * 8) * dt;
        grab.swing.x += grab.swingVel.x * dt;
        grab.swing.y += grab.swingVel.y * dt;
        grab.swing.x = Math.max(-0.7, Math.min(0.7, grab.swing.x));
        grab.swing.y = Math.max(-0.35, Math.min(0.35, grab.swing.y));

        // 부위별 매달린 자세 (월드 축 기준 기울기를 루트 요 회전만큼 되돌려 포즈 로컬로)
        const t = performance.now() / 1000;
        let tiltRight = 0; // 화면 오른쪽/왼쪽 기울임(카메라 right 축 기준 회전)
        let tiltFwd = 0;
        let twist = 0;
        let stretch = 1;
        const idleSway = Math.sin(t * 3.1) * 0.05;
        switch (grab.zone) {
          case "head":
            tiltRight = idleSway * 1.4;
            tiltFwd = Math.sin(t * 2.3) * 0.04;
            stretch = 1.05;
            break;
          case "armLeft":
            tiltRight = 0.55 + idleSway;
            twist = 0.25;
            break;
          case "armRight":
            tiltRight = -0.55 + idleSway;
            twist = -0.25;
            break;
          case "feet":
            tiltRight = Math.PI * 0.92 + Math.sin(t * 5.2) * 0.08;
            tiltFwd = Math.sin(t * 4.1) * 0.1;
            break;
          default:
            tiltFwd = 0.2;
            tiltRight = idleSway;
            break;
        }

        // 화면 기준 회전: 좌우 기울임(roll)은 카메라 시선 축, 앞뒤 기울임(pitch)은 카메라 오른쪽 축 기준.
        // 포즈의 부모인 루트는 Yaw 회전만 가지므로 월드 축을 루트 로컬로 되돌려 합성한다.
        const yaw = root.rotation.y;
        const cosY = Math.cos(yaw);
        const sinY = Math.sin(yaw);
        const toLocal = (wx: number, wy: number, wz: number, out: Vector3) =>
          out.set(wx * cosY - wz * sinY, wy, wx * sinY + wz * cosY);
        const rollAngle = tiltRight + grab.swing.x;
        const pitchAngle = tiltFwd + grab.swing.y;
        toLocal(scratch.camDir.x, scratch.camDir.y, scratch.camDir.z, scratch.tmp);
        scratch.poseQuatRoll.setFromAxisAngle(scratch.tmp.normalize(), rollAngle);
        toLocal(scratch.camRight.x, scratch.camRight.y, scratch.camRight.z, scratch.tmp);
        scratch.poseQuatPitch.setFromAxisAngle(scratch.tmp.normalize(), pitchAngle);
        scratch.poseQuatTwist.setFromAxisAngle(scratch.up, twist);
        scratch.headQuat.copy(scratch.poseQuatRoll).multiply(scratch.poseQuatPitch).multiply(scratch.poseQuatTwist);
        pose.quaternion.slerp(scratch.headQuat, 1 - Math.exp(-(grab.zone === "feet" ? 7 : 10) * dt));
        pose.position.y += (0 - pose.position.y) * easeFast;
        pose.scale.y += (stretch - pose.scale.y) * easeFast;
        pose.scale.x += (1 / Math.sqrt(stretch) - pose.scale.x) * easeFast;
        pose.scale.z += (1 / Math.sqrt(stretch) - pose.scale.z) * easeFast;

        // 점프 스케일 잔여분 원복
        wrapForGrab.scale.x += (1 - wrapForGrab.scale.x) * easeFast;
        wrapForGrab.scale.y += (1 - wrapForGrab.scale.y) * easeFast;
        wrapForGrab.scale.z += (1 - wrapForGrab.scale.z) * easeFast;
        wrapForGrab.rotation.x += (0 - wrapForGrab.rotation.x) * easeFast;
        wrapForGrab.position.y += (0 - wrapForGrab.position.y) * easeFast;

        // 앵커가 포인터 목표를 따라가도록 루트를 스프링처럼 이동
        root.updateMatrixWorld(true);
        anchorWorldNow(scratch.anchorWorld);
        scratch.tmp.copy(grab.desiredAnchor).sub(scratch.anchorWorld);
        root.position.addScaledVector(scratch.tmp, 1 - Math.exp(-GRAB_FOLLOW_RATE * dt));
        constrainRoot(root, true);

        const run = actions.Run;
        if (currentClipRef.current !== "Run") playClip("Run", true);
        if (run) run.timeScale = grab.zone === "feet" ? GRAB_FLAIL_TIMESCALE * 1.15 : GRAB_FLAIL_TIMESCALE;
        player.moving = false;
        player.airborne = true;
        player.position.copy(root.position);
      } else if (grab.phase === "falling") {
        grab.vel.y += FALL_GRAVITY * dt;
        root.position.addScaledVector(grab.vel, dt);

        // 공중 회전
        scratch.tmp.copy(grab.angVel);
        const spin = scratch.tmp.length();
        if (spin > 0.0001) {
          scratch.tmp.divideScalar(spin);
          scratch.headQuat.setFromAxisAngle(scratch.tmp, spin * dt);
          pose.quaternion.premultiply(scratch.headQuat);
        }
        grab.angVel.multiplyScalar(Math.exp(-0.6 * dt));

        // 장애물에 살짝 튕김
        for (const obstacle of [GACHA_COLLIDERS.machine, GACHA_COLLIDERS.tree]) {
          const dx = root.position.x - obstacle.x;
          const dz = root.position.z - obstacle.z;
          const dist = Math.hypot(dx, dz);
          const minDist = obstacle.radius + GRAB_BODY_RADIUS * 0.6;
          if (dist < minDist && dist > 0.0001) {
            const nx = dx / dist;
            const nz = dz / dist;
            root.position.x = obstacle.x + nx * minDist;
            root.position.z = obstacle.z + nz * minDist;
            const vn = grab.vel.x * nx + grab.vel.z * nz;
            if (vn < 0) {
              grab.vel.x -= 1.45 * vn * nx;
              grab.vel.z -= 1.45 * vn * nz;
            }
          }
        }
        const centerDist = Math.hypot(root.position.x, root.position.z + 0.35);
        if (centerDist > GACHA_COLLIDERS.walkRadius) {
          const scale = GACHA_COLLIDERS.walkRadius / centerDist;
          root.position.x *= scale;
          root.position.z = -0.35 + (root.position.z + 0.35) * scale;
          grab.vel.x *= 0.5;
          grab.vel.z *= 0.5;
        }

        const ground = getGroundHeight(root.position.x, root.position.z);
        grab.peakClearance = Math.max(grab.peakClearance, lowestBodyY() - ground);
        const low = lowestBodyY();
        if (low <= ground + GRAB_MIN_CLEARANCE && grab.vel.y <= 0) {
          root.position.y += ground + GRAB_MIN_CLEARANCE - low;
          const impact = -grab.vel.y;
          // 딱 바닥에 닿는 순간 puriyaha 마지막 0.5초 재생 (재생 중이던 haaa는 멈춤)
          playUsagiFallSound(useGachaStore.getState().sfxOn);
          if (grab.peakClearance > KNOCK_HEIGHT || impact > KNOCK_IMPACT_SPEED) {
            // 세게 떨어짐: 수평 속도는 유지한 채 첫 충격에서 살짝 튀어 오르고, 잔디 마찰로 미끄러지며 쓰러진다.
            grab.phase = "knocked";
            grab.phaseTime = 0;
            grab.grounded = true;
            computeCollapseTarget(grab, root, pose);
            playUsagiThudSound(useGachaStore.getState().sfxOn, 0.6 + Math.min(0.8, impact / 8));
            spawnDust(root, 0.45 + Math.min(0.95, impact / 7) + Math.min(0.3, grab.peakClearance / 6));
            grab.bounced = true;
            grab.vel.y = impact > IMPACT_BOUNCE_MIN_SPEED ? impact * IMPACT_BOUNCE_RATIO : 0;
            grab.vel.x *= 0.8;
            grab.vel.z *= 0.8;
            grab.angVel.multiplyScalar(0.3);
            playClip("Idle", true);
            const idle = actions.Idle;
            if (idle) idle.timeScale = DAZED_IDLE_TIMESCALE;
          } else {
            grab.phase = "softLand";
            grab.phaseTime = 0;
            spawnDust(root, 0.2 + Math.min(0.25, impact / 10));
            const run = actions.Run;
            if (run) run.timeScale = 1;
            grab.vel.set(0, 0, 0);
          }
        }
        player.position.copy(root.position);
      } else if (grab.phase === "knocked") {
        // 수평 속도를 유지하며 잔디 마찰로 서서히 멈춘다(던진 방향으로 살짝 미끄러짐).
        root.position.x += grab.vel.x * dt;
        root.position.z += grab.vel.z * dt;
        const slideDamp = Math.exp(-(grab.vel.y > 0.05 ? GRASS_SLIDE_FRICTION * 0.35 : GRASS_SLIDE_FRICTION) * dt);
        grab.vel.x *= slideDamp;
        grab.vel.z *= slideDamp;
        for (const obstacle of [GACHA_COLLIDERS.machine, GACHA_COLLIDERS.tree]) {
          const dx = root.position.x - obstacle.x;
          const dz = root.position.z - obstacle.z;
          const dist = Math.hypot(dx, dz);
          const minDist = obstacle.radius + GRAB_BODY_RADIUS * 0.6;
          if (dist < minDist && dist > 0.0001) {
            root.position.x = obstacle.x + (dx / dist) * minDist;
            root.position.z = obstacle.z + (dz / dist) * minDist;
            grab.vel.x *= 0.3;
            grab.vel.z *= 0.3;
          }
        }
        const centerDist = Math.hypot(root.position.x, root.position.z + 0.35);
        if (centerDist > GACHA_COLLIDERS.walkRadius) {
          const scale = GACHA_COLLIDERS.walkRadius / centerDist;
          root.position.x *= scale;
          root.position.z = -0.35 + (root.position.z + 0.35) * scale;
          grab.vel.x *= 0.3;
          grab.vel.z *= 0.3;
        }

        // 공중에서 갖던 자세에서 잔디에 납작 누운 자세로 부드럽게 쓰러진다.
        pose.quaternion.slerp(grab.collapseTarget, 1 - Math.exp(-COLLAPSE_RATE * dt));

        // 수직: 첫 충격 반동으로 살짝 떠올랐다가 중력으로 다시 내려앉는다.
        root.updateMatrixWorld(true);
        let ground = getGroundHeight(root.position.x, root.position.z);
        if (grab.vel.y > 0 || !grab.grounded) {
          grab.grounded = false;
          grab.vel.y += FALL_GRAVITY * dt;
          root.position.y += grab.vel.y * dt;
          root.updateMatrixWorld(true);
          ground = getGroundHeight(root.position.x, root.position.z);
          const low = lowestBodyY();
          if (low <= ground + GRAB_MIN_CLEARANCE && grab.vel.y <= 0) {
            root.position.y += ground + GRAB_MIN_CLEARANCE - low;
            const impact2 = -grab.vel.y;
            grab.vel.y = 0;
            grab.grounded = true;
            if (impact2 > 1.2) spawnDust(root, 0.18 + Math.min(0.3, impact2 / 8));
          }
        } else {
          // 쓰러지는 동안 자세가 바뀌어도 몸이 잔디 위에 딱 닿도록 매 프레임 보정
          root.position.y += ground + GRAB_MIN_CLEARANCE - lowestBodyY();
        }

        // 착지 직후 한 번 통통 스쿼시
        const squash = grab.phaseTime < 0.28 ? Math.sin((grab.phaseTime / 0.28) * Math.PI) : 0;
        wrapForGrab.scale.y = 1 - squash * 0.16;
        wrapForGrab.scale.x = 1 + squash * 0.09;
        wrapForGrab.scale.z = 1 + squash * 0.09;

        const idle = actions.Idle;
        if (currentClipRef.current !== "Idle") playClip("Idle", true);
        if (idle) idle.timeScale = DAZED_IDLE_TIMESCALE;

        if (grab.phaseTime >= KNOCKED_SECONDS && grab.grounded && grab.vel.y <= 0) {
          grab.phase = "gettingUp";
          grab.phaseTime = 0;
          grab.getUpFromQuat.copy(pose.quaternion);
          grab.vel.set(0, 0, 0);
          if (idle) idle.timeScale = 1;
        }
        player.position.copy(root.position);
      } else if (grab.phase === "gettingUp") {
        const u = Math.min(1, grab.phaseTime / GETUP_SECONDS);
        const e = 1 - Math.pow(1 - u, 3);
        pose.quaternion.copy(grab.getUpFromQuat).slerp(scratch.headQuat.identity(), e);
        root.updateMatrixWorld(true);
        const ground = getGroundHeight(root.position.x, root.position.z);
        root.position.y += ground - lowestBodyY();
        // 귀엽게 폴짝 튀며 일어남
        const hop = Math.sin(u * Math.PI);
        pose.position.y = hop * 0.22;
        wrapForGrab.scale.y = 1 + hop * 0.08;
        wrapForGrab.scale.x = 1 - hop * 0.04;
        wrapForGrab.scale.z = 1 - hop * 0.04;
        if (u >= 1) {
          pose.quaternion.identity();
          pose.position.y = 0;
          pose.scale.set(1, 1, 1);
          wrapForGrab.scale.set(1, 1, 1);
          grab.phase = "none";
          player.airborne = false;
        }
        player.position.copy(root.position);
      } else if (grab.phase === "softLand") {
        const settle = 1 - Math.exp(-14 * dt);
        pose.quaternion.slerp(scratch.headQuat.identity(), settle);
        root.updateMatrixWorld(true);
        const ground = getGroundHeight(root.position.x, root.position.z);
        root.position.y += ground - lowestBodyY();
        const u = Math.min(1, grab.phaseTime / SOFT_LAND_SECONDS);
        const cushion = Math.sin(u * Math.PI);
        wrapForGrab.scale.y = 1 - cushion * 0.08;
        wrapForGrab.scale.x = 1 + cushion * 0.045;
        wrapForGrab.scale.z = 1 + cushion * 0.045;
        if (u >= 1) {
          pose.quaternion.identity();
          pose.rotation.set(0, 0, 0);
          wrapForGrab.scale.set(1, 1, 1);
          grab.phase = "none";
          player.airborne = false;
        }
        player.position.copy(root.position);
      }

      if (grab.phase !== "none") {
        // 산타 모자 동기화 (포즈 그룹이 메쉬와 모자의 공통 부모라 함께 따라간다)
        const hat = hatRef.current;
        const headBone = headBoneRef.current;
        const wrap = modelWrapRef.current;
        if (hat && headBone && wrap) {
          wrap.updateWorldMatrix(true, false);
          headBone.updateWorldMatrix(true, false);
          scratch.invRoot.copy(wrap.matrixWorld).invert();
          scratch.headLocalMat.multiplyMatrices(scratch.invRoot, headBone.matrixWorld);
          scratch.headLocalMat.decompose(scratch.headPos, scratch.headQuat, scratch.headScale);
          scratch.hatOffset.copy(HAT_OFFSET_FROM_HEAD).applyQuaternion(scratch.headQuat);
          hat.position.copy(scratch.headPos).add(scratch.hatOffset);
          hat.quaternion.copy(scratch.headQuat).multiply(scratch.hatTiltQuat);
        }
        return;
      }
    }

    // 1. 점프 입력 처리: 0초 소리 시작 → 0.5~1.2초 도움닫기 → 1.2초~음향 종료까지 점프
    if (grab.phase !== "none" && isJumpPending()) player.jumpPressedAt = -Infinity;
    if (isJumpPending() && !jumpingRef.current && jumpTimerRef.current === null) {
      player.jumpPressedAt = -Infinity;
      playUsagiJumpSound();
      windupStartAtRef.current = performance.now();
      launchStartAtRef.current = null;
      jumpTimerRef.current = window.setTimeout(() => {
        jumpTimerRef.current = null;
        windupStartAtRef.current = null;
        const remainingSec = Math.max(0.75, getUsagiJumpSoundDuration() - JUMP_WINDUP_END_MS / 1000);
        jumpAirDurationRef.current = remainingSec;
        launchStartAtRef.current = performance.now();
        jumpingRef.current = true;
        player.airborne = true;
        playClip("Jump", true);
        // 점프 클립 초반 정지 구간(0~0.08초)을 건너뛰어 웅크림 해제와 동시에 바로 위로 치솟게 연결
        const jumpAction = actions.Jump;
        if (jumpAction) jumpAction.time = JUMP_CLIP_START_TIME;
      }, JUMP_WINDUP_END_MS);
    }

    // 1-1. 0.5~1.2초 도움닫기 웅크림 → 1.2초~음향 종료까지 조금 더 높은 포물선 점프 + 부드러운 착지 쿠션
    const wrapGroup = modelWrapRef.current;
    if (wrapGroup) {
      let targetSy = 1;
      let targetSxz = 1;
      let targetPitch = 0;
      let targetLiftY = 0;
      let blendRate = 12;

      if (windupStartAtRef.current !== null) {
        const elapsedMs = performance.now() - windupStartAtRef.current;
        if (elapsedMs >= JUMP_CROUCH_START_MS) {
          const crouchSpan = JUMP_WINDUP_END_MS - JUMP_CROUCH_START_MS;
          const t = Math.min(1, (elapsedMs - JUMP_CROUCH_START_MS) / crouchSpan);
          // 0.5~1.1초: 부드럽게 웅크리며 기 모으기 / 1.1~1.2초: 도약 직전 반동으로 살짝 풀림
          const crouchIn = 1 - Math.pow(1 - Math.min(1, t / 0.72), 2.2);
          const preRelease = t > 0.85 ? (t - 0.85) / 0.15 : 0;
          const crouch = crouchIn * (1 - preRelease * 0.28);
          const quiver = t > 0.5 && t <= 0.88 ? Math.sin(t * 36) * 0.012 * ((t - 0.5) / 0.38) : 0;
          targetSy = 1 - crouch * 0.24 + quiver;
          targetSxz = 1 + crouch * 0.13 - quiver * 0.5;
          targetPitch = crouch * 0.17;
          blendRate = 15;
        }
      } else if (launchStartAtRef.current !== null) {
        const elapsed = (performance.now() - launchStartAtRef.current) / 1000;
        const airDur = jumpAirDurationRef.current;
        if (elapsed < airDur) {
          const p = elapsed / airDur;
          // 비대칭 점프 곡선: 0~0.72 구간은 부드럽게 상승·체공, 0.72~1.0 구간은 중력 가속으로 빠르게 낙하
          const apexP = 0.72;
          let heightNorm: number;
          if (p <= apexP) {
            const u = p / apexP;
            heightNorm = Math.sin(u * Math.PI * 0.5);
          } else {
            const u = (p - apexP) / (1 - apexP);
            heightNorm = Math.max(0, 1 - u * u * u);
          }
          targetLiftY = heightNorm * JUMP_EXTRA_HEIGHT;

          // 하강 구간에서 Jump 클립도 빠르게 감아 착지 타이밍을 정확히 일치시킴
          const jumpAction = actions.Jump;
          if (jumpAction) {
            const baseScale = (JUMP_CLIP_DURATION - JUMP_CLIP_START_TIME) / Math.max(0.5, airDur);
            jumpAction.timeScale = p > apexP ? baseScale * 1.45 : baseScale * 0.88;
          }

          if (elapsed < 0.34) {
            const stretch = Math.sin((elapsed / 0.34) * Math.PI);
            targetSy = 1 + stretch * 0.13;
            targetSxz = 1 - stretch * 0.065;
            targetPitch = -stretch * 0.08;
            blendRate = 16;
          } else if (p > apexP) {
            // 빠르게 낙하할 때 약간의 수직 스트레치로 속도감 강조
            const dropU = (p - apexP) / (1 - apexP);
            targetSy = 1 + dropU * 0.08;
            targetSxz = 1 - dropU * 0.04;
            targetPitch = dropU * 0.06;
            blendRate = 22;
          } else {
            targetPitch = -0.05 * heightNorm;
            blendRate = 12;
          }
        } else if (elapsed < airDur + 0.24) {
          // 음향 종료 직후 착지 쿠션 스쿼시 후 자연스럽게 원복
          const landT = (elapsed - airDur) / 0.24;
          const cushion = Math.sin(landT * Math.PI);
          targetSy = 1 - cushion * 0.09;
          targetSxz = 1 + cushion * 0.05;
          targetPitch = cushion * 0.04;
          blendRate = 15;
        } else {
          launchStartAtRef.current = null;
        }
      }

      if (
        windupStartAtRef.current !== null ||
        launchStartAtRef.current !== null ||
        Math.abs(wrapGroup.position.y) > 0.001 ||
        Math.abs(wrapGroup.scale.y - 1) > 0.001 ||
        Math.abs(wrapGroup.scale.x - 1) > 0.001 ||
        Math.abs(wrapGroup.rotation.x) > 0.001
      ) {
        const ease = 1 - Math.exp(-blendRate * dt);
        wrapGroup.position.y += (targetLiftY - wrapGroup.position.y) * ease;
        wrapGroup.scale.x += (targetSxz - wrapGroup.scale.x) * ease;
        wrapGroup.scale.y += (targetSy - wrapGroup.scale.y) * ease;
        wrapGroup.scale.z += (targetSxz - wrapGroup.scale.z) * ease;
        wrapGroup.rotation.x += (targetPitch - wrapGroup.rotation.x) * ease;
      }
    }

    // 2. 카메라 기준 수평 이동 (조이스틱 / WASD)
    const inputX = player.input.x;
    const inputY = player.input.y;
    const inputMag = Math.min(1, Math.hypot(inputX, inputY));
    const isMoving = inputMag > 0.12;

    if (isMoving) {
      camera.getWorldDirection(scratch.forward);
      scratch.forward.y = 0;
      if (scratch.forward.lengthSq() > 0.0001) scratch.forward.normalize();
      scratch.right.crossVectors(scratch.forward, scratch.up).normalize();

      scratch.moveDir
        .set(0, 0, 0)
        .addScaledVector(scratch.right, inputX)
        .addScaledVector(scratch.forward, inputY);
      if (scratch.moveDir.lengthSq() > 0.0001) scratch.moveDir.normalize();

      let nextX = root.position.x + scratch.moveDir.x * MOVE_SPEED * inputMag * dt;
      let nextZ = root.position.z + scratch.moveDir.z * MOVE_SPEED * inputMag * dt;

      // 가챠 머신 & 벚꽃 트리 충돌 회피
      for (const obstacle of [GACHA_COLLIDERS.machine, GACHA_COLLIDERS.tree]) {
        const dx = nextX - obstacle.x;
        const dz = nextZ - obstacle.z;
        const dist = Math.hypot(dx, dz);
        if (dist < obstacle.radius && dist > 0.0001) {
          nextX = obstacle.x + (dx / dist) * obstacle.radius;
          nextZ = obstacle.z + (dz / dist) * obstacle.radius;
        }
      }

      // 언덕 경계 제한
      const centerDist = Math.hypot(nextX, nextZ + 0.35);
      if (centerDist > GACHA_COLLIDERS.walkRadius) {
        const scale = GACHA_COLLIDERS.walkRadius / centerDist;
        nextX *= scale;
        nextZ = -0.35 + (nextZ + 0.35) * scale;
      }

      root.position.x = nextX;
      root.position.z = nextZ;

      const targetYaw = Math.atan2(scratch.moveDir.x, scratch.moveDir.z);
      let diff = targetYaw - root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      root.rotation.y += diff * (1 - Math.exp(-TURN_RATE * dt));

      if (!jumpingRef.current) {
        playClip("Run");
      }
    } else if (!jumpingRef.current) {
      playClip(phase === "TURNING" ? "Run" : "Idle");
    }

    // 3. 어떤 위치에서도 정확한 잔디 지형 높이 위에 발이 닿도록 고정!
    root.position.y = getGroundHeight(root.position.x, root.position.z);
    player.position.copy(root.position);
    player.moving = isMoving;

    // 4. 산타 모자가 머리 본 움직임을 그대로 따라가도록 로컬 변환 동기화
    const hat = hatRef.current;
    const headBone = headBoneRef.current;
    const wrap = modelWrapRef.current;
    if (hat && headBone && wrap) {
      wrap.updateWorldMatrix(true, false);
      headBone.updateWorldMatrix(true, false);
      scratch.invRoot.copy(wrap.matrixWorld).invert();
      scratch.headLocalMat.multiplyMatrices(scratch.invRoot, headBone.matrixWorld);
      scratch.headLocalMat.decompose(scratch.headPos, scratch.headQuat, scratch.headScale);
      scratch.hatOffset.copy(HAT_OFFSET_FROM_HEAD).applyQuaternion(scratch.headQuat);
      hat.position.copy(scratch.headPos).add(scratch.hatOffset);
      hat.quaternion.copy(scratch.headQuat).multiply(scratch.hatTiltQuat);
    }
  }, -0.5);

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    const g = grabRef.current!;
    if (g.suppressTap) {
      g.suppressTap = false;
      return;
    }
    if (event.delta <= CLICK_TOLERANCE) tapUsagi();
  };

  return (
    <Fragment>
    <UsagiDustPuffs ref={dustRef} />
    <group
      ref={rootRef}
      position={GACHA_LAYOUT.usagi}
      rotation-y={GACHA_LAYOUT.usagiRotationY}
      onClick={handleClick}
      onPointerDown={handlePointerDown}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      <group ref={poseRef}>
        <group ref={modelWrapRef}>
        <group ref={animRootRef}>
          {/* 원본 리깅 GLB의 정면이 -Z여서 +Z를 향하도록 180도 회전한다. */}
          <group rotation-y={Math.PI}>
            <primitive object={scene} />
          </group>
        </group>
        <group ref={hatRef} scale={HAT_SCALE}>
          <SantaHat />
        </group>
        </group>
      </group>
    </group>
    </Fragment>
  );
}
