import { useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { useCursor } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { MathUtils, Object3D } from "three";
import type { Group, InstancedMesh } from "three";
import { CONCEPT_SETTINGS } from "@/constants/concepts";
import { usePlayerMovement } from "@/hooks/usePlayerMovement";
import { useSway } from "@/hooks/useSway";
import { player } from "@/lib/player";
import type { Concept } from "@/types/scene";

const COLORS = {
  body: "#8a5a3c",
  scale: "#a8734c",
  face: "#f2d3ac",
  cap: "#2f7d5b",
  mitten: "#3fa07a",
  boot: "#4a3a63",
  berry: "#e0455a",
  dark: "#2b1a14",
} as const;
const SIDES = [-1, 1] as const;
const BODY = { y: 0.86, width: 0.42, height: 0.5 } as const;
/** 솔방울 비늘의 줄 수와 한 줄에 놓는 수. */
const SCALES = { rows: 5, columns: 11 } as const;

/** 걸을 때 흔드는 각도 (라디안)와 1m를 걷는 동안 발을 옮기는 정도. */
const WALK = { leg: 0.85, arm: 0.95, stride: 4.6, bob: 0.05, fullSpeed: 1.4 } as const;
/** 공중에서의 자세 (라디안). */
const AIR = { arm: 2.3, leg: 0.45 } as const;
/** 출렁이는 거리(m)를 고깔이 기우는 각도로 바꾸는 값. */
const CAP_TILT = 1.9;
const BLEND_SPEED = 14;
/** 누른 채 이만큼(픽셀) 넘게 움직였으면 화면을 돌린 것으로 본다. */
const CLICK_TOLERANCE = 5;

interface SoriProps {
  concept: Concept;
  onClick: () => void;
}

/** 이 프로젝트의 오리지널 캐릭터, 솔방울 요정 솔이. 걸으면 팔다리를 흔들고 뛰면 만세를 한다. */
export default function Sori({ concept, onClick }: SoriProps) {
  const groupRef = useRef<Group>(null);
  const bodyRef = useRef<Group>(null);
  const armsRef = useRef<(Group | null)[]>([]);
  const legsRef = useRef<(Group | null)[]>([]);
  const phase = useRef(0);
  const [hovered, setHovered] = useState(false);
  useCursor(hovered);
  usePlayerMovement(groupRef, concept);

  useFrame(({ clock }, delta) => {
    const pace = Math.min(player.speed / WALK.fullSpeed, 1);
    phase.current += player.speed * WALK.stride * delta;
    const swing = Math.sin(phase.current) * pace;

    SIDES.forEach((side, index) => {
      const arm = armsRef.current[index];
      const leg = legsRef.current[index];
      if (arm) {
        // 팔은 같은 쪽 다리와 반대로 흔든다.
        blend(arm, "x", player.airborne ? 0 : -side * swing * WALK.arm, delta);
        blend(arm, "z", side * (player.airborne ? AIR.arm : 0.35), delta);
      }
      if (leg) blend(leg, "x", player.airborne ? side * AIR.leg : side * swing * WALK.leg, delta);
    });

    if (bodyRef.current) {
      const breath = Math.sin(clock.elapsedTime * 2.2) * 0.012;
      bodyRef.current.position.y = player.airborne ? 0 : Math.abs(Math.cos(phase.current)) * pace * WALK.bob;
      bodyRef.current.rotation.z = player.airborne ? 0 : swing * 0.07;
      bodyRef.current.scale.y = 1 + breath * (1 - pace);
    }
  });

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta <= CLICK_TOLERANCE) onClick();
  };

  return (
    <group
      ref={groupRef}
      position={CONCEPT_SETTINGS[concept].usagi}
      onClick={handleClick}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      <group ref={bodyRef}>
        <mesh position-y={BODY.y} scale={[BODY.width, BODY.height, BODY.width]} castShadow>
          <sphereGeometry args={[1, 32, 24]} />
          <meshStandardMaterial color={COLORS.body} roughness={0.9} />
        </mesh>
        <PineScales />
        <Face />
        <Cap />
        <Limbs limbsRef={armsRef} x={0.37} y={0.9} length={0.3} tip={COLORS.mitten} tipScale={[1, 1, 1]} />
      </group>
      <Limbs limbsRef={legsRef} x={0.17} y={0.44} length={0.32} tip={COLORS.boot} tipScale={[1, 0.8, 1.45]} />
    </group>
  );
}

interface LimbsProps {
  limbsRef: RefObject<(Group | null)[]>;
  x: number;
  y: number;
  length: number;
  tip: string;
  tipScale: [number, number, number];
}

