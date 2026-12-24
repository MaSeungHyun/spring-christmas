import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BufferAttribute } from "three";
import type { Group, Mesh } from "three";
import { HAT_COLOR, SNOW_COLOR } from "@/constants/scene";
import { useSway } from "@/hooks/useSway";
import { bendHat, BRIM, createHatGeometry, HAT_TILT_X, HAT_Y, POMPOM } from "@/models/usagi/santaHatShape";

/** 이보다 적게(m) 출렁이면 모양을 다시 계산하지 않는다. */
const STILL_DISTANCE = 0.0005;

/** 머리 위에 쓰는 산타 모자. 움직이면 끝과 방울이 뒤늦게 따라오며 출렁인다. */
export default function SantaHat() {
  const hatRef = useRef<Group>(null);
  const pompomRef = useRef<Mesh>(null);
  const settled = useRef(false);
  const { geometry, rest } = useMemo(() => {
    const created = createHatGeometry();
    return { geometry: created, rest: Float32Array.from(created.getAttribute("position").array) };
  }, []);
  const sway = useSway(hatRef);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(() => {
    const still = sway.length() < STILL_DISTANCE;
    if (still && settled.current) return;
    settled.current = still;
    const position = geometry.getAttribute("position");
    if (position instanceof BufferAttribute) bendHat(position, rest, sway);
    pompomRef.current?.position.set(POMPOM.x + sway.x, POMPOM.y + sway.y, sway.z);
  });

  return (
    <group ref={hatRef} position-y={HAT_Y} rotation-x={HAT_TILT_X}>
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial color={HAT_COLOR} roughness={0.9} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} castShadow>
        <torusGeometry args={[BRIM.radius, BRIM.thickness, 20, 56]} />
        <meshStandardMaterial color={SNOW_COLOR} roughness={1} />
      </mesh>
      <mesh ref={pompomRef} position={[POMPOM.x, POMPOM.y, 0]} castShadow>
        <sphereGeometry args={[POMPOM.radius, 24, 18]} />
        <meshStandardMaterial color={SNOW_COLOR} roughness={1} />
      </mesh>
    </group>
  );
}
