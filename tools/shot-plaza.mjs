/*
 * 광장 장면 검수 스크린샷 — 모바일 390×844 / 데스크톱 1280×800 / 캐릭터 클로즈업 / 단일 HTML
 */
import { chromium } from '/workspace/.tools/e2e/node_modules/playwright/index.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const SHELL = '/workspace/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell';
const DIST = '/workspace/work/lantern-plaza/dist';
const MINIAPP = '/workspace/work/lantern-plaza/miniapp/index.html';
const OUT = '/workspace/browser/lantern-avatar';
const LD = '/workspace/.tools/sysroot/usr/lib/x86_64-linux-gnu:/workspace/.tools/sysroot/lib/x86_64-linux-gnu';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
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

async function newPage(browser, opts) {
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
  await page.waitForTimeout(600);
  await page.fill('input[aria-label="닉네임 (1~12자)"]', nickname);
  await page.click('button:has-text("광장으로 들어가기")');
  await page.waitForTimeout(1200);
}

await new Promise((r) => server.listen(4174, '127.0.0.1', r));
const base = 'http://localhost:4174/';

const browser = await chromium.launch({
  executablePath: SHELL,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--hide-scrollbars'],
  env: { ...process.env, LD_LIBRARY_PATH: LD, TMPDIR: '/workspace/.tools/tmp' },
});

// ── 모바일 390×844 ────────────────────────────────────────
const m = await newPage(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await m.page.goto(base, { waitUntil: 'load' });
await m.page.waitForTimeout(1500);
await m.page.screenshot({ path: `${OUT}/m_entry.png` });
await enter(m.page, '방울이');
await m.page.screenshot({ path: `${OUT}/m_plaza_guide.png` });
// 캐릭터 클로즈업 (가이드 말풍선 포함)
await m.page.screenshot({ path: `${OUT}/m_zoom_guide.png`, clip: { x: 95, y: 520, width: 200, height: 220 } });
await m.page.waitForTimeout(3200);
await m.page.screenshot({ path: `${OUT}/m_plaza.png` });
await m.page.screenshot({ path: `${OUT}/m_zoom_idle.png`, clip: { x: 95, y: 520, width: 200, height: 220 } });

// 걷기 (탭 이동)
await m.page.mouse.click(300, 560);
await m.page.waitForTimeout(700);
await m.page.screenshot({ path: `${OUT}/m_zoom_walk.png`, clip: { x: 95, y: 520, width: 200, height: 220 } });
await m.page.screenshot({ path: `${OUT}/m_walk.png` });
await m.page.waitForTimeout(1500);

// ── 데스크톱 1280×800 ────────────────────────────────────
const d = await newPage(browser, { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
await d.page.goto(base, { waitUntil: 'load' });
await d.page.waitForTimeout(1500);
await enter(d.page, '겨울나그네');
await d.page.screenshot({ path: `${OUT}/d_plaza_guide.png` });
await d.page.waitForTimeout(3400);
await d.page.screenshot({ path: `${OUT}/d_plaza.png` });
await d.page.screenshot({ path: `${OUT}/d_zoom_idle.png`, clip: { x: 540, y: 470, width: 200, height: 230 } });
// 걷기 프레임 (오른쪽으로 이동 중)
await d.page.keyboard.down('d');
await d.page.waitForTimeout(520);
await d.page.screenshot({ path: `${OUT}/d_zoom_walk.png`, clip: { x: 560, y: 470, width: 220, height: 230 } });
await d.page.screenshot({ path: `${OUT}/d_walk.png` });
await d.page.keyboard.up('d');
await d.page.waitForTimeout(400);
// 입장 모달 아바타 미리보기
await d.page.evaluate(() => localStorage.removeItem('lp_profile'));
await d.page.reload({ waitUntil: 'load' });
await d.page.waitForTimeout(1400);
await d.page.screenshot({ path: `${OUT}/d_entry.png` });
const box = await d.page.locator('.entry-preview').boundingBox();
if (box) {
  await d.page.screenshot({
    path: `${OUT}/d_zoom_entry.png`,
    clip: { x: box.x - 10, y: box.y - 10, width: box.width + 20, height: box.height + 20 },
  });
}

// ── 320×568 좁은 화면 ──────────────────────────────────
const n = await newPage(browser, { viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await n.page.goto(base, { waitUntil: 'load' });
await n.page.waitForTimeout(1400);
await enter(n.page, '좁은화면');
await n.page.screenshot({ path: `${OUT}/n_plaza_guide.png` });
await n.page.waitForTimeout(3200);
await n.page.screenshot({ path: `${OUT}/n_plaza.png` });

// ── 단일 HTML (file://) ─────────────────────────────────
const s = await newPage(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await s.page.goto('file://' + MINIAPP, { waitUntil: 'load' });
await s.page.waitForTimeout(1500);
await enter(s.page, '오프라인');
await s.page.waitForTimeout(3400);
await s.page.screenshot({ path: `${OUT}/single_html_plaza.png` });

console.log('mobile errors:', m.errors.length ? m.errors.slice(0, 3) : 'none');
console.log('desktop errors:', d.errors.length ? d.errors.slice(0, 3) : 'none');
console.log('single html errors:', s.errors.length ? s.errors.slice(0, 3) : 'none');

await browser.close();
server.close();
