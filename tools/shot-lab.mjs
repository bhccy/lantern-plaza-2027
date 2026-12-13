/*
 * 아바타 렌더링 검수용 스크린샷 (Playwright + 시스템 chromium headless shell)
 * - tools/avatar-lab.html + lab.js 를 file:// 로 열어 캐릭터를 확대해 확인한다.
 * - 플레이스 홀더 페이지가 아닌 실제 drawAvatar 코드를 쓴다.
 */
import { chromium } from '/workspace/.tools/e2e/node_modules/playwright/index.mjs';

const SHELL = '/workspace/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell';
const LD = '/workspace/.tools/sysroot/usr/lib/x86_64-linux-gnu:/workspace/.tools/sysroot/lib/x86_64-linux-gnu';

const target = process.argv[2] ?? '/workspace/browser/lantern-lab/index.html';
const out = process.argv[3] ?? '/workspace/browser/lantern-lab/lab.png';

const browser = await chromium.launch({
  executablePath: SHELL,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--hide-scrollbars'],
  env: { ...process.env, LD_LIBRARY_PATH: LD, TMPDIR: '/workspace/.tools/tmp' },
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 1200 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto('file://' + target, { waitUntil: 'load' });
await page.waitForTimeout(500);
await page.screenshot({ path: out, fullPage: true });
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
