import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, DoubleSide, MathUtils, Object3D } from "three";
import type { InstancedMesh } from "three";
import {
  CONFETTI_COLORS,
  CONFETTI_COUNT,
  CONFETTI_GRAVITY,
  CONFETTI_MAX_FALL_SPEED,
  CONFETTI_ORIGIN_Y,
  CONFETTI_SPEED,
} from "@/constants/celebration";
import { MAX_FRAME_SECONDS } from "@/constants/scene";
import { useCelebrationEffect } from "@/hooks/useCelebrationEffect";
import { player } from "@/lib/player";

/** 축하할 때마다 캐릭터 위에서 터지는 종이 폭죽. */
export default function Confetti() {
  const meshRef = useRef<InstancedMesh>(null);
  const pieces = useMemo(createPieces, []);
  const dummy = useMemo(() => new Object3D(), []);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const color = new Color();
    for (let index = 0; index < CONFETTI_COUNT; index += 1) {
      mesh.setColorAt(index, color.set(CONFETTI_COLORS[index % CONFETTI_COLORS.length]));
    }
  }, []);

  useCelebrationEffect(() => {
    pieces.forEach(launch);
    if (meshRef.current) meshRef.current.visible = true;
  });

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh?.visible) return;
    const seconds = Math.min(delta, MAX_FRAME_SECONDS);
    let flying = false;

    pieces.forEach((piece, index) => {
      if (piece.y > 0) {
        piece.velocityY = Math.max(piece.velocityY - CONFETTI_GRAVITY * seconds, -CONFETTI_MAX_FALL_SPEED);
        piece.x += piece.velocityX * seconds;
        piece.y += piece.velocityY * seconds;
        piece.z += piece.velocityZ * seconds;
        piece.angle += piece.spin * seconds;
        flying = true;
      }
      dummy.position.set(piece.x, piece.y, piece.z);
      dummy.rotation.set(piece.angle, piece.angle * 0.7, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });

    mesh.instanceMatrix.needsUpdate = true;
    // 모두 바닥에 닿으면 치우고, 다음 축하까지 계산을 쉰다.
    if (!flying) mesh.visible = false;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, CONFETTI_COUNT]} visible={false} frustumCulled={false}>
      <planeGeometry args={[0.07, 0.11]} />
      <meshBasicMaterial side={DoubleSide} />
    </instancedMesh>
  );
}

interface Piece {
  x: number;
  y: number;
  z: number;
  velocityX: number;
  velocityY: number;
  velocityZ: number;
  angle: number;
  spin: number;
}

function createPieces(): Piece[] {
  return Array.from({ length: CONFETTI_COUNT }, () => ({
    x: 0,
    y: 0,
    z: 0,
    velocityX: 0,
    velocityY: 0,
    velocityZ: 0,
    angle: 0,
    spin: 0,
  }));
}

function launch(piece: Piece) {
  piece.x = player.position.x;
  piece.y = player.position.y + CONFETTI_ORIGIN_Y;
  piece.z = player.position.z;
  piece.velocityX = MathUtils.randFloatSpread(CONFETTI_SPEED.side);
  piece.velocityY = MathUtils.randFloat(CONFETTI_SPEED.upMin, CONFETTI_SPEED.upMax);
  piece.velocityZ = MathUtils.randFloatSpread(CONFETTI_SPEED.side);
  piece.angle = MathUtils.randFloat(0, Math.PI * 2);
  piece.spin = MathUtils.randFloat(3, 9);
}
