import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, DoubleSide, Matrix4, Quaternion, Vector3 } from "three";
import type { InstancedMesh } from "three";
import { MAX_FRAME_SECONDS } from "@/constants/scene";
import { GACHA_COLORS, GACHA_PARTICLE_COUNTS } from "@/grok/constants/gachaScene";
import { createSakuraPetalGeometry } from "@/grok/scene/sakuraGeometry";
import { useGachaStore } from "@/grok/stores/useGachaStore";

interface PetalState {
  x: number;
  y: number;
  z: number;
  speed: number;
  driftX: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  rx: number;
  ry: number;
  rz: number;
  scale: number;
}

function seededRandom(seed: number): number {
  const v = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/** 하트 홈이 파인 곡면 벚꽃잎이 바람을 타고 우아하게 흩날리는 배경 파티클. */
export default function SakuraPetals() {
  const phase = useGachaStore((state) => state.phase);
  const petalsRef = useRef<InstancedMesh>(null);
  const sparklesRef = useRef<InstancedMesh>(null);

  const petalGeo = useMemo(() => createSakuraPetalGeometry(1.15), []);

  useEffect(() => () => petalGeo.dispose(), [petalGeo]);

  const petals = useMemo<PetalState[]>(
    () =>
      Array.from({ length: GACHA_PARTICLE_COUNTS.sakuraPetals }, (_, i) => ({
        x: (seededRandom(i * 7 + 1) - 0.5) * 13,
        y: seededRandom(i * 7 + 2) * 7.2,
        z: (seededRandom(i * 7 + 3) - 0.5) * 10.5,
        speed: 0.36 + seededRandom(i * 7 + 4) * 0.48,
        driftX: 0.12 + seededRandom(i * 7 + 8) * 0.22,
        swayAmp: 0.32 + seededRandom(i * 7 + 5) * 0.55,
        swayFreq: 0.8 + seededRandom(i * 7 + 6) * 1.15,
        phase: seededRandom(i * 7 + 7) * Math.PI * 2,
        rx: (seededRandom(i * 5 + 3) - 0.5) * 2.4,
        ry: (seededRandom(i * 5 + 4) - 0.5) * 2.1,
        rz: (seededRandom(i * 5 + 5) - 0.5) * 1.8,
        scale: 0.72 + seededRandom(i * 9 + 1) * 0.78,
      })),
    [],
  );

  const sparkles = useMemo<PetalState[]>(
    () =>
      Array.from({ length: GACHA_PARTICLE_COUNTS.sparkles }, (_, i) => ({
        x: (seededRandom(i * 11 + 21) - 0.5) * 10.5,
        y: 0.5 + seededRandom(i * 11 + 22) * 5.0,
        z: (seededRandom(i * 11 + 23) - 0.5) * 8.5 - 1.0,
        speed: 0.12 + seededRandom(i * 11 + 24) * 0.18,
        driftX: 0,
        swayAmp: 0.14,
        swayFreq: 1.2,
        phase: seededRandom(i * 11 + 25) * Math.PI * 2,
        rx: 0,
        ry: 1.0,
        rz: 0,
        scale: 0.55 + seededRandom(i * 11 + 26) * 0.65,
      })),
    [],
  );

  const scratch = useMemo(
    () => ({
      pos: new Vector3(),
      quat: new Quaternion(),
      scale: new Vector3(),
      matrix: new Matrix4(),
      axisX: new Vector3(1, 0, 0),
      axisY: new Vector3(0, 1, 0),
      axisZ: new Vector3(0, 0, 1),
      q1: new Quaternion(),
      q2: new Quaternion(),
      q3: new Quaternion(),
      color: new Color(),
    }),
    [],
  );

  useEffect(() => {
    const mesh = petalsRef.current;
    if (!mesh) return;
    petals.forEach((_, index) => {
      const hex = GACHA_COLORS.petalColors[index % GACHA_COLORS.petalColors.length];
      mesh.setColorAt(index, scratch.color.set(hex));
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [petals, scratch]);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, MAX_FRAME_SECONDS);
    const t = clock.getElapsedTime();
    const breeze = phase === "REVEAL" ? 1.85 : phase === "OPENING" ? 1.45 : 1;

    const petalMesh = petalsRef.current;
    if (petalMesh) {
      petals.forEach((p, index) => {
        p.y -= p.speed * breeze * dt;
        p.x += p.driftX * breeze * dt;
        if (p.y < -0.25) {
          p.y = 6.9;
        }
        if (p.x > 6.8) {
          p.x = -6.8;
        }
        const swayX = Math.sin(t * p.swayFreq + p.phase) * p.swayAmp;
        const swayZ = Math.cos(t * p.swayFreq * 0.85 + p.phase) * p.swayAmp * 0.65;
        scratch.pos.set(p.x + swayX, p.y, p.z + swayZ);
        scratch.q1.setFromAxisAngle(scratch.axisX, t * p.rx + p.phase);
        scratch.q2.setFromAxisAngle(scratch.axisY, t * p.ry + p.phase);
        scratch.q3.setFromAxisAngle(scratch.axisZ, t * p.rz + p.phase * 0.5);
        scratch.quat.multiplyQuaternions(scratch.q1, scratch.q2).multiply(scratch.q3);
        scratch.scale.setScalar(p.scale);
        scratch.matrix.compose(scratch.pos, scratch.quat, scratch.scale);
        petalMesh.setMatrixAt(index, scratch.matrix);
      });
      petalMesh.instanceMatrix.needsUpdate = true;
    }

    const sparkleMesh = sparklesRef.current;
    if (sparkleMesh) {
      sparkles.forEach((s, index) => {
        s.y += s.speed * dt;
        if (s.y > 5.6) s.y = 0.4;
        const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.1 + s.phase));
        scratch.pos.set(s.x, s.y, s.z);
        scratch.quat.setFromAxisAngle(scratch.axisY, t * s.ry + s.phase);
        scratch.scale.setScalar(s.scale * twinkle);
        scratch.matrix.compose(scratch.pos, scratch.quat, scratch.scale);
        sparkleMesh.setMatrixAt(index, scratch.matrix);
      });
      sparkleMesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      <instancedMesh ref={petalsRef} args={[petalGeo, undefined, petals.length]}>
        <meshStandardMaterial roughness={0.76} metalness={0.02} side={DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={sparklesRef} args={[undefined, undefined, sparkles.length]}>
        <octahedronGeometry args={[0.032, 0]} />
        <meshStandardMaterial
          color="#fff1c4"
          emissive="#ffd27a"
          emissiveIntensity={1.35}
          toneMapped={false}
        />
      </instancedMesh>
    </group>
  );
}
