/*
 * 신규 기능 검수 — 「현재 N명 함께 소원 비는 중」 · 2관 해금/전환 · 응원·위로 존 말풍선
 *   node tools/features-check.mjs
 */
import { chromium } from '/workspace/.tools/e2e/node_modules/playwright/index.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const SHELL = '/workspace/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell';
const DIST = '/workspace/work/lantern-plaza/dist';
const OUT = '/workspace/browser/lantern-features';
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
await new Promise((r) => server.listen(4177, '127.0.0.1', r));
const base = 'http://127.0.0.1:4177/';

const browser = await chromium.launch({
  executablePath: SHELL,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--hide-scrollbars'],
  env: { ...process.env, LD_LIBRARY_PATH: LD, TMPDIR: '/workspace/.tools/tmp' },
});

const results = [];
const log = (...a) => console.log('[feat]', ...a);
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}\t${name}\t${detail}`);
}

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
  await page.waitForTimeout(450);
  await page.fill('input[aria-label="닉네임 (1~12자)"]', nickname);
  await page.click('button:has-text("광장으로 들어가기")');
  await page.waitForTimeout(1100);
}

const SEED = Array.from({ length: 60 }, (_, i) => ({
  id: `seed-${i}`,
  nickname: `이웃${i + 1}`,
  message: `2027년 소망 ${i + 1}번째 이야기예요.`,
  lanternColor: ['amber', 'rose', 'jade', 'azure', 'violet'][i % 5],
  avatarSeed: (i * 61) % 1000,
  avatarGender: i % 2 ? 'male' : 'female',
  x: (i % 10) / 10 + 0.03,
  y: 0.2 + ((i * 7) % 60) / 100,
  cheers: i % 6,
  createdAt: new Date(Date.now() - i * 60000).toISOString(),
  deviceId: 'seed-device',
}));

// ── 1) 기본: 사람 수 배지 · 진행 게이지 · 잠긴 2관 ──────────
{
  const { page, errors } = await newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  await enter(page, '검수자');

  const viewerText = (await page.textContent('.hud-viewers'))?.replace(/\s+/g, ' ').trim() ?? '';
  check('현재 N명 함께 소원 비는 중 배지', /현재\s*1명\s*함께 소원 비는 중/.test(viewerText), viewerText);

  const progress = (await page.textContent('.hall-progress'))?.replace(/\s+/g, ' ').trim() ?? '';
  check('2관 해금 진행 게이지', progress.includes('/50') && progress.includes('2관'), progress);

  const locked = await page.getAttribute('.zone-pill:nth-child(2)', 'class');
  check('2관 잠금 상태', (locked ?? '').includes('is-locked'), locked ?? '');

  await page.click('.zone-pill:has-text("2관")');
  await page.waitForTimeout(400);
  const toast = (await page.textContent('.toast'))?.replace(/\s+/g, ' ').trim() ?? '';
  const activeZone = (await page.textContent('.zone-pill.is-active'))?.replace(/\s+/g, ' ').trim() ?? '';
  check('잠긴 2관 클릭 → 안내 문구', toast.includes('50'), toast);
  check('잠긴 2관 클릭 → 1관 유지', activeZone.includes('1관'), activeZone);
  await page.screenshot({ path: `${OUT}/01_hall1_locked.png` });

  // 응원·위로 존 안내: 존으로 걸어간다
  await page.keyboard.down('s');
  await page.waitForTimeout(2100);
  await page.keyboard.up('s');
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/02_cheer_zone.png` });

  // 한마디 (빠른 문구 → 말풍선)
  await page.click('.chat-toggle');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/03_chat_panel.png` });
  await page.click('.chat-chip:has-text("올해도 파이팅!")');
  await page.waitForTimeout(450);
  const live = (await page.textContent('.sr-only[role="status"]'))?.trim() ?? '';
  check('빠른 문구 → 말풍선', live.includes('올해도 파이팅'), live);
  const panelGone = await page.locator('.chat-panel').count();
  check('보낸 뒤 한마디 창 닫힘', panelGone === 0, String(panelGone));
  await page.screenshot({ path: `${OUT}/04_chat_bubble.png` });

  // 직접 입력 + 금칙어 차단 + 쿨타임
  await page.click('.chat-toggle');
  await page.waitForTimeout(220);
  await page.fill('.chat-form input', '씨발');
  await page.click('.chat-send');
  await page.waitForTimeout(250);
  const flash = (await page.textContent('.chat-flash'))?.trim() ?? '';
  check('한마디 금칙어 차단', flash.includes('비속어'), flash);

  await page.waitForTimeout(1800); // 쿨타임이 지난 뒤 직접 입력
  await page.fill('.chat-form input', '다 잘 될 거예요');
  await page.click('.chat-send');
  await page.waitForTimeout(300);
  const live2 = (await page.textContent('.sr-only[role="status"]'))?.trim() ?? '';
  check('직접 입력 → 말풍선', live2.includes('다 잘 될'), live2);

  // 쿨타임: 보낸 직후 바로 다시 보내면 안내
  await page.waitForTimeout(1700);
  await page.click('.chat-toggle');
  await page.waitForTimeout(250);
  await page.click('.chat-chip:has-text("올해도 파이팅")');
  await page.waitForTimeout(200);
  await page.click('.chat-toggle');
  await page.waitForTimeout(200);
  await page.click('.chat-chip:has-text("새해 복 많이")');
  await page.waitForTimeout(280);
  const flash2 = (await page.textContent('.chat-flash'))?.trim() ?? '';
  check('1.6초 쿨타임 안내', flash2.includes('천천히'), flash2);
  await page.keyboard.press('Escape');

  check('콘솔 에러 없음', errors.length === 0, errors.slice(0, 2).join(' | '));
  await page.close();
}

// ── 2) 등불 50개 도달 → 2관 자동 해금 · 전환 ────────────────
{
  const { page, errors } = await newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(base, { waitUntil: 'load' });
  await page.evaluate((seed) => localStorage.setItem('lp_wishes', JSON.stringify(seed)), SEED);
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(1300);
  await enter(page, '해금지기');
  await page.waitForTimeout(900);

  const open = (await page.textContent('.hall-progress'))?.replace(/\s+/g, ' ').trim() ?? '';
  check('50개 도달 → 2관 열림 표시', open.includes('2관 열림'), open);

  const pill2 = await page.getAttribute('.zone-pill:nth-child(2)', 'class');
  check('2관 버튼 잠금 해제', !(pill2 ?? '').includes('is-locked'), pill2 ?? '');

  await page.click('.zone-pill:has-text("2관")');
  await page.waitForTimeout(1400);
  const activeZone = (await page.textContent('.zone-pill.is-active'))?.replace(/\s+/g, ' ').trim() ?? '';
  check('2관으로 전환', activeZone.includes('2관'), activeZone);
  await page.screenshot({ path: `${OUT}/05_hall2_open.png` });

  // 다리 위로 걸어가기
  await page.keyboard.down('w');
  await page.waitForTimeout(2400);
  await page.keyboard.up('w');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/06_hall2_bridge.png` });

  // 1관 복귀
  await page.click('.zone-pill:has-text("1관")');
  await page.waitForTimeout(1200);
  const back = (await page.textContent('.zone-pill.is-active'))?.replace(/\s+/g, ' ').trim() ?? '';
  check('1관 복귀', back.includes('1관'), back);
  await page.screenshot({ path: `${OUT}/07_back_hall1.png` });

  check('2관 콘솔 에러 없음', errors.length === 0, errors.slice(0, 2).join(' | '));
  await page.close();
}

// ── 3) 모바일 390 · 320 가로 넘침 ───────────────────────────
for (const width of [390, 320]) {
  const { page } = await newPage({ viewport: { width, height: width === 390 ? 844 : 568 }, isMobile: true, hasTouch: true });
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForTimeout(1100);
  await enter(page, '좁은화면');
  await page.waitForTimeout(900);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(`${width}px 가로 넘침 없음`, overflow <= 1, `overflow=${overflow}`);
  await page.click('.chat-toggle');
  await page.waitForTimeout(300);
  const box = await page.locator('.chat-panel').boundingBox();
  check(`${width}px 한마디 창 화면 안`, !!box && box.x >= 0 && box.x + box.width <= width + 1, JSON.stringify(box));
  await page.screenshot({ path: `${OUT}/08_${width}_chat.png` });
  await page.close();
}

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
server.close();
process.exit(passed === results.length ? 0 : 1);
