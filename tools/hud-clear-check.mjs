/*
 * 상단 HUD 슬림화 · 등불 가림 검수
 * - 상단 HUD(브랜드 줄 + 컨텍스트 바)가 차지하는 높이를 재서 출력한다.
 * - 등불이 HUD 뒤로 올라가지 않는지 눈으로 확인할 수 있게 상단 영역을 크게 캡처한다.
 * - 하늘 가장 위(y=0.18)에 등불을 몰아 넣은 최악의 경우도 함께 본다.
 */
import { chromium } from '/workspace/.tools/e2e/node_modules/playwright/index.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const SHELL = '/workspace/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell';
const DIST = '/workspace/work/lantern-plaza/dist';
const OUT = '/workspace/browser/lantern-hud';
const LD = '/workspace/.tools/sysroot/usr/lib/x86_64-linux-gnu:/workspace/.tools/sysroot/lib/x86_64-linux-gnu';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

fs.mkdirSync(OUT, { recursive: true });
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  const file = path.join(DIST, url === '/' ? 'index.html' : url);
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(4181, '127.0.0.1', r));
const base = 'http://127.0.0.1:4181/';

const browser = await chromium.launch({
  executablePath: SHELL,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--hide-scrollbars'],
  env: { ...process.env, LD_LIBRARY_PATH: LD, TMPDIR: '/workspace/.tools/tmp' },
});

async function newPage(opts) {
  const ctx = await browser.newContext({ locale: 'ko-KR', ...opts });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  return { ctx, page, errors };
}

async function enter(page, nickname) {
  await page.waitForSelector('.entry-card', { timeout: 15000 });
  await page.waitForTimeout(500);
  await page.fill('input[aria-label="닉네임 (1~12자)"]', nickname);
  await page.click('button:has-text("광장으로 들어가기")');
  await page.waitForTimeout(1600);
}

async function hudInfo(page) {
  return page.evaluate(() => {
    const stack = document.querySelector('.hud-stack');
    const top = document.querySelector('.hud-top');
    const ctx = document.querySelector('.hud-context');
    const r = (el) => (el ? Math.round(el.getBoundingClientRect().bottom * 10) / 10 : null);
    return {
      viewport: [window.innerWidth, window.innerHeight],
      stackBottom: r(stack),
      topBottom: r(top),
      contextBottom: r(ctx),
      contextWidth: ctx ? Math.round(ctx.getBoundingClientRect().width) : null,
    };
  });
}

/* 하늘 맨 위(y=0.18)에 등불을 몰아 넣은 최악의 경우 */
const TOP_WISHES = Array.from({ length: 10 }, (_, i) => ({
  id: `top-${i}`,
  nickname: `하늘위${i}`,
  message: '등불이 상단 UI 뒤로 가리지 않는지 보는 소원입니다.',
  lanternColor: ['amber', 'rose', 'azure', 'jade', 'violet'][i % 5],
  avatarSeed: i * 91,
  avatarGender: i % 2 ? 'female' : 'male',
  x: 0.08 + i * 0.095,
  y: 0.18 + (i % 3) * 0.02,
  cheers: i,
  createdAt: new Date(Date.now() - i * 3600_000).toISOString(),
  deviceId: 'other-device',
}));

// ── 1) 모바일 390×844 · 기본 샘플 등불 ──────────────────
const m = await newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await m.page.goto(base, { waitUntil: 'load' });
await m.page.waitForTimeout(1400);
await enter(m.page, '방울이');
await m.page.waitForTimeout(2200);
await m.page.screenshot({ path: `${OUT}/m1_plaza_full.png` });
await m.page.screenshot({ path: `${OUT}/m1_hud_zoom.png`, clip: { x: 0, y: 0, width: 390, height: 300 } });
console.log('mobile 390 기본:', JSON.stringify(await hudInfo(m.page)));

// ── 2) 모바일 390×844 · 하늘 맨 위 등불 최악 케이스 ─────
const t = await newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await t.page.addInitScript((wishes) => {
  localStorage.setItem('lp_wishes', JSON.stringify(wishes));
}, TOP_WISHES);
await t.page.goto(base, { waitUntil: 'load' });
await t.page.waitForTimeout(1400);
await enter(t.page, '하늘테스트');
await t.page.waitForTimeout(2200);
await t.page.screenshot({ path: `${OUT}/m2_top_wishes_full.png` });
await t.page.screenshot({ path: `${OUT}/m2_top_wishes_hud_zoom.png`, clip: { x: 0, y: 0, width: 390, height: 300 } });

// ── 3) 모바일 390×844 · 2위시(2관) ──────────────────────
const r2 = await newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await r2.page.goto(base + '?hall2=1&zone=river', { waitUntil: 'load' });
await r2.page.waitForTimeout(1400);
await enter(r2.page, '강변나그네');
await r2.page.waitForTimeout(2200);
await r2.page.screenshot({ path: `${OUT}/m3_river_full.png` });
await r2.page.screenshot({ path: `${OUT}/m3_river_hud_zoom.png`, clip: { x: 0, y: 0, width: 390, height: 300 } });
console.log('mobile 390 2관:', JSON.stringify(await hudInfo(r2.page)));

