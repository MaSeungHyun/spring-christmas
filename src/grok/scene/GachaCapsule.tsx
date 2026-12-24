import { useEffect, useMemo, useRef, useState } from "react";
import { useCursor } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { DoubleSide, Matrix4, Quaternion, Vector3 } from "three";
import type { Group, InstancedMesh, MeshStandardMaterial } from "three";
import { MAX_FRAME_SECONDS } from "@/constants/scene";
import { CAPSULE_PALETTE_MAP } from "@/grok/constants/gachaGifts";
import { GACHA_COLORS, GACHA_LAYOUT, GACHA_PARTICLE_COUNTS, getGroundHeight } from "@/grok/constants/gachaScene";
import { createSakuraPetalGeometry } from "@/grok/scene/sakuraGeometry";
import { useGachaStore } from "@/grok/stores/useGachaStore";

const CLICK_TOLERANCE = 5;
const CAPSULE_RADIUS = 0.27;

interface BurstParticleSeed {
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  scale: number;
}

function makeBurstSeeds(count: number, offset: number): BurstParticleSeed[] {
  const rand = (n: number) => {
    const v = Math.sin((n + offset) * 91.345 + 17.123) * 43758.5453;
    return v - Math.floor(v);
  };
  return Array.from({ length: count }, (_, i) => {
    const theta = rand(i * 3 + 1) * Math.PI * 2;
    const speed = 1.2 + rand(i * 3 + 2) * 2.1;
    const upward = 1.4 + rand(i * 3 + 3) * 2.2;
    return {
      vx: Math.cos(theta) * speed,
      vy: upward,
      vz: Math.sin(theta) * speed,
      rx: (rand(i * 5 + 1) - 0.5) * 6,
      ry: (rand(i * 5 + 2) - 0.5) * 6,
      scale: 0.8 + rand(i * 7 + 3) * 0.8,
    };
  });
}

