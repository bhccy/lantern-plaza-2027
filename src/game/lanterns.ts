import { CAMERA, LANTERN_SKY, LIMITS, WORLD } from './constants';
import type { Lantern, Wish } from './types';
import type { Camera } from './camera';
import { hashFloat } from './random';

/** 등불 하나의 결정론적 흔들림 파라미터 (스펙 5.5) */
export function createLantern(wish: Wish): Lantern {
  const id = wish.id;
  return {
    wish,
    id,
    worldX: wish.x * WORLD.width,
    skyY: LANTERN_SKY.top + wish.y * (LANTERN_SKY.bottom - LANTERN_SKY.top),
    bobAmp: 6 + hashFloat(id, 1) * 8, // 6~14
    bobPeriod: 2.8 + hashFloat(id, 2) * 2.4, // 2.8~5.2
    driftAmp: 10 + hashFloat(id, 3) * 16, // 10~26
    driftPeriod: 9 + hashFloat(id, 4) * 8, // 9~17
    phase: hashFloat(id, 5) * Math.PI * 2,
    sizeScale: 0.8 + hashFloat(id, 6) * 0.45, // 0.8~1.25
    sx: 0,
    sy: 0,
    radius: 14,
    visible: false,
    cheerFlash: 0,
  };
}

export class LanternField {
  items: Lantern[] = [];
  private index = new Map<string, Lantern>();

  setWishes(wishes: Wish[]): void {
    const keep = new Map<string, Lantern>();
    for (const w of wishes.slice(0, LIMITS.maxLanterns)) {
      const existing = this.index.get(w.id);
      if (existing) {
        existing.wish = w;
        if (w.mine) existing.wish.mine = true;
        keep.set(w.id, existing);
      } else {
        const l = createLantern(w);
        keep.set(w.id, l);
      }
    }
    this.index = keep;
    this.items = Array.from(keep.values());
  }

  add(wish: Wish): Lantern {
    const l = createLantern(wish);
    this.index.set(wish.id, l);
    this.items.unshift(l);
    // 오래된 것부터 제거(200개 상한)
    while (this.items.length > LIMITS.maxLanterns) {
      const old = this.items.pop();
      if (old) this.index.delete(old.id);
    }
    return l;
  }

  get(id: string): Lantern | undefined {
    return this.index.get(id);
  }

  updateCheer(id: string, cheers: number): void {
    const l = this.index.get(id);
    if (l) l.wish.cheers = cheers;
  }

  flash(id: string): void {
    const l = this.index.get(id);
    if (l) l.cheerFlash = 1;
  }

  /** 화면 좌표 계산 — 화면 밖은 visible=false 로 두고 그리지 않는다 */
  layout(cam: Camera, t: number, reducedMotion: boolean, dt: number): void {
    const p = CAMERA.lanternParallax;
    const skyBottomScreen = (LANTERN_SKY.bottom - cam.y) * cam.scale;
    const skyTopScreen = (LANTERN_SKY.top - cam.y) * cam.scale;
    const amp = reducedMotion ? 0.5 : 1;

    for (const l of this.items) {
      l.radius = 20 * l.sizeScale * cam.scale;
      const bob = Math.sin((t * Math.PI * 2) / l.bobPeriod + l.phase) * l.bobAmp * amp;
      const drift = Math.sin((t * Math.PI * 2) / l.driftPeriod + l.phase * 1.7) * l.driftAmp * amp;

      const sx = (l.worldX - cam.x * p) * cam.scale + drift * cam.scale;
      let sy = (l.skyY - cam.y) * cam.scale + bob * cam.scale;

      const topLimit = skyTopScreen + l.radius * 1.6;
      const bottomLimit = Math.max(topLimit, skyBottomScreen - l.radius * 1.6);
      sy = Math.min(Math.max(sy, topLimit), bottomLimit);

      l.sx = sx;
      l.sy = sy;
      l.visible =
        skyBottomScreen > 0 &&
        sx + l.radius > -40 &&
        sx - l.radius < cam.viewW + 40 &&
        sy + l.radius > -40 &&
        sy - l.radius < cam.viewH + 40;

      if (l.cheerFlash > 0) l.cheerFlash = Math.max(0, l.cheerFlash - dt / 0.4);
    }
  }

  /** 클릭·터치 판정 (등불 반경 × 1.4, 최소 44px 히트박스) */
  hitTest(x: number, y: number): Lantern | null {
    let best: Lantern | null = null;
    let bestDist = Infinity;
    for (const l of this.items) {
      if (!l.visible) continue;
      const hit = Math.max(l.radius * 1.4, 22);
      const dx = l.sx - x;
      const dy = l.sy - y;
      const d = Math.hypot(dx, dy);
      if (d <= hit && d < bestDist) {
        best = l;
        bestDist = d;
      }
    }
    return best;
  }
}
