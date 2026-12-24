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

    if ((enteringReveal || tapped) && !jumpingRef.current) {
      jumpingRef.current = true;
      player.airborne = true;
      playClip("Jump", true);
    }
  }, [phase, usagiTapAt, playClip]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, MAX_FRAME_SECONDS);
    const root = rootRef.current;
    if (!root) return;

    // 1. 점프 입력 처리 (스페이스바 / 모바일 점프 버튼)
    if (isJumpPending() && !jumpingRef.current) {
      player.jumpPressedAt = -Infinity;
      jumpingRef.current = true;
      player.airborne = true;
      playClip("Jump", true);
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
