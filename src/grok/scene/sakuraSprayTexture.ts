import { CanvasTexture, SRGBColorSpace } from "three";

interface SprayPalette {
  petalBase: string;
  petalMid: string;
  petalTip: string;
  vein: string;
  core: string;
  bud: string;
  stamen: string;
  pollen: string;
  shadow: string;
}

const SPRAY_PALETTES: readonly SprayPalette[] = [
  // 안쪽 그늘진 벨벳 딥 로즈 벚꽃 다발
  {
    petalBase: "#b8456c",
    petalMid: "#de7fa1",
    petalTip: "#f5d0de",
    vein: "rgba(158, 48, 86, 0.34)",
    core: "#8f2c4e",
    bud: "#aa3b62",
    stamen: "#e2b542",
    pollen: "#f4d262",
    shadow: "rgba(96, 28, 52, 0.28)",
  },
  // 중간 풍성한 벚꽃 핑크 다발
  {
    petalBase: "#dc6c93",
    petalMid: "#f7b7cd",
    petalTip: "#fff0f5",
    vein: "rgba(202, 86, 126, 0.26)",
    core: "#bd426c",
    bud: "#d25882",
    stamen: "#f4cd54",
    pollen: "#ffe68a",
    shadow: "rgba(128, 44, 72, 0.22)",
  },
  // 햇빛이 스며드는 바깥 연분홍·크림화이트 벚꽃 다발
  {
    petalBase: "#ed92b2",
    petalMid: "#fdd9e6",
    petalTip: "#fffafc",
    vein: "rgba(222, 124, 158, 0.2)",
    core: "#ce5981",
    bud: "#df7499",
    stamen: "#f7d86a",
    pollen: "#fff0b2",
    shadow: "rgba(152, 70, 98, 0.16)",
  },
] as const;

function seeded(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return v - Math.floor(v);
}