/** 좌우 한 쌍의 팔이나 다리. 몸에 붙은 쪽을 축으로 돈다. */
function Limbs({ limbsRef, x, y, length, tip, tipScale }: LimbsProps) {
  return SIDES.map((side, index) => (
    <group
      key={side}
      ref={(limb) => {
        limbsRef.current[index] = limb;
      }}
      position={[side * x, y, 0]}
    >
      <mesh position-y={-length / 2} castShadow>
        <capsuleGeometry args={[0.06, length, 6, 14]} />
        <meshStandardMaterial color={COLORS.body} roughness={0.9} />
      </mesh>
      <mesh position={[0, -length, tipScale[2] > 1 ? 0.04 : 0]} scale={tipScale} castShadow>
        <sphereGeometry args={[0.115, 20, 16]} />
        <meshStandardMaterial color={tip} roughness={0.8} />
      </mesh>
    </group>
  ));
}

/** 몸을 덮은 비늘. 얼굴이 있는 앞쪽 위는 비워 둔다. */
function PineScales() {
  const meshRef = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new Object3D();
    let count = 0;
    for (let row = 0; row < SCALES.rows; row += 1) {
      const tilt = MathUtils.lerp(-0.95, 0.75, row / (SCALES.rows - 1));
      for (let column = 0; column < SCALES.columns; column += 1) {
        const angle = ((column + (row % 2) / 2) / SCALES.columns) * Math.PI * 2;
        const forward = Math.cos(angle);
        if (row > 0 && forward > 0.55) continue;
        dummy.position.set(
          Math.sin(angle) * Math.cos(tilt) * BODY.width,
          BODY.y + Math.sin(tilt) * BODY.height,
          forward * Math.cos(tilt) * BODY.width,
        );
        dummy.rotation.set(0.5, angle, 0, "YXZ");
        dummy.scale.set(0.12, 0.13, 0.045);
        dummy.updateMatrix();
        mesh.setMatrixAt(count, dummy.matrix);
        count += 1;
      }
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, SCALES.rows * SCALES.columns]} castShadow>
      <sphereGeometry args={[1, 14, 10]} />
      <meshStandardMaterial color={COLORS.scale} roughness={0.85} />
    </instancedMesh>
  );
}

function Face() {
  return (
    <group position={[0, 0.95, 0.27]}>
      <mesh scale={[0.27, 0.23, 0.16]}>
        <sphereGeometry args={[1, 28, 20]} />
        <meshStandardMaterial color={COLORS.face} roughness={0.85} />
      </mesh>
      {SIDES.map((side) => (
        <mesh key={side} position={[side * 0.1, 0.03, 0.145]} scale={[0.7, 1, 0.5]}>
          <sphereGeometry args={[0.035, 14, 12]} />
          <meshStandardMaterial color={COLORS.dark} roughness={0.3} />
        </mesh>
      ))}
      <mesh position={[0, -0.02, 0.165]}>
        <sphereGeometry args={[0.032, 14, 12]} />
        <meshStandardMaterial color={COLORS.berry} roughness={0.5} />
      </mesh>
      <mesh position={[0, -0.075, 0.142]} rotation-z={Math.PI}>
        <torusGeometry args={[0.045, 0.01, 8, 18, Math.PI]} />
        <meshStandardMaterial color={COLORS.dark} roughness={0.6} />
      </mesh>
    </group>
  );
}

/** 끝에 빨간 열매가 달린 초록 고깔. 움직이면 끝이 뒤늦게 따라온다. */
function Cap() {
  const anchorRef = useRef<Group>(null);
  const coneRef = useRef<Group>(null);
  const sway = useSway(anchorRef);

  useFrame(() => {
    coneRef.current?.rotation.set(sway.z * CAP_TILT, 0, -sway.x * CAP_TILT);
  });

  return (
    <group ref={anchorRef} position={[0, 1.2, -0.03]} rotation-x={-0.12}>
      <group ref={coneRef}>
        <mesh position-y={0.2} castShadow>
          <coneGeometry args={[0.31, 0.48, 28]} />
          <meshStandardMaterial color={COLORS.cap} roughness={0.9} />
        </mesh>
        <mesh position-y={0.46} castShadow>
          <sphereGeometry args={[0.07, 18, 14]} />
          <meshStandardMaterial color={COLORS.berry} roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}

function blend(limb: Group, axis: "x" | "z", angle: number, delta: number) {
  limb.rotation[axis] = MathUtils.damp(limb.rotation[axis], angle, BLEND_SPEED, delta);
}
