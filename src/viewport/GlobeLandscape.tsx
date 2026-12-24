import { GLOBE_FLOOR_RADIUS, GLOBE_LAMP, GLOBE_MOUNDS, GLOBE_PINES } from "@/constants/globe";
import { SNOW_COLOR, TRUNK_COLOR } from "@/constants/scene";
import StreetLamp from "@/models/StreetLamp";
import { SMALL_TIER_GEOMETRIES } from "@/models/treeGeometry";

/** 유리구 안의 눈밭과 언덕, 작은 나무, 가로등. */
export default function GlobeLandscape() {
  return (
    <>
      <mesh position-y={-0.06} receiveShadow>
        <cylinderGeometry args={[GLOBE_FLOOR_RADIUS, GLOBE_FLOOR_RADIUS, 0.12, 64]} />
        <meshStandardMaterial color={SNOW_COLOR} roughness={1} />
      </mesh>
      {GLOBE_MOUNDS.map(({ x, z, radius, height }) => (
        <mesh key={x} position={[x, 0, z]} scale={[radius, height, radius]} receiveShadow>
          <sphereGeometry args={[1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color={SNOW_COLOR} roughness={1} />
        </mesh>
      ))}
      {GLOBE_PINES.map(({ x, z, scale }) => (
        <group key={x} position={[x, 0, z]} scale={scale}>
          <mesh position-y={0.35} castShadow>
            <cylinderGeometry args={[0.2, 0.26, 0.7, 12]} />
            <meshStandardMaterial color={TRUNK_COLOR} roughness={0.9} />
          </mesh>
          {SMALL_TIER_GEOMETRIES.map((geometry) => (
            <mesh key={geometry.uuid} geometry={geometry} castShadow receiveShadow dispose={null}>
              <meshStandardMaterial vertexColors roughness={0.9} />
            </mesh>
          ))}
        </group>
      ))}
      <group position={[GLOBE_LAMP.x, 0, GLOBE_LAMP.z]}>
        <StreetLamp />
      </group>
    </>
  );
}
