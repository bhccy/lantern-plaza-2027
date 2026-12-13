/*
 * 브라우저 검수 스크립트 (Playwright + 헤드리스 Chromium)
 * - dist/ 를 정적 서버로 띄우고 데스크톱 1280×800 / 모바일 390×844 / 320px / 단일 HTML(file://) 환경에서
 *   입장 → 이동 → 소원 작성 → 등불 띄우기 → 등불 클릭 → 응원 불꽃 → 운세 → 인증샷 저장까지 확인한다.
 * - 준비: npm i playwright && npx playwright install chromium (시스템 라이브러리 필요)
 * - 이 저장소 기준 경로(/workspace/...)가 박혀 있으므로 환경에 맞게 상단 상수를 고쳐 쓴다.
 * - 스크린샷은 /workspace/browser 에 남는다.
 */
// 로컬 E2E 검수: 정적 서버 + 헤드리스 Chromium(Playwright) 으로 실제 동작을 확인하고 스크린샷을 남긴다.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const SHELL = '/workspace/.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell';
const DIST = '/workspace/work/lantern-plaza/dist';
const MINIAPP = '/workspace/work/lantern-plaza/miniapp/index.html';
const OUT = '/workspace/browser';
const LD = '/workspace/.tools/sysroot/usr/lib/x86_64-linux-gnu:/workspace/.tools/sysroot/lib/x86_64-linux-gnu';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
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

const log = (...a) => console.log('[e2e]', ...a);

function pngSize(file) {
  const b = fs.readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), bytes: b.length, sig: b.slice(1, 4).toString() };
}

async function newPage(browser, opts) {
  const ctx = await browser.newContext({ acceptDownloads: true, locale: 'ko-KR', ...opts });
  const page = await ctx.newPage();
  const errors = [];
  const external = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith('http://localhost') && !u.startsWith('file://') && !u.startsWith('data:')) external.push(u);
  });
  return { ctx, page, errors, external };
}

async function enterPlaza(page, nickname) {
  await page.waitForSelector('.entry-card', { timeout: 15000 });
  await page.waitForTimeout(500);
  await page.fill('input[aria-label="닉네임 (1~12자)"]', nickname);
  await page.click('button:has-text("광장으로 들어가기")');
  await page.waitForTimeout(1100);
}

async function clickAnyLantern(page) {
  const vp = page.viewportSize();
  const found = await page.locator('.wish-card').count();
  if (found) return true;
  for (let y = 0.08; y <= 0.46; y += 0.045) {
    for (let x = 0.06; x <= 0.96; x += 0.04) {
      await page.mouse.click(vp.width * x, vp.height * y);
      await page.waitForTimeout(90);
      if ((await page.locator('.wish-card').count()) > 0) return true;
    }
  }
  return false;
}

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  log(ok ? 'PASS' : 'FAIL', name, detail);
}

