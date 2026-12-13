import { LANTERN_COLORS } from '../src/game/constants';
import type { Profile } from '../src/game/types';
import { drawAvatar } from '../src/game/renderer';

const W = 1260;
const H = 1980;
const dpr = 2;

const canvas = document.getElementById('c') as HTMLCanvasElement;
canvas.width = W * dpr;
canvas.height = H * dpr;
canvas.style.width = `${W}px`;
canvas.style.height = `${H}px`;
const ctx = canvas.getContext('2d')!;
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

type Bg = 'night' | 'snow';

function bg(x: number, y: number, w: number, h: number, kind: Bg, label: string): void {
  if (kind === 'night') {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#101838');
    g.addColorStop(1, '#1B2148');
    ctx.fillStyle = g;
  } else {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#C9D3E2');
    g.addColorStop(1, '#EFF4FB');
    ctx.fillStyle = g;
  }
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = kind === 'night' ? 'rgba(255,255,255,0.72)' : 'rgba(24,32,56,0.6)';
  ctx.font = '600 13px "Pretendard", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(label, x + 14, y + 10);
}

const base: Profile = {
  nickname: '테스트',
  gender: 'female',
  bodyColor: '#F2C6A0',
  coatColor: '#2F3B4C',
  hat: 'beanie',
  lanternColor: 'amber',
  avatarSeed: 123,
};

const hats: { hat: Profile['hat']; name: string }[] = [
  { hat: 'beanie', name: '비니 + 털방울' },
  { hat: 'earmuffs', name: '귀마개' },
  { hat: 'tophat', name: '중절모' },
];

// ── 행 1: 모자 3종 · idle (밤 배경) ─────────────────────
bg(0, 0, W, 400, 'night', '1) idle — 모자 3종 · 확대 3.0x (밤 광장)');
hats.forEach((h, i) => {
  const cx = 210 + i * 420;
  drawAvatar(ctx, cx, 340, 3, { ...base, hat: h.hat }, 1.15, false, 0, { dirY: 1 });
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '500 13px "Pretendard", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(h.name, cx, 356);
});

// ── 행 2: 같은 3종 · 걷기 (눈 배경) ─────────────────────
bg(0, 400, W, 400, 'snow', '2) 걷기 — 폴짝폴짝 + 목도리 찰랑 · 확대 3.0x (눈 광장)');
hats.forEach((h, i) => {
  const cx = 210 + i * 420;
  drawAvatar(ctx, cx, 740, 3, { ...base, hat: h.hat }, 0.34, true, i === 1 ? -1 : 1, { dirY: 1 });
  ctx.fillStyle = 'rgba(24,32,56,0.6)';
  ctx.font = '500 13px "Pretendard", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(h.name, cx, 756);
});

// ── 행 3: 색 조합 · 눈 깜빡임 ───────────────────────────
bg(0, 800, W, 380, 'night', '3) 색 조합 3종 + 눈 깜빡임(맨 오른쪽) · 확대 2.6x');
const variants: Profile[] = [
  { ...base, bodyColor: '#F2C6A0', coatColor: '#3A4A3F', lanternColor: 'jade' },
  { ...base, bodyColor: '#D9A6A0', coatColor: '#4A3B52', lanternColor: 'rose', hat: 'earmuffs' },
  { ...base, bodyColor: '#A8B7D6', coatColor: '#2F3B4C', lanternColor: 'azure', hat: 'tophat' },
  { ...base, bodyColor: '#F2C6A0', coatColor: '#2F3B4C', lanternColor: 'violet' },
];
variants.forEach((p, i) => {
  const cx = 200 + i * 330;
  const t = i === 3 ? 2.215 : 0.9 + i * 0.4;
  drawAvatar(ctx, cx, 1130, 2.6, p, t, false, 0, { dirY: 1 });
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '500 13px "Pretendard", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    i === 3 ? '깜빡임 순간' : `${LANTERN_COLORS[p.lanternColor]} · ${p.hat}`,
    cx,
    1146,
  );
});

// ── 실제 크기 비교 (모바일 0.675 배율) ──────────────────
bg(980, 0, 0, 0, 'night', '');

// ── 행 4: 걷기 사이클 (8프레임) ─────────────────────────
bg(0, 1180, W, 380, 'snow', '4) 걷기 사이클 8프레임 · 확대 2.2x (오른쪽으로 걷는 중)');
for (let i = 0; i < 8; i++) {
  const cx = 100 + i * 150;
  const t = (i / 8) * ((Math.PI * 2) / 8.6);
  drawAvatar(ctx, cx, 1520, 2.2, base, t, true, 1, { dirY: 1 });
  ctx.fillStyle = 'rgba(24,32,56,0.5)';
  ctx.font = '500 11px "Pretendard", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${i}`, cx, 1540);
}

// ── 행 5: 성별 비교 (여자 3종 vs 남자 3종) ───────────────
bg(0, 1560, W, 420, 'night', '5) 성별 비교 — 왼쪽 여자 / 오른쪽 남자 · 같은 모자·색 · 2.6x');
const genders: Profile['gender'][] = ['female', 'male'];
genders.forEach((gender, gi) => {
  hats.forEach((h, hi) => {
    const cx = gi === 0 ? 150 + hi * 210 : 760 + hi * 210;
    drawAvatar(ctx, cx, 1930, 2.6, { ...base, gender, hat: h.hat }, 1.05, false, 0, { dirY: 1 });
  });
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '700 14px "Pretendard", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(gender === 'female' ? '여자' : '남자', gi === 0 ? 360 : 970, 1568);
});

const out = document.createElement('div');
out.textContent = 'ok';
document.body.appendChild(out);
