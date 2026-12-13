import { WORLD, WALK, TREES, BENCHES, LAMPS, SIGN } from './constants';
import { clamp } from './random';

export interface CircleObstacle {
  x: number;
  y: number;
  r: number;
  kind: 'tree' | 'lamp';
}

export interface RectObstacle {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'bench' | 'sign';
}

export const circleObstacles: CircleObstacle[] = [
  ...TREES.map((t) => ({ x: t.x, y: t.y, r: t.r, kind: 'tree' as const })),
  ...LAMPS.map((l) => ({ x: l.x, y: l.y, r: l.r, kind: 'lamp' as const })),
];

export const rectObstacles: RectObstacle[] = [
  ...BENCHES.map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h, kind: 'bench' as const })),
  { x: SIGN.x, y: SIGN.y, w: SIGN.w, h: SIGN.h, kind: 'sign' as const },
];

/** 이 좌표에 반지름 r 인 아바타가 설 수 있는가 */
export function isWalkable(x: number, y: number, r: number): boolean {
  if (x - r < 0 || x + r > WORLD.width) return false;
  if (y + r > WORLD.height) return false;

  const onDock =
    x - r >= WALK.dockMinX && x + r <= WALK.dockMaxX && y - r * 0.6 >= WALK.dockMinY && y < WALK.plazaMinY;
  const onPlaza = y >= WALK.plazaMinY;
  if (!onDock && !onPlaza) return false;

  for (const c of circleObstacles) {
    const dx = x - c.x;
    const dy = y - c.y;
    const rr = c.r + r;
    if (dx * dx + dy * dy < rr * rr) return false;
  }

  for (const b of rectObstacles) {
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
): { x: number; y: number } {
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / 4));
  const sx = dx / steps;
  const sy = dy / steps;
  let px = x;
  let py = y;
  for (let i = 0; i < steps; i++) {
    if (sx !== 0 && isWalkable(px + sx, py, r)) px += sx;
    if (sy !== 0 && isWalkable(px, py + sy, r)) py += sy;
  }
  return { x: px, y: py };
}

/** 걸을 수 없는 곳을 탭했을 때 가까운 걸을 수 있는 지점으로 당긴다 */
export function nearestWalkable(x: number, y: number, r: number, fromX: number, fromY: number): { x: number; y: number } {
  if (isWalkable(x, y, r)) return { x, y };
  const dirX = fromX - x;
  const dirY = fromY - y;
  const len = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / len;
  const uy = dirY / len;
  for (let d = 10; d < 1600; d += 10) {
    const tx = x + ux * d;
    const ty = y + uy * d;
    if (isWalkable(tx, ty, r)) return { x: tx, y: ty };
  }
  return { x: fromX, y: fromY };
}
