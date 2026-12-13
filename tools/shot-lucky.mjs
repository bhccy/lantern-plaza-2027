/*
 * 포춘쿠키 '오늘의 행운 아이템' + 입장 색상 확장 검수 스크린샷
 * - dist/ 정적 서버 + 헤드리스 Chromium(Playwright)
 * - 390×844 / 320×568 모바일에서 입장 화면(색상 그리드)과 운세 결과(쿠팡 카드) 캡처
 */
import { chromium } from '/workspace/.tools/e2e/node_modules/playwright/index.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const SHELL = '/workspace/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell';
const DIST = '/workspace/work/lantern-plaza/dist';
const OUT = '/workspace/browser';
const LD = '/workspace/.tools/sysroot/usr/lib/x86_64-linux-gnu:/workspace/.tools/sysroot/lib/x86_64-linux-gnu';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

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

function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());

/** 원하는 운세 인덱스(0~39)가 나오는 deviceId 찾기 */
function deviceForIndex(target) {
  for (let i = 0; i < 20000; i++) {
    const id = `shot-${i}`;
    if (hashString(`${TODAY}:${id}`) % 40 === target) return id;
  }
  return 'shot-0';
}

const results = [];
const log = (...a) => console.log('[shot]', ...a);

async function newPage(browser, viewport, deviceId) {
  const ctx = await browser.newContext({
    viewport,
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    locale: 'ko-KR',
  });
  await ctx.addInitScript((id) => {
    localStorage.setItem('lp_device', id);
  }, deviceId);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  return { ctx, page, errors };
}

