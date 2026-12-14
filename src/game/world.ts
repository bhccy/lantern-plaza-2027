import {
  BANK2,
  BENCHES,
  BENCHES2,
  BRIDGE,
  CHEER_PROPS,
  CHEER_ZONE,
  LAMPS,
  POSTS2,
  RIVER2,
  SIGN,
  TREES,
  WALK,
  WORLD,
  type ZoneId,
} from './constants';
import { clamp } from './random';

export interface CircleObstacle {
  x: number;
  y: number;
  r: number;
  kind: 'tree' | 'lamp' | 'fire' | 'post';
}

export interface RectObstacle {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'bench' | 'sign';
}

/** 1관 등불 광장 장애물 */
export const circleObstacles: CircleObstacle[] = [
  ...TREES.map((t) => ({ x: t.x, y: t.y, r: t.r, kind: 'tree' as const })),
  ...LAMPS.map((l) => ({ x: l.x, y: l.y, r: l.r, kind: 'lamp' as const })),
  { x: CHEER_PROPS.fire.x, y: CHEER_PROPS.fire.y, r: CHEER_PROPS.fire.r, kind: 'fire' as const },
];

export const rectObstacles: RectObstacle[] = [
  ...BENCHES.map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h, kind: 'bench' as const })),
  ...CHEER_PROPS.benches.map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h, kind: 'bench' as const })),
  { x: SIGN.x, y: SIGN.y, w: SIGN.w, h: SIGN.h, kind: 'sign' as const },
  { x: CHEER_PROPS.sign.x, y: CHEER_PROPS.sign.y, w: CHEER_PROPS.sign.w, h: CHEER_PROPS.sign.h, kind: 'sign' as const },
];

/** 2관 강변 등불길 장애물 */
export const circleObstacles2: CircleObstacle[] = POSTS2.map((p) => ({
  x: p.x,
  y: p.y,
  r: 11,
  kind: 'post' as const,
}));

export const rectObstacles2: RectObstacle[] = BENCHES2.map((b) => ({
  x: b.x,
  y: b.y,
  w: b.w,
  h: b.h,
  kind: 'bench' as const,
}));

/** 2관 나무 다리 위를 걸을 수 있는가 (난간 안쪽, 아래로 갈수록 넓다) */
function onBridge(x: number, y: number, r: number): boolean {
  if (y < BRIDGE.top + 74 || y > BRIDGE.bottom + 16) return false;
  const k = Math.min(1, Math.max(0, (y - BRIDGE.top) / (BRIDGE.bottom - BRIDGE.top)));
  const half = BRIDGE.halfTop + (BRIDGE.halfBottom - BRIDGE.halfTop) * k;
  return Math.abs(x - BRIDGE.cx) + r <= half - 12;
}

/** 이 좌표에 반지름 r 인 아바타가 설 수 있는가 (구역별) */
export function isWalkable(x: number, y: number, r: number, zone: ZoneId = 'plaza'): boolean {
  if (x - r < 0 || x + r > WORLD.width) return false;
  if (y + r > WORLD.height) return false;

  if (zone === 'river') {
    const onBank = y - r * 0.5 >= BANK2.top - 6 && y + r <= WORLD.height;
    if (!onBank && !onBridge(x, y, r)) return false;
  } else {
    const onDock =
      x - r >= WALK.dockMinX && x + r <= WALK.dockMaxX && y - r * 0.6 >= WALK.dockMinY && y < WALK.plazaMinY;
    const onPlaza = y >= WALK.plazaMinY;
    if (!onDock && !onPlaza) return false;
  }

  const circles = zone === 'river' ? circleObstacles2 : circleObstacles;
  for (const c of circles) {
    const dx = x - c.x;
    const dy = y - c.y;
    const rr = c.r + r;
    if (dx * dx + dy * dy < rr * rr) return false;
  }

  const rects = zone === 'river' ? rectObstacles2 : rectObstacles;
  for (const b of rects) {
    const nx = clamp(x, b.x - b.w / 2, b.x + b.w / 2);
    const ny = clamp(y, b.y - b.h / 2, b.y + b.h / 2);
    const dx = x - nx;
    const dy = y - ny;
    if (dx * dx + dy * dy < r * r) return false;
  }

  return true;
}

/**
 * 축별로 분리 판정해 벽에 막히면 벽을 따라 미끄러진다.
 * 큰 dt 로 장애물을 통과하지 않도록 4px 이하로 나눠 옮긴다.
 */
export function moveWithCollision(
  x: number,
  y: number,
  dx: number,
  dy: number,
  r: number,
  zone: ZoneId = 'plaza',
): { x: number; y: number } {
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / 4));
  const sx = dx / steps;
  const sy = dy / steps;
  let px = x;
  let py = y;
  for (let i = 0; i < steps; i++) {
    if (sx !== 0 && isWalkable(px + sx, py, r, zone)) px += sx;
    if (sy !== 0 && isWalkable(px, py + sy, r, zone)) py += sy;
  }
  return { x: px, y: py };
}

/** 걸을 수 없는 곳을 탭했을 때 가까운 걸을 수 있는 지점으로 당긴다 */
export function nearestWalkable(
  x: number,
  y: number,
  r: number,
  fromX: number,
  fromY: number,
  zone: ZoneId = 'plaza',
): { x: number; y: number } {
  if (isWalkable(x, y, r, zone)) return { x, y };
  const dirX = fromX - x;
  const dirY = fromY - y;
  const len = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / len;
  const uy = dirY / len;
  for (let d = 10; d < 1600; d += 10) {
    const tx = x + ux * d;
    const ty = y + uy * d;
    if (isWalkable(tx, ty, r, zone)) return { x: tx, y: ty };
  }
  return { x: fromX, y: fromY };
}

/** 응원·위로 존 안에 있는가 — 존에 들어서면 안내를 띄운다 */
export function inCheerZone(x: number, y: number): boolean {
  return Math.hypot(x - CHEER_ZONE.x, y - CHEER_ZONE.y) < CHEER_ZONE.r;
}
