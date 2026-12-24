import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Shape, ShapeGeometry } from "three";

/** 끝이 하트처럼 살짝 파이고 완만한 곡면을 가진 벚꽃잎 지오메트리. */
export function createSakuraPetalGeometry(scale = 1): ShapeGeometry {
  const shape = new Shape();
  shape.moveTo(0, -0.048 * scale);
  shape.bezierCurveTo(
    0.048 * scale,
    -0.032 * scale,
    0.056 * scale,
    0.025 * scale,
    0.026 * scale,
    0.054 * scale,
  );
  shape.quadraticCurveTo(0.01 * scale, 0.058 * scale, 0, 0.038 * scale);
  shape.quadraticCurveTo(-0.01 * scale, 0.058 * scale, -0.026 * scale, 0.054 * scale);
  shape.bezierCurveTo(
    -0.056 * scale,
    0.025 * scale,
    -0.048 * scale,
    -0.032 * scale,
    0,
    -0.048 * scale,
  );

  const geometry = new ShapeGeometry(shape, 5);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i) / scale;
    const y = pos.getY(i) / scale;
    const z = (x * x * 1.9 - y * y * 0.45) * scale;
    pos.setZ(i, z);
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * 실제 입체 5꽃잎 벚꽃 지오메트리 (꽃잎 5장이 컵 모양으로 오므라들며 하트 홈을 가짐).
 * 로컬 +Z 축이 꽃의 정면 법선이어서 원뿔 법선을 따라 인스턴싱하면 360도 어느 각도에서도 풍성하다.
 */
export function create3DSakuraBlossomGeometry(radius = 0.14): BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const petalCount = 5;

  for (let p = 0; p < petalCount; p += 1) {
    const baseAngle = (p / petalCount) * Math.PI * 2;
    const cosA = Math.cos(baseAngle);
    const sinA = Math.sin(baseAngle);
    // 인접한 꽃잎이 자연스럽게 겹치도록 미세한 층 단차를 준다.
    const layerOffset = (p % 2 === 0 ? 0.01 : -0.008) * radius;

    // 한 꽃잎의 로컬 2D(u: 길이 방향, v: 너비 방향) + 컵 곡면 z(앞쪽 +Z) 정점 9개
    const localPts: ReadonlyArray<readonly [number, number, number]> = [
      [0.06, 0.0, 0.0], // 0: 꽃받침 중심
      [0.34, -0.26, 0.09], // 1: 좌측 하단
      [0.38, 0.0, 0.04], // 2: 중앙 하단 (가벼운 골)
      [0.34, 0.26, 0.09], // 3: 우측 하단
      [0.74, -0.34, 0.2], // 4: 좌측 상단
      [0.7, 0.0, 0.11], // 5: 중앙 상단
      [0.74, 0.34, 0.2], // 6: 우측 상단
      [0.98, -0.17, 0.25], // 7: 좌측 꽃잎 끝 봉우리
      [0.83, 0.0, 0.19], // 8: 하트 홈 안쪽
      [0.98, 0.17, 0.25], // 9: 우측 꽃잎 끝 봉우리
    ];

    const baseIdx = positions.length / 3;
    for (const [u, v, z] of localPts) {
      const lx = u * radius;
      const ly = v * radius;
      const wx = lx * cosA - ly * sinA;
      const wy = lx * sinA + ly * cosA;
      const wz = z * radius + layerOffset;
      positions.push(wx, wy, wz);
    }

    // 10개 정점으로 10개 삼각형 (5꽃잎 x 10 = 꽃송이 1개당 50삼각형으로 매우 가볍다!)
    const tris: ReadonlyArray<readonly [number, number, number]> = [
      [0, 2, 1],
      [0, 3, 2],
      [1, 2, 4],
      [2, 5, 4],
      [2, 3, 5],
      [3, 6, 5],
      [4, 5, 7],
      [5, 8, 7],
      [5, 6, 8],
      [6, 9, 8],
    ];
    for (const [a, b, c] of tris) {
      indices.push(baseIdx + a, baseIdx + b, baseIdx + c);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** 다섯 꽃잎이 겹친 입체적인 벚꽃 송이 지오메트리 (가챠 머신 리스 장식용). */
export function createSakuraBlossomGeometry(radius = 0.16): ExtrudeGeometry {
  const shape = new Shape();
  const petals = 5;
  const step = (Math.PI * 2) / petals;

  for (let i = 0; i < petals; i += 1) {
    const baseAngle = i * step;
    const leftAngle = baseAngle - step * 0.34;
    const rightAngle = baseAngle + step * 0.34;
    const notchAngle = baseAngle + step * 0.5;
    const innerR = radius * 0.28;
    const outerR = radius;
    const tipInsetR = radius * 0.8;

    const sx = Math.cos(leftAngle) * innerR;
    const sy = Math.sin(leftAngle) * innerR;
    if (i === 0) shape.moveTo(sx, sy);
    else shape.lineTo(sx, sy);

    shape.quadraticCurveTo(
      Math.cos(baseAngle - step * 0.38) * outerR * 0.92,
      Math.sin(baseAngle - step * 0.38) * outerR * 0.92,
      Math.cos(baseAngle - step * 0.12) * outerR,
      Math.sin(baseAngle - step * 0.12) * outerR,
    );
    shape.lineTo(Math.cos(baseAngle) * tipInsetR, Math.sin(baseAngle) * tipInsetR);
    shape.lineTo(Math.cos(baseAngle + step * 0.12) * outerR, Math.sin(baseAngle + step * 0.12) * outerR);
    shape.quadraticCurveTo(
      Math.cos(baseAngle + step * 0.38) * outerR * 0.92,
      Math.sin(baseAngle + step * 0.38) * outerR * 0.92,
      Math.cos(rightAngle) * innerR,
      Math.sin(rightAngle) * innerR,
    );
    shape.lineTo(Math.cos(notchAngle) * innerR * 0.92, Math.sin(notchAngle) * innerR * 0.92);
  }
  shape.closePath();

  const geometry = new ExtrudeGeometry(shape, {
    depth: radius * 0.14,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: radius * 0.04,
    bevelThickness: radius * 0.04,
  });
  geometry.center();
  geometry.computeVertexNormals();
  return geometry;
}

/** 벚꽃 트리 꼭대기용 5각 별 지오메트리. */
export function createStarTopperGeometry(outerRadius = 0.28, innerRadius = 0.12): ExtrudeGeometry {
  const shape = new Shape();
  const points = 5;
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = (i * Math.PI) / points + Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geometry = new ExtrudeGeometry(shape, {
    depth: outerRadius * 0.24,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: outerRadius * 0.06,
    bevelThickness: outerRadius * 0.08,
  });
  geometry.center();
  geometry.computeVertexNormals();
  return geometry;
}
