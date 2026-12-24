import { BufferAttribute, BufferGeometry, CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";

function seeded(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return v - Math.floor(v);
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("2D canvas context is unavailable for procedural textures.");
  }
  return [canvas, ctx];
}

function wrapOffsets(x: number, y: number, w: number, h: number, margin: number): Array<[number, number]> {
  const xs = [0];
  const ys = [0];
  if (x < margin) xs.push(w);
  else if (x > w - margin) xs.push(-w);
  if (y < margin) ys.push(h);
  else if (y > h - margin) ys.push(-h);
  const out: Array<[number, number]> = [];
  for (const dx of xs) {
    for (const dy of ys) out.push([dx, dy]);
  }
  return out;
}

export interface GrassTextureSet {
  colorMap: CanvasTexture;
  bumpMap: CanvasTexture;
  roughnessMap: CanvasTexture;
  dispose: () => void;
}

/** 512x512 이음새 없는 벨벳 잔디 텍스처 세트(색상·범프·거칠기 + 미세한 벚꽃잎 조각). */
export function createGrassTextures(repeatX = 11, repeatY = 11): GrassTextureSet {
  const size = 512;
  const [cCanvas, cCtx] = makeCanvas(size, size);
  const [bCanvas, bCtx] = makeCanvas(size, size);
  const [rCanvas, rCtx] = makeCanvas(size, size);

  // 깊은 이끼빛 잔디 바탕
  cCtx.fillStyle = "#2b3e28";
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = "#3a3a3a";
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = "#eaeaea";
  rCtx.fillRect(0, 0, size, size);

  // 부드러운 흙/이끼 톤 얼룩으로 단조로운 반복감을 없앤다.
  for (let i = 0; i < 65; i += 1) {
    const x = seeded(i * 11 + 1) * size;
    const y = seeded(i * 11 + 2) * size;
    const rad = 24 + seeded(i * 11 + 3) * 58;
    const dark = seeded(i * 11 + 4) > 0.45;
    for (const [dx, dy] of wrapOffsets(x, y, size, size, rad)) {
      const grad = cCtx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      if (dark) {
        grad.addColorStop(0, "rgba(22, 33, 21, 0.36)");
        grad.addColorStop(1, "rgba(22, 33, 21, 0)");
      } else {
        grad.addColorStop(0, "rgba(86, 114, 62, 0.28)");
        grad.addColorStop(1, "rgba(86, 114, 62, 0)");
      }
      cCtx.fillStyle = grad;
      cCtx.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);

      const bGrad = bCtx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      bGrad.addColorStop(0, dark ? "rgba(32, 32, 32, 0.35)" : "rgba(110, 110, 110, 0.3)");
      bGrad.addColorStop(1, "rgba(60, 60, 60, 0)");
      bCtx.fillStyle = bGrad;
      bCtx.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
    }
  }

  // 세밀한 풀잎 수천 가닥(달빛과 금빛 전구 반사를 잡는 방향성 범프·거칠기)
  const bladeColors = ["#30452b", "#3d5634", "#4f6d3d", "#638049", "#789259", "#243421"];
  const bladeCount = 3400;
  cCtx.lineCap = "round";
  bCtx.lineCap = "round";
  rCtx.lineCap = "round";

  for (let i = 0; i < bladeCount; i += 1) {
    const s = 500 + i * 7;
    const x = seeded(s) * size;
    const y = seeded(s + 1) * size;
    const angle = (seeded(s + 2) - 0.5) * Math.PI * 2;
    const len = 6 + seeded(s + 3) * 14;
    const curve = (seeded(s + 4) - 0.5) * 6;
    const width = 1.0 + seeded(s + 5) * 1.9;
    const color = bladeColors[Math.floor(seeded(s + 6) * bladeColors.length)];
    const ex = Math.cos(angle) * len;
    const ey = Math.sin(angle) * len;
    const cx = ex * 0.5 - Math.sin(angle) * curve;
    const cy = ey * 0.5 + Math.cos(angle) * curve;

    const shade = 110 + Math.floor(seeded(s + 3) * 135);
    const rough = 178 + Math.floor((1 - seeded(s + 3)) * 58);

    for (const [dx, dy] of wrapOffsets(x, y, size, size, len + 4)) {
      cCtx.strokeStyle = color;
      cCtx.lineWidth = width;
      cCtx.beginPath();
      cCtx.moveTo(x + dx, y + dy);
      cCtx.quadraticCurveTo(x + dx + cx, y + dy + cy, x + dx + ex, y + dy + ey);
      cCtx.stroke();

      bCtx.strokeStyle = `rgb(${shade}, ${shade}, ${shade})`;
      bCtx.lineWidth = width * 0.95;
      bCtx.beginPath();
      bCtx.moveTo(x + dx, y + dy);
      bCtx.quadraticCurveTo(x + dx + cx, y + dy + cy, x + dx + ex, y + dy + ey);
      bCtx.stroke();

      rCtx.strokeStyle = `rgb(${rough}, ${rough}, ${rough})`;
      rCtx.lineWidth = width;
      rCtx.beginPath();
      rCtx.moveTo(x + dx, y + dy);
      rCtx.quadraticCurveTo(x + dx + cx, y + dy + cy, x + dx + ex, y + dy + ey);
      rCtx.stroke();
    }
  }

  // 잔디 틈에 흩어진 아주 작은 벚꽃잎 조각
  const fleckColors = ["#f4bdd0", "#ffe5ee", "#e29db6", "#f8d4e0"];
  for (let i = 0; i < 110; i += 1) {
    const s = 9000 + i * 5;
    const x = seeded(s) * size;
    const y = seeded(s + 1) * size;
    const rx = 2.0 + seeded(s + 2) * 2.8;
    const ry = rx * (0.55 + seeded(s + 3) * 0.25);
    const rot = seeded(s + 4) * Math.PI * 2;
    const col = fleckColors[i % fleckColors.length];
    for (const [dx, dy] of wrapOffsets(x, y, size, size, rx + 2)) {
      cCtx.save();
      cCtx.translate(x + dx, y + dy);
      cCtx.rotate(rot);
      cCtx.fillStyle = col;
      cCtx.globalAlpha = 0.72;
      cCtx.beginPath();
      cCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      cCtx.fill();
      cCtx.restore();
    }
  }

  const configure = (tex: CanvasTexture, isColor: boolean) => {
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 4;
    if (isColor) tex.colorSpace = SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  const colorMap = configure(new CanvasTexture(cCanvas), true);
  const bumpMap = configure(new CanvasTexture(bCanvas), false);
  const roughnessMap = configure(new CanvasTexture(rCanvas), false);

  return {
    colorMap,
    bumpMap,
    roughnessMap,
    dispose: () => {
      colorMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export interface BarkTextureSet {
  colorMap: CanvasTexture;
  bumpMap: CanvasTexture;
  dispose: () => void;
}

/** 256x512 깊은 세로 홈과 벚나무 껍질 결이 살아 있는 나무줄기 텍스처 세트. */
export function createBarkTextures(): BarkTextureSet {
  const width = 256;
  const height = 512;
  const [cCanvas, cCtx] = makeCanvas(width, height);
  const [bCanvas, bCtx] = makeCanvas(width, height);

  cCtx.fillStyle = "#4b3329";
  cCtx.fillRect(0, 0, width, height);
  bCtx.fillStyle = "#7a7a7a";
  bCtx.fillRect(0, 0, width, height);

  // 세로 결 능선과 깊은 골
  for (let i = 0; i < 68; i += 1) {
    const s = 300 + i * 5;
    const x = seeded(s) * width;
    const lw = 2.5 + seeded(s + 1) * 7.5;
    const dark = seeded(s + 2) > 0.42;
    const sway = (seeded(s + 3) - 0.5) * 18;
    const col = dark ? "#2a1b15" : "#644537";
    const bVal = dark ? 38 : 178;

    for (const [dx] of wrapOffsets(x, 128, width, height, lw + Math.abs(sway) + 4)) {
      cCtx.strokeStyle = col;
      cCtx.globalAlpha = dark ? 0.65 : 0.48;
      cCtx.lineWidth = lw;
      cCtx.beginPath();
      cCtx.moveTo(x + dx, 0);
      cCtx.bezierCurveTo(x + dx + sway, height * 0.33, x + dx - sway * 0.7, height * 0.66, x + dx, height);
      cCtx.stroke();

      bCtx.strokeStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
      bCtx.globalAlpha = 0.7;
      bCtx.lineWidth = lw * 0.9;
      bCtx.beginPath();
      bCtx.moveTo(x + dx, 0);
      bCtx.bezierCurveTo(x + dx + sway, height * 0.33, x + dx - sway * 0.7, height * 0.66, x + dx, height);
      bCtx.stroke();
    }
  }
  cCtx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  // 벚나무 특유의 가로 피목(lenticel) 결
  for (let i = 0; i < 120; i += 1) {
    const s = 1200 + i * 4;
    const x = seeded(s) * width;
    const y = seeded(s + 1) * height;
    const len = 10 + seeded(s + 2) * 26;
    const light = seeded(s + 3) > 0.3;
    cCtx.strokeStyle = light ? "rgba(128, 92, 74, 0.36)" : "rgba(30, 18, 13, 0.45)";
    cCtx.lineWidth = 1.4;
    for (const [dx] of wrapOffsets(x, y, width, height, len)) {
      cCtx.beginPath();
      cCtx.moveTo(x + dx - len * 0.5, y);
      cCtx.lineTo(x + dx + len * 0.5, y + (seeded(s + 2) - 0.5) * 2);
      cCtx.stroke();
    }
  }

  // 뿌리 부근 은은한 이끼 음영
  const mossGrad = cCtx.createLinearGradient(0, height * 0.72, 0, height);
  mossGrad.addColorStop(0, "rgba(46, 62, 38, 0)");
  mossGrad.addColorStop(1, "rgba(42, 58, 34, 0.42)");
  cCtx.fillStyle = mossGrad;
  cCtx.fillRect(0, height * 0.72, width, height * 0.28);

  const colorMap = new CanvasTexture(cCanvas);
  colorMap.wrapS = RepeatWrapping;
  colorMap.wrapT = RepeatWrapping;
  colorMap.repeat.set(2, 1.5);
  colorMap.colorSpace = SRGBColorSpace;
  colorMap.needsUpdate = true;

  const bumpMap = new CanvasTexture(bCanvas);
  bumpMap.wrapS = RepeatWrapping;
  bumpMap.wrapT = RepeatWrapping;
  bumpMap.repeat.set(2, 1.5);
  bumpMap.needsUpdate = true;

  return {
    colorMap,
    bumpMap,
    dispose: () => {
      colorMap.dispose();
      bumpMap.dispose();
    },
  };
}

export interface MetalTextureSet {
  pinkRoughnessMap: CanvasTexture;
  goldRoughnessMap: CanvasTexture;
  dispose: () => void;
}

/** 가챠 머신의 파스텔 핑크 새틴 에나멜 미세 질감 & 브러시드 골드 거칠기 맵. */
export function createMachineTextures(): MetalTextureSet {
  const size = 256;

  // 파스텔 핑크 새틴 파우더 코팅 거칠기 맵
  const [pCanvas, pCtx] = makeCanvas(size, size);
  pCtx.fillStyle = "rgb(112, 112, 112)";
  pCtx.fillRect(0, 0, size, size);
  for (let i = 0; i < 4800; i += 1) {
    const x = seeded(i * 3 + 11) * size;
    const y = seeded(i * 3 + 12) * size;
    const v = 90 + Math.floor(seeded(i * 3 + 13) * 44);
    pCtx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.45)`;
    pCtx.fillRect(x, y, 2, 2);
  }
  const pinkRoughnessMap = new CanvasTexture(pCanvas);
  pinkRoughnessMap.wrapS = RepeatWrapping;
  pinkRoughnessMap.wrapT = RepeatWrapping;
  pinkRoughnessMap.repeat.set(2, 2);
  pinkRoughnessMap.needsUpdate = true;

  // 브러시드 브라스 골드 미세 결 거칠기 맵
  const [gCanvas, gCtx] = makeCanvas(size, size);
  gCtx.fillStyle = "rgb(78, 78, 78)";
  gCtx.fillRect(0, 0, size, size);
  for (let i = 0; i < 360; i += 1) {
    const y = seeded(i * 5 + 31) * size;
    const v = 56 + Math.floor(seeded(i * 5 + 32) * 52);
    gCtx.strokeStyle = `rgba(${v}, ${v}, ${v}, 0.55)`;
    gCtx.lineWidth = 0.8 + seeded(i * 5 + 33) * 1.4;
    gCtx.beginPath();
    gCtx.moveTo(0, y);
    gCtx.lineTo(size, y);
    gCtx.stroke();
  }
  const goldRoughnessMap = new CanvasTexture(gCanvas);
  goldRoughnessMap.wrapS = RepeatWrapping;
  goldRoughnessMap.wrapT = RepeatWrapping;
  goldRoughnessMap.repeat.set(1.5, 1.5);
  goldRoughnessMap.needsUpdate = true;

  return {
    pinkRoughnessMap,
    goldRoughnessMap,
    dispose: () => {
      pinkRoughnessMap.dispose();
      goldRoughnessMap.dispose();
    },
  };
}

/** 3장의 살짝 휜 풀잎이 교차하는 입체 잔디 포기 BufferGeometry(구체/평면 카드 없이 풍성한 실루엣). */
export function createGrassTuftGeometry(): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const bladeCount = 4;

  for (let i = 0; i < bladeCount; i += 1) {
    const angle = (i / bladeCount) * Math.PI * 2 + seeded(i * 9 + 1) * 0.4;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const tx = -sin;
    const tz = cos;

    const h = 0.12 + seeded(i * 9 + 2) * 0.08;
    const lean = 0.045 + seeded(i * 9 + 3) * 0.04;
    const baseW = 0.024;
    const midW = 0.015;
    const offset = 0.018;

    const bx = cos * offset;
    const bz = sin * offset;
    const mx = bx + cos * lean * 0.45;
    const my = h * 0.55;
    const mz = bz + sin * lean * 0.45;
    const tipX = bx + cos * lean;
    const tipY = h;
    const tipZ = bz + sin * lean;

    const vBase = positions.length / 3;
    // 5정점(밑변 2, 중단 2, 끝 1)으로 부드럽게 휘어지는 풀잎
    positions.push(
      bx - tx * baseW, 0, bz - tz * baseW,
      bx + tx * baseW, 0, bz + tz * baseW,
      mx - tx * midW, my, mz - tz * midW,
      mx + tx * midW, my, mz + tz * midW,
      tipX, tipY, tipZ,
    );
    uvs.push(0, 0, 1, 0, 0, 0.55, 1, 0.55, 0.5, 1);
    indices.push(
      vBase, vBase + 1, vBase + 2,
      vBase + 1, vBase + 3, vBase + 2,
      vBase + 2, vBase + 3, vBase + 4,
    );
  }

  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geo.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
