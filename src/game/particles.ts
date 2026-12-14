import { COLORS, FX, PLAZA, RIVER, WORLD } from './constants';

/** 별이 흩뿌려지는 하늘 구간(월드 y) — 등불 밴드가 아니라 별자리 배치용 고정값 */
const STAR_BAND = { top: 168, bottom: 384 } as const;
import type { Footprint, Spark } from './types';
import { mulberry32 } from './random';

interface Star {
  x: number;
  y: number;
  phase: number;
  speed: number;
  size: number;
}

/** 별 220개 — 시드 고정(mulberry32(2027)) */
export class StarField {
  stars: Star[] = [];
  constructor(private max = FX.starCount) {
    const rand = mulberry32(2027);
    for (let i = 0; i < max; i++) {
      this.stars.push({
        x: rand() * WORLD.width,
        y: STAR_BAND.top + rand() * (STAR_BAND.bottom - STAR_BAND.top - 10),
        phase: rand() * Math.PI * 2,
        speed: 0.6 + rand() * 1.6,
        size: 0.7 + rand() * 1.3,
      });
    }
  }
}

interface Snowflake {
  x: number;
  y: number;
  vy: number;
  phase: number;
  size: number;
  alpha: number;
}

/** 눈 120개 — 화면 좌표에서 재활용 */
export class SnowFall {
  flakes: Snowflake[] = [];
  private w = 1;
  private h = 1;
  constructor(private max = FX.snowCount) {
    const rand = mulberry32(77);
    for (let i = 0; i < max; i++) {
      this.flakes.push({
        x: rand(),
        y: rand(),
        vy: FX.snowVyMin + rand() * (FX.snowVyMax - FX.snowVyMin),
        phase: rand() * Math.PI * 2,
        size: 0.8 + rand() * 1.8,
        alpha: 0.35 + rand() * 0.45,
      });
    }
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
  }

  update(dt: number, t: number): void {
    for (const f of this.flakes) {
      f.y += (f.vy * dt) / this.h;
      f.x += (Math.sin(t + f.phase) * FX.snowDrift * dt) / this.w;
      if (f.y > 1.02) {
        f.y = -0.02;
        f.x = Math.random();
      }
      if (f.x > 1.02) f.x -= 1.04;
      if (f.x < -0.02) f.x += 1.04;
    }
  }

  get count(): number {
    return this.max;
  }
}

/** 발자국 — 눈 위에 1.5초 남는다 */
export class Footprints {
  items: Footprint[] = [];
  private cursor = 0;

  constructor(size = 64) {
    for (let i = 0; i < size; i++) {
      this.items.push({ active: false, x: 0, y: 0, born: 0, left: false });
    }
  }

  spawn(x: number, y: number, t: number, left: boolean): void {
    if (this.items.length === 0) return;
    const f = this.items[this.cursor % this.items.length];
    this.cursor++;
    f.active = true;
    f.x = x;
    f.y = y;
    f.born = t;
    f.left = left;
  }

  update(t: number): void {
    for (const f of this.items) {
      if (f.active && t - f.born > FX.footprintLife) f.active = false;
    }
  }
}

/** 불꽃·잔불 파티클 — 사전 할당 풀 */
export class SparkPool {
  items: Spark[] = [];
  private cursor = 0;
  constructor(size = 120) {
    for (let i = 0; i < size; i++) {
      this.items.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        size: 2,
        color: COLORS.sparkA,
      });
    }
  }

  private next(): Spark {
    const s = this.items[this.cursor % this.items.length];
    this.cursor++;
    return s;
  }

  /** 응원 불꽃: 카드 뒤 배경에서 위로 터진다 */
  burst(x: number, y: number, count: number, scale = 1): void {
    for (let i = 0; i < count; i++) {
      const s = this.next();
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.15;
      const spd = (60 + Math.random() * 130) * scale;
      s.active = true;
      s.x = x + (Math.random() - 0.5) * 40 * scale;
      s.y = y;
      s.vx = Math.cos(ang) * spd * 0.7;
      s.vy = Math.sin(ang) * spd;
      s.life = 0;
      s.maxLife = 0.7 + Math.random() * 0.7;
      s.size = (1.4 + Math.random() * 2.4) * scale;
      s.color = Math.random() < 0.55 ? COLORS.sparkA : COLORS.sparkB;
    }
  }

  /** 등불이 떠오를 때 잔불 파티클 */
  embers(x: number, y: number): void {
    for (let i = 0; i < FX.emberCount; i++) {
      const s = this.next();
      s.active = true;
      s.x = x + (Math.random() - 0.5) * 18;
      s.y = y;
      s.vx = (Math.random() - 0.5) * 26;
      s.vy = -20 - Math.random() * 50;
      s.life = 0;
      s.maxLife = 0.9 + Math.random() * 0.8;
      s.size = 1 + Math.random() * 1.8;
      s.color = Math.random() < 0.5 ? COLORS.sparkA : '#FFE9C0';
    }
  }

  update(dt: number): void {
    for (const s of this.items) {
      if (!s.active) continue;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        continue;
      }
      s.vy += 42 * dt; // 살짝 떨어지는 불티
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 1 - 0.9 * dt;
    }
  }
}

/** 눈 패치 40개 — 시드 고정 좌표 */
export const snowPatches: { x: number; y: number; r: number }[] = (() => {
  const rand = mulberry32(4242);
  const out: { x: number; y: number; r: number }[] = [];
  for (let i = 0; i < FX.snowPatchCount; i++) {
    out.push({
      x: rand() * WORLD.width,
      y: PLAZA.top + 20 + rand() * (PLAZA.bottom - PLAZA.top - 40),
      r: 26 + rand() * 62,
    });
  }
  return out;
})();

/** 수면 반사에 쓰는 강 좌표 */
export const RIVER_BAND = RIVER;
