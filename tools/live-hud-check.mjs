/* 라이브(Vercel) 검수 — 390×844 모바일 · 1280×800 데스크톱 상단 HUD 높이/등불 가림 확인 */
import { chromium } from '/workspace/.tools/e2e/node_modules/playwright/index.mjs';

const SHELL = '/workspace/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell';
const LD = '/workspace/.tools/sysroot/usr/lib/x86_64-linux-gnu:/workspace/.tools/sysroot/lib/x86_64-linux-gnu';
const OUT = '/workspace/browser/lantern-hud';
const BASE = 'https://lantern-plaza-2027.vercel.app/';

const browser = await chromium.launch({
  executablePath: SHELL,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--hide-scrollbars'],
  env: { ...process.env, LD_LIBRARY_PATH: LD, TMPDIR: '/workspace/.tools/tmp' },
});

async function run(name, viewport, dsf, mobile) {
  const ctx = await browser.newContext({ locale: 'ko-KR', viewport, deviceScaleFactor: dsf, isMobile: mobile, hasTouch: mobile });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForTimeout(1800);
  await page.waitForSelector('.entry-card', { timeout: 15000 });
  await page.fill('input[aria-label="닉네임 (1~12자)"]', '검수봇');
  await page.click('button:has-text("광장으로 들어가기")');
  await page.waitForTimeout(3500);
  const info = await page.evaluate(() => {
    const b = (sel) => {
      const el = document.querySelector(sel);
      return el ? Math.round(el.getBoundingClientRect().bottom * 10) / 10 : null;
    };
    return {
      hudBottom: b('.hud-stack'),
      progress: (document.querySelector('.hall-progress')?.textContent || '').replace(/\s+/g, ' ').trim(),
      viewers: (document.querySelector('.hud-viewers')?.textContent || '').replace(/\s+/g, ' ').trim(),
      demoBadge: !!document.querySelector('.demo-badge'),
    };
  });
  await page.screenshot({ path: `${OUT}/${name}_full.png` });
  await page.screenshot({ path: `${OUT}/${name}_hud_zoom.png`, clip: { x: 0, y: 0, width: viewport.width, height: Math.max(260, Math.min(360, viewport.height * 0.42)) } });
  console.log(name, JSON.stringify({ ...info, errors: errors.slice(0, 3) }));
  await ctx.close();
}

await run('live_m390', { width: 390, height: 844 }, 3, true);
await run('live_d1280', { width: 1280, height: 800 }, 2, false);

await browser.close();
