import { GOLD_COLOR } from "@/constants/scene";
import { useSceneStore } from "@/stores/useSceneStore";
import Glow from "@/viewport/Glow";

/** 전구와 함께 켜지고 꺼지는 가로등. */
export default function StreetLamp() {
  const lightsOn = useSceneStore((state) => state.lightsOn);

  return (
    <group>
      <mesh position-y={0.55} castShadow>
        <cylinderGeometry args={[0.025, 0.045, 1.1, 12]} />
        <meshStandardMaterial color="#26282e" metalness={0.5} roughness={0.5} />
      </mesh>
      <mesh position-y={1.2}>
        <cylinderGeometry args={[0.1, 0.07, 0.2, 6]} />
        <meshStandardMaterial color="#fff1cf" emissive={GOLD_COLOR} emissiveIntensity={lightsOn ? 2 : 0} />
      </mesh>
      <mesh position-y={1.35} castShadow>
        <coneGeometry args={[0.15, 0.12, 6]} />
        <meshStandardMaterial color="#26282e" metalness={0.5} roughness={0.5} />
      </mesh>
      {lightsOn && <Glow position={[0, 1.2, 0.1]} color={GOLD_COLOR} size={1.1} opacity={0.5} />}
    </group>
  );
}
