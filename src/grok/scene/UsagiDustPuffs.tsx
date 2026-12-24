import { useEffect, useImperativeHandle, useMemo, useRef } from "react";
import type { Ref } from "react";
import { useFrame } from "@react-three/fiber";
import { IcosahedronGeometry, Mesh, MeshBasicMaterial } from "three";
import type { Group } from "three";
import { MAX_FRAME_SECONDS } from "@/constants/scene";

const PUFF_COUNT = 16;
const PUFF_COLOR = "#f3e6e2";

export interface UsagiDustPuffsHandle {
  /** (x, y, z) 바닥 근처에 먼지 구름을 터뜨린다. intensity 0~1.4 (충격 속도에 비례). */
  burst: (x: number, y: number, z: number, intensity: number) => void;
}

interface Puff {
  active: boolean;
  age: number;
  life: number;
  vx: number;
  vy: number;
  vz: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
}

/** 우사기가 떨어질 때 바닥에 퍼지는 만화풍 먼지 구름. 고정 풀을 재사용하며 프레임마다 새로 할당하지 않는다. */
export default function UsagiDustPuffs({ ref }: { ref?: Ref<UsagiDustPuffsHandle> }) {
  const groupRef = useRef<Group>(null);
  const geometry = useMemo(() => new IcosahedronGeometry(1, 1), []);
  const puffs = useMemo<Puff[]>(
    () =>
      Array.from({ length: PUFF_COUNT }, () => ({
        active: false,
        age: 0,
        life: 0.7,
        vx: 0,
        vy: 0,
        vz: 0,
        startScale: 0.05,
        endScale: 0.2,
        baseOpacity: 0.8,
      })),
    [],
  );
  const cursorRef = useRef(0);

  useEffect(
    () => () => {
      geometry.dispose();
    },
    [geometry],
  );

  useImperativeHandle(
    ref,
    () => ({
      burst: (x, y, z, intensity) => {
        const group = groupRef.current;
        if (!group) return;
        const k = Math.max(0.15, Math.min(1.4, intensity));
        const count = Math.max(4, Math.min(PUFF_COUNT, Math.round(5 + k * 8)));
        const baseAngle = Math.random() * Math.PI * 2;
        for (let i = 0; i < count; i += 1) {
          const idx = cursorRef.current;
          cursorRef.current = (cursorRef.current + 1) % PUFF_COUNT;
          const puff = puffs[idx];
          const mesh = group.children[idx] as Mesh | undefined;
          if (!puff || !mesh) continue;
          const angle = baseAngle + (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
          const speed = (0.55 + Math.random() * 0.5) * (0.55 + k * 0.75);
          puff.active = true;
          puff.age = 0;
          puff.life = 0.65 + Math.random() * 0.15 + k * 0.08;
          puff.vx = Math.cos(angle) * speed;
          puff.vz = Math.sin(angle) * speed;
          puff.vy = 0.35 + Math.random() * 0.45 + k * 0.35;
          puff.startScale = 0.05 + k * 0.03;
          puff.endScale = (0.16 + Math.random() * 0.08) * (0.7 + k * 0.7);
          puff.baseOpacity = 0.55 + Math.min(0.3, k * 0.25);
          const r0 = 0.08 + Math.random() * 0.1;
          mesh.position.set(x + Math.cos(angle) * r0, y + Math.random() * 0.05, z + Math.sin(angle) * r0);
          mesh.scale.setScalar(puff.startScale);
          mesh.visible = true;
          const mat = mesh.material as MeshBasicMaterial;
          mat.opacity = puff.baseOpacity;
        }
      },
    }),
    [puffs],
  );

  useFrame((_, rawDelta) => {
    const group = groupRef.current;
    if (!group) return;
    const dt = Math.min(rawDelta, MAX_FRAME_SECONDS);
    const drag = Math.exp(-3.4 * dt);
    for (let i = 0; i < PUFF_COUNT; i += 1) {
      const puff = puffs[i];
      if (!puff.active) continue;
      const mesh = group.children[i] as Mesh | undefined;
      if (!mesh) continue;
      puff.age += dt;
      const u = puff.age / puff.life;
      if (u >= 1) {
        puff.active = false;
        mesh.visible = false;
        continue;
      }
      puff.vx *= drag;
      puff.vz *= drag;
      puff.vy = puff.vy * drag - 0.25 * dt;
      mesh.position.x += puff.vx * dt;
      mesh.position.y += Math.max(-0.05, puff.vy) * dt;
      mesh.position.z += puff.vz * dt;
      const grow = 1 - Math.pow(1 - u, 2.2);
      mesh.scale.setScalar(puff.startScale + (puff.endScale - puff.startScale) * grow);
      const fade = u < 0.25 ? 1 : 1 - (u - 0.25) / 0.75;
      (mesh.material as MeshBasicMaterial).opacity = puff.baseOpacity * fade * fade;
    }
  });

  return (
    <group ref={groupRef}>
      {puffs.map((_, i) => (
        <mesh key={i} geometry={geometry} visible={false} renderOrder={2}>
          <meshBasicMaterial color={PUFF_COLOR} transparent opacity={0.8} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}
