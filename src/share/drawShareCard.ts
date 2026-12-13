import { COLORS, SHARE } from '../game/constants';
import { mulberry32 } from '../game/random';

export interface ShareCardOptions {
  mode: 'wish' | 'fortune';
  nickname: string;
  message?: string;
  lanternColor: string;
  fortune?: { text: string; keyword: string };
  cheerCount?: number;
}

const FONT_STACK = '"Pretendard", "Malgun Gothic", "Apple SD Gothic Neo", system-ui, -apple-system, sans-serif';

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

/** 긴 글을 폭에 맞춰 줄바꿈(한글은 글자 단위, 최대 줄 수 넘으면 말줄임) */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = [];
  let current = '';
  const chars = Array.from(text.replace(/\s+/g, ' ').trim());
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const test = current + ch;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = ch === ' ' ? '' : ch;
      if (lines.length === maxLines) break;
    } else {
      current = test;
    }
  }
  if (lines.length < maxLines && current) lines.push(current);

  if (lines.length === maxLines) {
    // 남은 글자가 있으면 마지막 줄을 말줄임으로
    let joined = lines.join('');
    const rest = chars.join('').replace(/\s+/g, ' ').trim();
    if (joined.replace(/\s/g, '').length < rest.replace(/\s/g, '').length) {
      let last = lines[maxLines - 1];
      while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
      lines[maxLines - 1] = `${last.trim()}…`;
    }
  }
  return lines;
}

async function waitFonts(): Promise<void> {
  try {
    if (document.fonts?.ready) {
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 600))]);
    }
  } catch {
    /* 폰트 대기 실패는 무시 */
  }
}

