import { useEffect, useMemo, useRef, useState } from "react";
import { useCursor } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { Color, Matrix4, Quaternion, Vector3 } from "three";
import type { Group, InstancedMesh, Mesh, MeshStandardMaterial, PointLight } from "three";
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
import { player } from "@/lib/player";

const CLICK_TOLERANCE = 5;
const FAIRY_LIGHT_COUNT = 12;
const PROX_FAR = 2.65;
const PROX_NEAR = 1.15;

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
  const startTurn = useGachaStore((state) => state.startTurn);
  const setNearMachine = useGachaStore((state) => state.setNearMachine);
  const [dialHovered, setDialHovered] = useState(false);
  useCursor(dialHovered && phase === "IDLE");

  const machineRef = useRef<Group>(null);
  const dialRef = useRef<Group>(null);
  const flapRef = useRef<Mesh>(null);
  const topCapsulesRef = useRef<InstancedMesh>(null);
  const bottomCapsulesRef = useRef<InstancedMesh>(null);
  const wreathRef = useRef<InstancedMesh>(null);
  const ringGlowRef = useRef<MeshStandardMaterial>(null);
  const bulbRefs = useRef<Array<MeshStandardMaterial | null>>([]);
  const sideBulbRefs = useRef<Array<MeshStandardMaterial | null>>([]);
  const frontLightRef = useRef<PointLight>(null);
  const domeLightRef = useRef<PointLight>(null);
  const dialAngleRef = useRef(0);
  const swirlRef = useRef(0);
  const timeRef = useRef(0);
  const proximityRef = useRef(0);
  const nearFlagRef = useRef(false);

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
    const isTurning = phase === "TURNING";
    const isDropping = phase === "DROPPING";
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
    } else if (insertPulse > 0) {
      swirlRef.current += dt * 3.2;
    } else {
      swirlRef.current *= 0.9999;
    }
    if (dialRef.current) {
      dialRef.current.rotation.z = -dialAngleRef.current;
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
      const baseEmissive =
        phase === "IDLE"
          ? (dialHovered ? 1.1 : 0.34 + Math.sin(t * 3.2) * 0.14) + prox * 0.52
          : 0.12 + prox * 0.22;
      ringGlowRef.current.emissiveIntensity = baseEmissive;
    }

    const glowBase = GACHA_COLORS[timeOfDay].lampGlow * (1 + prox * 0.38);
    bulbRefs.current.forEach((mat, index) => {
      if (!mat) return;
      const wave = 0.76 + 0.24 * Math.sin(t * 3.1 + index * 0.85);
      mat.emissiveIntensity = glowBase * (isTurning ? 1.2 : 1) * wave;
    });
    sideBulbRefs.current.forEach((mat, index) => {
      if (!mat) return;
      const wave = 0.76 + 0.24 * Math.sin(t * 2.8 + index * 1.1 + 0.5);
      mat.emissiveIntensity = glowBase * wave;
    });

    const topMesh = topCapsulesRef.current;
    const bottomMesh = bottomCapsulesRef.current;
    if (topMesh && bottomMesh) {
      DOME_CAPSULE_SEEDS.forEach((seed, index) => {
        const turnSpin = isTurning ? swirlRef.current : 0;
        const bounce = isTurning
          ? Math.abs(Math.sin(t * 10 + seed.id * 1.3)) * 0.12
          : insertPulse * Math.abs(Math.sin(t * 14 + seed.id)) * 0.14;
        const angle = seed.angle + turnSpin * (0.7 + (index % 3) * 0.22);
        const radialScale = isTurning ? 0.92 + Math.sin(t * 8 + seed.id) * 0.1 : 1;
        scratch.pos.set(
          Math.cos(angle) * seed.radiusFromCenter * radialScale,
          DOME_CENTER_Y + seed.layerHeight + bounce,
          Math.sin(angle) * seed.radiusFromCenter * radialScale,
        );
        scratch.spinQuat.setFromAxisAngle(scratch.axisY, seed.rotY + turnSpin * 1.4);
        scratch.xQuat.setFromAxisAngle(scratch.axisX, seed.rotX + (isTurning ? t * 4.5 : 0));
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
      {Array.from({ length: FAIRY_LIGHT_COUNT }, (_, index) => {
        const angle = (index / FAIRY_LIGHT_COUNT) * Math.PI * 2;
        const x = Math.cos(angle) * 0.81;
        const z = Math.sin(angle) * 0.81;
        return (
          <mesh key={index} position={[x, 1.39, z]}>
            <sphereGeometry args={[0.036, 10, 8]} />
            <meshStandardMaterial
              ref={(mat) => {
                bulbRefs.current[index] = mat;
              }}
              color="#fff1cc"
              emissive="#ffcf78"
              emissiveIntensity={GACHA_COLORS[timeOfDay].lampGlow}
              toneMapped={false}
            />
          </mesh>
        );
      })}

      {/* 본체 모서리를 따라 흐르는 따뜻한 마이크로 전구 */}
      {SIDE_BULB_POSITIONS.map((pos, index) => (
        <mesh key={index} position={pos}>
          <sphereGeometry args={[0.028, 8, 8]} />
          <meshStandardMaterial
            ref={(mat) => {
              sideBulbRefs.current[index] = mat;
            }}
            color="#fff1cc"
            emissive="#ffcf78"
            emissiveIntensity={GACHA_COLORS[timeOfDay].lampGlow}
            toneMapped={false}
          />
        </mesh>
      ))}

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
        position={[-0.22, 0.86, 0.65]}
        onClick={handleDialClick}
        onPointerOver={() => setDialHovered(true)}
        onPointerOut={() => setDialHovered(false)}
      >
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
        <group ref={dialRef} position={[0, 0, 0.06]}>
          <mesh castShadow>
            <boxGeometry args={[0.35, 0.078, 0.072]} />
            <meshStandardMaterial
              color={GACHA_COLORS.machineGold}
              roughnessMap={machineTextures.goldRoughnessMap}
              metalness={0.76}
              roughness={0.72}
            />
          </mesh>
          <mesh rotation-x={Math.PI / 2} castShadow>
            <cylinderGeometry args={[0.068, 0.068, 0.085, 20]} />
            <meshStandardMaterial color={GACHA_COLORS.machineCream} roughness={0.42} />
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
