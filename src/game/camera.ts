import { CAMERA, WORLD, WORLD_SKIRT } from './constants';
import { clamp, lerp } from './random';

/**
 * 아바타를 따라가는 카메라.
 * 세로로 CAMERA.viewWorldHeight 만큼 보이도록 배율을 정하고(화면 크기와 무관하게 같은 장면),
 * 화면 비율이 달라도 지형이 자연스럽게 보이도록 한다.
 */
export class Camera {
  x = 0;
  y = 0;
  viewW = 1; // CSS px
  viewH = 1; // CSS px
  scale = 1; // CSS px / world px
  worldViewW = 1;
  worldViewH = 1;

  resize(viewW: number, viewH: number): void {
    this.viewW = viewW;
    this.viewH = viewH;
    const fitY = viewH / CAMERA.viewWorldHeight;
    const fitX = viewW / (WORLD.width * 0.92); // 너무 확대되지 않게 하는 상한
    this.scale = clamp(Math.max(fitY, fitX * 0.55), CAMERA.minScale, CAMERA.maxScale);
    this.worldViewW = viewW / this.scale;
    this.worldViewH = viewH / this.scale;
  }

  private clampX(target: number): number {
    const minX = Math.min(0, (WORLD.width - this.worldViewW) / 2);
    const maxX = Math.max(minX, WORLD.width - this.worldViewW);
    return clamp(target, minX, maxX);
  }

  private clampY(target: number): number {
    const visualHeight = WORLD.height + WORLD_SKIRT;
    const minY = Math.min(0, (visualHeight - this.worldViewH) / 2);
    const maxY = Math.max(minY, visualHeight - this.worldViewH);
    return clamp(target, minY, maxY);
  }

  update(px: number, py: number, dt: number, instant = false): void {
    const targetX = this.clampX(px - this.worldViewW / 2);
    const targetY = this.clampY(py - this.worldViewH * CAMERA.followBiasY);
    if (instant) {
      this.x = targetX;
      this.y = targetY;
      return;
    }
    const k = Math.min(1, dt * CAMERA.lerp);
    this.x = lerp(this.x, targetX, k);
    this.y = lerp(this.y, targetY, k);
  }

  worldToScreen(wx: number, wy: number): { x: number; y: number } {
    return { x: (wx - this.x) * this.scale, y: (wy - this.y) * this.scale };
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    return { x: sx / this.scale + this.x, y: sy / this.scale + this.y };
  }
}