(async () => {
  await new Promise((r) => server.listen(4180, '127.0.0.1', r));
  const base = 'http://localhost:4180/';
  const browser = await chromium.launch({
    executablePath: SHELL,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--hide-scrollbars'],
    env: { ...process.env, LD_LIBRARY_PATH: LD, TMPDIR: '/workspace/.tools/tmp' },
  });

  // ── 입장 화면: 색상 그리드 (390 / 320) ────────────────
  for (const [w, h, tag] of [
    [390, 844, '390'],
    [320, 568, '320'],
  ]) {
    const { ctx, page, errors } = await newPage(browser, { width: w, height: h }, 'shot-entry');
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForSelector('.entry-card');
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${OUT}/lp_colors_${tag}_top.png` });
    // 색상 영역이 보이도록 카드 내부 스크롤
    await page.locator('.entry-card').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/lp_colors_${tag}_bottom.png` });

    const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    const coatCount = await page.locator('.swatch-grid:not(.swatch-grid--4) .swatch').count();
    const bodyCount = await page.locator('.swatch-grid--4 .swatch').count();
    const cardOver = await page.locator('.entry-card').evaluate((el) => el.scrollHeight > el.clientHeight + 2);
    results.push({ name: `입장 ${tag}px 가로 넘침 없음`, ok: !over, detail: `overflow=${over}` });
    results.push({ name: `입장 ${tag}px 코트 색 개수`, ok: coatCount === 12, detail: `${coatCount}` });
    results.push({ name: `입장 ${tag}px 살색 개수`, ok: bodyCount === 8, detail: `${bodyCount}` });
    results.push({ name: `입장 ${tag}px 콘솔 에러 없음`, ok: errors.length === 0, detail: errors.slice(0, 2).join(' | ') });
    log(`entry ${tag}: coat=${coatCount} body=${bodyCount} scrollable=${cardOver} overflow=${over}`);
    await ctx.close();
  }

  // ── 운세 결과 + 쿠팡 카드: 카테고리별로 6장 ────────────
  // 인덱스 1(시작·다이어리) 7(건강·유자차) 20(저축·저금통) 24(호기심·포춘쿠키) 5(다정·디퓨저) 3(기다림·무드등)
  const samples = [
    { index: 1, tag: 'diary' },
    { index: 7, tag: 'yuja' },
    { index: 20, tag: 'piggy' },
    { index: 24, tag: 'cookie' },
    { index: 5, tag: 'diffuser' },
    { index: 3, tag: 'mood' },
  ];
  for (const s of samples) {
    const deviceId = deviceForIndex(s.index);
    const { ctx, page, errors } = await newPage(browser, { width: 390, height: 844 }, deviceId);
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForSelector('.entry-card');
    await page.waitForTimeout(600);
    await page.fill('input[aria-label="닉네임 (1~12자)"]', '행운테스트');
    // 색상 확장 확인: 라벤더 코트 + 라일락 살색 선택
    await page.click('button[aria-label="코트 색 라벤더 퍼플"]');
    await page.click('button[aria-label="살색 라일락 톤"]');
    await page.waitForTimeout(300);
    await page.click('button:has-text("광장으로 들어가기")');
    await page.waitForTimeout(1400);
    await page.click('button[aria-label="오늘의 운세 보기"]');
    await page.waitForSelector('.lucky', { timeout: 8000 });
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${OUT}/lp_fortune_lucky_${s.tag}.png` });

    const info = await page.evaluate(() => {
      const a = document.querySelector('.lucky-cta');
      const card = document.querySelector('.fortune-card');
      const disc = document.querySelector('.lucky-disclosure');
      const cta = document.querySelector('.lucky-cta');
      return {
        href: a?.getAttribute('href') ?? '',
        target: a?.getAttribute('target') ?? '',
        rel: a?.getAttribute('rel') ?? '',
        name: document.querySelector('.lucky-name')?.textContent ?? '',
        reason: document.querySelector('.lucky-reason')?.textContent ?? '',
        theme: document.querySelector('.lucky-theme')?.textContent ?? '',
        disclosure: disc?.textContent ?? '',
        discFontPx: disc ? parseFloat(getComputedStyle(disc).fontSize) : 0,
        cardScrollable: card ? card.scrollHeight > card.clientHeight + 2 : true,
        ctaVisible: cta ? cta.getBoundingClientRect().bottom <= window.innerHeight + 1 : false,
        ctaWidth: cta ? Math.round(cta.getBoundingClientRect().width) : 0,
        cardWidth: card ? Math.round(card.getBoundingClientRect().width) : 0,
      };
    });
    results.push({
      name: `운세 ${s.tag} 쿠팡 링크/문구`,
      ok:
        /^https:\/\/link\.coupang\.com\/a\//.test(info.href) &&
        info.target === '_blank' &&
        info.rel.includes('noopener') &&
        info.disclosure.includes('쿠팡 파트너스 활동의 일환으로'),
      detail: `${info.name} | ${info.href}`,
    });
    results.push({
      name: `운세 ${s.tag} 카드 화면 안에 표시`,
      ok: info.ctaVisible && !info.cardScrollable && info.cardWidth <= 390,
      detail: `ctaBottomVisible=${info.ctaVisible} cardScroll=${info.cardScrollable} cardW=${info.cardWidth}`,
    });
    results.push({ name: `운세 ${s.tag} 콘솔 에러 없음`, ok: errors.length === 0, detail: errors.slice(0, 2).join(' | ') });
    log(s.tag, JSON.stringify(info));
    await ctx.close();
  }

  // ── 320px 좁은 화면 운세 카드 ─────────────────────────
  {
    const deviceId = deviceForIndex(3);
    const { ctx, page, errors } = await newPage(browser, { width: 320, height: 568 }, deviceId);
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForSelector('.entry-card');
    await page.waitForTimeout(500);
    await page.fill('input[aria-label="닉네임 (1~12자)"]', '좁은화면');
    await page.click('button:has-text("광장으로 들어가기")');
    await page.waitForTimeout(1300);
    await page.click('button[aria-label="오늘의 운세 보기"]');
    await page.waitForSelector('.lucky', { timeout: 8000 });
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${OUT}/lp_fortune_lucky_320.png` });
    await page.locator('.fortune-card').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/lp_fortune_lucky_320_bottom.png` });
    const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    results.push({ name: '운세 320px 가로 넘침 없음', ok: !over, detail: `overflow=${over}` });
    results.push({ name: '운세 320px 콘솔 에러 없음', ok: errors.length === 0, detail: errors.slice(0, 2).join(' | ') });
    await ctx.close();
  }

  await browser.close();
  server.close();

  const failed = results.filter((r) => !r.ok);
  console.log('\n==== RESULT ====');
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}\t${r.name}\t${r.detail}`);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error('SHOT ERROR', e);
  server.close();
  process.exit(2);
});