/** 한 송이의 정교한 5꽃잎 벚꽃을 캔버스에 그린다. */
function drawSakuraFlower(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rotation: number,
  palette: SprayPalette,
  seed: number,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);

  ctx.shadowColor = palette.shadow;
  ctx.shadowBlur = radius * 0.2;
  ctx.shadowOffsetY = radius * 0.06;

  const petals = 5;
  for (let i = 0; i < petals; i += 1) {
    const angle = (i / petals) * Math.PI * 2 + (seeded(seed + i * 3) - 0.5) * 0.08;
    const len = radius * (0.94 + seeded(seed + i * 5) * 0.12);
    ctx.save();
    ctx.rotate(angle);

    const grad = ctx.createRadialGradient(0, len * 0.06, len * 0.04, 0, len * 0.5, len);
    grad.addColorStop(0, palette.petalBase);
    grad.addColorStop(0.46, palette.petalMid);
    grad.addColorStop(1, palette.petalTip);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, len * 0.05);
    ctx.bezierCurveTo(len * 0.44, len * 0.16, len * 0.56, len * 0.72, len * 0.19, len * 0.99);
    ctx.quadraticCurveTo(len * 0.06, len * 1.01, 0, len * 0.79);
    ctx.quadraticCurveTo(-len * 0.06, len * 1.01, -len * 0.19, len * 0.99);
    ctx.bezierCurveTo(-len * 0.56, len * 0.72, -len * 0.44, len * 0.16, 0, len * 0.05);
    ctx.closePath();
    ctx.fill();

    // 은은한 꽃맥
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = palette.vein;
    ctx.lineWidth = Math.max(0.9, radius * 0.02);
    for (let v = -1; v <= 1; v += 1) {
      ctx.beginPath();
      ctx.moveTo(v * len * 0.04, len * 0.12);
      ctx.quadraticCurveTo(v * len * 0.14, len * 0.44, v * len * 0.16, len * 0.78);
      ctx.stroke();
    }

    ctx.restore();
  }

  // 중앙 꽃받침 코어
  ctx.shadowColor = "transparent";
  ctx.fillStyle = palette.core;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.165, 0, Math.PI * 2);
  ctx.fill();

  // 황금 꽃술 & 꽃밥
  const stamens = 11;
  for (let s = 0; s < stamens; s += 1) {
    const sa = (s / stamens) * Math.PI * 2 + (seeded(seed + 40 + s) - 0.5) * 0.18;
    const sl = radius * (0.28 + seeded(seed + 60 + s) * 0.18);
    const ex = Math.cos(sa) * sl;
    const ey = Math.sin(sa) * sl;

    ctx.strokeStyle = palette.stamen;
    ctx.lineWidth = Math.max(0.9, radius * 0.023);
    ctx.beginPath();
    ctx.moveTo(Math.cos(sa) * radius * 0.06, Math.sin(sa) * radius * 0.06);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    ctx.fillStyle = palette.pollen;
    ctx.beginPath();
    ctx.arc(ex, ey, Math.max(1.3, radius * 0.044), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/** 피기 직전의 작은 벚꽃 봉오리를 그린다. */
function drawSakuraBud(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  angle: number,
  palette: SprayPalette,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  ctx.fillStyle = "#5c3b34";
  ctx.fillRect(-size * 0.12, -size * 0.1, size * 0.24, size * 0.5);

  const grad = ctx.createRadialGradient(0, -size * 0.3, size * 0.1, 0, -size * 0.35, size * 0.85);
  grad.addColorStop(0, palette.petalMid);
  grad.addColorStop(1, palette.bud);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(size * 0.55, -size * 0.25, size * 0.45, -size * 0.95, 0, -size * 1.15);
  ctx.bezierCurveTo(-size * 0.45, -size * 0.95, -size * 0.55, -size * 0.25, 0, 0);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/** 꽃다발 사이를 부드럽게 채우는 낱잎 1장. */
function drawLoosePetal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  len: number,
  rot: number,
  palette: SprayPalette,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  const grad = ctx.createLinearGradient(0, 0, 0, len);
  grad.addColorStop(0, palette.petalBase);
  grad.addColorStop(0.55, palette.petalMid);
  grad.addColorStop(1, palette.petalTip);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.42, len * 0.2, len * 0.5, len * 0.72, len * 0.16, len * 0.98);
  ctx.quadraticCurveTo(0, len * 0.8, -len * 0.16, len * 0.98);
  ctx.bezierCurveTo(-len * 0.5, len * 0.72, -len * 0.42, len * 0.2, 0, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function makeSprayTexture(palette: SprayPalette, variantIndex: number): CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    // 꽃송이 다발을 지탱하는 벚나무 잔가지
    ctx.strokeStyle = "rgba(86, 52, 42, 0.78)";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(size * 0.18, size * 0.84);
    ctx.quadraticCurveTo(size * 0.48, size * 0.52, size * 0.82, size * 0.2);
    ctx.stroke();

    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(size * 0.42, size * 0.58);
    ctx.quadraticCurveTo(size * 0.28, size * 0.34, size * 0.18, size * 0.2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(size * 0.52, size * 0.48);
    ctx.quadraticCurveTo(size * 0.72, size * 0.6, size * 0.86, size * 0.72);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(size * 0.36, size * 0.66);
    ctx.quadraticCurveTo(size * 0.52, size * 0.78, size * 0.64, size * 0.86);
    ctx.stroke();

    // 사이를 메우는 작은 낱잎들 (빈 틈 없이 풍성한 느낌)
    const loosePetals = [
      { x: 0.18, y: 0.42, l: 0.095, r: -0.9 },
      { x: 0.81, y: 0.32, l: 0.09, r: 0.8 },
      { x: 0.54, y: 0.14, l: 0.085, r: 0.2 },
      { x: 0.45, y: 0.86, l: 0.09, r: 2.8 },
      { x: 0.78, y: 0.74, l: 0.085, r: 1.9 },
      { x: 0.22, y: 0.74, l: 0.09, r: -2.2 },
    ];
    loosePetals.forEach((lp, idx) => {
      drawLoosePetal(
        ctx,
        lp.x * size,
        lp.y * size,
        lp.l * size,
        lp.r + variantIndex * 0.35 + idx * 0.12,
        palette,
      );
    });

    // 봉오리 5개
    drawSakuraBud(ctx, size * 0.17, size * 0.19, 22, -0.82, palette);
    drawSakuraBud(ctx, size * 0.83, size * 0.2, 20, 0.72, palette);
    drawSakuraBud(ctx, size * 0.86, size * 0.71, 19, 1.55, palette);
    drawSakuraBud(ctx, size * 0.64, size * 0.86, 18, 2.3, palette);
    drawSakuraBud(ctx, size * 0.22, size * 0.82, 18, -2.1, palette);

    // 17송이의 풍성하게 겹친 5꽃잎 벚꽃 다발 (바깥 -> 안쪽 순서로 입체 겹침!)
    const placements = [
      // 바깥 둘레 작은~중간 꽃송이
      { x: 0.2, y: 0.34, r: 0.13 },
      { x: 0.38, y: 0.18, r: 0.135 },
      { x: 0.64, y: 0.19, r: 0.13 },
      { x: 0.82, y: 0.38, r: 0.135 },
      { x: 0.83, y: 0.61, r: 0.125 },
      { x: 0.68, y: 0.8, r: 0.13 },
      { x: 0.42, y: 0.83, r: 0.135 },
      { x: 0.19, y: 0.64, r: 0.13 },
      { x: 0.15, y: 0.49, r: 0.12 },
      { x: 0.5, y: 0.14, r: 0.12 },
      // 중간 풍성한 꽃송이
      { x: 0.32, y: 0.41, r: 0.165 },
      { x: 0.67, y: 0.39, r: 0.165 },
      { x: 0.34, y: 0.66, r: 0.16 },
      { x: 0.66, y: 0.66, r: 0.16 },
      { x: 0.51, y: 0.31, r: 0.155 },
      { x: 0.52, y: 0.72, r: 0.15 },
      // 중심 메인 대형 꽃송이
      { x: 0.5, y: 0.5, r: 0.195 },
    ];
    placements.forEach((p, idx) => {
      const seed = variantIndex * 150 + idx * 19 + 11;
      const jx = (seeded(seed) - 0.5) * 0.04;
      const jy = (seeded(seed + 1) - 0.5) * 0.04;
      const rot = seeded(seed + 2) * Math.PI * 2;
      drawSakuraFlower(ctx, (p.x + jx) * size, (p.y + jy) * size, p.r * size, rot, palette, seed);
    });
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** 3가지 색조(딥 로즈 · 벚꽃 핑크 · 연분홍 하이라이트)의 풍성한 17송이 5꽃잎 벚꽃 가지 텍스처를 생성한다. */
export function createSakuraSprayTextures(): [CanvasTexture, CanvasTexture, CanvasTexture] {
  return [
    makeSprayTexture(SPRAY_PALETTES[0], 0),
    makeSprayTexture(SPRAY_PALETTES[1], 1),
    makeSprayTexture(SPRAY_PALETTES[2], 2),
  ];
}

/** 바닥에 흩어 놓을 단일 5꽃잎 벚꽃 송이 텍스처. */
export function createSingleBlossomTexture(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    drawSakuraFlower(ctx, size * 0.5, size * 0.5, size * 0.42, 0.2, SPRAY_PALETTES[1], 777);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
