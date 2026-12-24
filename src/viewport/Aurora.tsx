import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { AdditiveBlending, BackSide, Color } from "three";
import type { ShaderMaterial } from "three";

const RADIUS = 52;
const HEIGHT = 26;

const VERTEX_SHADER = `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
// 각도에는 정수만 곱해야 한 바퀴를 돌아 이어지는 자리가 보이지 않는다.
const FRAGMENT_SHADER = `
  uniform float uTime;
  uniform vec3 uLow;
  uniform vec3 uHigh;
  varying vec2 vUv;

  void main() {
    float angle = vUv.x * 6.2831853;
    float edge = 0.22 + 0.09 * sin(angle * 3.0 + uTime * 0.12) + 0.05 * sin(angle * 7.0 - uTime * 0.2);
    float above = vUv.y - edge;
    float curtain = smoothstep(0.0, 0.05, above) * exp(-max(above, 0.0) * 5.0);
    float rays = 0.65 + 0.35 * sin(angle * 60.0 + sin(angle * 9.0 + uTime * 0.3) * 4.0);
    float patches = smoothstep(-0.3, 0.9, sin(angle * 2.0 + uTime * 0.05) + 0.4 * sin(angle * 5.0 - uTime * 0.08));
    float strength = curtain * rays * patches * smoothstep(1.0, 0.7, vUv.y) * 0.55;
    gl_FragColor = vec4(mix(uLow, uHigh, clamp(above * 2.5, 0.0, 1.0)) * strength, 1.0);
    #include <colorspace_fragment>
  }
`;

/** 하늘을 두르는 오로라. */
export default function Aurora() {
  const materialRef = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({ uTime: { value: 0 }, uLow: { value: new Color("#5cf2b8") }, uHigh: { value: new Color("#7a6bff") } }),
    [],
  );

  useFrame(({ clock }) => {
    if (materialRef.current) materialRef.current.uniforms.uTime.value = clock.elapsedTime;
  });

  return (
    <mesh position-y={HEIGHT / 2 + 2} raycast={() => null}>
      <cylinderGeometry args={[RADIUS, RADIUS, HEIGHT, 64, 1, true]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={VERTEX_SHADER}
        fragmentShader={FRAGMENT_SHADER}
        uniforms={uniforms}
        side={BackSide}
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
      />
    </mesh>
  );
}