/** 배출된 가챠 캡슐과 3박자 개봉 연출, 그리고 솟아오르는 미니 선물·벚꽃/별 폭죽. */
export default function GachaCapsule() {
  const phase = useGachaStore((state) => state.phase);
  const activeGift = useGachaStore((state) => state.activeGift);
  const startOpen = useGachaStore((state) => state.startOpen);
  const [hovered, setHovered] = useState(false);
  useCursor(hovered && phase === "DROPPING");

  const rootRef = useRef<Group>(null);
  const topHalfRef = useRef<Group>(null);
  const bottomHalfRef = useRef<Group>(null);
  const seamGlowRef = useRef<MeshStandardMaterial>(null);
  const spotRingRef = useRef<MeshStandardMaterial>(null);
  const beamGroupRef = useRef<Group>(null);
  const giftRef = useRef<Group>(null);
  const burstPetalsRef = useRef<InstancedMesh>(null);
  const burstStarsRef = useRef<InstancedMesh>(null);
  const phaseTimeRef = useRef(0);
  const prevPhaseRef = useRef(phase);
  // REVEAL이 아닐 때 폭죽 인스턴스를 한 번 숨긴 뒤에는 매 프레임 다시 쓰지 않는다.
  const burstHiddenRef = useRef(false);

  const petalGeo = useMemo(() => createSakuraPetalGeometry(1.1), []);
  useEffect(() => () => petalGeo.dispose(), [petalGeo]);

  const petalSeeds = useMemo(() => makeBurstSeeds(GACHA_PARTICLE_COUNTS.burstPetals, 11), []);
  const starSeeds = useMemo(() => makeBurstSeeds(GACHA_PARTICLE_COUNTS.burstStars, 57), []);

  const scratch = useMemo(
    () => ({
      pos: new Vector3(),
      quat: new Quaternion(),
      scale: new Vector3(),
      matrix: new Matrix4(),
      axisX: new Vector3(1, 0, 0),
      axisY: new Vector3(0, 1, 0),
      q1: new Quaternion(),
      q2: new Quaternion(),
      startPos: new Vector3(...GACHA_LAYOUT.capsuleStart),
      restPos: new Vector3(...GACHA_LAYOUT.capsuleRest),
      openPos: new Vector3(...GACHA_LAYOUT.capsuleOpen),
    }),
    [],
  );

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, MAX_FRAME_SECONDS);
    if (prevPhaseRef.current !== phase) {
      prevPhaseRef.current = phase;
      phaseTimeRef.current = 0;
    } else {
      phaseTimeRef.current += dt;
    }
    const pt = phaseTimeRef.current;

    const root = rootRef.current;
    const topHalf = topHalfRef.current;
    const bottomHalf = bottomHalfRef.current;
    if (!root || !topHalf || !bottomHalf) return;

    if (phase === "DROPPING") {
      const dropProgress = Math.min(1, pt / 0.72);
      const eased = 1 - Math.pow(1 - dropProgress, 3);
      scratch.pos.lerpVectors(scratch.startPos, scratch.restPos, eased);
      const arc = Math.sin(dropProgress * Math.PI) * 0.42;
      const hover = dropProgress >= 1 ? Math.sin(pt * 3.8) * 0.055 : 0;
      root.position.set(scratch.pos.x, scratch.pos.y + arc + hover, scratch.pos.z);
      root.rotation.set(dropProgress < 1 ? eased * Math.PI * 2 : 0, pt * 1.1, 0);
      root.scale.setScalar(1 + (hovered ? 0.08 : 0));

      topHalf.position.set(0, 0, 0);
      topHalf.rotation.set(0, 0, 0);
      bottomHalf.position.set(0, 0, 0);
      bottomHalf.rotation.set(0, 0, 0);

      if (seamGlowRef.current) seamGlowRef.current.emissiveIntensity = 0.55 + Math.sin(pt * 5.2) * 0.28;
      if (spotRingRef.current) spotRingRef.current.emissiveIntensity = 0.72 + Math.sin(pt * 4.5) * 0.28;
      if (beamGroupRef.current) beamGroupRef.current.scale.setScalar(0.001);
      if (giftRef.current) giftRef.current.scale.setScalar(0.001);
    } else if (phase === "OPENING") {
      const lift = Math.min(1, pt / 0.42);
      const liftEase = 1 - Math.pow(1 - lift, 3);
      scratch.pos.lerpVectors(scratch.restPos, scratch.openPos, liftEase);

      const shakeAmt = pt > 0.3 ? Math.min(1, (pt - 0.3) / 1.1) : 0;
      const freq = 18 + shakeAmt * 26;
      const wobbleX = Math.sin(pt * freq) * 0.14 * shakeAmt;
      const wobbleZ = Math.cos(pt * freq * 1.15) * 0.2 * shakeAmt;
      const pulseScale = 1 + shakeAmt * 0.22 + (pt > 1.25 ? Math.sin((pt - 1.25) * 18) * 0.1 : 0);

      root.position.set(scratch.pos.x + wobbleX * 0.25, scratch.pos.y, scratch.pos.z);
      root.rotation.set(wobbleX, pt * 2.2, wobbleZ);
      root.scale.setScalar(pulseScale);

      const seamSplit = shakeAmt * 0.055;
      topHalf.position.set(0, seamSplit, 0);
      bottomHalf.position.set(0, -seamSplit, 0);

      if (seamGlowRef.current) seamGlowRef.current.emissiveIntensity = 0.9 + shakeAmt * 1.85;
      if (beamGroupRef.current) {
        const beamScale = Math.max(0.001, shakeAmt * 1.3);
        beamGroupRef.current.scale.setScalar(beamScale);
        beamGroupRef.current.rotation.z = pt * 1.5;
      }
      if (giftRef.current) giftRef.current.scale.setScalar(0.001);
    } else if (phase === "REVEAL") {
      root.position.copy(scratch.openPos);
      root.rotation.set(0, 0, 0);
      root.scale.setScalar(1);

      const split = Math.min(1, pt / 0.55);
      const splitEase = 1 - Math.pow(1 - split, 3);
      topHalf.position.set(-0.62 * splitEase, 0.72 * splitEase, -0.3 * splitEase);
      topHalf.rotation.set(-0.4 * splitEase, 0, 0.65 * splitEase);
      bottomHalf.position.set(0.42 * splitEase, -0.58 * splitEase, -0.25 * splitEase);
      bottomHalf.rotation.set(0.35 * splitEase, 0, -0.45 * splitEase);

      if (seamGlowRef.current) seamGlowRef.current.emissiveIntensity = Math.max(0.2, 1.8 * (1 - splitEase));
      if (beamGroupRef.current) {
        beamGroupRef.current.scale.setScalar(Math.max(0.001, (1 - splitEase * 0.6) * 1.35));
        beamGroupRef.current.rotation.z = pt * 0.6;
      }

      if (giftRef.current) {
        const pop = Math.min(1, pt / 0.48);
        const overshoot = 1 + Math.sin(pop * Math.PI) * 0.22;
        const scale = pop * overshoot;
        giftRef.current.scale.setScalar(Math.max(0.001, scale));
        giftRef.current.position.y = 0.08 + Math.sin(pt * 3.1) * 0.055;
        giftRef.current.rotation.y = pt * 1.15;
      }
    }

    const updateBurst = (mesh: InstancedMesh | null, seeds: BurstParticleSeed[]) => {
      if (!mesh) return;
      const active = phase === "REVEAL";
      seeds.forEach((seed, index) => {
        if (!active) {
          scratch.scale.setScalar(0.0001);
          scratch.pos.set(0, -10, 0);
          scratch.matrix.compose(scratch.pos, scratch.quat, scratch.scale);
          mesh.setMatrixAt(index, scratch.matrix);
          return;
        }
        const age = Math.min(pt, 3.4);
        const gravity = 2.4;
        scratch.pos.set(
          scratch.openPos.x + seed.vx * age * 0.72,
          scratch.openPos.y + seed.vy * age * 0.75 - 0.5 * gravity * age * age * 0.52,
          scratch.openPos.z + seed.vz * age * 0.72,
        );
        scratch.q1.setFromAxisAngle(scratch.axisX, seed.rx * age);
        scratch.q2.setFromAxisAngle(scratch.axisY, seed.ry * age);
        scratch.quat.multiplyQuaternions(scratch.q1, scratch.q2);
        const fade = Math.max(0.001, 1 - age / 3.4);
        scratch.scale.setScalar(seed.scale * fade);
        scratch.matrix.compose(scratch.pos, scratch.quat, scratch.scale);
        mesh.setMatrixAt(index, scratch.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };

    if (phase === "REVEAL") {
      burstHiddenRef.current = false;
      updateBurst(burstPetalsRef.current, petalSeeds);
      updateBurst(burstStarsRef.current, starSeeds);
    } else if (!burstPetalsRef.current || !burstStarsRef.current) {
      // 캡슐이 사라져 폭죽 메시가 언마운트되면, 다음에 다시 나타날 때 새로 숨겨야 한다.
      burstHiddenRef.current = false;
    } else if (!burstHiddenRef.current) {
      updateBurst(burstPetalsRef.current, petalSeeds);
      updateBurst(burstStarsRef.current, starSeeds);
      burstHiddenRef.current = true;
    }
  });

  if (phase !== "DROPPING" && phase !== "OPENING" && phase !== "REVEAL") return null;
  if (!activeGift) return null;

  const palette = CAPSULE_PALETTE_MAP[activeGift.colorId];

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta <= CLICK_TOLERANCE && phase === "DROPPING") {
      startOpen();
    }
  };

  return (
    <group>
      {/* 바닥 스포트라이트 링 */}
      {phase === "DROPPING" && (
        <mesh position={[GACHA_LAYOUT.capsuleRest[0], getGroundHeight(GACHA_LAYOUT.capsuleRest[0], GACHA_LAYOUT.capsuleRest[2]) + 0.015, GACHA_LAYOUT.capsuleRest[2]]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.34, 0.44, 36]} />
          <meshStandardMaterial
            ref={spotRingRef}
            color="#ffe09e"
            emissive="#ffcb69"
            emissiveIntensity={0.75}
            transparent
            opacity={0.78}
          />
        </mesh>
      )}

      <group
        ref={rootRef}
        position={GACHA_LAYOUT.capsuleRest}
        onClick={handleClick}
        onPointerOver={() => setHovered(true)}
        onPointerOut={() => setHovered(false)}
      >
        <group ref={topHalfRef}>
          <mesh castShadow>
            <sphereGeometry args={[CAPSULE_RADIUS, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshPhysicalMaterial
              color={palette.shellHex}
              transparent
              opacity={0.62}
              roughness={0.14}
              clearcoat={0.85}
              clearcoatRoughness={0.14}
            />
          </mesh>
          <mesh rotation-x={Math.PI / 2}>
            <torusGeometry args={[CAPSULE_RADIUS, 0.022, 12, 32]} />
            <meshStandardMaterial
              ref={seamGlowRef}
              color={GACHA_COLORS.machineGold}
              emissive="#ffcb69"
              emissiveIntensity={0.6}
              metalness={0.68}
              roughness={0.24}
              toneMapped={false}
            />
          </mesh>
        </group>

        <group ref={bottomHalfRef}>
          <mesh castShadow>
            <sphereGeometry args={[CAPSULE_RADIUS, 32, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
            <meshPhysicalMaterial color={palette.accentHex} roughness={0.26} clearcoat={0.6} clearcoatRoughness={0.22} />
          </mesh>
        </group>

        {/* 은은한 빛줄기 이펙트 */}
        <group ref={beamGroupRef} scale={0.001}>
          {Array.from({ length: 6 }, (_, index) => (
            <mesh key={index} rotation-z={(index / 6) * Math.PI}>
              <planeGeometry args={[0.12, 1.5]} />
              <meshBasicMaterial color={index % 2 === 0 ? "#ffe3a8" : "#ffc9da"} transparent opacity={0.3} depthWrite={false} />
            </mesh>
          ))}
        </group>

        {/* 캡슐 안에서 솟아오르는 3D 미니 선물 상자 */}
        <group ref={giftRef} scale={0.001}>
          <mesh castShadow>
            <boxGeometry args={[0.35, 0.29, 0.35]} />
            <meshStandardMaterial color={palette.shellHex} roughness={0.44} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.37, 0.3, 0.068]} />
            <meshStandardMaterial color={GACHA_COLORS.machineGold} metalness={0.58} roughness={0.28} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.068, 0.3, 0.37]} />
            <meshStandardMaterial color={GACHA_COLORS.machineGold} metalness={0.58} roughness={0.28} />
          </mesh>
          <mesh position={[-0.075, 0.19, 0]} rotation-z={0.55}>
            <torusGeometry args={[0.06, 0.02, 10, 20]} />
            <meshStandardMaterial color={GACHA_COLORS.machineGold} metalness={0.65} roughness={0.24} />
          </mesh>
          <mesh position={[0.075, 0.19, 0]} rotation-z={-0.55}>
            <torusGeometry args={[0.06, 0.02, 10, 20]} />
            <meshStandardMaterial color={GACHA_COLORS.machineGold} metalness={0.65} roughness={0.24} />
          </mesh>
        </group>
      </group>

      {/* 폭발 시 흩날리는 하트 홈 벚꽃잎 & 별 */}
      <instancedMesh ref={burstPetalsRef} args={[petalGeo, undefined, petalSeeds.length]}>
        <meshStandardMaterial color="#f8b7cb" roughness={0.72} side={DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={burstStarsRef} args={[undefined, undefined, starSeeds.length]}>
        <octahedronGeometry args={[0.055, 0]} />
        <meshStandardMaterial
          color="#ffe5a3"
          emissive="#ffcb69"
          emissiveIntensity={1.4}
          toneMapped={false}
        />
      </instancedMesh>
    </group>
  );
}
