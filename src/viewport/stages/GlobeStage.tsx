import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useCursor } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import { AdditiveBlending, CanvasTexture, Color, SRGBColorSpace } from "three";
import type { Group, Texture } from "three";
import { GOLD_COLOR } from "@/constants/scene";
import {
  BASE,
  DESK_COLOR,
  GLOBE,
  PLATE,
  WOOD_COLOR,
} from "@/constants/globe";
import { useGlobeShake } from "@/hooks/useGlobeShake";
import { createWoodTexture } from "@/lib/woodTexture";
import type { Vector3Tuple } from "@/types/scene";
import { ShadowThrottle } from "@/viewport/AdaptiveQuality";
import GlobeLandscape from "@/viewport/GlobeLandscape";
import GlobeSnow from "@/viewport/GlobeSnow";
import Glow from "@/viewport/Glow";

const DESK_Y = BASE.topY - BASE.height;
/** 책상 너머로 흐릿하게 보이는 불빛. */
const BACKDROP_LIGHTS: readonly { position: Vector3Tuple; color: string; size: number }[] = [
  { position: [-9, 3, -9], color: "#ff8a5c", size: 3.2 },
  { position: [-6, 6.5, -11], color: "#ffc857", size: 2.4 },
  { position: [-3.5, 1.5, -12], color: "#ff5a5f", size: 2 },
  { position: [4.5, 2, -12], color: "#ffc857", size: 2.6 },
  { position: [7, 6, -10], color: "#ff8a5c", size: 3 },
  { position: [10, 2.5, -9], color: "#ff5a5f", size: 2.4 },
];

interface GlobeStageProps {
  children: ReactNode;
}

/** 책상 위의 스노우볼. 잡고 흔들거나 축하하면 안의 눈이 휘몰아친다. */
export default function GlobeStage({ children }: GlobeStageProps) {
  const globeRef = useRef<Group>(null);
  const agitationRef = useRef(0);
  const { grabbed, movingRef, handlePointerDown } = useGlobeShake(globeRef, agitationRef);
  const [hovered, setHovered] = useState(false);
  useCursor(hovered || grabbed, grabbed ? "grabbing" : "grab");
  const woodTexture = useMemo(createWoodTexture, []);

  return (
    <>
      <ShadowThrottle movingRef={movingRef} />
      {/* 책상에 닿은 바닥을 축으로 기울도록 원점을 받침 아래에 둔다. */}
      <group ref={globeRef} position-y={DESK_Y}>
        <group position-y={-DESK_Y}>
          <GlobeLandscape />
          {children}
          <GlobeSnow agitationRef={agitationRef} />
          <Glass onPointerDown={handlePointerDown} onHoverChange={setHovered} />
          <Base woodTexture={woodTexture} />
        </group>
      </group>
      <mesh position-y={DESK_Y} rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[30, 64]} />
        <meshStandardMaterial color={DESK_COLOR} map={woodTexture} roughness={0.5} />
      </mesh>
      {BACKDROP_LIGHTS.map((light) => (
        <Glow key={light.position.join()} {...light} opacity={0.35} />
      ))}
    </>
  );
}

const GLASS_VERTEX_SHADER = `
  varying vec3 vNormal;
  varying vec3 vView;

  void main() {
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-viewPosition.xyz);
    gl_Position = projectionMatrix * viewPosition;
  }
`;
const GLASS_FRAGMENT_SHADER = `
  uniform vec3 uColor;
  varying vec3 vNormal;
  varying vec3 vView;

  float highlight(vec3 direction, float sharpness) {
    vec3 halfway = normalize(normalize(direction) + normalize(vView));
    return pow(max(dot(normalize(vNormal), halfway), 0.0), sharpness);
  }

  void main() {
    float facing = clamp(dot(normalize(vNormal), normalize(vView)), 0.0, 1.0);
    float rim = pow(1.0 - facing, 3.0) * 0.65;
    float shine = highlight(vec3(-0.9, 1.1, 0.5), 260.0) + highlight(vec3(1.3, 0.3, 0.3), 90.0) * 0.25;
    gl_FragColor = vec4(uColor * (rim + shine + 0.02), 1.0);
    #include <colorspace_fragment>
  }
`;

interface GlassProps {
  onPointerDown: (event: ThreeEvent<PointerEvent>) => void;
  onHoverChange: (hovered: boolean) => void;
}

/** 가장자리의 반사와 하이라이트만 더해 그리는 유리. 굴절을 계산하지 않아 휴대폰에서도 가볍다. */
function Glass({ onPointerDown, onHoverChange }: GlassProps) {
  const uniforms = useMemo(() => ({ uColor: { value: new Color("#cfe4ff") } }), []);

  return (
    <mesh
      position-y={GLOBE.centerY}
      renderOrder={1}
      onPointerDown={onPointerDown}
      onPointerOver={(event) => {
        event.stopPropagation();
        onHoverChange(true);
      }}
      onPointerOut={() => onHoverChange(false)}
      onClick={(event) => event.stopPropagation()}
    >
      <sphereGeometry args={[GLOBE.radius, 64, 48]} />
      <shaderMaterial
        vertexShader={GLASS_VERTEX_SHADER}
        fragmentShader={GLASS_FRAGMENT_SHADER}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
      />
    </mesh>
  );
}

interface BaseProps {
  woodTexture: Texture;
}

function Base({ woodTexture }: BaseProps) {
  const plateTexture = useMemo(createPlateTexture, []);
  const slope = (BASE.bottomRadius - BASE.topRadius) / BASE.height;
  const plateTopRadius = BASE.topRadius + slope * PLATE.topOffset + 0.02;

  return (
    <>
      <mesh position-y={BASE.topY - BASE.height / 2} castShadow receiveShadow>
        <cylinderGeometry args={[BASE.topRadius, BASE.bottomRadius, BASE.height, 96]} />
        <meshStandardMaterial color={WOOD_COLOR} map={woodTexture} roughness={0.45} />
      </mesh>
      <mesh position-y={BASE.topY + 0.03} rotation-x={Math.PI / 2} castShadow>
        <torusGeometry args={[BASE.topRadius - 0.06, 0.13, 20, 96]} />
        <meshStandardMaterial color={GOLD_COLOR} metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position-y={BASE.topY - PLATE.topOffset - PLATE.height / 2}>
        <cylinderGeometry
          args={[
            plateTopRadius,
            plateTopRadius + slope * PLATE.height,
            PLATE.height,
            32,
            1,
            true,
            -PLATE.angle / 2,
            PLATE.angle,
          ]}
        />
        <meshStandardMaterial map={plateTexture} metalness={0.25} roughness={0.4} />
      </mesh>
    </>
  );
}

function createPlateTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 236;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = GOLD_COLOR;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = WOOD_COLOR;
    context.lineWidth = 6;
    context.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);
    context.fillStyle = "#4a2314";
    context.font = "italic 600 104px Georgia, serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(PLATE.text, canvas.width / 2, canvas.height / 2 + 6);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
