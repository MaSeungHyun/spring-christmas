import { useEffect, useMemo } from "react";
import { InstancedBufferAttribute, Matrix4, MeshStandardMaterial, SphereGeometry } from "three";
import type { InstancedMesh } from "three";

export interface BulbInstance {
  x: number;
  y: number;
  z: number;
}

export interface BulbInstances {
  geometry: SphereGeometry;
  material: MeshStandardMaterial;
  /** 전구별 발광 배율(기존 개별 material.emissiveIntensity에 곱하던 pulse 부분에 해당). */
  pulse: InstancedBufferAttribute;
}

const PULSE_ATTRIBUTE = "aEmissivePulse";
const scratchMatrix = new Matrix4();

/**
 * 개별 mesh로 흩어져 있던 작은 전구들을 InstancedMesh 하나로 합치기 위한 지오메트리·재질.
 * 전구마다 다른 반짝임은 인스턴스 속성으로 넘겨 셰이더에서 emissive에 곱한다.
 * 결과적으로 기존 "emissiveIntensity = base * pulse"와 동일한 totalEmissiveRadiance가 된다.
 */
export function useBulbInstances(
  radius: number,
  widthSegments: number,
  heightSegments: number,
  materialProps: ConstructorParameters<typeof MeshStandardMaterial>[0],
  count: number,
): BulbInstances {
  const instances = useMemo(() => {
    const geometry = new SphereGeometry(radius, widthSegments, heightSegments);
    const pulse = new InstancedBufferAttribute(new Float32Array(count).fill(1), 1);
    geometry.setAttribute(PULSE_ATTRIBUTE, pulse);
    const material = new MeshStandardMaterial(materialProps);
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float " + PULSE_ATTRIBUTE + ";\nvarying float vEmissivePulse;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvEmissivePulse = " + PULSE_ATTRIBUTE + ";");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vEmissivePulse;")
        .replace(
          "#include <emissivemap_fragment>",
          "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vEmissivePulse;",
        );
    };
    material.customProgramCacheKey = () => "gacha-bulb-instance-pulse";
    return { geometry, material, pulse };
    // 재질 옵션은 고정 상수이므로 최초 1회만 생성한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [radius, widthSegments, heightSegments, count]);

  useEffect(
    () => () => {
      instances.geometry.dispose();
      instances.material.dispose();
    },
    [instances],
  );

  return instances;
}

/** 회전·스케일 없이 위치만 다른 전구 인스턴스 행렬을 채우고 바운딩 스피어를 갱신한다. */
export function placeBulbInstances(mesh: InstancedMesh | null, bulbs: ReadonlyArray<BulbInstance>): void {
  if (!mesh) return;
  bulbs.forEach((bulb, index) => {
    scratchMatrix.makeTranslation(bulb.x, bulb.y, bulb.z);
    mesh.setMatrixAt(index, scratchMatrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}
