import { useRef, useState } from "react";
import { useCursor } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { MathUtils } from "three";
import type { Group } from "three";
import type { Gift } from "@/types/scene";

const RIBBON_WIDTH = 0.1;
/** 리본이 상자 면과 겹쳐 깜빡이지 않도록 살짝 띄운다. */
const RIBBON_OFFSET = 0.02;
const LID = { height: 0.12, overhang: 0.05 } as const;
/** 열린 뚜껑이 떠오르는 높이와 뒤로 젖혀지는 각도, 움직이는 빠르기. */
const OPEN = { lift: 0.3, angle: -0.9, speed: 5 } as const;

interface GiftBoxProps extends Omit<Gift, "id"> {
  opened?: boolean;
  onOpen?: () => void;
}

export default function GiftBox({ position, rotationY, size, color, ribbonColor, opened = false, onOpen }: GiftBoxProps) {
  const [width, height, depth] = size;
  const bodyHeight = height - LID.height;
  const lidRef = useRef<Group>(null);
  const [hovered, setHovered] = useState(false);
  useCursor(hovered && onOpen !== undefined);

  useFrame((_, delta) => {
    const lid = lidRef.current;
    if (!lid) return;
    lid.position.y = MathUtils.damp(lid.position.y, bodyHeight + (opened ? OPEN.lift : 0), OPEN.speed, delta);
    lid.rotation.x = MathUtils.damp(lid.rotation.x, opened ? OPEN.angle : 0, OPEN.speed, delta);
  });

  return (
    <group
      position={position}
      rotation-y={rotationY}
      onClick={
        onOpen &&
        ((event) => {
          event.stopPropagation();
          onOpen();
        })
      }
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      <group position-y={bodyHeight / 2}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[width, bodyHeight, depth]} />
          <meshStandardMaterial color={color} roughness={0.6} />
        </mesh>
        <Ribbon width={width} height={bodyHeight - RIBBON_OFFSET} depth={depth} color={ribbonColor} />
      </group>
      {/* 뒤쪽 모서리를 축으로 젖혀지도록 원점을 상자 뒤에 둔다. */}
      <group ref={lidRef} position={[0, bodyHeight, -depth / 2]}>
        <group position={[0, LID.height / 2, depth / 2]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[width + LID.overhang, LID.height, depth + LID.overhang]} />
            <meshStandardMaterial color={color} roughness={0.6} />
          </mesh>
          <Ribbon width={width + LID.overhang} height={LID.height} depth={depth + LID.overhang} color={ribbonColor} />
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              position={[side * 0.09, LID.height / 2 + 0.07, 0]}
              rotation-z={side * -0.6}
              scale={[1, 0.7, 0.6]}
              castShadow
            >
              <torusGeometry args={[0.09, 0.028, 10, 24]} />
              <meshStandardMaterial color={ribbonColor} roughness={0.4} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}

interface RibbonProps {
  width: number;
  height: number;
  depth: number;
  color: string;
}

function Ribbon({ width, height, depth, color }: RibbonProps) {
  return (
    <>
      <mesh>
        <boxGeometry args={[RIBBON_WIDTH, height + RIBBON_OFFSET, depth + RIBBON_OFFSET]} />
        <meshStandardMaterial color={color} roughness={0.4} />
      </mesh>
      <mesh>
        <boxGeometry args={[width + RIBBON_OFFSET, height + RIBBON_OFFSET, RIBBON_WIDTH]} />
        <meshStandardMaterial color={color} roughness={0.4} />
      </mesh>
    </>
  );
}
