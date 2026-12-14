/*
 * 「응원·위로 존 · 실시간 말풍선 · 2관 강변 등불길」 검수 스크린샷
 * - dist 를 로컬로 서빙해 데스크톱 1280×800 / 모바일 390×844 에서 확인한다.
 * - 1관: 응원·위로 존으로 걸어가 모닥불·팻말·의자 확인 → 한마디 말풍선
 * - 2관: ?hall2=1&zone=river 로 열린 상태를 확인 (다리 위까지 걸어간다)
 */
import { chromium } from '/workspace/.tools/e2e/node_modules/playwright/index.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const SHELL = '/workspace/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell';
const DIST = '/workspace/work/lantern-plaza/dist';
const OUT = '/workspace/browser/lantern-hall';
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
await new Promise((r) => server.listen(4176, '127.0.0.1', r));
const base = 'http://127.0.0.1:4176/';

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
  await page.waitForTimeout(1200);
}

async function hold(page, key, ms) {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
  await page.waitForTimeout(250);
}

// ── 데스크톱 1관 ─────────────────────────────────────────
const d = await newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
await d.page.goto(base, { waitUntil: 'load' });
await d.page.waitForTimeout(1200);
await enter(d.page, '겨울나그네');
await d.page.waitForTimeout(3200);
await d.page.screenshot({ path: `${OUT}/d_hall1_spawn.png` });

// 남쪽 응원·위로 존으로 이동
await hold(d.page, 's', 1500);
await d.page.waitForTimeout(600);
await d.page.screenshot({ path: `${OUT}/d_cheer_zone.png` });

// 한마디 보내기 (빠른 문구)
await d.page.click('.chat-toggle');
await d.page.waitForTimeout(350);
await d.page.screenshot({ path: `${OUT}/d_chat_panel.png` });
await d.page.click('.chat-chip:has-text("위로받고 싶어요")');
await d.page.waitForTimeout(500);
await d.page.screenshot({ path: `${OUT}/d_chat_bubble.png` });
await d.page.waitForTimeout(900);
await d.page.screenshot({ path: `${OUT}/d_chat_bubble_late.png` });

// 직접 입력 (보낸 뒤 창이 닫히므로 다시 연다)
await d.page.click('.chat-toggle');
await d.page.waitForTimeout(250);
await d.page.fill('.chat-form input', '다 잘 될 거예요!');
await d.page.click('.chat-send');
await d.page.waitForTimeout(500);
await d.page.screenshot({ path: `${OUT}/d_chat_typed.png` });

// ── 데스크톱 2관 ─────────────────────────────────────────
const d2 = await newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
await d2.page.goto(base + '?hall2=1&zone=river', { waitUntil: 'load' });
await d2.page.waitForTimeout(1200);
await enter(d2.page, '강변지기');
await d2.page.waitForTimeout(3400);
await d2.page.screenshot({ path: `${OUT}/d_hall2.png` });
// 다리로 걸어 올라간다
await hold(d2.page, 'w', 2400);
await d2.page.screenshot({ path: `${OUT}/d_hall2_bridge.png` });
await d2.page.screenshot({ path: `${OUT}/d_hall2_bridge_zoom.png`, clip: { x: 480, y: 380, width: 340, height: 300 } });
await d2.page.waitForTimeout(400);

// 2관 → 1관 되돌아가기
await d2.page.click('.zone-pill:has-text("1관")');
await d2.page.waitForTimeout(900);
await d2.page.screenshot({ path: `${OUT}/d_back_to_hall1.png` });

// 잠긴 2관 안내 (해금 전)
const d3 = await newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
await d3.page.goto(base, { waitUntil: 'load' });
await d3.page.waitForTimeout(1200);
await enter(d3.page, '기다림');
await d3.page.waitForTimeout(2600);
await d3.page.click('.zone-pill:has-text("2관")');
await d3.page.waitForTimeout(500);
await d3.page.screenshot({ path: `${OUT}/d_hall2_locked_toast.png` });

// ── 모바일 1관 / 2관 ────────────────────────────────────
const m = await newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await m.page.goto(base, { waitUntil: 'load' });
await m.page.waitForTimeout(1200);
await enter(m.page, '방울이');
await m.page.waitForTimeout(3000);
await m.page.screenshot({ path: `${OUT}/m_hall1.png` });
await m.page.click('.chat-toggle');
await m.page.waitForTimeout(300);
await m.page.screenshot({ path: `${OUT}/m_chat_panel.png` });
await m.page.click('.chat-chip:has-text("새해 복 많이 받아요")');
await m.page.waitForTimeout(500);
await m.page.screenshot({ path: `${OUT}/m_chat.png` });

// 모바일에서 응원·위로 존으로 걸어가기
await m.page.keyboard.down('s');
await m.page.waitForTimeout(2300);
await m.page.keyboard.up('s');
await m.page.waitForTimeout(700);
await m.page.screenshot({ path: `${OUT}/m_cheer_zone.png` });

const m2 = await newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await m2.page.goto(base + '?hall2=1&zone=river', { waitUntil: 'load' });
await m2.page.waitForTimeout(1200);
await enter(m2.page, '강변지기');
await m2.page.waitForTimeout(3200);
await m2.page.screenshot({ path: `${OUT}/m_hall2.png` });

console.log('desktop errors:', d.errors.length ? d.errors.slice(0, 3) : 'none');
console.log('hall2 errors:', d2.errors.length ? d2.errors.slice(0, 3) : 'none');
console.log('mobile errors:', m.errors.length ? m.errors.slice(0, 3) : 'none');

await browser.close();
server.close();
