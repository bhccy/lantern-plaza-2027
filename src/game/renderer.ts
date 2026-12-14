import {
  BANK2,
  BENCHES,
  BENCHES2,
  BRIDGE,
  CAMERA,
  CHEER_PROPS,
  CHEER_ZONE,
  COLORS,
  DOCK,
  FX,
  HORIZON,
  LANTERN_COLORS,
  LAMPS,
  PLAYER,
  PLAZA,
  POSTS2,
  RIVER,
  RIVER2,
  WORLD_SKIRT,
  SIGN,
  SKY,
  TREES,
  WALK,
  WORLD,
  type ZoneId,
} from './constants';
import type { Camera } from './camera';
import type { Lantern, Profile } from './types';
import type { Footprints, SnowFall, SparkPool, StarField } from './particles';
import { snowPatches } from './particles';
import { mulberry32 } from './random';
import type { LanternField } from './lanterns';

export interface PlayerView {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  moving: boolean;
  profile: Profile;
}

export interface RemoteAvatar {
  key: string;
  /** 수신한 목표 좌표 */
  x: number;
  y: number;
  /** 보간된 그리기 좌표 */
  drawX: number;
  drawY: number;
  dirX: number;
  dirY: number;
  moving: boolean;
  profile: Profile;
  stale: boolean;
  /** 마지막으로 소식을 받은 시각(ms) — 흐리게 표시 판정용 */
  updatedAt: number;
  /** 그 사람이 서 있는 구역 */
  zone: ZoneId;
}

export interface LaunchView {
  t: number; // 0 ~ 2.6
  x: number;
  y: number;
  color: string;
}

export interface BubbleView {
  key: string;
  text: string;
  born: number;
  until: number;
}

export interface Scene {
  camera: Camera;
  player: PlayerView;
  remotes: RemoteAvatar[];
  lanterns: LanternField;
  stars: StarField;
  snow: SnowFall;
  sparks: SparkPool;
  footprints: Footprints;
  t: number;
  dt: number;
  reducedMotion: boolean;
  quality: number;
  launch: LaunchView | null;
  /** 지금 서 있는 구역 — 1관 등불 광장 / 2관 강변 등불길 */
  zone: ZoneId;
  /** 머리 위에 떠 있는 실시간 말풍선 */
  bubbles: BubbleView[];
}