/** 1080×1350 (4:5) 인증샷 PNG Blob */
export async function drawShareCard(opts: ShareCardOptions): Promise<Blob> {
  await waitFonts();
  const W = SHARE.width;
  const H = SHARE.height;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('인증샷을 만들 수 없어요.');

  const color = opts.lanternColor;

  // 라운드 마스크
  roundRect(ctx, 0, 0, W, H, SHARE.corner);
  ctx.save();
  ctx.clip();

  // 배경: 밤하늘 그라데이션
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  sky.addColorStop(0, COLORS.skyTop);
  sky.addColorStop(0.52, COLORS.skyMid);
  sky.addColorStop(1, COLORS.skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // 별 60개
  const rand = mulberry32(2027 + opts.nickname.length * 31);
  for (let i = 0; i < 60; i++) {
    const x = rand() * W;
    const y = rand() * H * 0.66;
    const r = 0.8 + rand() * 1.8;
    ctx.fillStyle = `rgba(255,255,255,${0.25 + rand() * 0.6})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 달
  const mx = W - 200;
  const my = 210;
  const moonGlow = ctx.createRadialGradient(mx, my, 20, mx, my, 230);
  moonGlow.addColorStop(0, 'rgba(255,244,214,0.30)');
  moonGlow.addColorStop(1, 'rgba(255,244,214,0)');
  ctx.fillStyle = moonGlow;
  ctx.beginPath();
  ctx.arc(mx, my, 230, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.moon;
  ctx.beginPath();
  ctx.arc(mx, my, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(213,199,168,0.30)';
  ctx.beginPath();
  ctx.arc(mx - 18, my - 12, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(mx + 22, my + 16, 8, 0, Math.PI * 2);
  ctx.fill();

  // 하단 수면 실루엣
  const waterTop = H * 0.74;
  const water = ctx.createLinearGradient(0, waterTop, 0, H);
  water.addColorStop(0, 'rgba(14,34,51,0.96)');
  water.addColorStop(1, 'rgba(8,18,30,1)');
  ctx.fillStyle = water;
  ctx.beginPath();
  ctx.moveTo(0, waterTop);
  for (let x = 0; x <= W; x += 24) {
    ctx.lineTo(x, waterTop + Math.sin(x * 0.012) * 10);
  }
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();

  // 수면에 비치는 내 등불 색 — 가장자리 없이 부드럽게
  const refGlow = ctx.createRadialGradient(W * 0.5, waterTop + 40, 10, W * 0.5, waterTop + 40, 340);
  refGlow.addColorStop(0, rgba(color, 0.20));
  refGlow.addColorStop(0.5, rgba(color, 0.1));
  refGlow.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = refGlow;
  ctx.beginPath();
  ctx.ellipse(W * 0.5, waterTop + 80, 240, 170, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 9; i++) {
    const y = waterTop + 26 + i * 30;
    const w = 190 - i * 16;
    ctx.fillStyle = rgba(color, 0.14 - i * 0.012);
    ctx.beginPath();
    ctx.ellipse(W * 0.5 + Math.sin(i * 1.7) * 10, y, w / 2, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 중앙 등불
  const lx = W * 0.5;
  const ly = H * 0.34;
  const lr = 118;
  const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, lr * 3.6);
  glow.addColorStop(0, rgba(color, 0.45));
  glow.addColorStop(0.5, rgba(color, 0.16));
  glow.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(lx, ly, lr * 3.6, 0, Math.PI * 2);
  ctx.fill();

  const bw = lr * 1.25;
  const bh = lr * 1.55;
  const body = ctx.createLinearGradient(lx - bw / 2, ly - bh / 2, lx + bw / 2, ly + bh / 2);
  body.addColorStop(0, rgba(color, 1));
  body.addColorStop(1, rgba(color, 0.72));
  ctx.fillStyle = body;
  roundRect(ctx, lx - bw / 2, ly - bh / 2, bw, bh, Math.min(bw, bh) * 0.34);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  roundRect(ctx, lx - bw / 2 + 10, ly - bh / 2 + 10, bw - 20, bh * 0.26, 20);
  ctx.fill();
  // 속에서 번지는 빛
  const inner = ctx.createRadialGradient(lx, ly + bh * 0.14, 4, lx, ly + bh * 0.14, bw * 0.75);
  inner.addColorStop(0, 'rgba(255,244,214,0.55)');
  inner.addColorStop(1, 'rgba(255,244,214,0)');
  ctx.fillStyle = inner;
  roundRect(ctx, lx - bw / 2, ly - bh / 2, bw, bh, Math.min(bw, bh) * 0.34);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  roundRect(ctx, lx - bw / 2 + 1, ly - bh / 2 + 1, bw - 2, bh - 2, Math.min(bw, bh) * 0.34);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,241,201,0.95)';
  ctx.beginPath();
  ctx.arc(lx, ly + bh * 0.14, 13, 0, Math.PI * 2);
  ctx.fill();
  // 빛 꼬리
  ctx.fillStyle = rgba(color, 0.18);
  ctx.beginPath();
  ctx.ellipse(lx, ly + bh / 2 + 46, 22, 64, 0, 0, Math.PI * 2);
  ctx.fill();

  // 상단 라벨
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#FFD8A8';
  ctx.font = `600 22px ${FONT_STACK}`;
  const spacing = 4;
  const label = '2027 NEW YEAR WISH';
  let cx = SHARE.margin;
  for (const ch of label) {
    ctx.fillText(ch, cx, 132);
    cx += ctx.measureText(ch).width + spacing;
  }
  ctx.fillStyle = 'rgba(255,216,168,0.5)';
  ctx.fillRect(SHARE.margin, 156, 56, 2);

  // 가운데 문구
  const text = opts.mode === 'fortune' && opts.fortune ? opts.fortune.text : opts.message ?? '';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = `500 ${SHARE.wishFontSize}px ${FONT_STACK}`;
  const lines = wrapText(ctx, text, W - SHARE.margin * 2, SHARE.wishMaxLines);
  const lineHeight = SHARE.wishFontSize * SHARE.wishLineHeight;
  const textTop = ly + bh / 2 + 150;
  lines.forEach((line, i) => {
    ctx.fillText(line, W / 2, textTop + i * lineHeight);
  });

  // 운세 키워드 / 응원 불꽃 — 문구 바로 아래
  const metaY = Math.min(textTop + lines.length * lineHeight + 34, waterTop - 34);
  if (opts.mode === 'fortune' && opts.fortune) {
    ctx.font = `600 26px ${FONT_STACK}`;
    ctx.fillStyle = rgba(color, 0.95);
    ctx.fillText(`오늘의 소원 키워드 · ${opts.fortune.keyword}`, W / 2, metaY);
  } else if (opts.cheerCount && opts.cheerCount > 0) {
    ctx.font = `500 24px ${FONT_STACK}`;
    ctx.fillStyle = 'rgba(255,210,122,0.9)';
    ctx.fillText(`응원 불꽃 ${opts.cheerCount}개`, W / 2, metaY);
  }

  // 하단 정보
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = `600 28px ${FONT_STACK}`;
  ctx.fillText(`@${opts.nickname}`, W / 2, 1178);

  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.font = `500 18px ${FONT_STACK}`;
  ctx.fillText(`LANTERN PLAZA · ${SHARE.siteUrl}`, W / 2, 1222);

  ctx.restore();

  // 얇은 테두리 프레임
  roundRect(ctx, 0.5, 0.5, W - 1, H - 1, SHARE.corner);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  ctx.stroke();

  return canvasToBlob(canvas);
}

/** toBlob 미지원(Safari 구버전) 시 toDataURL 폴백 */
function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else resolve(dataUrlToBlob(canvas.toDataURL('image/png')));
      }, 'image/png');
      return;
    }
    try {
      resolve(dataUrlToBlob(canvas.toDataURL('image/png')));
    } catch (err) {
      reject(err);
    }
  });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [head, body] = dataUrl.split(',');
  const mime = /:(.*?);/.exec(head)?.[1] ?? 'image/png';
  const bin = atob(body);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

/** 저장: 다운로드가 막히면 새 탭에 표시하고 길게 눌러 저장 안내 */
export function downloadShareCard(blob: Blob, nickname: string): { downloaded: boolean; url: string } {
  const url = URL.createObjectURL(blob);
  const safeName = nickname.replace(/[^\w가-힣-]/g, '').slice(0, 12) || 'wish';
  const a = document.createElement('a');
  a.href = url;
  a.download = `lantern-2027-${safeName}.png`;
  a.rel = 'noopener';
  let downloaded = true;
  try {
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch {
    downloaded = false;
  }
  return { downloaded, url };
}

/** X 공유 링크 (미니앱에서도 동작하도록 <a href> 로 쓴다) */
export function xShareUrl(text: string): string {
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(
    'https://lp.wish',
  )}`;
}
