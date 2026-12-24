import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";

const SIZE = 512;
const GRAIN_COUNT = 260;

/** 재질의 색에 곱해 나뭇결을 만드는 밝은 회색 줄무늬. */
export function createWoodTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#e8e0d8";
    context.fillRect(0, 0, SIZE, SIZE);
    for (let line = 0; line < GRAIN_COUNT; line += 1) {
      const y = Math.random() * SIZE;
      const bend = (Math.random() - 0.5) * 14;
      context.strokeStyle = `rgba(60, 30, 15, ${0.04 + Math.random() * 0.16})`;
      context.lineWidth = 0.5 + Math.random() * 2.5;
      context.beginPath();
      context.moveTo(0, y);
      // 양 끝의 높이가 같아야 이어 붙인 자리가 보이지 않는다.
      context.bezierCurveTo(SIZE / 3, y + bend, (SIZE * 2) / 3, y - bend, SIZE, y);
      context.stroke();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.anisotropy = 8;
  return texture;
}