function rgba(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

/** hex·rgb 색을 밝게(amt>0) 또는 어둡게(amt<0) 섞는다 */
function shade(color: string, amt: number): string {
  let r = 0;
  let g = 0;
  let b = 0;
  const hex = color.match(/^#?([0-9a-f]{6})$/i);
  if (hex) {
    r = parseInt(hex[1].slice(0, 2), 16);
    g = parseInt(hex[1].slice(2, 4), 16);
    b = parseInt(hex[1].slice(4, 6), 16);
  } else {
    const m = color.match(/(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
    if (!m) return color;
    r = Number(m[1]);
    g = Number(m[2]);
    b = Number(m[3]);
  }
  const to = amt > 0 ? 255 : 0;
  const k = Math.min(1, Math.abs(amt));
  const f = (c: number): number => Math.round(c + (to - c) * k);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

/** 어떤 색 표기든 알파를 붙인다 */
function tint(color: string, alpha: number): string {
  if (color.startsWith('#')) return rgba(color, alpha);
  const m = color.match(/(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
  return m ? `rgba(${m[1]},${m[2]},${m[3]},${alpha})` : color;
}

export interface AvatarOpts {
  /** 움직임 줄이기 설정 */
  reducedMotion?: boolean;
  /** 바라보는 세로 방향 (-1 위 · 1 아래) */
  dirY?: number;
  /** 발밑 원형 링 — 내 캐릭터는 금빛, 다른 사람은 은은한 흰색 */
  ring?: 'mine' | 'other' | 'none';
}

/** 아바타 머리 위(닉네임·말풍선 자리) 기준 높이 — 디자인 단위 */
export const AVATAR_TOP = 108;

/**
 * 아바타 그리기 — 동물의 숲 주민처럼 둥글고 포근한 SD 캐릭터.
 * 좌표계: 발바닥이 원점 (0,0), 위쪽이 음수. 디자인 단위로 그린 뒤 scale 을 곱한다.
 * (머리 지름 54 : 몸통 높이 44 ≈ 1.25 : 1 — 머리가 몸통보다 큰 아기 비율)
 * 입장 모달 미리보기·랭킹 미니 아바타·광장이 모두 이 함수를 쓴다.
 */
export function drawAvatar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  profile: Profile,
  t: number,
  moving = false,
  dirX = 0,
  opts: AvatarOpts = {},
): void {
  const s = scale;
  const rm = opts.reducedMotion ? 0.35 : 1;
  const dirY = opts.dirY ?? 1;
  const seed = Math.abs(profile.avatarSeed || 0) % 997;
  const isMale = profile.gender === 'male';
  const faceX = dirX < 0 ? -1 : 1;

  // ── 색 ────────────────────────────────────────────────
  const accent = LANTERN_COLORS[profile.lanternColor] ?? '#FFB74D';
  const coat = profile.coatColor;
  const coatLo = shade(coat, -0.26);
  const coatHi = shade(coat, 0.22);
  const skin = profile.bodyColor;
  const skinLo = shade(skin, -0.16);
  const skinHi = shade(skin, 0.2);
  const skinDeep = shade(skin, -0.34);
  const hair = '#3F2C28';
  const hairHi = '#5B4038';
  const scarf = '#FBF2E6';
  const scarfLo = '#E9D7C2';
  const mitten = '#D9616B';
  const mittenLo = '#B24C56';
  const boot = '#41384A';
  const bootLo = '#2A2431';
  const hatMain = isMale
    ? profile.hat === 'earmuffs'
      ? '#7FA0C8'
      : profile.hat === 'tophat'
        ? '#23232E'
        : '#33506E'
    : profile.hat === 'earmuffs'
      ? '#E9A9B1'
      : profile.hat === 'tophat'
        ? '#23232E'
        : '#B4474F';
  const hatLo = shade(hatMain, -0.18);

  // ── 움직임 (아장아장 통통 바운스) ──────────────────────
  const walk = t * 8.2;
  const hop = moving ? Math.abs(Math.sin(walk)) : 0;
  const breath = Math.sin(t * 2.1 + (seed % 11) * 0.24);
  const bounce = (moving ? -hop * 3.1 : breath * 0.85) * rm;
  const sqX = 1 + (moving ? -hop * 0.03 : breath * 0.02) * rm;
  const sqY = 1 + (moving ? hop * 0.045 : breath * 0.015) * rm;
  const lean = (moving ? Math.sin(walk) * 0.05 : Math.sin(t * 1.25) * 0.012) * rm;
  const swing = (moving ? Math.sin(walk) * 0.5 : Math.sin(t * 1.55) * 0.07) * rm;

  // 눈 깜빡임 (3.2~4.6초 주기, 0.16초)
  const blinkCycle = 3.2 + (seed % 13) * 0.115;
  const bp = (t + (seed % 89) * 0.071) % blinkCycle;
  const blink = bp > blinkCycle - 0.16 ? Math.sin((1 - (blinkCycle - bp) / 0.16) * Math.PI) : 0;

  const lookX = dirX * 1.7;
  const lookY = dirY < 0 ? -1.1 : 0.45;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  // ── 발밑 그림자 ───────────────────────────────────────
  ctx.fillStyle = 'rgba(24,38,62,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 1.6, 21, 5.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // ── 발밑 원형 링 (내 캐릭터 = 금빛, 다른 사람 = 은은한 흰색) ──
  const ring = opts.ring ?? 'none';
  if (ring !== 'none') {
    const mine = ring === 'mine';
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.7 + seed * 0.05);
    const fill = ctx.createRadialGradient(0, 1, 2, 0, 1, 31);
    fill.addColorStop(0, mine ? `rgba(255,206,132,${0.28 + pulse * 0.1})` : 'rgba(226,238,255,0.13)');
    fill.addColorStop(1, mine ? 'rgba(255,196,110,0)' : 'rgba(226,238,255,0)');
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(0, 1, 31, 9.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = mine ? 'rgba(255,212,140,0.88)' : 'rgba(232,242,255,0.5)';
    ctx.lineWidth = mine ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 1, 26, 8.2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = mine
      ? `rgba(255,230,170,${0.28 + pulse * 0.26})`
      : `rgba(255,255,255,${0.16 + pulse * 0.14})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 1, 20.4, 6.3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // ── 들고 있는 미니 등불의 온기 (바닥에 번지는 빛) ──────
  const gx = 26 * faceX;
  const warm = ctx.createRadialGradient(gx, 0.5, 0.5, gx, 0.5, 30);
  warm.addColorStop(0, tint(accent, 0.4));
  warm.addColorStop(0.45, tint(accent, 0.14));
  warm.addColorStop(1, tint(accent, 0));
  ctx.fillStyle = warm;
  ctx.beginPath();
  ctx.ellipse(gx, 0.5, 30, 10.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // ── 몸 전체 변형 (숨쉬기 / 아장아장) ──────────────────
  ctx.translate(0, bounce);
  ctx.scale((dirX < 0 ? -1 : 1) * sqX, sqY);
  ctx.rotate(lean);

  // ── 짧은 다리와 동그란 신발 ───────────────────────────
  for (const side of [-1, 1] as const) {
    const lift = moving ? Math.max(0, Math.sin(walk + (side > 0 ? Math.PI : 0))) * 3.2 * rm : 0;
    const fx = side * 10;
    ctx.fillStyle = shade(coatLo, -0.18);
    roundRect(ctx, fx - 4.6, -12.5 - lift, 9.2, 8, 4.2);
    ctx.fill();
    // 신발
    ctx.fillStyle = boot;
    ctx.beginPath();
    ctx.ellipse(fx, -4.6 - lift, 9.3, 5.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = bootLo;
    ctx.beginPath();
    ctx.ellipse(fx, -2.5 - lift, 8.4, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath();
    ctx.ellipse(fx - 2.2, -6.4 - lift, 3.4, 2.1, -0.2, 0, Math.PI * 2);
    ctx.fill();
    // 발등에 앉은 눈
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.ellipse(fx, -8.6 - lift, 5, 1.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ── 통통한 몸통 (패딩 코트, 아래로 퍼지는 배 모양) ────
  const bodyGrad = ctx.createLinearGradient(-20, -44, 16, -4);
  bodyGrad.addColorStop(0, coatHi);
  bodyGrad.addColorStop(0.55, coat);
  bodyGrad.addColorStop(1, coatLo);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-18.6, -41);
  ctx.bezierCurveTo(-24.4, -33, -23.6, -13, -15.4, -7.2);
  ctx.quadraticCurveTo(0, -2.2, 15.4, -7.2);
  ctx.bezierCurveTo(23.6, -13, 24.4, -33, 18.6, -41);
  ctx.quadraticCurveTo(0, -47, -18.6, -41);
  ctx.closePath();
  ctx.fill();

  // 패딩 주름
  ctx.strokeStyle = tint(coatLo, 0.42);
  ctx.lineWidth = 0.9;
  for (const wy of [-31.5, -24.5]) {
    ctx.beginPath();
    ctx.moveTo(-16.4, wy);
    ctx.quadraticCurveTo(0, wy + 1.6, 16.4, wy);
    ctx.stroke();
  }

  // 여밈선 (등불 색 액센트)
  ctx.strokeStyle = tint(accent, 0.85);
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -37.5);
  ctx.lineTo(0, -9.5);
  ctx.stroke();
  // 단추
  ctx.fillStyle = tint(accent, 0.95);
  for (const by of [-31, -22]) {
    ctx.beginPath();
    ctx.arc(0, by, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
  // 주머니 (둥근 호)
  ctx.strokeStyle = tint(coatLo, 0.62);
  ctx.lineWidth = 1.1;
  for (const px of [-10.4, 10.4]) {
    ctx.beginPath();
    ctx.arc(px, -16.4, 3.4, Math.PI * 0.12, Math.PI * 0.88);
    ctx.stroke();
  }
  // 밑단 털
  ctx.fillStyle = '#F3E6D4';
  roundRect(ctx, -15.8, -11.4, 31.6, 5, 2.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.32)';
  for (const fx of [-10.5, -3.5, 3.5, 10.5]) {
    ctx.beginPath();
    ctx.arc(fx, -10.6, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // ── 목 (짧고 통통) ────────────────────────────────────
  ctx.fillStyle = skinLo;
  roundRect(ctx, -5.4, -53, 10.8, 9, 4.6);
  ctx.fill();

  // ── 목도리 몸통 ───────────────────────────────────────
  const bandGrad = ctx.createLinearGradient(0, -49, 0, -37);
  bandGrad.addColorStop(0, scarfLo);
  bandGrad.addColorStop(0.45, scarf);
  bandGrad.addColorStop(1, scarfLo);
  ctx.fillStyle = bandGrad;
  roundRect(ctx, -18, -49.5, 36, 11.4, 5.7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(96,74,52,0.1)';
  ctx.lineWidth = 0.8;
  for (let k = -6; k <= 6; k++) {
    ctx.beginPath();
    ctx.moveTo(k * 2.7, -48.4);
    ctx.lineTo(k * 2.7, -38.6);
    ctx.stroke();
  }
  ctx.fillStyle = tint(accent, 0.72);
  roundRect(ctx, -18, -41.6, 36, 2.4, 1.2);
  ctx.fill();

  // ── 뒤쪽 팔(왼팔) ─────────────────────────────────────
  ctx.save();
  ctx.translate(-21.4, -37);
  ctx.rotate(0.52 + swing * 0.75);
  ctx.fillStyle = coatLo;
  roundRect(ctx, -4.7, -2.6, 9.4, 15.4, 4.7);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  roundRect(ctx, -3.7, -1.8, 2.6, 10, 1.3);
  ctx.fill();
  ctx.fillStyle = '#EFE0CE';
  roundRect(ctx, -5, 10.4, 10, 4.8, 2.4);
  ctx.fill();
  // 벙어리장갑
  ctx.fillStyle = mittenLo;
  ctx.beginPath();
  ctx.arc(0, 18, 5.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.arc(-1.6, 16.2, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // ── 머리 ──────────────────────────────────────────────
  const headY = -70;
  const headRx = 27;
  const headRy = 24.8;

  // 귀 (작고 동그랗게)
  ctx.fillStyle = skinLo;
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.ellipse(side * (headRx - 1.6), headY + 2.6, 4.2, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // 얼굴
  const headGrad = ctx.createRadialGradient(-8, headY - 9, 3, 0, headY + 2, headRx + 12);
  headGrad.addColorStop(0, skinHi);
  headGrad.addColorStop(0.7, skin);
  headGrad.addColorStop(1, skinLo);
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(0, headY, headRx, headRy, 0, 0, Math.PI * 2);
  ctx.fill();

  // ── 머리카락 (이마 위 둥근 앞머리) ────────────────────
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.ellipse(0, headY - 1.2, headRx - 0.5, headRy - 1, 0, Math.PI * 1.02, Math.PI * 1.98);
  ctx.fill();
  // 이마 앞머리 (둥근 뱅)
  ctx.beginPath();
  if (isMale) {
    // 남자: 살짝 옆으로 넘긴 짧은 앞머리
    ctx.moveTo(-25, -79);
    ctx.quadraticCurveTo(-24, -86, -10, -87.4);
    ctx.quadraticCurveTo(4, -88.6, 15, -84.4);
    ctx.quadraticCurveTo(24, -80.6, 25, -76.2);
    ctx.quadraticCurveTo(17, -79.6, 8, -79.2);
    ctx.quadraticCurveTo(-2, -78.6, -9, -80.4);
    ctx.quadraticCurveTo(-17, -82.4, -25, -79);
  } else {
    // 여자: 둥글게 떨어지는 뱅 + 옆머리
    ctx.moveTo(-26, -79);
    ctx.quadraticCurveTo(-25.4, -86.6, -11, -88.4);
    ctx.quadraticCurveTo(2, -90, 12, -86.6);
    ctx.quadraticCurveTo(23, -82.4, 26, -77.4);
    ctx.quadraticCurveTo(19.6, -80, 13.6, -79.6);
    ctx.quadraticCurveTo(8.6, -76, 4.2, -79.6);
    ctx.quadraticCurveTo(0, -75.6, -4.4, -79.6);
    ctx.quadraticCurveTo(-9.4, -76, -13.6, -79.6);
    ctx.quadraticCurveTo(-19.6, -80, -26, -79);
  }
  ctx.closePath();
  ctx.fill();
  // 머리카락 결
  ctx.strokeStyle = tint(hairHi, 0.9);
  ctx.lineWidth = 1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6, -86.2);
  ctx.quadraticCurveTo(-9.4, -83, -11.4, -80.4);
  ctx.stroke();
  if (!isMale) {
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(side * 20, -84);
      ctx.quadraticCurveTo(side * 24.4, -76, side * 22.6, -64);
      ctx.stroke();
    }
  }

  // ── 눈 (크고 반짝이는 동그란 눈) ──────────────────────
  const eyeY = headY + 3.2;
  const eyeX = 11.2;
  const eyeRx = isMale ? 5.2 : 5.6;
  const eyeRy = isMale ? 6.8 : 7.2;
  for (const side of [-1, 1] as const) {
    const ex = side * eyeX;
    if (blink > 0.55) {
      ctx.strokeStyle = '#2C2733';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, eyeY + 1.8, 4.4, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else {
      const ry = eyeRy * (1 - blink * 0.8);
      // 눈알
      ctx.fillStyle = '#2C2733';
      ctx.beginPath();
      ctx.ellipse(ex + lookX * 0.5, eyeY + lookY * 0.6, eyeRx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      // 아래쪽 등불 빛 반사
      ctx.fillStyle = tint(accent, 0.5);
      ctx.beginPath();
      ctx.ellipse(ex + lookX * 0.5, eyeY + lookY * 0.6 + ry * 0.5, eyeRx * 0.62, Math.max(0.7, ry * 0.3), 0, 0, Math.PI * 2);
      ctx.fill();
      // 큰 하이라이트
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex + lookX * 0.5 - 1.9, eyeY + lookY * 0.6 - ry * 0.42, Math.min(2.7, ry * 0.44), 0, Math.PI * 2);
      ctx.fill();
      // 작은 반짝임
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(ex + lookX * 0.5 + 2, eyeY + lookY * 0.6 + ry * 0.34, Math.min(1.2, ry * 0.22), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // 속눈썹 (여자)
  if (!isMale) {
    ctx.strokeStyle = '#2C2733';
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(side * (eyeX + 5.2), eyeY - 4.2);
      ctx.lineTo(side * (eyeX + 6.8), eyeY - 5.4);
      ctx.stroke();
    }
  }

  // ── 볼터치 (발그레) ───────────────────────────────────
  for (const side of [-1, 1] as const) {
    const bx = side * 17.6;
    const by = headY + 8.4;
    const blush = ctx.createRadialGradient(bx, by, 0.3, bx, by, 6.6);
    blush.addColorStop(0, isMale ? 'rgba(255,128,134,0.3)' : 'rgba(255,122,132,0.62)');
    blush.addColorStop(0.55, isMale ? 'rgba(255,146,148,0.16)' : 'rgba(255,146,148,0.34)');
    blush.addColorStop(1, 'rgba(255,160,160,0)');
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.ellipse(bx, by, 6.4, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ── 코 (작고 동그란) ──────────────────────────────────
  ctx.fillStyle = skinDeep;
  ctx.beginPath();
  ctx.ellipse(lookX * 0.5, headY + 10.4, 2.2, 1.7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.beginPath();
  ctx.ellipse(lookX * 0.5 - 0.6, headY + 9.9, 0.7, 0.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // ── 입 (작고 둥근 미소) ───────────────────────────────
  const mouthY = headY + 15.4;
  ctx.strokeStyle = '#8F4A4E';
  ctx.lineWidth = 1.35;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, mouthY - 1.4, 4.1, Math.PI * 0.18, Math.PI * 0.82);
  ctx.stroke();
  if (!isMale) {
    ctx.fillStyle = 'rgba(186,86,96,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, mouthY + 1.1, 2.1, 1.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ── 모자 ──────────────────────────────────────────────
  if (profile.hat === 'beanie') {
    const domeGrad = ctx.createLinearGradient(-16, -98, 16, -74);
    domeGrad.addColorStop(0, shade(hatMain, 0.18));
    domeGrad.addColorStop(1, hatLo);
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.moveTo(-24.6, -76.4);
    ctx.quadraticCurveTo(-25, -95, 0, -96.4);
    ctx.quadraticCurveTo(25, -95, 24.6, -76.4);
    ctx.closePath();
    ctx.fill();
    // 니트 세로 결
    ctx.strokeStyle = 'rgba(0,0,0,0.1)';
    ctx.lineWidth = 0.9;
    for (let k = -3; k <= 3; k++) {
      ctx.beginPath();
      ctx.moveTo(k * 5.4, -77);
      ctx.quadraticCurveTo(k * 5, -88, k * 3.6, -94.6);
      ctx.stroke();
    }
    // 접힌 단
    ctx.fillStyle = hatLo;
    roundRect(ctx, -26.4, -83.4, 52.8, 8.4, 4.2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.1)';
    ctx.lineWidth = 0.8;
    for (let k = -7; k <= 7; k++) {
      ctx.beginPath();
      ctx.moveTo(k * 3.2, -82.8);
      ctx.lineTo(k * 3.2, -75.6);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRect(ctx, -26.4, -83.4, 52.8, 2.6, 1.3);
    ctx.fill();
    // 털방울
    ctx.fillStyle = '#F8EDE0';
    ctx.beginPath();
    ctx.arc(0, -100, 6.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-4.2, -98, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(4.2, -97.8, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(-2, -101.6, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (profile.hat === 'earmuffs') {
    // 머리 띠
    ctx.strokeStyle = '#4A5B78';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(0, headY, headRx + 1.6, Math.PI * 1.03, Math.PI * 1.97);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.24)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, headY, headRx + 1.6, Math.PI * 1.08, Math.PI * 1.9);
    ctx.stroke();
    // 폭신 귀마개
    for (const side of [-1, 1] as const) {
      const cx = side * (headRx + 1.8);
      const cy = headY + 2;
      ctx.fillStyle = '#F8EDE0';
      ctx.beginPath();
      ctx.arc(cx, cy, 8.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hatMain;
      ctx.beginPath();
      ctx.arc(cx, cy, 6.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.36)';
      ctx.beginPath();
      ctx.arc(cx - 1.9, cy - 2.2, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // 중절모
    ctx.fillStyle = hatMain;
    roundRect(ctx, -14.6, -111, 29.2, 20.6, 3.2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    roundRect(ctx, -11.6, -109.6, 4.6, 17.4, 2);
    ctx.fill();
    ctx.fillStyle = '#B4474F';
    roundRect(ctx, -14.6, -96.6, 29.2, 4.8, 1.6);
    ctx.fill();
    ctx.fillStyle = hatMain;
    roundRect(ctx, -24.4, -93.6, 48.8, 5.8, 2.9);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    roundRect(ctx, -24.4, -93.6, 48.8, 1.8, 0.9);
    ctx.fill();
  }

  // ── 앞쪽 팔(오른팔) + 미니 등불 ──────────────────────
  ctx.save();
  ctx.translate(21.4, -37);
  ctx.rotate(-0.46 - swing * 0.7);
  ctx.fillStyle = coat;
  roundRect(ctx, -4.7, -2.6, 9.4, 15.4, 4.7);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  roundRect(ctx, -3.6, -1.8, 2.8, 10, 1.4);
  ctx.fill();
  ctx.fillStyle = '#EFE0CE';
  roundRect(ctx, -5, 10.4, 10, 4.8, 2.4);
  ctx.fill();
  // 벙어리장갑
  ctx.fillStyle = mitten;
  ctx.beginPath();
  ctx.arc(0, 18, 5.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(3.4, 15, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.arc(-1.7, 16.4, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // 등불 줄
  ctx.strokeStyle = '#9C8A74';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(0, 21.4);
  ctx.lineTo(0, 23.4);
  ctx.stroke();
  // 빛무리
  ctx.translate(0, 2.4);
  const lampGlow = ctx.createRadialGradient(0, 27.5, 1, 0, 27.5, 15.5);
  lampGlow.addColorStop(0, tint(accent, 0.52));
  lampGlow.addColorStop(0.5, tint(accent, 0.17));
  lampGlow.addColorStop(1, tint(accent, 0));
  ctx.fillStyle = lampGlow;
  ctx.beginPath();
  ctx.arc(0, 27.5, 15.5, 0, Math.PI * 2);
  ctx.fill();
  // 등불 몸통
  ctx.fillStyle = shade(accent, -0.2);
  roundRect(ctx, -5, 21.8, 10, 3, 1.2);
  ctx.fill();
  roundRect(ctx, -5, 29.6, 10, 3, 1.2);
  ctx.fill();
  const glass = ctx.createLinearGradient(-4, 23.4, 4, 29.8);
  glass.addColorStop(0, '#FFF8E4');
  glass.addColorStop(1, shade(accent, 0.25));
  ctx.fillStyle = glass;
  roundRect(ctx, -4.2, 23.4, 8.4, 7.4, 3.2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,196,110,0.95)';
  ctx.beginPath();
  ctx.ellipse(0, 27.2, 1.5, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(0, 27.8, 0.7, 1, 0, 0, Math.PI * 2);
  ctx.fill();
  // 손잡이
  ctx.strokeStyle = shade(accent, -0.35);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(0, 21.8, 2.6, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // ── 목도리 자락 (몸 앞으로 늘어진 끝, 살랑임) ────────
  const sway = (moving ? Math.sin(walk * 0.5 + 0.8) * 3.4 : Math.sin(t * 2.1 + 0.4) * 1.6) * rm;
  const swing2 = moving ? Math.sin(walk * 0.5 + 0.8) * 1.2 * rm : 0;
  ctx.fillStyle = scarf;
  ctx.beginPath();
  ctx.moveTo(-16.6, -41);
  ctx.quadraticCurveTo(-18.4 + sway * 0.4, -32, -17.2 + sway, -25.4 + swing2);
  ctx.quadraticCurveTo(-16.6 + sway, -22.4 + swing2, -13.8 + sway, -22.6 + swing2);
  ctx.quadraticCurveTo(-11.4 + sway * 0.5, -28, -10.8, -33.6);
  ctx.quadraticCurveTo(-10.6, -37.6, -11.8, -41);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,95,70,0.14)';
  ctx.lineWidth = 0.8;
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    ctx.moveTo(-15.8 + k * 1.6, -39.8);
    ctx.quadraticCurveTo(-16.6 + k * 1.5 + sway * 0.3, -31, -15.2 + k * 1.5 + sway, -24.6);
    ctx.stroke();
  }
  // 술
  ctx.strokeStyle = scarf;
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 3; i++) {
    const fx = -15.4 + sway + i * 1.2;
    const fy = -22.8 + swing2 + i * 0.2;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + 0.2, fy + 2.6);
    ctx.stroke();
  }

  // ── 걸을 때 발밑 눈가루 ───────────────────────────────
  if (moving) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const k = (t * 2.2 + i * 0.37) % 1;
      const px = -1 * (8 + k * 13);
      const py = -1.5 - k * 5.5;
      const r = 1.5 * (0.5 + k);
      ctx.globalAlpha = (1 - k) * 0.8 * rm;
      ctx.fillStyle = '#CBDDF2';
      ctx.beginPath();
      ctx.ellipse(px, py, r, r * 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}

export class GameRenderer {
  private dpr = 1;
  private viewW = 1;
  private viewH = 1;
  private skyGrad: CanvasGradient | null = null;
  private riverGrad: CanvasGradient | null = null;
  private mountainFar: number[] = [];
  private mountainNear: number[] = [];

  constructor() {
    const rand = mulberry32(9091);
    for (let i = 0; i < 26; i++) this.mountainFar.push(20 + rand() * 46);
    const rand2 = mulberry32(3311);
    for (let i = 0; i < 20; i++) this.mountainNear.push(14 + rand2() * 34);
  }

  resize(w: number, h: number, dpr: number): void {
    this.viewW = w;
    this.viewH = h;
    this.dpr = dpr;
  }

  private worldTransform(ctx: CanvasRenderingContext2D, cam: Camera, parallaxX = 1): void {
    const d = this.dpr;
    ctx.setTransform(
      d * cam.scale,
      0,
      0,
      d * cam.scale,
      -cam.x * parallaxX * cam.scale * d,
      -cam.y * cam.scale * d,
    );
  }

  private screenTransform(ctx: CanvasRenderingContext2D): void {
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  draw(ctx: CanvasRenderingContext2D, s: Scene): void {
    const cam = s.camera;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.viewW, this.viewH);
    ctx.fillStyle = COLORS.skyTop;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    this.drawSky(ctx, s);
    this.worldTransform(ctx, cam);
    if (s.zone === 'river') {
      this.drawRiverHall(ctx, s);
      this.drawBridge(ctx, s);
      this.drawBankHall(ctx, s);
    } else {
      this.drawRiver(ctx, s);
      this.drawDock(ctx);
      this.drawPlaza(ctx);
      this.drawCheerZoneGround(ctx, s);
    }
    this.drawGroundFx(ctx, s);
    this.drawActors(ctx, s);
    this.screenTransform(ctx);
    this.drawLanterns(ctx, s);
    this.drawLaunch(ctx, s);
    this.screenTransform(ctx);
    this.drawSnow(ctx, s);
    this.drawSparks(ctx, s);
  }

  // ── 하늘 ────────────────────────────────────────────────
  private drawSky(ctx: CanvasRenderingContext2D, s: Scene): void {
    const cam = s.camera;
    const p = CAMERA.lanternParallax;
    this.worldTransform(ctx, cam, p);

    if (!this.skyGrad) {
      const g = ctx.createLinearGradient(0, SKY.top - 300, 0, SKY.bottom);
      g.addColorStop(0, COLORS.skyTop);
      g.addColorStop(0.55, COLORS.skyMid);
      g.addColorStop(1, COLORS.skyLow);
      this.skyGrad = g;
    }
    ctx.fillStyle = this.skyGrad;
    ctx.fillRect(-800, SKY.top - 600, WORLD.width + 1600, SKY.bottom - SKY.top + 600);

    // 별 (트윙클)
    const stars = s.stars.stars;
    const count = Math.floor(stars.length * s.quality);
    for (let i = 0; i < count; i++) {
      const st = stars[i];
      if (st.y > SKY.bottom - 6) continue;
      const a = 0.35 + 0.35 * Math.sin(s.t * st.speed + st.phase);
      ctx.globalAlpha = Math.max(0.08, a) * (s.reducedMotion ? 0.8 : 1);
      ctx.fillStyle = COLORS.star;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 달
    const mx = 2050;
    const my = 108;
    const glow = ctx.createRadialGradient(mx, my, 10, mx, my, 170);
    glow.addColorStop(0, 'rgba(255,244,214,0.32)');
    glow.addColorStop(1, 'rgba(255,244,214,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(mx, my, 170, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.moon;
    ctx.beginPath();
    ctx.arc(mx, my, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(213,199,168,0.35)';
    ctx.beginPath();
    ctx.arc(mx - 14, my - 10, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(mx + 16, my + 12, 6, 0, Math.PI * 2);
    ctx.fill();

    // 먼 산 (패럴랙스 0.3 / 0.5)
    this.drawMountains(ctx, s, CAMERA.mountainParallaxFar, this.mountainFar, COLORS.mountainFar, HORIZON.top + 4);
    this.drawMountains(ctx, s, CAMERA.mountainParallaxNear, this.mountainNear, COLORS.mountainNear, HORIZON.bottom - 6);
    ctx.globalAlpha = 1;
  }

  private drawMountains(
    ctx: CanvasRenderingContext2D,
    s: Scene,
    parallax: number,
    heights: number[],
    color: string,
    baseY: number,
  ): void {
    const cam = s.camera;
    this.worldTransform(ctx, cam, parallax);
    ctx.fillStyle = color;
    ctx.beginPath();
    const stepX = (WORLD.width + 800) / (heights.length - 1);
    const startX = -400;
    ctx.moveTo(startX, baseY);
    for (let i = 0; i < heights.length; i++) {
      const x = startX + stepX * i;
      const h = heights[i];
      ctx.lineTo(x - stepX * 0.5, baseY);
      ctx.lineTo(x, baseY - h);
    }
    ctx.lineTo(startX + stepX * (heights.length - 1) + stepX, baseY);
    ctx.lineTo(startX + stepX * (heights.length - 1) + stepX, HORIZON.bottom + 60);
    ctx.lineTo(startX, HORIZON.bottom + 60);
    ctx.closePath();
    ctx.fill();
  }

  // ── 강 ──────────────────────────────────────────────────
  private drawRiver(ctx: CanvasRenderingContext2D, s: Scene): void {
    const cam = s.camera;
    if (!this.riverGrad) {
      const g = ctx.createLinearGradient(0, RIVER.top, 0, RIVER.bottom);
      g.addColorStop(0, '#123048');
      g.addColorStop(1, COLORS.river);
      this.riverGrad = g;
    }
    ctx.fillStyle = this.riverGrad;
    ctx.fillRect(-400, HORIZON.top, WORLD.width + 800, RIVER.bottom - HORIZON.top + 40);

    // 물결 30줄
    const rows = FX.waveRows;
    for (let i = 0; i < rows; i++) {
      const baseY = RIVER.top + ((i + 0.5) * (RIVER.bottom - RIVER.top)) / rows;
      const alpha = 0.06 + (i / rows) * 0.08;
      ctx.strokeStyle = rgba(COLORS.riverWave, alpha);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let x = -200; x <= WORLD.width + 200; x += 60) {
        const y = baseY + Math.sin(x * 0.02 + s.t * 1.6) * 3;
        if (x === -200) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // 달빛 기둥 (가장자리 없이 번지는 빛)
    this.softStreak(ctx, 2050, RIVER.top + 150, 34, 170, 'rgba(255,244,214,0.20)', 'rgba(255,244,214,0)');

    // 등불 수면 반사 — 좁은 빛기둥 + 흔들리는 물결 조각
    // (하늘 등불이 화면 위로 벗어나 보이지 않아도 물 위 반사는 남긴다)
    for (const l of s.lanterns.items) {
      const color = LANTERN_COLORS[l.wish.lanternColor];
      // 등불의 화면 x 를 월드 좌표로 되돌려 물 위에 반사를 그린다
      const wx = l.sx / cam.scale + cam.x;
      const sxScreen = l.sx;
      if (sxScreen < -60 || sxScreen > cam.viewW + 60) continue;
      const top = RIVER.top + 30;
      ctx.save();
      ctx.translate(wx + Math.sin(s.t * 0.9 + l.phase) * 4, top);
      this.softStreak(ctx, 0, 58, 9, 62, rgba(color, 0.30), rgba(color, 0));
      // 물결 조각
      for (let k = 0; k < 4; k++) {
        const wy = 20 + k * 26 + Math.sin(s.t * 1.6 + l.phase + k) * 4;
        const ww = 16 - k * 2.5;
        ctx.fillStyle = rgba(color, 0.18 - k * 0.03);
        ctx.beginPath();
        ctx.ellipse(0, wy, ww / 2, 1.6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /** 가장자리 없이 번지는 세로 빛줄기 (수면 반사) */
  private softStreak(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rx: number,
    ry: number,
    inner: string,
    outer: string,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, inner);
    g.addColorStop(0.55, inner.replace(/[\d.]+\)$/, '0.10)'));
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ── 부두 ────────────────────────────────────────────────
  private drawDock(ctx: CanvasRenderingContext2D): void {
    const x0 = WALK.dockMinX - 20;
    const x1 = WALK.dockMaxX + 20;
    ctx.fillStyle = COLORS.dock;
    ctx.fillRect(x0, DOCK.top, x1 - x0, DOCK.bottom - DOCK.top);

    // 판자 이음선
    ctx.strokeStyle = COLORS.dockDark;
    ctx.lineWidth = 2;
    for (let x = x0 + 30; x < x1; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, DOCK.top);
      ctx.lineTo(x, DOCK.bottom);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(x0, DOCK.top + 30);
    ctx.lineTo(x1, DOCK.top + 30);
    ctx.stroke();

    // 눈 쌓인 가장자리
    ctx.fillStyle = COLORS.dockSnow;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(x0, DOCK.top + 4);
    for (let x = x0; x <= x1; x += 24) {
      ctx.lineTo(x, DOCK.top + 2 + Math.sin(x * 0.05) * 2);
    }
    ctx.lineTo(x1, DOCK.top - 4);
    ctx.lineTo(x0, DOCK.top - 4);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    // 난간
    ctx.strokeStyle = COLORS.dockDark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x0, DOCK.top - 2);
    ctx.lineTo(x1, DOCK.top - 2);
    ctx.stroke();
    for (let x = x0 + 20; x <= x1 - 10; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, DOCK.top - 2);
      ctx.lineTo(x, DOCK.top - 26);
      ctx.stroke();
    }
  }

  // ── 눈 광장 ─────────────────────────────────────────────
  private drawPlaza(ctx: CanvasRenderingContext2D): void {
    const g = ctx.createLinearGradient(0, PLAZA.top, 0, PLAZA.bottom);
    g.addColorStop(0, '#C9D3E2');
    g.addColorStop(0.18, COLORS.snow);
    g.addColorStop(1, '#EAF0F9');
    ctx.fillStyle = g;
    ctx.fillRect(-400, PLAZA.top, WORLD.width + 800, PLAZA.bottom - PLAZA.top + WORLD_SKIRT);

    // 물가 어두운 경계
    ctx.fillStyle = 'rgba(40,60,90,0.18)';
    ctx.fillRect(-400, PLAZA.top, WORLD.width + 800, 10);

    // 눈 패치
    for (const p of snowPatches) {
      ctx.fillStyle = rgba(COLORS.snowPatch, 0.5);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.r, p.r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ── 발자국 ──────────────────────────────────────────────
  private drawGroundFx(ctx: CanvasRenderingContext2D, s: Scene): void {
    for (const f of s.footprints.items) {
      if (!f.active) continue;
      const age = (s.t - f.born) / FX.footprintLife;
      if (age > 1) continue;
      ctx.fillStyle = `rgba(120,138,168,${0.28 * (1 - age)})`;
      ctx.beginPath();
      ctx.ellipse(f.x + (f.left ? -5 : 5), f.y, 4.2, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ── 장애물·아바타 (y 정렬) ──────────────────────────────
  private drawActors(ctx: CanvasRenderingContext2D, s: Scene): void {
    const { player } = s;

    // 뒤쪽 장애물
    this.drawObstacles(ctx, s, (y) => y < player.y);

    // 아바타들(내 아바타 + 다른 사람) — 아래쪽이 앞
    const avatars: { y: number; draw: () => void }[] = [
      {
        y: player.y,
        draw: () => {
          drawAvatar(ctx, player.x, player.y, PLAYER.bodyScale, player.profile, s.t, player.moving, player.dirX, {
            reducedMotion: s.reducedMotion,
            dirY: player.dirY,
            ring: 'mine',
          });
          this.labelAvatar(ctx, player.x, player.y, player.profile.nickname, s.camera.scale, true);
          this.drawBubble(ctx, player.x, player.y, s.bubbles, 'me', s.camera.scale, true);
        },
      },
    ];
    for (const r of s.remotes) {
      if (r.zone !== s.zone) continue;
      avatars.push({
        y: r.drawY,
        draw: () => {
          ctx.globalAlpha = r.stale ? 0.45 : 1;
          drawAvatar(ctx, r.drawX, r.drawY, PLAYER.bodyScale, r.profile, s.t, r.moving, r.dirX, {
            reducedMotion: s.reducedMotion,
            dirY: r.dirY,
            ring: 'other',
          });
          this.labelAvatar(ctx, r.drawX, r.drawY, r.profile.nickname, s.camera.scale);
          this.drawBubble(ctx, r.drawX, r.drawY, s.bubbles, r.key, s.camera.scale, true);
          ctx.globalAlpha = 1;
        },
      });
    }
    avatars.sort((a, b) => a.y - b.y);
    for (const a of avatars) a.draw();

    // 앞쪽 장애물
    this.drawObstacles(ctx, s, (y) => y >= player.y);
  }

  private drawObstacles(ctx: CanvasRenderingContext2D, s: Scene, filter: (y: number) => boolean): void {
    const items: { y: number; fn: () => void }[] = [];
    if (s.zone === 'river') {
      for (const p of POSTS2) {
        if (!filter(p.y)) continue;
        items.push({ y: p.y, fn: () => this.drawLanternPost(ctx, p.x, p.y, p.hue, s.t) });
      }
      for (const b of BENCHES2) {
        if (!filter(b.y)) continue;
        items.push({ y: b.y, fn: () => this.drawBench(ctx, b.x, b.y, b.w, b.h) });
      }
      // 나무 다리 난간 기둥은 다리 위 y 순서로 그린다
      items.sort((a, b) => a.y - b.y);
      for (const it of items) it.fn();
      return;
    }

    for (const t of TREES) {
      if (!filter(t.y)) continue;
      items.push({ y: t.y, fn: () => this.drawTree(ctx, t.x, t.y, t.r) });
    }
    for (const b of BENCHES) {
      if (!filter(b.y)) continue;
      items.push({ y: b.y, fn: () => this.drawBench(ctx, b.x, b.y, b.w, b.h) });
    }
    for (const l of LAMPS) {
      if (!filter(l.y)) continue;
      items.push({ y: l.y, fn: () => this.drawLamp(ctx, l.x, l.y, s.t) });
    }
    if (filter(SIGN.y)) items.push({ y: SIGN.y, fn: () => this.drawSign(ctx, SIGN.x, SIGN.y, SIGN.w, SIGN.h) });
    // 응원·위로 존 — 모닥불 · 통나무 의자 · 안내 팻말
    if (filter(CHEER_PROPS.fire.y)) {
      items.push({ y: CHEER_PROPS.fire.y, fn: () => this.drawCampfire(ctx, CHEER_PROPS.fire.x, CHEER_PROPS.fire.y, s.t) });
    }
    for (const b of CHEER_PROPS.benches) {
      if (!filter(b.y)) continue;
      items.push({ y: b.y, fn: () => this.drawLogBench(ctx, b.x, b.y, b.w, b.h) });
    }
    if (filter(CHEER_PROPS.sign.y)) {
      items.push({
        y: CHEER_PROPS.sign.y,
        fn: () => this.drawZoneSign(ctx, CHEER_PROPS.sign.x, CHEER_PROPS.sign.y, CHEER_PROPS.sign.w, CHEER_PROPS.sign.h),
      });
    }
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.fn();
  }

  private drawTree(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    ctx.fillStyle = 'rgba(20,30,50,0.14)';
    ctx.beginPath();
    ctx.ellipse(x, y + 6, r * 0.9, r * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = COLORS.treeTrunk;
    ctx.fillRect(x - 5, y - 34, 10, 34);

    ctx.fillStyle = COLORS.treeLeaf;
    ctx.beginPath();
    ctx.arc(x, y - 52, r, 0, Math.PI * 2);
    ctx.arc(x - r * 0.72, y - 34, r * 0.72, 0, Math.PI * 2);
    ctx.arc(x + r * 0.72, y - 34, r * 0.72, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = COLORS.treeSnow;
    ctx.beginPath();
    ctx.arc(x - 4, y - 62, r * 0.72, Math.PI * 1.05, Math.PI * 1.95);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - r * 0.82, y - 42, r * 0.5, Math.PI * 1.05, Math.PI * 1.9);
    ctx.fill();
  }

  private drawBench(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
    ctx.fillStyle = 'rgba(20,30,50,0.14)';
    ctx.beginPath();
    ctx.ellipse(x, y + h * 0.4, w * 0.55, h * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    const halfW = w / 2;
    const top = y - 12;
    ctx.fillStyle = COLORS.benchWood;
    roundRect(ctx, x - halfW, top, w, 9, 3);
    ctx.fill();
    roundRect(ctx, x - halfW, top + 12, w, 7, 3);
    ctx.fill();
    ctx.fillStyle = COLORS.benchWood;
    ctx.fillRect(x - halfW + 8, top + 8, 6, 18);
    ctx.fillRect(x + halfW - 14, top + 8, 6, 18);

    ctx.fillStyle = COLORS.dockSnow;
    ctx.globalAlpha = 0.9;
    roundRect(ctx, x - halfW - 2, top - 4, w + 4, 5, 2.5);
    ctx.fill();
    ctx.globalAlpha = 1;

    // 등받이
    ctx.fillStyle = COLORS.benchWood;
    roundRect(ctx, x - halfW, top - 20, w, 7, 3);
    ctx.fill();
    ctx.fillStyle = COLORS.dockSnow;
    ctx.globalAlpha = 0.75;
    roundRect(ctx, x - halfW, top - 23, w, 4, 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  private drawLamp(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
    const flicker = 0.9 + Math.sin(t * 3.1 + x) * 0.1;
    const g = ctx.createRadialGradient(x, y - 96, 6, x, y - 96, 96 * flicker);
    g.addColorStop(0, 'rgba(255,201,120,0.30)');
    g.addColorStop(1, 'rgba(255,201,120,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y - 96, 96 * flicker, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = COLORS.lampPost;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, y + 6);
    ctx.lineTo(x, y - 88);
    ctx.stroke();

    ctx.fillStyle = COLORS.lampPost;
    roundRect(ctx, x - 11, y - 104, 22, 18, 5);
    ctx.fill();
    ctx.fillStyle = rgba(COLORS.lampWarm, 0.92 * flicker);
    roundRect(ctx, x - 7.5, y - 100.5, 15, 11, 4);
    ctx.fill();
    ctx.fillStyle = COLORS.dockSnow;
    ctx.beginPath();
    ctx.ellipse(x, y - 105, 13, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawSign(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
    ctx.fillStyle = 'rgba(20,30,50,0.14)';
    ctx.beginPath();
    ctx.ellipse(x, y + h * 0.5, w * 0.45, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.signBoard;
    ctx.fillRect(x - 3, y - 6, 6, 22);
    roundRect(ctx, x - w / 2, y - 40, w, 34, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    roundRect(ctx, x - w / 2 + 12, y - 32, w - 30, 3.4, 2);
    ctx.fill();
    roundRect(ctx, x - w / 2 + 12, y - 24, w - 44, 3.4, 2);
    ctx.fill();
    roundRect(ctx, x - w / 2 + 12, y - 16, w - 64, 3.4, 2);
    ctx.fill();
    ctx.fillStyle = COLORS.dockSnow;
    roundRect(ctx, x - w / 2 - 2, y - 43, w + 4, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = '#C4574F';
    ctx.beginPath();
    ctx.arc(x + w / 2 - 16, y - 26, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // ── 응원·위로 존 (1관) ─────────────────────────────────
  /** 바닥에 번지는 따뜻한 원형 빛 + 점선 링 */
  private drawCheerZoneGround(ctx: CanvasRenderingContext2D, s: Scene): void {
    const z = CHEER_ZONE;
    const flick = 0.9 + 0.1 * Math.sin(s.t * 2.6);
    const g = ctx.createRadialGradient(z.x, z.y + 8, 8, z.x, z.y + 8, z.r * 1.06);
    g.addColorStop(0, `rgba(255,198,116,${0.3 * flick})`);
    g.addColorStop(0.5, `rgba(255,176,94,${0.16 * flick})`);
    g.addColorStop(1, 'rgba(255,168,88,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(z.x, z.y + 8, z.r * 1.06, z.r * 0.64, 0, 0, Math.PI * 2);
    ctx.fill();

    // 밟아서 살짝 녹은 눈
    ctx.fillStyle = 'rgba(246,238,226,0.5)';
    ctx.beginPath();
    ctx.ellipse(z.x, z.y + 12, z.r * 0.62, z.r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();

    // 점선 링
    ctx.save();
    ctx.setLineDash([16, 13]);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = `rgba(255,206,140,${0.42 * flick})`;
    ctx.beginPath();
    ctx.ellipse(z.x, z.y + 8, z.r * 0.86, z.r * 0.52, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 작은 발자국 자국 몇 개
    ctx.fillStyle = 'rgba(190,200,220,0.3)';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.6;
      ctx.beginPath();
      ctx.ellipse(z.x + Math.cos(a) * z.r * 0.44, z.y + 8 + Math.sin(a) * z.r * 0.26, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** 모닥불 — 돌 테두리, 장작, 흔들리는 불꽃과 불티 */
  private drawCampfire(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
    // 바닥 그림자
    ctx.fillStyle = 'rgba(20,30,50,0.16)';
    ctx.beginPath();
    ctx.ellipse(x, y + 4, 34, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // 돌 테두리
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const sx = x + Math.cos(a) * 26;
      const sy = y + Math.sin(a) * 9;
      ctx.fillStyle = i % 2 === 0 ? '#6E7486' : '#5C6274';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 6.4, 4.4, a * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      ctx.ellipse(sx, sy - 1.6, 3.4, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 장작 (엇갈린 통나무)
    ctx.fillStyle = '#5A3E2B';
    roundRect(ctx, x - 16, y - 8, 32, 7, 3.5);
    ctx.fill();
    ctx.save();
    ctx.translate(x, y - 3);
    ctx.rotate(0.32);
    ctx.fillStyle = '#6B4A32';
    roundRect(ctx, -16, -4, 32, 7, 3.5);
    ctx.fill();
    ctx.restore();

    // 불꽃 빛무리
    const flick = 0.82 + 0.18 * Math.sin(t * 7.3 + x * 0.1);
    const glow = ctx.createRadialGradient(x, y - 16, 4, x, y - 16, 70 * flick);
    glow.addColorStop(0, 'rgba(255,186,96,0.42)');
    glow.addColorStop(0.45, 'rgba(255,148,72,0.18)');
    glow.addColorStop(1, 'rgba(255,140,70,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(x, y - 14, 70 * flick, 44 * flick, 0, 0, Math.PI * 2);
    ctx.fill();

    // 불꽃 (바깥 → 안쪽)
    const flame = (w: number, h: number, color: string, sway: number): void => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - w, y - 4);
      ctx.quadraticCurveTo(x - w * 0.9, y - 4 - h * 0.55, x + sway, y - 4 - h);
      ctx.quadraticCurveTo(x + w * 0.9, y - 4 - h * 0.55, x + w, y - 4);
      ctx.quadraticCurveTo(x, y + 2, x - w, y - 4);
      ctx.closePath();
      ctx.fill();
    };
    flame(15, 34 + Math.sin(t * 6.1) * 3, 'rgba(255,140,54,0.92)', Math.sin(t * 5.2) * 3.4);
    flame(10, 25 + Math.sin(t * 7.7 + 1) * 2.6, 'rgba(255,187,88,0.96)', Math.sin(t * 6.4 + 0.7) * 2.6);
    flame(5.6, 15 + Math.sin(t * 9.3 + 2) * 2, 'rgba(255,240,190,0.98)', Math.sin(t * 8.1 + 1.4) * 1.6);

    // 불티
    for (let i = 0; i < 5; i++) {
      const k = ((t * 0.55 + i * 0.21) % 1);
      ctx.globalAlpha = (1 - k) * 0.75;
      ctx.fillStyle = i % 2 === 0 ? '#FFD08A' : '#FFB066';
      ctx.beginPath();
      ctx.arc(x + Math.sin(t * 2 + i) * 12 * k, y - 10 - k * 46, 1.4 * (1 - k * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** 통나무 의자 (응원·위로 존) */
  private drawLogBench(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
    ctx.fillStyle = 'rgba(20,30,50,0.16)';
    ctx.beginPath();
    ctx.ellipse(x, y + h * 0.4, w * 0.55, h * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    const halfW = w / 2;
    const top = y - 10;
    // 통나무 본체
    ctx.fillStyle = '#6A4B33';
    roundRect(ctx, x - halfW, top, w, 15, 7.5);
    ctx.fill();
    // 나이테 (양 끝)
    for (const side of [-1, 1] as const) {
      const cx = x + side * halfW;
      ctx.fillStyle = '#8A6746';
      ctx.beginPath();
      ctx.ellipse(cx, top + 7.5, 5.2, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,60,38,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, top + 7.5, 2.6, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 다리
    ctx.fillStyle = '#523A28';
    ctx.fillRect(x - halfW + 10, top + 13, 7, 12);
    ctx.fillRect(x + halfW - 17, top + 13, 7, 12);
    // 눈 얹힘
    ctx.fillStyle = 'rgba(240,246,255,0.85)';
    roundRect(ctx, x - halfW - 1, top - 4, w + 2, 5.4, 2.7);
    ctx.fill();
  }

  /** 「💬 응원·위로 존」 안내 팻말 */
  private drawZoneSign(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
    ctx.fillStyle = 'rgba(20,30,50,0.16)';
    ctx.beginPath();
    ctx.ellipse(x, y + h * 0.5, w * 0.4, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // 기둥
    ctx.fillStyle = '#6B533C';
    ctx.fillRect(x - 4, y - 6, 8, 22);
    // 판
    const boardTop = y - 56;
    ctx.fillStyle = '#7A5C42';
    roundRect(ctx, x - w / 2, boardTop, w, 46, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(45,32,22,0.55)';
    ctx.lineWidth = 2;
    roundRect(ctx, x - w / 2, boardTop, w, 46, 6);
    ctx.stroke();
    // 눈 얹힌 윗면
    ctx.fillStyle = 'rgba(244,249,255,0.9)';
    roundRect(ctx, x - w / 2 - 2, boardTop - 4, w + 4, 6, 3);
    ctx.fill();

    // 글씨
    ctx.fillStyle = '#FFF3DE';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 15px "Pretendard", system-ui, -apple-system, sans-serif';
    ctx.fillText('💬 응원·위로 존', x, boardTop + 18);
    ctx.fillStyle = 'rgba(255,226,182,0.85)';
    ctx.font = '600 10.5px "Pretendard", system-ui, -apple-system, sans-serif';
    ctx.fillText('한마디 건네보세요', x, boardTop + 34);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  // ── 2관 강변 등불길 ────────────────────────────────────
  /** 강물 — 달빛 기둥과 등불 반사 */
  private drawRiverHall(ctx: CanvasRenderingContext2D, s: Scene): void {
    const cam = s.camera;
    const g = ctx.createLinearGradient(0, RIVER2.top, 0, RIVER2.bottom);
    g.addColorStop(0, '#112C45');
    g.addColorStop(0.55, '#0C2136');
    g.addColorStop(1, '#0A1A2A');
    ctx.fillStyle = g;
    ctx.fillRect(-400, HORIZON.top, WORLD.width + 800, RIVER2.bottom - HORIZON.top + 8);

    // 물결
    const rows = 26;
    for (let i = 0; i < rows; i++) {
      const baseY = RIVER2.top + 20 + ((i + 0.5) * (RIVER2.bottom - RIVER2.top - 20)) / rows;
      const alpha = 0.05 + (i / rows) * 0.09;
      ctx.strokeStyle = rgba(COLORS.riverWave, alpha);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let x = -200; x <= WORLD.width + 200; x += 60) {
        const yy = baseY + Math.sin(x * 0.018 + s.t * 1.4 + i) * 3.4;
        if (x === -200) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }

    // 달빛 기둥
    this.softStreak(ctx, 2050, RIVER2.top + 200, 40, 230, 'rgba(255,244,214,0.2)', 'rgba(255,244,214,0)');

    // 등불 수면 반사 (하늘 등불이 화면 위로 벗어나도 반사는 남긴다)
    for (const l of s.lanterns.items) {
      const color = LANTERN_COLORS[l.wish.lanternColor];
      const wx = l.sx / cam.scale + cam.x;
      if (l.sx < -60 || l.sx > cam.viewW + 60) continue;
      const top = RIVER2.top + 40;
      ctx.save();
      ctx.translate(wx + Math.sin(s.t * 0.9 + l.phase) * 5, top);
      this.softStreak(ctx, 0, 74, 10, 76, rgba(color, 0.28), rgba(color, 0));
      for (let k = 0; k < 4; k++) {
        const wy = 24 + k * 34 + Math.sin(s.t * 1.5 + l.phase + k) * 5;
        const ww = 18 - k * 2.6;
        ctx.fillStyle = rgba(color, 0.17 - k * 0.03);
        ctx.beginPath();
        ctx.ellipse(0, wy, ww / 2, 1.7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /** 나무 다리 — 강을 가로지르는 판잣다리 (눈 얹힌 난간, 아래로 갈수록 넓은 원근) */
  private drawBridge(ctx: CanvasRenderingContext2D, s: Scene): void {
    const { cx, top, bottom, halfTop, halfBottom } = BRIDGE;
    const kAt = (y: number): number => (y - top) / (bottom - top);
    const halfAt = (y: number): number => halfTop + (halfBottom - halfTop) * kAt(y);

    // 물 위 그림자
    ctx.fillStyle = 'rgba(4,10,20,0.34)';
    ctx.beginPath();
    ctx.moveTo(cx - halfTop - 12, top + 24);
    ctx.lineTo(cx + halfTop + 12, top + 24);
    ctx.lineTo(cx + halfBottom + 26, bottom + 10);
    ctx.lineTo(cx - halfBottom - 26, bottom + 10);
    ctx.closePath();
    ctx.fill();

    // 교각 (물속 기둥)
    for (let y = bottom - 30; y > top + 60; y -= 120) {
      const h = halfAt(y);
      for (const side of [-1, 1] as const) {
        const px = cx + side * (h - 20);
        ctx.fillStyle = '#33241A';
        ctx.fillRect(px - 7, y, 14, 76);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(px - 7, y, 3, 76);
      }
    }

    // 바닥 판자 — 아래로 갈수록 넓고 촘촘한 간격
    let y: number = top;
    let i = 0;
    while (y < bottom) {
      const k = kAt(y);
      const h = halfAt(y);
      const step = 9 + k * 9;
      const yy2 = Math.min(bottom, y + step);
      const h2 = halfAt(yy2);
      const tone = i % 2 === 0 ? '#755639' : '#5A4029';
      ctx.fillStyle = tone;
      ctx.beginPath();
      ctx.moveTo(cx - h, y);
      ctx.lineTo(cx + h, y);
      ctx.lineTo(cx + h2, yy2);
      ctx.lineTo(cx - h2, yy2);
      ctx.closePath();
      ctx.fill();
      // 판자 이음선
      ctx.strokeStyle = 'rgba(34,22,14,0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - h2, yy2);
      ctx.lineTo(cx + h2, yy2);
      ctx.stroke();
      y = yy2;
      i++;
    }

    // 다리 위 눈 (가장자리에서 안쪽으로 스며든 눈)
    ctx.fillStyle = 'rgba(230,240,252,0.22)';
    ctx.beginPath();
    ctx.moveTo(cx - halfTop, top);
    ctx.lineTo(cx - halfTop + 26, top);
    ctx.lineTo(cx - halfBottom + 34, bottom);
    ctx.lineTo(cx - halfBottom, bottom);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + halfTop, top);
    ctx.lineTo(cx + halfTop - 26, top);
    ctx.lineTo(cx + halfBottom - 34, bottom);
    ctx.lineTo(cx + halfBottom, bottom);
    ctx.closePath();
    ctx.fill();

    // 양쪽 난간 — 아래로 갈수록 두껍게
    for (const side of [-1, 1] as const) {
      // 난간 상판
      ctx.strokeStyle = '#4A3526';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + side * (halfTop - 8), top + 6);
      ctx.lineTo(cx + side * (halfBottom - 8), bottom + 4);
      ctx.stroke();
      // 눈 얹힌 난간
      ctx.strokeStyle = 'rgba(238,244,255,0.92)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx + side * (halfTop - 8), top + 4);
      ctx.lineTo(cx + side * (halfBottom - 8), bottom + 2);
      ctx.stroke();
      // 난간 기둥
      for (let yy = top + 18; yy < bottom; yy += 54) {
        const h = halfAt(yy);
        const px = cx + side * (h - 8);
        const ph = 16 + kAt(yy) * 16;
        ctx.fillStyle = '#5A4030';
        ctx.fillRect(px - 3.4, yy - ph, 6.8, ph);
        ctx.fillStyle = 'rgba(244,250,255,0.9)';
        roundRect(ctx, px - 5.4, yy - ph - 4, 10.8, 4.4, 2.2);
        ctx.fill();
      }
    }

    // 건너편 뱅크에 선 입구 기둥 두 개 + 등불
    for (const side of [-1, 1] as const) {
      const px = cx + side * (halfTop + 6);
      const py = top + 74;
      ctx.fillStyle = '#4A3526';
      ctx.fillRect(px - 4.6, py - 44, 9.2, 46);
      ctx.fillStyle = 'rgba(244,250,255,0.9)';
      roundRect(ctx, px - 6.6, py - 48, 13.2, 4.6, 2.3);
      ctx.fill();
      const glow = ctx.createRadialGradient(px, py - 30, 1, px, py - 30, 30);
      glow.addColorStop(0, 'rgba(255,196,110,0.55)');
      glow.addColorStop(1, 'rgba(255,196,110,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(px, py - 30, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFD79A';
      ctx.beginPath();
      ctx.ellipse(px, py - 30, 5.5, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 강변 쪽 입구 (눈 쌓인 턱)
    ctx.fillStyle = '#F3E6D4';
    roundRect(ctx, cx - halfBottom - 6, bottom - 10, (halfBottom + 6) * 2, 9, 4.5);
    ctx.fill();
    void s;
  }

  /** 강 건너편 뱅크와 가까운 쪽 강변 길 (2관) */
  private drawBankHall(ctx: CanvasRenderingContext2D, s: Scene): void {
    // 건너편 뱅크 (먼 강기슭)
    ctx.fillStyle = '#16243A';
    ctx.beginPath();
    ctx.moveTo(-400, HORIZON.top + 40);
    for (let x = -400; x <= WORLD.width + 400; x += 120) {
      ctx.lineTo(x, HORIZON.top + 34 + Math.sin(x * 0.006) * 14);
    }
    ctx.lineTo(WORLD.width + 400, RIVER2.top + 16);
    ctx.lineTo(-400, RIVER2.top + 16);
    ctx.closePath();
    ctx.fill();

    // 건너편 소나무 실루엣 + 마을 불빛
    for (let i = 0; i < 22; i++) {
      const x = 60 + i * 112;
      const baseY = HORIZON.top + 34 + Math.sin(x * 0.006) * 14;
      const h = 44 + ((i * 37) % 34);
      ctx.fillStyle = i % 3 === 0 ? '#152438' : '#122032';
      ctx.beginPath();
      ctx.moveTo(x - 16, baseY + 6);
      ctx.lineTo(x, baseY - h);
      ctx.lineTo(x + 16, baseY + 6);
      ctx.closePath();
      ctx.fill();
    }
    for (let i = 0; i < 14; i++) {
      const x = 90 + i * 170;
      const yy = RIVER2.top + 6 + ((i * 13) % 10);
      const tw = 0.55 + 0.45 * Math.sin(s.t * 1.7 + i);
      ctx.fillStyle = `rgba(255,203,124,${0.4 * tw})`;
      ctx.beginPath();
      ctx.arc(x, yy, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 가까운 강변 길
    const g = ctx.createLinearGradient(0, BANK2.top - 20, 0, BANK2.bottom);
    g.addColorStop(0, '#C6D1E1');
    g.addColorStop(0.16, COLORS.snow);
    g.addColorStop(1, '#EDF2FA');
    ctx.fillStyle = g;
    ctx.fillRect(-400, BANK2.top - 20, WORLD.width + 800, BANK2.bottom - BANK2.top + 60 + WORLD_SKIRT);

    // 물가 얼음 경계
    ctx.fillStyle = 'rgba(150,196,226,0.42)';
    ctx.beginPath();
    ctx.moveTo(-400, BANK2.top - 20);
    for (let x = -400; x <= WORLD.width + 400; x += 90) {
      ctx.lineTo(x, BANK2.top - 20 + Math.sin(x * 0.012) * 7);
    }
    ctx.lineTo(WORLD.width + 400, BANK2.top + 16);
    ctx.lineTo(-400, BANK2.top + 16);
    ctx.closePath();
    ctx.fill();
    // 물가 흰 거품
    ctx.strokeStyle = 'rgba(240,248,255,0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let x = -400; x <= WORLD.width + 400; x += 60) {
      const yy = BANK2.top - 16 + Math.sin(x * 0.012 + s.t * 0.6) * 4;
      if (x === -400) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();

    // 떠내려온 얼음 조각
    for (let i = 0; i < 9; i++) {
      const x = 120 + i * 280 + Math.sin(s.t * 0.25 + i) * 12;
      const yy = BANK2.top - 44 - ((i * 37) % 46);
      ctx.fillStyle = 'rgba(206,230,246,0.34)';
      ctx.beginPath();
      ctx.ellipse(x, yy, 40 + (i % 3) * 14, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 강변 산책로 (다져진 눈길)
    const pathGrad = ctx.createLinearGradient(0, 1250, 0, 1430);
    pathGrad.addColorStop(0, 'rgba(206,219,236,0.55)');
    pathGrad.addColorStop(0.5, 'rgba(216,227,242,0.35)');
    pathGrad.addColorStop(1, 'rgba(226,235,248,0)');
    ctx.fillStyle = pathGrad;
    ctx.fillRect(-100, 1250, WORLD.width + 200, 180);

    // 눈 패치 (강변 길)
    for (let i = 0; i < 16; i++) {
      const x = 80 + i * 150 + ((i * 53) % 40);
      const yy = BANK2.top + 70 + ((i * 71) % 240);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(x, yy, 52, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 길가 겨울 풀 포인트
    for (let i = 0; i < 12; i++) {
      const x = 140 + i * 190;
      const yy = BANK2.top + 150 + ((i * 91) % 180);
      ctx.strokeStyle = 'rgba(96,120,110,0.35)';
      ctx.lineWidth = 1.4;
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(x + k * 3, yy);
        ctx.lineTo(x + k * 6 + Math.sin(s.t + i) * 1.5, yy - 9);
        ctx.stroke();
      }
    }

    // 물가 낮은 나무 울타리 (다리 입구는 비워 둔다)
    const gapL = BRIDGE.cx - BRIDGE.halfBottom - 24;
    const gapR = BRIDGE.cx + BRIDGE.halfBottom + 24;
    for (const seg of [
      { x0: -20, x1: gapL },
      { x0: gapR, x1: WORLD.width + 20 },
    ]) {
      const fy = BANK2.top + 20;
      ctx.strokeStyle = '#6B5138';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(seg.x0, fy);
      ctx.lineTo(seg.x1, fy);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(240,246,255,0.92)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(seg.x0, fy - 4);
      ctx.lineTo(seg.x1, fy - 4);
      ctx.stroke();
      for (let x = seg.x0 + 40; x < seg.x1; x += 84) {
        ctx.fillStyle = '#5A4330';
        ctx.fillRect(x - 3, fy - 12, 6, 22);
        ctx.fillStyle = 'rgba(244,250,255,0.9)';
        roundRect(ctx, x - 5, fy - 15, 10, 4, 2);
        ctx.fill();
      }
    }
  }

  /** 강변 등불 기둥 — 줄에 매달린 종이 등불 */
  private drawLanternPost(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    hue: keyof typeof LANTERN_COLORS,
    t: number,
  ): void {
    const color = LANTERN_COLORS[hue];
    const sway = Math.sin(t * 1.1 + x * 0.02) * 2.6;
    const topY = y - 118;

    ctx.fillStyle = 'rgba(20,30,50,0.18)';
    ctx.beginPath();
    ctx.ellipse(x, y + 4, 20, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // 기둥
    ctx.fillStyle = '#4A3A2E';
    ctx.fillRect(x - 4.5, topY, 9, y - topY);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fillRect(x - 4.5, topY, 2.6, y - topY);
    // 위쪽 팔
    ctx.fillRect(x - 2, topY - 2, 42, 6);
    ctx.fillStyle = 'rgba(240,246,255,0.95)';
    roundRect(ctx, x - 5, topY - 5, 46, 4.6, 2.3);
    ctx.fill();

    // 매단 줄
    ctx.strokeStyle = 'rgba(206,196,176,0.8)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x + 36, topY - 1);
    ctx.lineTo(x + 36 + sway, topY + 20);
    ctx.stroke();

    // 등불
    const lx = x + 34 + sway;
    const ly = topY + 42;
    const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 68);
    glow.addColorStop(0, rgba(color, 0.5));
    glow.addColorStop(0.45, rgba(color, 0.18));
    glow.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lx, ly, 68, 0, Math.PI * 2);
    ctx.fill();

    // 등불 몸통
    const body = ctx.createLinearGradient(lx - 17, ly - 21, lx + 17, ly + 21);
    body.addColorStop(0, rgba(color, 0.98));
    body.addColorStop(1, shade(color, -0.18));
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(lx, ly, 16.5, 20.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // 세로 골
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    for (const dx of [-8, 0, 8]) {
      ctx.beginPath();
      ctx.ellipse(lx + dx, ly, 6, 20.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 촛불
    ctx.fillStyle = 'rgba(255,248,224,0.92)';
    ctx.beginPath();
    ctx.ellipse(lx, ly + 3, 4.2, 5.6, 0, 0, Math.PI * 2);
    ctx.fill();
    // 갓과 눈
    ctx.fillStyle = shade(color, -0.32);
    roundRect(ctx, lx - 11, ly - 24, 22, 5, 2.5);
    ctx.fill();
    roundRect(ctx, lx - 11, ly + 18, 22, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = 'rgba(246,251,255,0.92)';
    roundRect(ctx, lx - 12.4, ly - 27.4, 24.8, 4.4, 2.2);
    ctx.fill();
  }

  // ── 실시간 말풍선 ──────────────────────────────────────
  /** 캐릭터 머리 위(닉네임 위)에 크림색 둥근 말풍선을 5~6초 띄운다 */
  private drawBubble(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    bubbles: BubbleView[],
    key: string,
    camScale: number,
    hasLabel: boolean,
  ): void {
    let bubble: BubbleView | null = null;
    for (const b of bubbles) {
      if (b.key === key) bubble = b;
    }
    if (!bubble) return;
    const now = Date.now();
    if (now >= bubble.until) return;
    const age = now - bubble.born;
    const fadeIn = Math.min(1, age / 170);
    const fadeOut = Math.min(1, (bubble.until - now) / 420);
    const alpha = Math.max(0, Math.min(fadeIn, fadeOut));
    if (alpha <= 0.01) return;

    const cam = Math.max(0.4, Math.min(1.25, camScale));
    const fs = 12.5 / cam;
    const padX = 9 / cam;
    const padY = 6 / cam;
    const maxW = 176 / cam;
    const font = `600 ${fs}px "Pretendard", system-ui, -apple-system, sans-serif`;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 글자 줄바꿈 (최대 2줄)
    const lines: string[] = [];
    let cur = '';
    for (const ch of bubble.text) {
      const test = cur + ch;
      if (ctx.measureText(test).width > maxW - padX * 2 && cur) {
        lines.push(cur);
        cur = ch;
        if (lines.length === 2) break;
      } else {
        cur = test;
      }
    }
    if (lines.length < 2 && cur) lines.push(cur);
    if (lines.length === 2 && cur.length && lines[1] !== cur && lines.join('').length < bubble.text.length) {
      lines[1] = lines[1].slice(0, Math.max(1, lines[1].length - 1)) + '…';
    }

    const textW = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const w = textW + padX * 2;
    const lineH = fs * 1.34;
    const h = lines.length * lineH + padY * 2 - (lineH - fs) * 0.4;
    const bottom = y - AVATAR_TOP * PLAYER.bodyScale - fs * (hasLabel ? 2.1 : 1.0);
    const top = bottom - h;
    const pop = 0.94 + 0.06 * Math.min(1, age / 200);

    ctx.translate(x, bottom);
    ctx.scale(pop, pop);
    ctx.translate(-x, -bottom);

    // 꼬리
    ctx.fillStyle = 'rgba(255,252,244,0.97)';
    ctx.beginPath();
    ctx.moveTo(x - 6 / cam, top + h - 1);
    ctx.lineTo(x, top + h + 7 / cam);
    ctx.lineTo(x + 6 / cam, top + h - 1);
    ctx.closePath();
    ctx.fill();

    // 몸통
    ctx.shadowColor = 'rgba(6,10,24,0.35)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = 'rgba(255,252,244,0.97)';
    roundRect(ctx, x - w / 2, top, w, h, Math.min(11 / cam, h / 2));
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = 'rgba(214,176,124,0.55)';
    ctx.lineWidth = 1.2 / cam;
    roundRect(ctx, x - w / 2, top, w, h, Math.min(11 / cam, h / 2));
    ctx.stroke();

    // 글씨
    ctx.fillStyle = '#3A2A1C';
    const startY = top + padY + lineH * 0.5 - (lineH - fs) * 0.2;
    lines.forEach((l, i) => ctx.fillText(l, x, startY + i * lineH));

    ctx.restore();
  }

  // ── 등불 ────────────────────────────────────────────────
  private drawLanterns(ctx: CanvasRenderingContext2D, s: Scene): void {
    const list = s.lanterns.items;
    for (const l of list) {
      if (!l.visible) continue;
      this.drawLanternShape(ctx, l, l.sx, l.sy, l.radius, s.t, !!l.wish.mine);
    }
    // 내 등불 닉네임 라벨
    for (const l of list) {
      if (l.visible && l.wish.mine) this.labelMyLantern(ctx, l);
    }
  }

  private drawLanternShape(
    ctx: CanvasRenderingContext2D,
    l: Lantern | null,
    x: number,
    y: number,
    r: number,
    t: number,
    mine: boolean,
    colorHex?: string,
  ): void {
    const color = colorHex ?? (l ? LANTERN_COLORS[l.wish.lanternColor] : '#FFB74D');
    const flash = l ? l.cheerFlash : 0;

    // 바깥 글로우
    const glowR = r * 2.5;
    const g = ctx.createRadialGradient(x, y, 0, x, y, glowR);
    g.addColorStop(0, rgba(color, 0.30 + flash * 0.4));
    g.addColorStop(0.45, rgba(color, 0.12 + flash * 0.15));
    g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, glowR, 0, Math.PI * 2);
    ctx.fill();

    // 몸통
    const w = r * 1.25;
    const h = r * 1.55;
    ctx.save();
    ctx.translate(x, y);
    const bodyGrad = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    bodyGrad.addColorStop(0, rgba(color, 0.98));
    bodyGrad.addColorStop(1, rgba(color, 0.72));
    ctx.fillStyle = bodyGrad;
    roundRect(ctx, -w / 2, -h / 2, w, h, Math.min(w, h) * 0.36);
    ctx.fill();

    // 위쪽 밝은 띠
    ctx.fillStyle = rgba('#FFFFFF', 0.22);
    roundRect(ctx, -w / 2 + 1.5, -h / 2 + 1.5, w - 3, h * 0.28, w * 0.22);
    ctx.fill();

    // 촛불 심지
    const flick = 0.7 + 0.3 * Math.sin((t * Math.PI * 2) / 0.4 + (l ? l.phase : 0));
    ctx.fillStyle = rgba('#FFF1C9', 0.9 * flick);
    ctx.beginPath();
    ctx.arc(0, h * 0.16, Math.max(1.2, r * 0.13), 0, Math.PI * 2);
    ctx.fill();

    // 빛 꼬리
    ctx.fillStyle = rgba(color, 0.16);
    ctx.beginPath();
    ctx.ellipse(0, h / 2 + r * 0.5, r * 0.26, r * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (mine) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  /** 다른 사람 아바타 닉네임 라벨 (월드 좌표계에서 그린다) */
  labelAvatar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    nickname: string,
    camScale: number,
    self = false,
  ): void {
    if (!nickname) return;
    const fs = 11 / Math.max(0.35, camScale);
    const top = y - AVATAR_TOP * PLAYER.bodyScale - fs * 0.6;
    ctx.font = `600 ${fs}px "Pretendard", system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const w = ctx.measureText(nickname).width + fs * 1.1;
    ctx.fillStyle = self ? 'rgba(58,42,20,0.62)' : 'rgba(7,11,30,0.5)';
    roundRect(ctx, x - w / 2, top - fs * 1.35, w, fs * 1.5, fs * 0.75);
    ctx.fill();
    if (self) {
      ctx.strokeStyle = 'rgba(255,206,140,0.55)';
      ctx.lineWidth = 1;
      roundRect(ctx, x - w / 2, top - fs * 1.35, w, fs * 1.5, fs * 0.75);
      ctx.stroke();
    }
    ctx.fillStyle = self ? 'rgba(255,228,186,0.96)' : 'rgba(255,255,255,0.9)';
    ctx.fillText(nickname, x, top);
  }

  /** 내 등불 닉네임 라벨 — 화면 좌표에 최소한으로만 그린다 */
  labelMyLantern(ctx: CanvasRenderingContext2D, l: Lantern): void {
    if (!l.visible || !l.wish.mine) return;
    ctx.font = '600 11px "Pretendard", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const label = l.wish.nickname;
    const w = ctx.measureText(label).width + 12;
    ctx.fillStyle = 'rgba(7,11,30,0.55)';
    roundRect(ctx, l.sx - w / 2, l.sy - l.radius * 1.6 - 18, w, 16, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(label, l.sx, l.sy - l.radius * 1.6 - 4);
  }

  // ── 등불 띄우기 연출 ────────────────────────────────────
  private drawLaunch(ctx: CanvasRenderingContext2D, s: Scene): void {
    const launch = s.launch;
    if (!launch) return;
    const cam = s.camera;
    const t = launch.t;
    const appear = Math.min(1, t / 0.2);
    const riseT = Math.min(1, Math.max(0, (t - 0.2) / 1.2));
    const ease = 1 - Math.pow(1 - riseT, 3);

    const p = cam.worldToScreen(launch.x, launch.y - 72);
    const risePx = ease * FX.launchRise * cam.scale;
    const x = p.x;
    const y = p.y - risePx;
    const r = (4 + 12 * ease) * appear * Math.max(0.7, cam.scale);

    this.screenTransform(ctx);
    ctx.globalAlpha = Math.max(0, Math.min(1, 1 - Math.max(0, (t - 2.2) / 0.4)));
    this.drawLanternShape(ctx, null, x, y, Math.max(2, r), s.t, false, launch.color);
    ctx.globalAlpha = 1;
  }

  // ── 눈 ──────────────────────────────────────────────────
  private drawSnow(ctx: CanvasRenderingContext2D, s: Scene): void {
    const flakes = s.snow.flakes;
    const count = Math.floor(flakes.length * s.quality);
    ctx.fillStyle = '#FFFFFF';
    for (let i = 0; i < count; i++) {
      const f = flakes[i];
      ctx.globalAlpha = f.alpha;
      ctx.beginPath();
      ctx.arc(f.x * this.viewW, f.y * this.viewH, f.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ── 불꽃 ────────────────────────────────────────────────
  private drawSparks(ctx: CanvasRenderingContext2D, s: Scene): void {
    for (const sp of s.sparks.items) {
      if (!sp.active) continue;
      const k = 1 - sp.life / sp.maxLife;
      ctx.globalAlpha = Math.max(0, k);
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.size * (0.5 + k), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

