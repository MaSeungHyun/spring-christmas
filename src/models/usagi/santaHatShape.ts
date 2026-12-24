import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Vector3 } from "three";
import type { BufferAttribute } from "three";

/** 캐릭터 원점에서 잰 모자 테두리의 높이와, 눈썹이 보이게 뒤로 젖히는 각도 (라디안). */
export const HAT_Y = 0.34;
export const HAT_TILT_X = -0.12;

/** 이보다 위에 있는 귀는 모자 속이므로 그리지 않는다. 그래야 모자를 머리 크기에 맞출 수 있다. */
export const EAR_CUT_Y = 0.52;

export const BRIM = { radius: 0.37, thickness: 0.075 } as const;
export const POMPOM = { x: 0.44, y: 0.13, radius: 0.095 } as const;

/** 모자의 중심선. z 자리에는 그 높이의 반지름을 넣는다. */
const HAT_PROFILE = [
  new Vector3(0, 0, 0.375),
  new Vector3(0, 0.14, 0.345),
  new Vector3(0.03, 0.29, 0.27),
  new Vector3(0.12, 0.39, 0.18),
  new Vector3(0.26, 0.38, 0.11),
  new Vector3(0.37, 0.27, 0.065),
  new Vector3(0.42, 0.15, 0.04),
];
const LENGTH_SEGMENTS = 48;
const RADIAL_SEGMENTS = 40;

/** 중심선을 따라 굵기가 줄어드는 고리를 이어 끝이 접힌 모자를 만든다. */
export function createHatGeometry(): BufferGeometry {
  const curve = new CatmullRomCurve3(HAT_PROFILE);
  const positions: number[] = [];
  const indices: number[] = [];
  const point = new Vector3();
  const tangent = new Vector3();

  for (let row = 0; row <= LENGTH_SEGMENTS; row += 1) {
    curve.getPoint(row / LENGTH_SEGMENTS, point);
    curve.getTangent(row / LENGTH_SEGMENTS, tangent).setZ(0).normalize();
    for (let column = 0; column < RADIAL_SEGMENTS; column += 1) {
      const angle = (column / RADIAL_SEGMENTS) * Math.PI * 2;
      const side = Math.cos(angle) * point.z;
      positions.push(point.x + tangent.y * side, point.y - tangent.x * side, Math.sin(angle) * point.z);
      if (row === LENGTH_SEGMENTS) continue;
      const current = row * RADIAL_SEGMENTS + column;
      const next = row * RADIAL_SEGMENTS + ((column + 1) % RADIAL_SEGMENTS);
      indices.push(current, current + RADIAL_SEGMENTS, next, next, current + RADIAL_SEGMENTS, next + RADIAL_SEGMENTS);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** 테두리는 머리에 붙여 둔 채, 끝으로 갈수록 크게 `offset`만큼 모자를 민다. */
export function bendHat(position: BufferAttribute, rest: ArrayLike<number>, offset: Vector3) {
  for (let row = 0; row <= LENGTH_SEGMENTS; row += 1) {
    const weight = (row / LENGTH_SEGMENTS) ** 1.6;
    for (let column = 0; column < RADIAL_SEGMENTS; column += 1) {
      const index = row * RADIAL_SEGMENTS + column;
      position.setXYZ(
        index,
        rest[index * 3] + offset.x * weight,
        rest[index * 3 + 1] + offset.y * weight,
        rest[index * 3 + 2] + offset.z * weight,
      );
    }
  }
  position.needsUpdate = true;
}