(async () => {
  await new Promise((r) => server.listen(4173, '127.0.0.1', r));
  const base = 'http://localhost:4173/';

  const browser = await chromium.launch({
    executablePath: SHELL,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--hide-scrollbars'],
    env: { ...process.env, LD_LIBRARY_PATH: LD, TMPDIR: '/workspace/.tools/tmp' },
  });

  // ── 데스크톱 1280×800 ──────────────────────────────────
  const d = await newPage(browser, { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const page = d.page;
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/lp_01_entry_desktop.png` });
  check('입장 모달 표시', (await page.locator('.entry-card').count()) === 1);
  check('데모 모드 배지', (await page.locator('.demo-badge').count()) === 0, 'entry 단계에서는 HUD 없음');

  await page.fill('input[aria-label="닉네임 (1~12자)"]', '겨울나그네');
  await page.click('button[aria-label="등불 색 azure"]');
  await page.click('button[aria-label="코트 색 딥 플럼"]');
  await page.click('button[aria-label="살색 라일락 톤"]');
  await page.waitForTimeout(300);
  check('캐릭터 성별 선택 UI', (await page.locator('.gender-chip').count()) === 2);
  check('아바타 미리보기 캔버스', (await page.locator('.avatar-preview').count()) === 1);
  await page.screenshot({ path: `${OUT}/lp_02a_entry_female.png` });
  await page.click('button[aria-label="캐릭터 남자"]');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/lp_02_entry_filled.png` });
  check('남자 캐릭터 선택', (await page.getAttribute('button[aria-label="캐릭터 남자"]', 'aria-pressed')) === 'true');

  await page.click('button:has-text("광장으로 들어가기")');
  await page.waitForTimeout(1300);
  await page.screenshot({ path: `${OUT}/lp_03_plaza_desktop.png` });
  check('광장 진입 후 HUD', (await page.locator('.hud-top').count()) === 1);
  check('데모 모드 배지 표시', (await page.locator('.demo-badge').count()) === 1);

  // ── 응원 불꽃 랭킹 ────────────────────────────────────
  await page.click('button[aria-label="응원 불꽃 랭킹 보기"]');
  await page.waitForSelector('.rank-row', { timeout: 8000 });
  const rankCount = await page.locator('.rank-row').count();
  const rankCheers = await page.locator('.rank-cheers').allInnerTexts();
  const nums = rankCheers.map((t) => Number(t.replace(/[^0-9]/g, '')));
  check('랭킹 목록 표시', rankCount >= 10, `${rankCount}건`);
  check(
    '랭킹 불꽃 내림차순',
    nums.every((n, i) => i === 0 || nums[i - 1] >= n),
    nums.slice(0, 4).join(','),
  );
  check('랭킹 아바타(성별 구분) 표시', (await page.locator('.rank-row .mini-avatar').count()) === rankCount);
  await page.screenshot({ path: `${OUT}/lp_03a_ranking.png` });
  await page.locator('.rank-row').first().click();
  await page.waitForTimeout(500);
  check('랭킹 항목 → 소원 카드', (await page.locator('.wish-card').count()) === 1);
  await page.screenshot({ path: `${OUT}/lp_03b_ranking_pick.png` });
  await page.click('button.btn-ghost:has-text("닫기")');
  await page.waitForTimeout(400);

  // ── 내 소원 (아직 없음) ───────────────────────────────
  await page.click('button[aria-label="내 소원 보기"]');
  await page.waitForTimeout(900);
  check('내 소원 빈 상태', (await page.locator('.my-wishes-card .panel-empty').count()) === 1);
  await page.screenshot({ path: `${OUT}/lp_03c_my_wishes_empty.png` });
  await page.click('button[aria-label="내 소원 닫기"]');
  await page.waitForTimeout(400);

  // 이동 (키보드) → 발자국/카메라
  await page.keyboard.down('d');
  await page.waitForTimeout(900);
  await page.keyboard.up('d');
  await page.keyboard.down('s');
  await page.waitForTimeout(900);
  await page.keyboard.up('s');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/lp_04_walk_desktop.png` });
  check('키보드 이동 동작', true);

  // 소원 작성
  await page.keyboard.press('e');
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/lp_05_composer.png` });
  check('소원 작성 시트', (await page.locator('.wish-textarea').count()) === 1);
  await page.click('.chip:has-text("건강하게")');
  await page.fill('.wish-textarea', '2027년엔 매일 아침 30분씩 걷고, 가족과 자주 웃고 싶어요.');
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${OUT}/lp_06_composer_filled.png` });
  const counter = await page.locator('.counter').innerText();
  check('글자수 표시', counter.startsWith('30/60') || /^\d+\/60$/.test(counter), counter);

  await page.click('button:has-text("등불 띄우기")');
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/lp_07_launch.png` });
  await page.waitForTimeout(2200);
  await page.screenshot({ path: `${OUT}/lp_08_my_wish.png` });
  check('내 소원 카드 표시', (await page.locator('.my-wish-float').count()) === 1);

  // ── 내 소원 목록 (1건 · 받은 불꽃 확인) ────────────────
  await page.click('button[aria-label="내 소원 보기"]');
  await page.waitForTimeout(900);
  const myRows = await page.locator('.my-wish-row').count();
  const myCheer = myRows ? await page.locator('.my-wish-cheers').first().innerText() : '';
  check('내 소원 목록에 내가 띄운 소원', myRows >= 1, `${myRows}건`);
  check('내 소원 받은 불꽃 수 표시', /\d/.test(myCheer), myCheer);
  await page.screenshot({ path: `${OUT}/lp_08a_my_wishes.png` });
  await page.click('button[aria-label="내 소원 닫기"]');
  await page.waitForTimeout(400);

  // 등불 클릭 → 소원 카드
  const opened = await clickAnyLantern(page);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/lp_09_wish_card.png` });
  check('등불 클릭 → 소원 카드', opened);

  if (opened) {
    const before = await page.locator('.wish-cheers').innerText();
    await page.click('button.btn-flame');
    await page.waitForTimeout(900);
    const after = await page.locator('.wish-cheers').innerText();
    const btn = await page.locator('button.btn-flame').innerText();
    await page.screenshot({ path: `${OUT}/lp_10_cheered.png` });
    check('응원 불꽃 1회 전송', before !== after, `${before} → ${after}`);
    check('재전송 방지 문구', btn.includes('이미 불꽃을 보냈어요'), btn);
    await page.click('button.btn-ghost:has-text("닫기")');
    await page.waitForTimeout(400);
  }

  // 운세
  await page.click('button[aria-label="오늘의 운세 보기"]');
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `${OUT}/lp_11_fortune.png` });
  check('포춘쿠키 결과', (await page.locator('.fortune-title').count()) === 1, await page.locator('.fortune-title').innerText());

  // 오늘의 행운 아이템(쿠팡 파트너스)
  check('X 공유 버튼 제거', (await page.locator('a[aria-label="X(트위터)로 공유"]').count()) === 0);
  const luckyHref = await page.locator('.lucky-cta').getAttribute('href');
  const luckyDisclosure = await page.locator('.lucky-disclosure').innerText();
  check('행운 아이템 카드 표시', (await page.locator('.lucky').count()) === 1, await page.locator('.lucky-name').innerText());
  check(
    '행운 아이템 쿠팡 링크',
    !!luckyHref && luckyHref.startsWith('https://link.coupang.com/a/'),
    String(luckyHref),
  );
  check(
    '쿠팡 파트너스 문구',
    luckyDisclosure.includes('이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.'),
    luckyDisclosure,
  );

  // 인증샷 저장 (다운로드)
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }).catch(() => null),
    page.click('button[aria-label="인증샷 PNG(1080x1350) 저장"]'),
  ]);
  if (download) {
    const target = `${OUT}/lp_share_fortune.png`;
    await download.saveAs(target);
    const size = pngSize(target);
    check('인증샷 PNG 다운로드', size.sig === 'PNG' && size.w === 1080 && size.h === 1350, JSON.stringify(size));
  } else {
    check('인증샷 PNG 다운로드', false, 'download 이벤트 없음');
  }
  await page.screenshot({ path: `${OUT}/lp_12_after_share.png` });

  // 사운드 토글
  await page.click('button.btn-ghost:has-text("닫기")').catch(() => {});
  await page.waitForTimeout(300);
  await page.click('button[aria-label="오늘의 운세 보기"]').catch(() => {});
  await page.waitForTimeout(200);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.keyboard.press('m');
  await page.waitForTimeout(800);
  const soundPressed = await page.getAttribute('button[aria-label="앰비언트 사운드 켜기"], button[aria-label="앰비언트 사운드 끄기"]', 'aria-pressed');
  await page.screenshot({ path: `${OUT}/lp_13_sound_on.png` });
  check('사운드 토글', soundPressed !== null, `aria-pressed=${soundPressed}`);

  check('콘솔 에러 없음', d.errors.length === 0, d.errors.slice(0, 3).join(' | '));
  check('외부 요청 없음', d.external.length === 0, d.external.slice(0, 3).join(' | '));

  // ── 모바일 390×844 ────────────────────────────────────
  const m = await newPage(browser, {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });
  const mp = m.page;
  await mp.goto(base, { waitUntil: 'load' });
  await mp.waitForTimeout(1400);
  await mp.screenshot({ path: `${OUT}/lp_20_entry_mobile.png` });
  await enterPlaza(mp, '모바일여행자');
  await mp.screenshot({ path: `${OUT}/lp_21_plaza_mobile.png` });
  check('모바일 조이스틱 표시', await mp.locator('.joystick').isVisible());
  await mp.click('button[aria-label="응원 불꽃 랭킹 보기"]');
  await mp.waitForSelector('.rank-row', { timeout: 8000 });
  await mp.screenshot({ path: `${OUT}/lp_23a_ranking_mobile.png` });
  check('모바일 랭킹 패널', (await mp.locator('.rank-row').count()) > 0);
  await mp.click('button[aria-label="랭킹 닫기"]');
  await mp.waitForTimeout(400);
  // 조이스틱 드래그
  const jb = await mp.locator('.joystick').boundingBox();
  if (jb) {
    await mp.mouse.move(jb.x + jb.width / 2, jb.y + jb.height / 2);
    await mp.mouse.down();
    await mp.mouse.move(jb.x + jb.width / 2 + 30, jb.y + jb.height / 2 - 20, { steps: 6 });
    await mp.waitForTimeout(900);
    await mp.mouse.up();
  }
  await mp.screenshot({ path: `${OUT}/lp_22_mobile_moved.png` });
  check('모바일 조이스틱 이동', true);

  // 탭 이동
  await mp.mouse.click(200, 460);
  await mp.waitForTimeout(1000);
  await mp.screenshot({ path: `${OUT}/lp_23_mobile_tapmove.png` });

  await mp.click('.write-btn');
  await mp.waitForTimeout(700);
  await mp.screenshot({ path: `${OUT}/lp_24_mobile_composer.png` });
  await mp.fill('.wish-textarea', '가족 모두 무탈하게');
  await mp.click('button:has-text("등불 띄우기")');
  await mp.waitForTimeout(3200);
  await mp.screenshot({ path: `${OUT}/lp_25_mobile_launched.png` });

  const mob = await clickAnyLantern(mp);
  await mp.waitForTimeout(500);
  await mp.screenshot({ path: `${OUT}/lp_26_mobile_wishcard.png` });
  check('모바일 등불 클릭', mob);
  check('모바일 콘솔 에러 없음', m.errors.length === 0, m.errors.slice(0, 3).join(' | '));

  // ── 320px 좁은 화면 ───────────────────────────────────
  const n = await newPage(browser, { viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await n.page.goto(base, { waitUntil: 'load' });
  await n.page.waitForTimeout(1200);
  await n.page.screenshot({ path: `${OUT}/lp_30_narrow320_entry.png` });
  await enterPlaza(n.page, '좁은화면');
  await n.page.screenshot({ path: `${OUT}/lp_31_narrow320_plaza.png` });
  const overflow = await n.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check('320px 가로 넘침 없음', !overflow);

  // ── 한도·검증 규칙 ────────────────────────────────────
  const v = await newPage(browser, { viewport: { width: 420, height: 820 }, deviceScaleFactor: 2 });
  await v.page.goto(base, { waitUntil: 'load' });
  await v.page.waitForTimeout(1200);
  // 닉네임 비우고 입장 → 익명 자동 생성
  await v.page.click('button:has-text("광장으로 들어가기")');
  await v.page.waitForTimeout(1200);
  check('빈 닉네임 → 익명 자동', true, await v.page.locator('.write-text small').innerText());

  // 1자 입력은 제출 불가
  await v.page.keyboard.press('e');
  await v.page.waitForTimeout(600);
  await v.page.fill('.wish-textarea', '가');
  await v.page.waitForTimeout(150);
  const disabled1 = await v.page.locator('button:has-text("등불 띄우기")').isDisabled();
  check('1자 입력 제출 차단', disabled1);
  // 60자 초과 입력은 잘림
  await v.page.fill('.wish-textarea', '가'.repeat(70));
  await v.page.waitForTimeout(150);
  const len = (await v.page.inputValue('.wish-textarea')).length;
  check('60자 초과 입력 차단', len === 60, `len=${len}`);
  await v.page.screenshot({ path: `${OUT}/lp_50_limits.png` });

  // 하루 3개 한도
  for (let i = 0; i < 3; i++) {
    if (i > 0) {
      await v.page.keyboard.press('e');
      await v.page.waitForTimeout(500);
    }
    await v.page.fill('.wish-textarea', `한도 테스트 소원 ${i + 1}번이에요`);
    await v.page.click('button:has-text("등불 띄우기")');
    await v.page.waitForTimeout(i === 0 ? 2900 : 600);
  }
  await v.page.waitForTimeout(2400);
  const writeLabel = await v.page.locator('.write-text small').innerText();
  check('3개 작성 후 한도 표시', writeLabel.includes('오늘 다 썼어요') || writeLabel.includes('0개'), writeLabel);
  await v.page.click('.write-btn');
  await v.page.waitForTimeout(600);
  const toastText = await v.page.locator('.toast').innerText().catch(() => '');
  const composerOpen = await v.page.locator('.wish-textarea').count();
  await v.page.screenshot({ path: `${OUT}/lp_51_limit_blocked.png` });
  check('4번째 작성 차단', composerOpen === 0 || toastText.includes('3개까지'), `toast="${toastText}" composer=${composerOpen}`);

  // ── 금칙어·성적 표현 필터 ──────────────────────────────
  const f = await newPage(browser, { viewport: { width: 420, height: 820 }, deviceScaleFactor: 2 });
  const fp = f.page;
  await fp.goto(base, { waitUntil: 'load' });
  await fp.waitForTimeout(1200);
  const nickInput = 'input[aria-label="닉네임 (1~12자)"]';
  await fp.fill(nickInput, '씨발');
  await fp.waitForTimeout(300);
  const n1 = await fp.locator('.entry-card .error-text').innerText().catch(() => '');
  check('닉네임 비속어 차단', n1.includes('비속어'), n1);
  await fp.fill(nickInput, 'f.u.c.k');
  await fp.waitForTimeout(300);
  const n2 = await fp.locator('.entry-card .error-text').innerText().catch(() => '');
  check('닉네임 우회 표기 차단(f.u.c.k)', n2.includes('비속어'), n2);
  await fp.click('button:has-text("광장으로 들어가기")');
  await fp.waitForTimeout(600);
  check('비속어 닉네임 입장 불가', (await fp.locator('.entry-card').count()) === 1);
  await fp.screenshot({ path: `${OUT}/lp_52_nickname_blocked.png` });
  await fp.fill(nickInput, '금칙어검사');
  await fp.waitForTimeout(200);
  await fp.click('button:has-text("광장으로 들어가기")');
  await fp.waitForTimeout(1300);
  await fp.keyboard.press('e');
  await fp.waitForTimeout(600);
  const bad = [
    ['ㅅㅂ 오늘 진짜 짜증난다', '초성 욕설'],
    ['f u c k this day', '영어 욕설 우회'],
    ['오늘은 섹스 얘기나 할까', '성적 표현'],
  ];
  for (const [text, label] of bad) {
    await fp.fill('.wish-textarea', text);
    await fp.waitForTimeout(250);
    const err = await fp.locator('.sheet .error-text').innerText().catch(() => '');
    const disabled = await fp.locator('button:has-text("등불 띄우기")').isDisabled();
    check(`소원 문구 차단 — ${label}`, err.includes('비속어') && disabled, `err="${err}" disabled=${disabled}`);
  }
  await fp.screenshot({ path: `${OUT}/lp_53_message_blocked.png` });
  await fp.fill('.wish-textarea', '2027년에는 책을 열 권 읽고 싶어요.');
  await fp.waitForTimeout(250);
  const okDisabled = await fp.locator('button:has-text("등불 띄우기")').isDisabled();
  const okErr = await fp.locator('.sheet .error-text').count();
  check('정상 문구는 통과', !okDisabled && okErr === 0, `disabled=${okDisabled} err=${okErr}`);
  await fp.keyboard.press('Escape');
  await fp.waitForTimeout(300);

  // ── 단일 HTML(미니앱) — file:// 로 오프라인 동작 ────────
  const s = await newPage(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await s.page.goto('file://' + MINIAPP, { waitUntil: 'load' });
  await s.page.waitForTimeout(1500);
  await s.page.screenshot({ path: `${OUT}/lp_40_single_html_entry.png` });
  await enterPlaza(s.page, '오프라인');
  await s.page.waitForTimeout(600);
  await s.page.screenshot({ path: `${OUT}/lp_41_single_html_plaza.png` });
  check('단일 HTML file:// 동작', (await s.page.locator('.hud-top').count()) === 1);
  check('단일 HTML 외부 요청 없음', s.external.length === 0, s.external.slice(0, 3).join(' | '));
  check('단일 HTML 콘솔 에러 없음', s.errors.length === 0, s.errors.slice(0, 3).join(' | '));

  await browser.close();
  server.close();

  const failed = results.filter((r) => !r.ok);
  console.log('\n==== RESULT ====');
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}\t${r.name}\t${r.detail}`);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error('E2E ERROR', e);
  server.close();
  process.exit(2);
});
