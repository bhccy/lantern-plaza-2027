import { LANTERN_SKY, LIMITS, SPAWN } from './constants';
import type { Lantern, Wish } from './types';
import type { Camera } from './camera';
import { hashFloat } from './random';

/** 등불 하나의 결정론적 흔들림 파라미터 (스펙 5.5) */
export function createLantern(wish: Wish): Lantern {
  const id = wish.id;
  return {
    wish,
    id,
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
    const existing = this.index.get(wish.id);
    if (existing) {
      // 같은 소원이 실시간 이벤트와 띄우기 연출에서 두 번 들어와도 등불은 하나만 둔다
      existing.wish = { ...wish, mine: existing.wish.mine || wish.mine };
      return existing;
    }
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

  /**
   * 화면 좌표 계산 — 화면 밖은 visible=false 로 두고 그리지 않는다.
   * `hudClearance` 는 상단 HUD(브랜드·아이콘·구역·진행 바)가 끝나는 화면 y(px)다.
   * 등불은 그 아래에서만 떠서, 어떤 기기 폭·안전영역에서도 메시지가 등불을 가리지 않는다.
   */
  layout(cam: Camera, t: number, reducedMotion: boolean, dt: number, hudClearance = 0): void {
    const skyBottomScreen = (LANTERN_SKY.bottom - cam.y) * cam.scale;
    const skyTopScreen = (LANTERN_SKY.top - cam.y) * cam.scale;
    /** 하늘이 보이기 시작하는 맨 위 — HUD 아래 여백을 더한 값 */
    const skyStartScreen = Math.max(skyTopScreen, hudClearance + 6);
    const room = skyBottomScreen - skyStartScreen;
    const amp = reducedMotion ? 0.5 : 1;

    /*
     * 하늘은 원경이라 화면 폭에 맞춰 흩뿌린다.
     * 예전에는 (worldX - cam.x*0.6)*scale 이라 390px 폭 기기에서는 소원 x 0.26~0.50 구간만
     * 화면에 들어와, 다른 사람이 올린 등불이 화면 밖으로 나가 보이지 않았다.
     * 지금은 어떤 화면 폭에서도 모든 등불이 보이고, 걷는 방향으로 아주 조금만 흐른다.
     */
    const margin = Math.min(56, Math.max(18, cam.viewW * 0.07));
    const span = Math.max(80, cam.viewW - margin * 2);
    const parallax = (cam.x + cam.worldViewW / 2 - SPAWN.x) * 0.06;

    for (const l of this.items) {
      l.radius = 20 * l.sizeScale * cam.scale;
      const bob = Math.sin((t * Math.PI * 2) / l.bobPeriod + l.phase) * l.bobAmp * amp;
      const sway = Math.sin((t * Math.PI * 2) / l.driftPeriod + l.phase * 1.7) * l.driftAmp * amp;

      const nx = Math.min(1, Math.max(0, l.wish.x));
      const sx = margin + nx * span + (sway - parallax) * cam.scale;
      let sy = (l.skyY - cam.y) * cam.scale + bob * cam.scale;

      // 내 등불은 머리 위 닉네임 라벨만큼 더 내려서 라벨도 HUD 밖에 두게 한다
      const labelRoom = l.wish.mine ? 22 : 0;
      const topLimit = skyStartScreen + l.radius * 1.3 + labelRoom;
      const bottomLimit = Math.max(topLimit, skyBottomScreen - l.radius * 1.6);
      sy = Math.min(Math.max(sy, topLimit), bottomLimit);

      // 하늘이 HUD 아래로 거의 남지 않으면(카메라가 아래로 내려간 경우) 억지로 쌓지 않고 감춘다
      if (room < 30) {
        l.sx = sx;
        l.sy = sy;
        l.visible = false;
        if (l.cheerFlash > 0) l.cheerFlash = Math.max(0, l.cheerFlash - dt / 0.4);
        continue;
      }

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
