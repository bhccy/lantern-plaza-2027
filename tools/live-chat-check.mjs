/*
 * 라이브 2-기기 검수 — https://lantern-plaza-2027.vercel.app
 *   1) 두 기기(데스크톱 1280×800 · 모바일 390×844)가 서로의 캐릭터·닉네임을 보고
 *      상단이 「현재 2명 함께 소원 비는 중」 으로 바뀌는지
 *   2) A가 띄운 말풍선이 B 화면에 실시간으로 도착하는지 (Supabase broadcast)
 *   3) 라이브 누적 소원 수 · 2관 잠금/진행 게이지가 실제 값으로 보이는지
 * 소원 등록은 하지 않는다(방문자 데이터 보존).
 */
import { chromium } from '/workspace/.tools/e2e/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const SHELL = '/workspace/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell';
const LD = '/workspace/.tools/sysroot/usr/lib/x86_64-linux-gnu:/workspace/.tools/sysroot/lib/x86_64-linux-gnu';
const BASE = process.env.BASE || 'https://lantern-plaza-2027.vercel.app/';
const OUT = '/workspace/browser/lantern-live2';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: SHELL,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--hide-scrollbars'],
  env: { ...process.env, LD_LIBRARY_PATH: LD, TMPDIR: '/workspace/.tools/tmp' },
});

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}\t${name}\t${detail}`);
};

async function open(opts) {
  const ctx = await browser.newContext({ locale: 'ko-KR', ...opts });
  const page = await ctx.newPage();
  const errors = [];
  const external = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.hostname !== 'lantern-plaza-2027.vercel.app' && u.hostname !== 'fonts.googleapis.com' && u.hostname !== 'fonts.gstatic.com') {
      external.push(u.hostname);
    }
  });
  return { ctx, page, errors, external };
}

async function enter(page, nickname) {
  await page.waitForSelector('.entry-card', { timeout: 20000 });
  await page.waitForTimeout(600);
  const input = page.locator('input[aria-label="닉네임 (1~12자)"]');
  await input.fill(nickname);
  await page.click('button:has-text("광장으로 들어가기")');
  await page.waitForTimeout(1500);
}

const a = await open({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
const b = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });

await a.page.goto(BASE, { waitUntil: 'load' });
await a.page.waitForTimeout(1200);
await enter(a.page, '라이브점검A');

await b.page.goto(BASE, { waitUntil: 'load' });
await b.page.waitForTimeout(1200);
await enter(b.page, '라이브점검B');

// 서로의 presence 가 붙을 시간
await a.page.waitForTimeout(6000);

const badgeA = (await a.page.textContent('.hud-viewers'))?.replace(/\s+/g, ' ').trim() ?? '';
const badgeB = (await b.page.textContent('.hud-viewers'))?.replace(/\s+/g, ' ').trim() ?? '';
check('데스크톱 상단 함께 배지 — 2명', /현재\s*2명/.test(badgeA), badgeA);
check('모바일 상단 함께 배지 — 2명', /현재\s*2명/.test(badgeB), badgeB);

const progA = (await a.page.textContent('.hall-progress'))?.replace(/\s+/g, ' ').trim() ?? '';
check('라이브 누적 소원 · 2관 진행 게이지', /\d+\/50/.test(progA) || progA.includes('2관 열림'), progA);

const locked = await a.page.getAttribute('.zone-pill:nth-child(2)', 'class');
check('라이브 2관 잠금(등불 50개 미만)', (locked ?? '').includes('is-locked'), locked ?? '');

await a.page.screenshot({ path: `${OUT}/live_A_desktop.png` });
await b.page.screenshot({ path: `${OUT}/live_B_mobile.png` });

// 캐릭터 클로즈업(서로 보이는지 눈으로 확인할 스크린샷)
await a.page.screenshot({ path: `${OUT}/live_A_zoom.png`, clip: { x: 380, y: 420, width: 560, height: 340 } });
await b.page.screenshot({ path: `${OUT}/live_B_zoom.png`, clip: { x: 20, y: 480, width: 350, height: 300 } });
// 서로의 닉네임이 화면에 그려지는지는 캔버스라 DOM 으로 확인할 수 없어 스크린샷으로 남긴다

// ── A → B 말풍선 ───────────────────────────────────────
await a.page.click('.chat-toggle');
await a.page.waitForTimeout(400);
await a.page.click('.chat-chip:has-text("올해도 파이팅")');
await a.page.waitForTimeout(2600);
const bLive = (await b.page.textContent('.sr-only[role="status"]'))?.trim() ?? '';
check('A 말풍선 → B 화면 실시간 도착', bLive.includes('올해도 파이팅'), bLive);
await a.page.screenshot({ path: `${OUT}/live_A_chat.png` });
await b.page.screenshot({ path: `${OUT}/live_B_chat.png` });

// ── B → A 말풍선 (쿨타임 확인) ─────────────────────────
await b.page.click('.chat-toggle');
await b.page.waitForTimeout(400);
await b.page.screenshot({ path: `${OUT}/live_B_chat_panel.png` });
await b.page.click('.chat-chip:has-text("위로받고 싶어요")');
await b.page.waitForTimeout(2600);
const aLive = (await a.page.textContent('.sr-only[role="status"]'))?.trim() ?? '';
check('B 말풍선 → A 화면 실시간 도착', aLive.includes('위로받고'), aLive);
await a.page.screenshot({ path: `${OUT}/live_A_chat2.png` });
await b.page.screenshot({ path: `${OUT}/live_B_chat2.png` });

// ── 오류·외부 요청 ─────────────────────────────────────
check('데스크톱 콘솔 에러 없음', a.errors.length === 0, a.errors.slice(0, 2).join(' | '));
check('모바일 콘솔 에러 없음', b.errors.length === 0, b.errors.slice(0, 2).join(' | '));
const ext = [...new Set([...a.external, ...b.external])];
check('외부 요청은 Supabase 뿐', ext.every((h) => h.endsWith('.supabase.co')), ext.join(','));

// ── 한 기기가 나가면 배지가 1명으로 ─────────────────────
await b.ctx.close();
await a.page.waitForTimeout(6000);
const badgeAfter = (await a.page.textContent('.hud-viewers'))?.replace(/\s+/g, ' ').trim() ?? '';
check('B가 나가면 1명으로', /현재\s*1명/.test(badgeAfter), badgeAfter);

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} passed`);
await browser.close();
process.exit(passed === results.length ? 0 : 1);