// ── 3b) 모바일 390 · 내 소원 등불(닉네임 라벨) ─────────────
const w = await newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await w.page.goto(base, { waitUntil: 'load' });
await w.page.waitForTimeout(1400);
await enter(w.page, '내등불');
await w.page.waitForTimeout(1200);
await w.page.click('button[aria-label="소원 쓰기 (E 또는 Space)"]');
await w.page.waitForSelector('.wish-textarea');
await w.page.fill('.wish-textarea', '상단 UI 아래에서만 뜨는지 보는 내 소원입니다.');
await w.page.click('button:has-text("등불 띄우기")');
await w.page.waitForTimeout(2600);
await w.page.screenshot({ path: `${OUT}/m5_my_lantern_full.png` });
await w.page.screenshot({ path: `${OUT}/m5_my_lantern_hud_zoom.png`, clip: { x: 0, y: 0, width: 390, height: 320 } });

// ── 3c) 모바일 390 · 아래로 걸어가 카메라가 내려간 뒤 ────────
const wk = await newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await wk.page.goto(base, { waitUntil: 'load' });
await wk.page.waitForTimeout(1400);
await enter(wk.page, '걷는이');
await wk.page.waitForTimeout(1200);
await wk.page.keyboard.down('s');
await wk.page.waitForTimeout(2000);
await wk.page.keyboard.up('s');
await wk.page.waitForTimeout(700);
await wk.page.screenshot({ path: `${OUT}/m6_walk_down_full.png` });
await wk.page.screenshot({ path: `${OUT}/m6_walk_down_hud_zoom.png`, clip: { x: 0, y: 0, width: 390, height: 300 } });

// ── 4) 데스크톱 1280×800 ────────────────────────────────
const d = await newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
await d.page.goto(base, { waitUntil: 'load' });
await d.page.waitForTimeout(1400);
await enter(d.page, '겨울나그네');
await d.page.waitForTimeout(2200);
await d.page.screenshot({ path: `${OUT}/d1_plaza_full.png` });
await d.page.screenshot({ path: `${OUT}/d1_hud_zoom.png`, clip: { x: 0, y: 0, width: 1280, height: 260 } });
await d.page.screenshot({ path: `${OUT}/d1_topright_zoom.png`, clip: { x: 960, y: 0, width: 320, height: 160 } });
console.log('desktop 1280:', JSON.stringify(await hudInfo(d.page)));

// ── 5) 좁은 화면 320×568 ────────────────────────────────
const n = await newPage({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await n.page.goto(base, { waitUntil: 'load' });
await n.page.waitForTimeout(1400);
await enter(n.page, '좁은화면');
await n.page.waitForTimeout(2200);
await n.page.screenshot({ path: `${OUT}/n1_320_full.png` });
await n.page.screenshot({ path: `${OUT}/n1_320_hud_zoom.png`, clip: { x: 0, y: 0, width: 320, height: 240 } });
console.log('mobile 320:', JSON.stringify(await hudInfo(n.page)));

// ── 6) 모바일 430×932 (큰 폰) ───────────────────────────
const b = await newPage({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await b.page.goto(base, { waitUntil: 'load' });
await b.page.waitForTimeout(1400);
await enter(b.page, '큰폰');
await b.page.waitForTimeout(2200);
await b.page.screenshot({ path: `${OUT}/m4_430_full.png` });
console.log('mobile 430:', JSON.stringify(await hudInfo(b.page)));

// ── 7) 단일 HTML(file://) 390×844 — 미니앱이 여는 파일 ────
const sf = await newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await sf.page.goto('file:///workspace/work/lantern-plaza/miniapp/index.html', { waitUntil: 'load' });
await sf.page.waitForTimeout(1600);
await enter(sf.page, '미니앱');
await sf.page.waitForTimeout(2200);
await sf.page.screenshot({ path: `${OUT}/sf1_single_html_full.png` });
await sf.page.screenshot({ path: `${OUT}/sf1_single_html_hud_zoom.png`, clip: { x: 0, y: 0, width: 390, height: 300 } });
console.log('single html 390:', JSON.stringify(await hudInfo(sf.page)));

// ── 8) 안전영역(노치) 흉내 — HUD 위쪽에 47px 더 ────────────
const sa = await newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await sa.page.goto(base, { waitUntil: 'load' });
await sa.page.waitForTimeout(1400);
await sa.page.addStyleTag({ content: '.hud-stack{top:47px !important}' });
await enter(sa.page, '노치');
await sa.page.waitForTimeout(2400);
await sa.page.screenshot({ path: `${OUT}/sa_notch_full.png` });
await sa.page.screenshot({ path: `${OUT}/sa_notch_hud_zoom.png`, clip: { x: 0, y: 0, width: 390, height: 340 } });
console.log('notch sim 390:', JSON.stringify(await hudInfo(sa.page)));

// ── 9) 태블릿 834×1112 · 가로 844×390 ───────────────────
const tb = await newPage({ viewport: { width: 834, height: 1112 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await tb.page.goto(base, { waitUntil: 'load' });
await tb.page.waitForTimeout(1400);
await enter(tb.page, '태블릿');
await tb.page.waitForTimeout(2000);
await tb.page.screenshot({ path: `${OUT}/tb_834_full.png` });
console.log('tablet 834:', JSON.stringify(await hudInfo(tb.page)));

const ls = await newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ls.page.goto(base, { waitUntil: 'load' });
await ls.page.waitForTimeout(1400);
await enter(ls.page, '가로');
await ls.page.waitForTimeout(2000);
await ls.page.screenshot({ path: `${OUT}/ls_844_full.png` });
console.log('landscape 844x390:', JSON.stringify(await hudInfo(ls.page)));

console.log('errors:', [...m.errors, ...t.errors, ...r2.errors, ...d.errors, ...n.errors, ...b.errors].slice(0, 5));

await browser.close();
server.close();
