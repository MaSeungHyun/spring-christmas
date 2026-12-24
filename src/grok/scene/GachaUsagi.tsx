import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAnimations, useCursor, useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { Bone, Euler, LoopOnce, LoopRepeat, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from "three";
import type { Group } from "three";
import { MAX_FRAME_SECONDS } from "@/constants/scene";
import riggedUsagiUrl from "@/grok/assets/usagi_rigged.glb?url";
import { GACHA_COLLIDERS, GACHA_LAYOUT, getGroundHeight } from "@/grok/constants/gachaScene";
import { useGachaStore } from "@/grok/stores/useGachaStore";
import { getUsagiJumpSoundDuration, playUsagiJumpSound } from "@/grok/utils/gachaAudio";
import { isJumpPending, player, resetInput } from "@/lib/player";
import SantaHat from "@/models/usagi/SantaHat";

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
        object.receiveShadow = true;
        if (object.material instanceof MeshStandardMaterial) {
          object.material.roughness = Math.min(object.material.roughness, 0.88);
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

    if ((enteringReveal || tapped) && !jumpingRef.current && jumpTimerRef.current === null) {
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

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, MAX_FRAME_SECONDS);
    const root = rootRef.current;
    if (!root) return;

    // 1. 점프 입력 처리: 0초 소리 시작 → 0.5~1.2초 도움닫기 → 1.2초~음향 종료까지 점프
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
  });

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta <= CLICK_TOLERANCE) tapUsagi();
  };

  return (
    <group
      ref={rootRef}
      position={GACHA_LAYOUT.usagi}
      rotation-y={GACHA_LAYOUT.usagiRotationY}
      onClick={handleClick}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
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
  );
}
