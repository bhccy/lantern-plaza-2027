/*
 * 2-기기 동시 접속 검수 — 서로 다른 브라우저 컨텍스트(기기 A·B)로 실제 사이트에 붙어
 *   1) 서로의 치비 캐릭터가 함께 보이고 움직이는지 (HUD 👥 배지 + 스크린샷)
 *   2) 기기 A가 올린 소원 등불이 기기 B의 하늘에 새로고침 없이 나타나고 클릭되는지
 * 를 확인하고 스크린샷을 남긴다.
 *
 * 사용법: node tools/two-device-check.mjs            (기본: dist 를 로컬로 서빙)
 *        BASE=https://lantern-plaza-2027.vercel.app/ node tools/two-device-check.mjs   (라이브)
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const SHELL = '/workspace/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell';
const LD = '/workspace/.tools/sysroot/usr/lib/x86_64-linux-gnu:/workspace/.tools/sysroot/lib/x86_64-linux-gnu';
const DIST = '/workspace/work/lantern-plaza/dist';
const OUT = '/workspace/browser/lantern-live';
const PORT = Number(process.env.PORT || 4183);
const BASE = process.env.BASE || `http://localhost:${PORT}/`;
const LIVE = !BASE.startsWith('http://localhost');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

fs.mkdirSync(OUT, { recursive: true });
const stamp = String(Date.now()).slice(-6);
const NAMES = { a: process.env.NAME_A || `점검A${stamp}`, b: process.env.NAME_B || `점검B${stamp}` };
const MESSAGE = process.env.MESSAGE || `동시접속 점검 등불 ${stamp}`;

const results = [];
const log = (...a) => console.log('[2dev]', ...a);
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  log(ok ? 'PASS' : 'FAIL', name, detail);
}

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

async function device(browser, nickname, opts) {
  const ctx = await browser.newContext({ locale: 'ko-KR', ...opts });
  const page = await ctx.newPage();
  const errors = [];
  const ws = [];
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error') errors.push(t);
    if (/rate limit|presence|postgres_changes|error/i.test(t)) ws.push(`${m.type()}: ${t}`);
  });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('websocket', (sock) => {
    sock.on('framereceived', (f) => {
      const t = String(f.payload);
      if (/Client presence rate limit|Too many|presence_diff|postgres_changes/.test(t)) ws.push(`ws-in: ${t.slice(0, 200)}`);
    });
  });

  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForSelector('.entry-card', { timeout: 25000 });
  await page.waitForTimeout(400);
  await page.fill('input[aria-label="닉네임 (1~12자)"]', nickname);
  await page.click('button:has-text("광장으로 들어가기")');
  await page.waitForTimeout(1500);
  return { ctx, page, errors, ws };
}

async function findWishByText(page, needle, { maxMs = 40000 } = {}) {
  const vp = page.viewportSize();
  const started = Date.now();
  for (let y = 0.05; y <= 0.32; y += 0.025) {
    for (let x = 0.03; x <= 0.98; x += 0.025) {
      if (Date.now() - started > maxMs) return null;
      await page.mouse.click(vp.width * x, vp.height * y);
      await page.waitForTimeout(40);
      if ((await page.locator('.wish-card').count()) > 0) {
        const text = await page.locator('.wish-card').innerText();
        if (text.includes(needle)) return { x, y, text };
        await page.keyboard.press('Escape');
        await page.waitForTimeout(90);
      }
    }
  }
  return null;
}

async function lanternPixels(page) {
  // 하늘 영역(위 32%)에서 등불빛 색 픽셀 수를 센다 — 별·눈(흰색)은 r-b 차이가 작아 빠진다
  return page.evaluate(() => {
    const c = document.querySelector('canvas.plaza-canvas');
    if (!c) return -1;
    const off = document.createElement('canvas');
    off.width = c.width;
    off.height = c.height;
    const g = off.getContext('2d');
    if (!g) return -1;
    g.drawImage(c, 0, 0);
    const h = Math.max(1, Math.floor(c.height * 0.32));
    const d = g.getImageData(0, 0, c.width, h).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const gg = d[i + 1];
      const b = d[i + 2];
      if (r > 180 && r - b > 55 && gg > 110) n += 1;
    }
    return n;
  });
}

let browser;
try {
  if (!LIVE) await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  browser = await chromium.launch({
    executablePath: SHELL,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--hide-scrollbars'],
    env: { ...process.env, LD_LIBRARY_PATH: LD, TMPDIR: '/workspace/.tools/tmp' },
  });

  const A = await device(browser, NAMES.a, { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  check('기기 A 광장 입장', (await A.page.locator('.hud-bottom').count()) === 1);
  const B = await device(browser, NAMES.b, {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  check('기기 B(모바일 390) 광장 입장', (await B.page.locator('.hud-bottom').count()) === 1);

  // ── 1. 동시 접속 인식 (presence) ─────────────────────────
  let aBadge = '';
  let bBadge = '';
  for (let i = 0; i < 20; i++) {
    aBadge = (await A.page.locator('.hud-viewers').count()) ? (await A.page.locator('.hud-viewers').innerText()).trim() : '';
    bBadge = (await B.page.locator('.hud-viewers').count()) ? (await B.page.locator('.hud-viewers').innerText()).trim() : '';
    if (/2명/.test(aBadge) && /2명/.test(bBadge)) break;
    await A.page.waitForTimeout(500);
  }
  check('HUD 동시 접속 배지 — A가 2명을 봄', /2명/.test(aBadge), aBadge);
  check('HUD 동시 접속 배지 — B가 2명을 봄', /2명/.test(bBadge), bBadge);
  await B.page.waitForTimeout(1200);
  const pixelsBefore = await lanternPixels(B.page);
  check('B 하늘에 기존 소원 등불이 보임 (접속 시 불러오기)', pixelsBefore > 200, `등불 픽셀 ${pixelsBefore}`);
  await A.page.screenshot({ path: `${OUT}/01_A_desktop_two_players.png` });
  await B.page.screenshot({ path: `${OUT}/02_B_mobile_two_players.png` });

  // ── 2. 캐릭터가 움직이는지 (A가 오른쪽으로 걷고 B 화면 변화 확인) ──
  await A.page.keyboard.down('ArrowRight');
  await A.page.waitForTimeout(700);
  await B.page.screenshot({ path: `${OUT}/03_B_while_A_walks.png` });
  await A.page.keyboard.up('ArrowRight');
  await A.page.waitForTimeout(700);
  await B.page.screenshot({ path: `${OUT}/04_B_after_A_walk.png` });
  check('A 이동 후 B 콘솔 오류 없음', B.errors.length === 0, B.errors.join(' | ').slice(0, 200));

  // ── 3. A 가 소원을 올리면 B 하늘에 즉시 등불 ─────────────
  await A.page.click('button[aria-label="소원 쓰기 (E 또는 Space)"]');
  await A.page.waitForSelector('.wish-textarea');
  await A.page.fill('.wish-textarea', MESSAGE);
  await A.page.waitForTimeout(200);
  await A.page.click('button:has-text("등불 띄우기")');
  const posted = Date.now();
  await A.page.waitForSelector('.my-wish-float', { timeout: 15000 }).catch(() => null);
  check('A 소원 등록 완료', (await A.page.locator('.my-wish-float').count()) > 0, MESSAGE);
  await A.page.screenshot({ path: `${OUT}/05_A_posted.png` });
  await B.page.waitForTimeout(2600);
  await B.page.screenshot({ path: `${OUT}/06_B_after_A_posted.png` });
  const pixelsAfter = await lanternPixels(B.page);
  check(
    'B 하늘 등불 픽셀 (참고값, 등불이 많이 겹쳐 단순 증감은 신뢰하지 않음)',
    pixelsAfter > 200,
    `${pixelsBefore} → ${pixelsAfter}`,
  );

  const found = await findWishByText(B.page, MESSAGE);
  check('B 하늘에서 A의 등불을 찾아 소원 카드 열림', !!found, found ? `${((Date.now() - posted) / 1000).toFixed(1)}s · 카드 "${found.text.split('\n')[0]}"` : '못 찾음');
  if (found) await B.page.screenshot({ path: `${OUT}/07_B_A_wish_card.png` });

  check('A 콘솔 오류 없음', A.errors.length === 0, A.errors.join(' | ').slice(0, 200));
  const rateLimit = [...A.ws, ...B.ws].filter((l) => /rate limit|Too many/i.test(l));
  check('presence/브로드캐스트 한도 오류 없음', rateLimit.length === 0, rateLimit.slice(0, 2).join(' | '));

  console.log('\n=== 요약 ===');
  for (const r of results) console.log(`${r.ok ? '✅' : '❌'} ${r.name}${r.detail ? ` — ${r.detail}` : ''}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} 통과 · 테스트 닉네임: ${NAMES.a}, ${NAMES.b} · 문구: ${MESSAGE}`);
  process.exitCode = failed ? 1 : 0;
} catch (err) {
  console.error('[2dev] 실패', err);
  process.exitCode = 2;
} finally {
  if (browser) await browser.close();
  if (!LIVE) server.close();
}
