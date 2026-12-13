import {
  BENCHES,
  CAMERA,
  COLORS,
  DOCK,
  FX,
  HORIZON,
  LANTERN_COLORS,
  LAMPS,
  PLAYER,
  PLAZA,
  RIVER,
  WORLD_SKIRT,
  SIGN,
  SKY,
  TREES,
  WALK,
  WORLD,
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
}

export interface LaunchView {
  t: number; // 0 ~ 2.6
  x: number;
  y: number;
  color: string;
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
}

/**
 * 아바타 그리기 — 동글동글한 SD 2등신(치비) 겨울 여행자.
 * 좌표계: 발바닥이 원점 (0,0), 위쪽이 음수. 디자인 단위로 그린 뒤 scale 을 곱한다.
 * (머리 지름 37 : 몸통 39 ≈ 1 : 1.05)
 * 입장 모달 미리보기와 광장이 같은 함수를 쓴다.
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

  // ── 색 ────────────────────────────────────────────────
  const accent = LANTERN_COLORS[profile.lanternColor] ?? '#FFB74D';
  const coat = profile.coatColor;
  const coatLo = shade(coat, -0.3);
  const coatHi = shade(coat, 0.2);
  const skin = profile.bodyColor;
  const skinLo = shade(skin, -0.13);
  const skinHi = shade(skin, 0.18);
  const hair = '#422E2A';
  const hairHi = '#5A4038';
  const scarf = '#F8ECDE';
  const scarfLo = '#E4CFB8';
  const mitten = '#C4575F';
  const mittenLo = '#9E3F49';
  const boot = '#3B3340';
  const bootLo = '#28222E';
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
  const hatLo = shade(hatMain, -0.16);

  // ── 움직임 ────────────────────────────────────────────
  const walk = t * 8.6;
  const hop = moving ? Math.abs(Math.sin(walk)) : 0;
  const breath = Math.sin(t * 2.0 + (seed % 9) * 0.2);
  const bob = (moving ? -hop * 3.2 : breath * 0.9) * rm;
  const sqX = 1 + (moving ? -hop * 0.026 : breath * 0.02) * rm;
  const sqY = 1 + (moving ? hop * 0.036 : breath * 0.015) * rm;
  const tilt = (moving ? Math.sin(walk) * 0.026 : Math.sin(t * 1.3 + 0.5) * 0.012) * rm;
  const swing = (moving ? Math.sin(walk) * 0.5 : Math.sin(t * 1.6) * 0.06) * rm;

  // 눈 깜빡임 (3.4~4.9초 주기, 0.17초)
  const blinkCycle = 3.4 + (seed % 13) * 0.12;
  const bp = (t + (seed % 97) * 0.07) % blinkCycle;
  const blink = bp > blinkCycle - 0.17 ? Math.sin((1 - (blinkCycle - bp) / 0.17) * Math.PI) : 0;

  const lookX = dirX * 1.15;
  const lookY = (dirY < 0 ? -0.85 : 0.3) * 0.9;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  // ── 바닥 그림자 ───────────────────────────────────────
  ctx.fillStyle = 'rgba(26,42,68,0.20)';
  ctx.beginPath();
  ctx.ellipse(0, 1.4, 19.5, 5.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // ── 들고 있는 미니 등불의 온기 (바닥에 번지는 빛) ──────
  const gx = 23 * (dirX < 0 ? -1 : 1);
  const warm = ctx.createRadialGradient(gx, 0.5, 0.5, gx, 0.5, 30);
  warm.addColorStop(0, tint(accent, 0.42));
  warm.addColorStop(0.45, tint(accent, 0.15));
  warm.addColorStop(1, tint(accent, 0));
  ctx.fillStyle = warm;
  ctx.beginPath();
  ctx.ellipse(gx, 0.5, 30, 10.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // ── 몸 전체 변형 (숨쉬기 바운스 / 통통 튀기) ──────────
  ctx.translate(0, bob);
  ctx.scale((dirX < 0 ? -1 : 1) * sqX, sqY);
  ctx.rotate(tilt);

  // ── 다리·부츠 ─────────────────────────────────────────
  for (const side of [-1, 1] as const) {
    const lift = moving ? Math.max(0, Math.sin(walk + (side > 0 ? Math.PI : 0))) * 2.6 * rm : 0;
    const bx = side * 6.6;
    ctx.fillStyle = '#4E4653';
    roundRect(ctx, bx - 3.1, -16, 6.2, 10, 3);
    ctx.fill();
    ctx.fillStyle = boot;
    roundRect(ctx, bx - 6.2, -10.6 - lift, 12.4, 10.6, 5.3);
    ctx.fill();
    ctx.fillStyle = bootLo;
    roundRect(ctx, bx - 6.2, -4.2 - lift, 12.4, 4.2, 2.1);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    roundRect(ctx, bx - 4.6, -9.6 - lift, 3.4, 4.4, 1.7);
    ctx.fill();
    // 부츠 위에 앉은 눈
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(bx + side * 1.2, -9.4 - lift, 3.6, 1.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ── 코트(패딩) ────────────────────────────────────────
  const coatGrad = ctx.createLinearGradient(-16, -40, 14, -6);
  coatGrad.addColorStop(0, coatHi);
  coatGrad.addColorStop(0.5, coat);
  coatGrad.addColorStop(1, coatLo);
  ctx.fillStyle = coatGrad;
  roundRect(ctx, -16.4, -41, 32.8, 33.5, 14.5);
  ctx.fill();

  // 패딩 가로 주름
  ctx.strokeStyle = tint(coatLo, 0.45);
  ctx.lineWidth = 0.9;
  for (const wy of [-30.5, -22.5]) {
    ctx.beginPath();
    ctx.moveTo(-14.6, wy);
    ctx.quadraticCurveTo(0, wy + 1.4, 14.6, wy);
    ctx.stroke();
  }

  // 지퍼 (등불 색 액센트)
  ctx.strokeStyle = tint(accent, 0.85);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -37);
  ctx.lineTo(0, -9);
  ctx.stroke();
  ctx.fillStyle = tint(accent, 0.95);
  ctx.beginPath();
  ctx.arc(0, -8.6, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // 주머니
  ctx.strokeStyle = tint(coatLo, 0.6);
  ctx.lineWidth = 1.1;
  for (const px of [-9.6, 9.6]) {
    ctx.beginPath();
    ctx.arc(px, -15.2, 3.2, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }

  // 밑단 털 (코트 안쪽, 부츠가 보이도록 위로)
  ctx.fillStyle = '#EBDCCA';
  roundRect(ctx, -15.2, -13.4, 30.4, 4.4, 2.2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  for (const fx of [-10, -3.5, 3.5, 10]) {
    ctx.beginPath();
    ctx.arc(fx, -12.4, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // ── 양팔 (코트 위로 통통한 소매) ──────────────────────
  ctx.save();
  ctx.translate(-12.8, -34.5);
  ctx.rotate(0.58 + swing);
  ctx.fillStyle = coatLo;
  roundRect(ctx, -4.3, -2.4, 8.6, 14.6, 4.3);
  ctx.fill();
  ctx.fillStyle = tint(coatHi, 0.5);
  roundRect(ctx, -3.6, -1.8, 2.6, 10, 1.3);
  ctx.fill();
  ctx.fillStyle = '#EFE0CE';
  roundRect(ctx, -4.7, 9.8, 9.4, 4.6, 2.3);
  ctx.fill();
  ctx.fillStyle = mittenLo;
  ctx.beginPath();
  ctx.arc(0, 17.6, 4.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-3.1, 14.4, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.arc(-1.4, 16, 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // ── 목 (짧고 통통) ────────────────────────────────────
  ctx.fillStyle = skinLo;
  roundRect(ctx, -4.4, -44, 8.8, 6.5, 3.2);
  ctx.fill();

  // ── 목도리 몸통 ───────────────────────────────────────
  const bandGrad = ctx.createLinearGradient(0, -45, 0, -35);
  bandGrad.addColorStop(0, scarfLo);
  bandGrad.addColorStop(0.45, scarf);
  bandGrad.addColorStop(1, scarfLo);
  ctx.fillStyle = bandGrad;
  roundRect(ctx, -15.4, -45, 30.8, 10, 5);
  ctx.fill();
  // 니트 결
  ctx.strokeStyle = 'rgba(90,70,50,0.10)';
  ctx.lineWidth = 0.8;
  for (let k = -5; k <= 5; k++) {
    ctx.beginPath();
    ctx.moveTo(k * 2.6, -44.2);
    ctx.lineTo(k * 2.6, -35.6);
    ctx.stroke();
  }
  // 등불 색 줄무늬
  ctx.fillStyle = tint(accent, 0.7);
  roundRect(ctx, -15.4, -37.6, 30.8, 2.2, 1.1);
  ctx.fill();

  // ── 머리 ──────────────────────────────────────────────
  const headY = -57.6;
  const headR = 18.6;
  // 귀
  ctx.fillStyle = skinLo;
  ctx.beginPath();
  ctx.arc(-headR + 1.2, headY + 2.4, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(headR - 1.2, headY + 2.4, 3.8, 0, Math.PI * 2);
  ctx.fill();
  // 얼굴
  const headGrad = ctx.createRadialGradient(-6, headY - 7, 2, 0, headY, headR + 6);
  headGrad.addColorStop(0, skinHi);
  headGrad.addColorStop(0.72, skin);
  headGrad.addColorStop(1, skinLo);
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(0, headY, headR, headR - 0.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // ── 앞머리 ────────────────────────────────────────────
  ctx.fillStyle = hair;
  if (isMale) {
    // 남자: 옆으로 넘긴 짧은 단정한 앞머리
    ctx.beginPath();
    ctx.moveTo(-17.8, -60.2);
    ctx.quadraticCurveTo(-18.4, -72.6, -6.6, -75.2);
    ctx.quadraticCurveTo(2.8, -77.2, 10.8, -73.8);
    ctx.quadraticCurveTo(17.4, -70.8, 18.0, -61.2);
    ctx.quadraticCurveTo(15.2, -64.4, 9.6, -66.0);
    ctx.quadraticCurveTo(3.2, -67.8, -1.4, -66.4);
    ctx.quadraticCurveTo(-6.2, -65.0, -9.0, -62.6);
    ctx.quadraticCurveTo(-13.6, -63.6, -17.8, -60.2);
    ctx.closePath();
    ctx.fill();
    // 가르마 결
    ctx.strokeStyle = tint(hairHi, 0.85);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-4.6, -74.8);
    ctx.quadraticCurveTo(-2.2, -70.6, 3.4, -69.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4.6, -74.8);
    ctx.quadraticCurveTo(-8.6, -70.2, -11.4, -65.4);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-17.6, -60.5);
    ctx.quadraticCurveTo(-16.4, -70.5, -8, -74.2);
    ctx.quadraticCurveTo(0, -76.6, 8, -74.2);
    ctx.quadraticCurveTo(16.4, -70.5, 17.6, -60.5);
    ctx.quadraticCurveTo(15.2, -63.4, 11.4, -64.6);
    ctx.quadraticCurveTo(6, -61.2, 3.2, -64.8);
    ctx.quadraticCurveTo(0, -61.4, -3.2, -64.8);
    ctx.quadraticCurveTo(-6, -61.2, -11.4, -64.6);
    ctx.quadraticCurveTo(-15.2, -63.4, -17.6, -60.5);
    ctx.closePath();
    ctx.fill();
    // 머리카락 결
    ctx.strokeStyle = tint(hairHi, 0.85);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-6, -73.2);
    ctx.quadraticCurveTo(-9, -69, -10.6, -65.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(5.5, -73.6);
    ctx.quadraticCurveTo(8.4, -69.6, 9.6, -66.4);
    ctx.stroke();
  }

  // ── 눈썹 (남자만 또렷하게) ─────────────────────────────
  if (isMale) {
    ctx.strokeStyle = shade(hair, -0.1);
    ctx.lineWidth = 1.9;
    ctx.lineCap = 'round';
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(side * 4.2, -62.6);
      ctx.quadraticCurveTo(side * 7.2, -63.8, side * 10.2, -62.8);
      ctx.stroke();
    }
  }

  // ── 눈 ────────────────────────────────────────────────
  const eyeY = -55.4;
  const eyeX = isMale ? 7.0 : 7.3;
  const eyeRx = isMale ? 3.9 : 4.3;
  const eyeRy = isMale ? 5.0 : 5.5;
  for (const side of [-1, 1] as const) {
    const ex = side * eyeX;
    if (blink > 0.55) {
      ctx.strokeStyle = '#2A2430';
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ex, eyeY + 1.6, 3.5, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    } else {
      const ry = eyeRy * (1 - blink * 0.75);
      ctx.fillStyle = '#2A2430';
      ctx.beginPath();
      ctx.ellipse(ex + lookX, eyeY + lookY, eyeRx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      // 눈동자 아래 은은한 등불 반사
      ctx.fillStyle = tint(accent, 0.55);
      ctx.beginPath();
      ctx.ellipse(ex + lookX, eyeY + lookY + ry * 0.45, 2.5, Math.max(0.6, ry * 0.34), 0, 0, Math.PI * 2);
      ctx.fill();
      // 큰 하이라이트
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex + lookX - 1.5, eyeY + lookY - ry * 0.38, Math.min(2.1, ry * 0.42), 0, Math.PI * 2);
      ctx.fill();
      // 작은 반짝임
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(ex + lookX + 1.6, eyeY + lookY + ry * 0.34, Math.min(1, ry * 0.2), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // 속눈썹 끝 (여자만)
  if (!isMale) {
    ctx.strokeStyle = '#2A2430';
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(side * (eyeX + 4.6), eyeY - 3.4);
      ctx.lineTo(side * (eyeX + 6.0), eyeY - 4.6);
      ctx.stroke();
    }
  }

  // ── 볼터치 ────────────────────────────────────────────
  for (const side of [-1, 1] as const) {
    const bx = side * 11.9;
    const by = -48.6;
    const blush = ctx.createRadialGradient(bx, by, 0.2, bx, by, 5.2);
    blush.addColorStop(0, isMale ? 'rgba(255,126,132,0.24)' : 'rgba(255,126,132,0.62)');
    blush.addColorStop(0.55, isMale ? 'rgba(255,146,148,0.13)' : 'rgba(255,146,148,0.34)');
    blush.addColorStop(1, 'rgba(255,160,160,0)');
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.ellipse(bx, by, 5.2, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ── 입 ────────────────────────────────────────────────
  ctx.strokeStyle = '#9A4A4E';
  ctx.lineWidth = isMale ? 1.3 : 1.15;
  ctx.lineCap = 'round';
  if (isMale) {
    // 남자: 앙 다문 듯 넓게 미소짓는 입
    ctx.beginPath();
    ctx.moveTo(-3.4, -48.6);
    ctx.quadraticCurveTo(0, -45.6, 3.4, -48.6);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, -48.4, 2.9, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();
    ctx.fillStyle = 'rgba(180,70,80,0.18)';
    ctx.beginPath();
    ctx.ellipse(0, -46.6, 1.9, 1.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ── 모자 ──────────────────────────────────────────────
  if (profile.hat === 'beanie') {
    // 폭신 비니
    const domeGrad = ctx.createLinearGradient(-14, -84, 14, -62);
    domeGrad.addColorStop(0, shade(hatMain, 0.16));
    domeGrad.addColorStop(1, hatLo);
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.moveTo(-18.2, -65.5);
    ctx.quadraticCurveTo(-18.6, -84, 0, -84.6);
    ctx.quadraticCurveTo(18.6, -84, 18.2, -65.5);
    ctx.closePath();
    ctx.fill();
    // 니트 세로 결
    ctx.strokeStyle = 'rgba(0,0,0,0.10)';
    ctx.lineWidth = 0.9;
    for (let k = -3; k <= 3; k++) {
      ctx.beginPath();
      ctx.moveTo(k * 4.6, -66);
      ctx.quadraticCurveTo(k * 4.2, -78, k * 3.2, -83.4);
      ctx.stroke();
    }
    // 접힌 단 (brim) — 앞머리가 살짝 보이도록 조금 위로
    ctx.fillStyle = hatLo;
    roundRect(ctx, -19.4, -70.6, 38.8, 7.4, 3.7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.10)';
    ctx.lineWidth = 0.8;
    for (let k = -6; k <= 6; k++) {
      ctx.beginPath();
      ctx.moveTo(k * 2.9, -70);
      ctx.lineTo(k * 2.9, -63.4);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    roundRect(ctx, -19.4, -70.6, 38.8, 2.4, 1.2);
    ctx.fill();
    // 털방울
    ctx.fillStyle = '#F6E9DA';
    ctx.beginPath();
    ctx.arc(0, -88.6, 6.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-3.9, -86.4, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(3.9, -86.2, 3.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(-2, -90.4, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (profile.hat === 'earmuffs') {
    // 머리 띠
    ctx.strokeStyle = '#4A5B78';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, headY, headR + 1.2, Math.PI * 1.02, Math.PI * 1.98);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, headY, headR + 1.2, Math.PI * 1.08, Math.PI * 1.9);
    ctx.stroke();
    // 폭신 귀마개
    for (const side of [-1, 1] as const) {
      const cx = side * (headR + 1.4);
      const cy = headY + 2;
      ctx.fillStyle = '#F6E9DA';
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hatMain;
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(cx - 1.8, cy - 2, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // 중절모
    ctx.fillStyle = hatMain;
    roundRect(ctx, -10.4, -92.2, 20.8, 18.4, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    roundRect(ctx, -8, -91, 4.4, 15.6, 2);
    ctx.fill();
    ctx.fillStyle = '#B4474F';
    roundRect(ctx, -10.4, -78.8, 20.8, 4.6, 1.4);
    ctx.fill();
    ctx.fillStyle = hatMain;
    roundRect(ctx, -17.4, -76.4, 34.8, 5.2, 2.6);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    roundRect(ctx, -17.4, -76.4, 34.8, 1.7, 0.85);
    ctx.fill();
  }

  // 비니 아래로 삐져나온 잔머리 (여자: 뺨 옆 가닥, 남자: 짧은 구레나룻)
  if (profile.hat !== 'tophat') {
    ctx.fillStyle = hair;
    if (isMale) {
      for (const side of [-1, 1] as const) {
        ctx.beginPath();
        ctx.moveTo(side * 16.8, -62.6);
        ctx.quadraticCurveTo(side * 18.6, -58.4, side * 16.6, -56.4);
        ctx.quadraticCurveTo(side * 15.4, -59.6, side * 15.2, -62.2);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      for (const side of [-1, 1] as const) {
        ctx.beginPath();
        ctx.moveTo(side * 16.4, -63);
        ctx.quadraticCurveTo(side * 19.2, -58, side * 16.2, -55.4);
        ctx.quadraticCurveTo(side * 14.2, -58.4, side * 13.6, -62.2);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // ── 앞쪽 팔 (오른팔) + 미니 등불 ──────────────────────
  ctx.save();
  ctx.translate(12.8, -34.5);
  ctx.rotate(-0.46 - swing * 0.75);
  ctx.fillStyle = coat;
  roundRect(ctx, -4.3, -2.4, 8.6, 14.6, 4.3);
  ctx.fill();
  ctx.fillStyle = coatHi;
  roundRect(ctx, -3.4, -1.6, 2.8, 10, 1.5);
  ctx.fill();
  ctx.fillStyle = '#EFE0CE';
  roundRect(ctx, -4.7, 9.8, 9.4, 4.6, 2.3);
  ctx.fill();
  // 벙어리장갑
  ctx.fillStyle = mitten;
  ctx.beginPath();
  ctx.arc(0, 17.6, 4.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(3.2, 14.6, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.beginPath();
  ctx.arc(-1.5, 16, 2.1, 0, Math.PI * 2);
  ctx.fill();

  // 등불 줄
  ctx.strokeStyle = '#9C8A74';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(0, 20.8);
  ctx.lineTo(0, 22.8);
  ctx.stroke();
  // 빛무리
  ctx.translate(0, 2);
  const lampGlow = ctx.createRadialGradient(0, 27.5, 1, 0, 27.5, 15);
  lampGlow.addColorStop(0, tint(accent, 0.5));
  lampGlow.addColorStop(0.5, tint(accent, 0.16));
  lampGlow.addColorStop(1, tint(accent, 0));
  ctx.fillStyle = lampGlow;
  ctx.beginPath();
  ctx.arc(0, 27.5, 15, 0, Math.PI * 2);
  ctx.fill();
  // 등불 몸통
  ctx.fillStyle = shade(accent, -0.2);
  roundRect(ctx, -4.8, 21.4, 9.6, 3, 1.2);
  ctx.fill();
  roundRect(ctx, -4.8, 29.2, 9.6, 3, 1.2);
  ctx.fill();
  const glass = ctx.createLinearGradient(-4, 23, 4, 29.4);
  glass.addColorStop(0, '#FFF8E4');
  glass.addColorStop(1, shade(accent, 0.25));
  ctx.fillStyle = glass;
  roundRect(ctx, -4, 23, 8, 7.4, 3.2);
  ctx.fill();
  // 심지
  ctx.fillStyle = 'rgba(255,196,110,0.95)';
  ctx.beginPath();
  ctx.ellipse(0, 26.8, 1.5, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(0, 27.4, 0.7, 1, 0, 0, Math.PI * 2);
  ctx.fill();
  // 손잡이
  ctx.strokeStyle = shade(accent, -0.35);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(0, 21.4, 2.6, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // ── 목도리 자락 (몸 앞으로 늘어진 끝, 살랑임) ────────
  const sway = (moving ? Math.sin(walk * 0.5 + 0.8) * 3.6 : Math.sin(t * 2.1 + 0.4) * 1.8) * rm;
  const swing2 = moving ? Math.sin(walk * 0.5 + 0.8) * 1.4 * rm : 0;
  ctx.fillStyle = scarf;
  ctx.beginPath();
  ctx.moveTo(-12.8, -39.2);
  ctx.quadraticCurveTo(-14 + sway * 0.4, -31, -12.6 + sway, -23.2 + swing2);
  ctx.quadraticCurveTo(-12 + sway, -20.2 + swing2, -9.4 + sway, -20.4 + swing2);
  ctx.quadraticCurveTo(-7.6 + sway * 0.5, -26, -6.6, -32);
  ctx.quadraticCurveTo(-6.4, -36.4, -7.8, -39.4);
  ctx.closePath();
  ctx.fill();
  // 니트 결
  ctx.strokeStyle = 'rgba(120,95,70,0.13)';
  ctx.lineWidth = 0.8;
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    ctx.moveTo(-12.2 + k * 1.6, -38);
    ctx.quadraticCurveTo(-12.6 + k * 1.5 + sway * 0.3, -30, -11.2 + k * 1.5 + sway, -23);
    ctx.stroke();
  }
  // 술 (fringe)
  ctx.strokeStyle = scarf;
  ctx.lineWidth = 1.3;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const fx = -12 + sway + i * 1.2;
    const fy = -20.6 + swing2 + i * 0.2;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + 0.2, fy + 2.6);
    ctx.stroke();
  }

  // ── 앞으로 한 번 더 감은 목도리 자락 ──────────────────
  ctx.fillStyle = scarf;
  roundRect(ctx, -14, -41.2, 28, 7.6, 3.8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,70,50,0.09)';
  ctx.lineWidth = 0.8;
  for (let k = -4; k <= 4; k++) {
    ctx.beginPath();
    ctx.moveTo(k * 3, -40.6);
    ctx.lineTo(k * 3, -34);
    ctx.stroke();
  }
  ctx.fillStyle = tint(accent, 0.6);
  roundRect(ctx, -14, -35.4, 28, 1.8, 0.9);
  ctx.fill();

  // ── 발밑 눈가루 (걸을 때) ─────────────────────────────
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
    this.drawRiver(ctx, s);
    this.drawDock(ctx);
    this.drawPlaza(ctx);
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
    for (const l of s.lanterns.items) {
      if (!l.visible) continue;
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
        draw: () =>
          drawAvatar(ctx, player.x, player.y, PLAYER.bodyScale, player.profile, s.t, player.moving, player.dirX, {
            reducedMotion: s.reducedMotion,
            dirY: player.dirY,
          }),
      },
    ];
    for (const r of s.remotes) {
      avatars.push({
        y: r.drawY,
        draw: () => {
          ctx.globalAlpha = r.stale ? 0.45 : 1;
          drawAvatar(ctx, r.drawX, r.drawY, PLAYER.bodyScale, r.profile, s.t, r.moving, r.dirX, {
            reducedMotion: s.reducedMotion,
            dirY: r.dirY,
          });
          this.labelAvatar(ctx, r.drawX, r.drawY, r.profile.nickname, s.camera.scale);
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
  labelAvatar(ctx: CanvasRenderingContext2D, x: number, y: number, nickname: string, camScale: number): void {
    if (!nickname) return;
    const fs = 11 / Math.max(0.35, camScale);
    const top = y - 94 * PLAYER.bodyScale - fs * 0.9;
    ctx.font = `600 ${fs}px "Pretendard", system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const w = ctx.measureText(nickname).width + fs * 1.1;
    ctx.fillStyle = 'rgba(7,11,30,0.5)';
    roundRect(ctx, x - w / 2, top - fs * 1.35, w, fs * 1.5, fs * 0.75);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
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

