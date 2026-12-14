# 🏮 2027 신년 소원 등불 광장

<div align="center">

### 👉 지금 바로 체험하기 → **[lantern-plaza-2027.vercel.app](https://lantern-plaza-2027.vercel.app)** 👈

[![Live Demo](https://img.shields.io/badge/LIVE%20DEMO-지금%20체험하기-e8b23f?style=for-the-badge&labelColor=1b2140)](https://lantern-plaza-2027.vercel.app)
[![2027 신년](https://img.shields.io/badge/2027-신년-1b2140?style=for-the-badge)](https://lantern-plaza-2027.vercel.app)
[![소원 등불](https://img.shields.io/badge/소원%20등불-띄우기-e8b23f?style=for-the-badge&labelColor=1b2140)](https://lantern-plaza-2027.vercel.app)
[![포춘쿠키](https://img.shields.io/badge/포춘쿠키-오늘의%20행운-c2603f?style=for-the-badge&labelColor=1b2140)](https://lantern-plaza-2027.vercel.app)

<a href="https://lantern-plaza-2027.vercel.app"><img src="screenshots/02_plaza_desktop.png" width="800" alt="2027 신년 소원 등불 광장 — 밤하늘 소원 등불 광장 (데스크톱)"></a>

<table>
<tr>
<td align="center"><a href="https://lantern-plaza-2027.vercel.app"><img src="screenshots/08_plaza_mobile.png" width="200" alt="모바일 광장"></a><br><sub>모바일 광장</sub></td>
<td align="center"><a href="https://lantern-plaza-2027.vercel.app"><img src="screenshots/18_gender_compare.png" width="200" alt="캐릭터 성별 선택"></a><br><sub>캐릭터 선택</sub></td>
<td align="center"><a href="https://lantern-plaza-2027.vercel.app"><img src="screenshots/24_fortune_no_x.png" width="200" alt="포춘쿠키"></a><br><sub>포춘쿠키</sub></td>
</tr>
</table>

**로그인이 필요 없습니다. 링크만 누르면 10초 만에 내 소원 등불을 띄우고, 포춘쿠키로 오늘의 행운을 뽑을 수 있어요.**

</div>

로그인 없이 링크로 들어와 밤하늘에 내 소원 등불을 띄우고, 다른 사람의 등불을 읽으며 응원 불꽃을 보내는 **2D 웹 광장** MVP입니다.
`downloads/01_lantern_plaza_spec.md` 스펙대로 구현했고, 모든 그래픽은 **HTML5 Canvas 2D 코드**, 모든 소리는 **Web Audio API 합성**입니다. 외부 이미지·음원 파일은 쓰지 않습니다.

## 빠른 시작

```bash
cd work/lantern-plaza
npm install
npm run dev        # http://localhost:5173
```

`npm run dev` 직후에는 **데모 모드**로 동작합니다. Supabase 설정이 없으면 모든 기능(입장, 이동, 소원 등록, 등불 클릭, 응원 불꽃, 포춘쿠키, 인증샷)이 `localStorage` 로 완전히 동작합니다.

## 스크립트

| 명령 | 설명 |
| --- | --- |
| `npm run dev` | 개발 서버 (Vite, 포트 5173) |
| `npm run build` | 타입 검사 + 프로덕션 빌드 → `dist/` |
| `npm run preview` | `dist/` 프리뷰 (포트 4173) |
| `npm run build:miniapp` | **단일 HTML** 빌드 → `miniapp/index.html` (외부 요청 0, 오프라인 동작) |
| `npm run typecheck` | `tsc --noEmit` |
| `node tools/e2e-check.mjs` | 브라우저 검수(Playwright 필요, 위 검수 결과 참고) |
| `node tools/two-device-check.mjs` | 2-기기 동시 접속 검수 — 서로의 캐릭터·실시간 등불 (기본: `dist` 로컬, `BASE=https://lantern-plaza-2027.vercel.app/` 로 라이브) |

## 환경변수

`.env.example` 을 복사해 `.env.local` 을 만듭니다. **비워 두면 데모 모드**입니다.

```dotenv
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

- `anon public` 키만 사용합니다. **service_role 키는 절대 클라이언트에 넣지 마세요.**
- 값이 하나라도 비어 있으면 `src/lib/supabase.ts` 가 `null` 을 반환하고 앱은 데모 모드로 동작합니다(상단 `데모 모드` 배지 표시).

## Supabase 연결

1. Supabase 프로젝트 생성 → **SQL Editor** 에 `supabase/migrations/0001_init.sql` 전체를 붙여 실행.
   → `wishes` / `cheers` / `blocked_words` 테이블, RLS 정책, `create_wish` · `cheer_wish` RPC, 금칙어 시드가 생성됩니다.
2. 이어서 `supabase/migrations/0002_gender_ranking.sql` 전체를 실행.
   → `wishes.avatar_gender`(female/male) 컬럼, 성별 인자를 받는 `create_wish`, 응원 불꽃 랭킹 `wish_ranking(limit)`, 내 소원 조회 `my_wishes(device_id)` RPC, 실시간 publication 이 추가됩니다.
3. `supabase/migrations/0003_profanity.sql` 전체를 실행.
   → `normalize_text()` · `contains_blocked()` 함수와 비속어·성적 표현 금칙어 시드가 추가되고, `create_wish` 가 닉네임·문구 모두 서버에서 차단합니다.
4. **Project Settings > API** 에서 Project URL 과 anon key(또는 publishable key)를 `.env.local` 에 넣습니다.
5. `npm run dev` → 상단 `데모 모드` 배지가 사라지면 연결된 것입니다.
6. 두 개의 브라우저(시크릿 창 1개)로 열어 한쪽에서 소원을 띄우면 다른 쪽 하늘에 1초 안에 등불이 추가되고, 응원 불꽃 카운트가 갱신됩니다.

> 스펙의 기본 SQL 은 `wishes` · `cheers` · `blocked_words` 와 RPC, RLS 만 정의합니다. 여기에 **하루 3개 상한(KST 자정 리셋)** 과 **24시간 내 같은 문구 금지** 검사를 `create_wish` 안에 추가해 두었습니다(6.4 스팸 방지 항목).

## 배포 (Vercel)

1. 저장소를 Vercel 에 연결하고 Framework 를 **Vite** 로 선택합니다.
2. Build Command `npm run build`, Output Directory `dist`.
3. 환경변수 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` 등록.
4. 도메인 연결 후 `index.html` 의 `og:url`, `og:image` 를 실제 주소로 갱신합니다(현재 `./og.png` 는 `public/og.png` 이고 `tools/make_og.py` 로 코드 생성한 이미지입니다).
5. 정적 호스팅이므로 Cloudflare Pages 도 같은 방식으로 배포할 수 있습니다.

## 단일 HTML(미니앱·오프라인)

```bash
npm run build:miniapp   # → miniapp/index.html (JS·CSS 인라인)
```

`vite-plugin-singlefile` 로 모든 스크립트·스타일을 한 파일에 인라인했습니다. 외부 CDN 폰트·스크립트·이미지를 쓰지 않으므로 **네트워크 없이 그대로 열어도 동작**합니다(데모 모드).

- 파일 경로: `miniapp/index.html` (440KB, 인라인 후)
- Pickle 미니앱으로도 등록해 두었습니다: `pickle://mini-app?id=6bf189bc-59d7-4e88-ab7a-a58a68342731`
  (수정 후에는 `npm run build:miniapp && mini-app update <id> --file miniapp/index.html --seen <marker>`)

## 검수 스크린샷

`screenshots/` 폴더에 실제 브라우저 렌더링 결과를 남겼습니다.

| 파일 | 내용 |
| --- | --- |
| 01_entry_desktop.png | 입장 모달 (데스크톱 1280×800) |
| 02_plaza_desktop.png | 광장 진입 직후 — 밤하늘 등불·강·부두·눈 광장 |
| 03_composer.png | 소원 작성 바텀시트 |
| 04_my_wish_card.png | 내 등불이 떠오른 직후 + 인증샷 버튼 |
| 05_wish_card.png | 남의 등불 클릭 → 소원 카드 |
| 06_fortune.png | 포춘쿠키 결과 |
| 07_share_card_1080x1350.png | 인증샷 PNG (실제 다운로드 파일) |
| 08~09 | 모바일 390×844 (광장·작성) |
| 12_character_closeup_mobile.png | 모바일 캐릭터 클로즈업 (치비) |
| 13_character_sheet.png | 캐릭터 시트 — 모자 3종 / 걷기 8프레임 / 색 조합 / 깜빡임 |
| 10_narrow320.png | 320px 좁은 화면 |
| 11_single_html.png | 단일 HTML을 file:// 로 연 화면 |
| 14_fortune_lucky_mobile.png | 포춘쿠키 결과 + 오늘의 행운 아이템 카드 (모바일 390×844) |
| 15_entry_colors_mobile.png | 코트 12종 · 살색 8종 색상 그리드 (모바일 390) |
| 16_fortune_lucky_desktop.png | 포춘쿠키 결과 + 행운 아이템 카드 (데스크톱) |
| 17_entry_colors_320.png | 색상 그리드 320px |
| 18_gender_compare.png | 캐릭터 성별 비교 — 왼쪽 여자 / 오른쪽 남자, 모자 3종씩 |
| 19_ranking.png | 응원 불꽃 랭킹 패널 (데스크톱) |
| 20_my_wishes.png | 내 소원 패널 — 받은 응원 불꽃 수 |
| 21_ranking_mobile.png | 응원 불꽃 랭킹 (모바일 390×844) |
| 22_my_wishes_empty.png | 내 소원 빈 상태 |
| 23_profanity_blocked.png | 비속어 입력 시 안내 문구 + 등불 띄우기 비활성 (라이브) |
| 24_fortune_no_x.png | 포춘쿠키 결과 — 닫기·인증샷 저장만 (X 공유 제거, 라이브) |
| 25_ranking_live_realtime.png | 라이브 랭킹 — 다른 기기의 불꽃이 실시간 반영 |
| 26_live_two_players_desktop.png | 라이브 2-기기 동시 접속 — 데스크톱에서 다른 기기 캐릭터(닉네임 라벨)와 `👥 2명 함께 보는 중` |
| 27_live_two_players_mobile.png | 라이브 2-기기 동시 접속 — 모바일 390px에서 두 캐릭터 + 하늘의 등불 |
| 28_live_realtime_wish_card.png | 다른 기기가 올린 등불을 새로고침 없이 눌러 연 소원 카드 (라이브) |
| 29_live_remote_walk.png | 다른 기기 캐릭터가 걷는 모습이 내 화면에 실시간 반영 |
| 30_avatar_acnh_sheet.png | 동물의 숲풍 새 캐릭터 시트 — 모자 3종·성별·색 조합·눈 깜빡임 (3배 확대) |
| 31_cheer_zone_desktop.png | 「💬 응원·위로 존」 — 모닥불·통나무 의자·안내 팻말·바닥 빛 (데스크톱) |
| 32_chat_panel_desktop.png | 한마디 창 — 빠른 문구 4개 + 직접 입력(24자) |
| 33_chat_bubble_desktop.png | 내 캐릭터 머리 위로 뜬 말풍선 (데스크톱) |
| 34_hall2_bridge_desktop.png | 2관 · 강변 등불길 — 나무 다리 위를 걷는 화면 |
| 35_hall2_mobile.png | 2관 · 강변 등불길 (모바일 390×844) — 강변 등불·울타리 |
| 36_cheer_zone_mobile.png | 응원·위로 존 (모바일) — 모닥불 옆 말풍선 |
| 37_live_two_devices_desktop.png | 라이브 2-기기 — `현재 2명 함께 소원 비는 중` + 두 캐릭터 |
| 38_live_chat_bubble_mobile.png | 라이브 — 다른 기기가 보낸 말풍선이 모바일 화면에 도착 |
| 39_live_chat_bubble_desktop.png | 라이브 — 모바일이 보낸 말풍선이 데스크톱 화면에 도착 |
| 40_live_two_avatars_zoom.png | 라이브 2-기기 캐릭터 클로즈업 (닉네임 라벨·발밑 링) |
| 41_hall2_locked_progress.png | 등불 50개 전 — 2관 잠금 + `소원 N/50` 진행 게이지 |

## 포춘쿠키 · 오늘의 행운 아이템 (쿠팡 파트너스)

운세 결과 아래에 그 운세에 어울리는 **행운 아이템 카드**(테마 · 아이템 이름 · 한 줄 추천 이유 · `쿠팡에서 구경하기` 버튼)를 보여 줍니다.

- 데이터: `src/share/luckyItems.ts` — 쿠팡 파트너스 링크 21개를 6개 테마(계획·성취·기록 / 휴식·감성·소원 / 힐링·기분전환 / 온기·건강 / 재물·금전 / 오늘의 행운·재미)로 묶고, 운세 40개의 키워드에 맞춰 카테고리 안에서 라운드로빈으로 배분했습니다(21개 링크가 모두 노출됨).
- 링크는 `<a href target="_blank" rel="noopener noreferrer">` 이고, 버튼 바로 아래에 대가성 문구(`이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.`)를 표시합니다.
- 검수: `node tools/shot-lucky.mjs` — 운세 인덱스별로 6개 테마를 열어 링크 속성·문구·레이아웃(390/320)을 확인합니다.

## 입장 커스터마이징 색상

- 코트 12종: 미드나잇 네이비 · 딥 플럼 · 포레스트 그린 · 크림 아이보리 · 라벤더 퍼플 · 베이비 핑크 · 민트 그린 · 스카이 블루 · 캐멀 베이지 · 버건디 레드 · 머스타드 옐로우 · 차콜 그레이
- 살색·캐릭터 톤 8종: 내추럴 베이지 · 웜 샌드 · 로지 베이지 · 어프리콧 · 딥 브라운 · 코코아 · 스카이 톤 · 라일락 톤
- 모바일에서는 코트 6열 · 살색 4열 그리드로 2줄씩 정리되고, 고른 색 이름이 라벨 옆에 표시됩니다.

## 조작

| 입력 | 동작 |
| --- | --- |
| `W A S D` / 방향키 | 8방향 이동 (대각선 정규화) |
| 모바일 좌하단 조이스틱 | 아날로그 속도, 데드존 0.15 |
| 모바일 화면 탭 | 그 지점으로 이동 |
| `E` / `Space` / 우하단 버튼 | 소원 쓰기 |
| 등불 클릭·탭 | 소원 카드 → 응원 불꽃(등불당 1회) |
| `M` | 앰비언트 사운드 토글 |
| `Esc` | 열린 패널 닫기 |

## 기능 요약 (F1~F10)

- **F1 입장 모달** — 닉네임(1~12자, 비우면 `익명의 여행자###`), 살색 8종 × 코트색 12종 × 모자 3종, 등불색 5종. 미리보기는 실제 아바타 렌더러 재사용, 값은 `localStorage.lp_profile` 에 저장.
- **F2 아바타 이동** — WASD/방향키, 모바일 조이스틱, 탭 이동. 축별 분리 충돌(벽 미끄러짐), 반지름 14px, 속도 180px/s, 이동 시 bob + 발자국(1.5초).
- **F3 소원 작성** — 바텀시트, 2~60자, 빠른 문구 칩 5개, 오늘 남은 개수 표시, 하루 3개 제한. 띄운 뒤 0~2.6초 연출(빛 → 등불 상승 → 하늘 레이어 등록 → 안내 토스트).
- **F4 밤하늘 등불** — 최근 200개, 결정론적 흔들림(bob/drift), 화면 밖은 그리지 않음, 내 등불은 흰 링 + 닉네임 라벨. 등불의 가로 위치는 **화면 폭 기준**으로 흩뿌려(원경 시차는 카메라 중심 기준 아주 조금) 320px 폭에서도 모든 소원이 화면 안에 보입니다.
- **F5 등불 클릭 → 소원 카드** — 히트박스 등불 반경×1.4(터치 최소 44px), 응원 불꽃 1기기 1회, 낙관적 UI + 실패 시 롤백.
- **F6 포춘쿠키** — `hash(dateKST + deviceId)` 로 그날 운세 고정, 40개 문구, 1.2초 연출, 하루 1회. 결과 아래에 오늘의 행운 아이템(쿠팡 파트너스) 카드 표시.
- **F7 인증샷 PNG** — 1080×1350(4:5), Canvas 직접 그리기, `toBlob` → 실패 시 `toDataURL` 폴백, 최대 3줄 자동 줄바꿈. 저장(다운로드)만 제공하고 SNS 공유 버튼은 두지 않습니다(2026-12-13 사용자 요청으로 X 공유 제거).
- **F8 앰비언트 사운드** — 파도(노이즈+lowpass+LFO) / 바람(bandpass+LFO) / 잔불(노이즈 버스트, 가로등 근처에서만) 3레이어. 기본 OFF, 첫 사용자 제스처에서 `ctx.resume()`, 토글 0.4초 페이드, 탭 백그라운드 시 음소거.
- **F9 데모 모드** — 환경변수 없으면 `localStorage`(`lp_wishes`, `lp_cheers`)로 전체 기능 동작 + `데모 모드` 배지.
- **F10 OG 메타** — `index.html` 에 OG/Twitter 메타, `og:url`·`og:image` 는 `https://lantern-plaza-2027.vercel.app` 절대 URL, `public/og.png` (코드 생성).
- **F11 캐릭터 성별** — 입장 모달의 `여자 / 남자` 칩. `drawAvatar()` 가 성별에 따라 앞머리(가르마)·눈매(크기·속눈썹)·눈썹·볼터치·입 모양·모자 색을 구분하고, 소원에는 `avatar_gender` 로 저장돼 랭킹·내 소원 아바타에도 반영됩니다.
- **F12 응원 불꽃 랭킹 · 내 소원** — HUD 의 `🔥 응원 랭킹` 은 불꽃 많은 순 TOP 20(동률이면 먼저 올린 순, 행을 누르면 소원 카드로 이동), `🏮 내 소원` 은 이 기기에서 올린 소원과 각 소원이 받은 불꽃 수·합계를 보여 줍니다(기기 ID 기준, 실시간 불꽃 수 반영).
- **F13 비속어·성적 표현 필터** — 닉네임(입장 모달)과 소원 문구(작성 시트)를 클라이언트에서 즉시 검사해 안내 문구로 막고, 같은 규칙을 Supabase `create_wish` RPC 가 서버에서 한 번 더 검사합니다(`normalize_text` + `contains_blocked`). NFKC 정규화(전각·호환 자모), 소문자, 제로폭 문자, 숫자·기호·공백 삽입, leet 치환(0→o, 1→i, @→a …), 늘어쓰기 같은 우회 표기를 정규화한 뒤 한국어·자모·영어 금칙어 목록과 대조합니다.
- **F14 동시 접속 — 다른 사람 캐릭터** — 같은 광장에 들어온 사람의 캐릭터가 내 화면에 함께 서고 걷습니다. 성별·코트·피부색·모자·등불색·닉네임이 그대로 그려지고, 머리 위에 닉네임 라벨이 붙으며, 상대가 걷는 방향과 걸음 모션도 따라옵니다. 상단 HUD 에 `👥 현재 N명 함께 소원 비는 중` 배지가 떠서 동시 접속 여부를 바로 알 수 있습니다.
  - **presence 는 신원만** — Supabase Presence 호출 한도는 *클라이언트당 30초에 5회*입니다. 예전 구현은 200ms 마다 `track()` 을 불러 1~2초 만에 `Client presence rate limit exceeded` 로 채널이 닫혔고, 그래서 서로의 캐릭터가 보이지 않았습니다. 지금은 접속할 때 신원을 **한 번만** `track()` 합니다.
  - **이동은 Broadcast** — 위치는 `broadcast('move')` 로 **초당 5회(200ms), 실제로 움직이거나 방향이 바뀔 때만** 보냅니다(가만히 있으면 10초에 한 번 생존 신호). 받는 쪽은 프레임마다 보간해 부드럽게 따라갑니다.
  - **재접속** — 채널이 오류로 닫히면 4초(+재시도 횟수) 뒤 다시 붙고 신원을 다시 `track` 합니다. 25초 동안 소식이 없으면 반투명으로 표시합니다.
  - 내가 띄운 소원은 실시간 INSERT 와 띄우기 연출이 겹쳐 등불이 두 번 생기지 않도록, 내 기기 이벤트는 무시하고 등불 id 로 중복을 막습니다.
- **F15 「💬 응원·위로 존」 + 실시간 말풍선 (2026-12-14)** — 광장 남쪽 `(1180, 1450)` 반경 152px 에 모닥불·통나무 의자 2개·안내 팻말(`💬 응원·위로 존 / 한마디 건네보세요`)·바닥 점선 링·따뜻한 빛 웅덩이를 두었습니다. 존에 들어서면 안내 토스트가 한 번 뜹니다. 화면 아래 `💬 한마디` 버튼(데스크톱은 소원 쓰기 버튼 위 오른쪽)을 누르면 **빠른 문구 4개**(`올해도 파이팅!` · `새해 복 많이 받아요` · `위로받고 싶어요` · `다 잘 될 거예요`)와 **직접 입력(최대 24자)** 창이 열립니다.
  - 전송은 Supabase **`broadcast('chat')`** — presence `track` 은 30초 5회 한도라 쓰지 않고, 초당 5회 한도인 broadcast 로 보냅니다. 스팸 방지 **1.6초 쿨타임**, 금칙어·URL 은 `profanity.ts` 규칙으로 막습니다.
  - 말풍선은 캐릭터 **머리 위(닉네임 위)** 에 크림색 둥근 말풍선으로 **5.6초** 떠 있다가 부드럽게 사라집니다(최대 2줄 자동 줄바꿈, 내 것/남의 것 모두). 화면 낭독기를 위해 `aria-live` 로도 한 줄 알립니다.
  - 보낸 뒤 창이 자동으로 닫혀 방금 띄운 말풍선이 가려지지 않습니다.
- **F16 `현재 N명 함께 소원 비는 중` + 2관 확장 구조 (2026-12-14)** — 상단에 `👥 현재 N명 함께 소원 비는 중`(presence 인원, 나 포함) 배지, 구역 전환 알약(`🏮 1관 · 등불 광장` / `🔒 2관 · 강변 등불길`), 누적 소원 수와 해금 진행 게이지(`🏮 소원 3/50 · 47개 더 모이면 2관 열려요`, 막대 그래프)를 표시합니다. 좁은 화면에서는 이 세 가지가 **한 줄**로 줄어 `👥 1명 | 🏮 1관 · 🔒 2관 | 🏮 4/50` 처럼 보이고, 긴 문장(`현재 N명 함께 소원 비는 중`, `46개 더 모이면 2관 열려요`)은 넓은 화면에서만 나옵니다(좁은 화면에서는 `aria-label`·툴팁으로 남습니다).
  - **해금 조건**: 누적 소원 등불 **50개**(`HALL2_UNLOCK`). 50개 전에는 2관 버튼이 잠금 상태로, 누르면 "지금 N개 — M개 더 모이면 열려요" 안내만 뜨고 1관에 머뭅니다. 등불이 50개를 넘으면 자동으로 열리고(`🎉 등불 50개 달성!`) 버튼으로 이동할 수 있습니다.
  - **2관 지도**: 강 건너편 소나무 뱅크·마을 불빛, 달빛과 등불이 비치는 강물, **아래로 갈수록 넓어지는 원근 나무 다리**(눈 얹힌 난간·교각·입구 등불), 강변 산책로·얼음 조각·낮은 나무 울타리·등불 기둥 6개. 다리 위도 걸을 수 있습니다(난간 안쪽).
  - 구역은 presence `zone`·`broadcast('move')` 의 `zone` 으로 공유돼, **다른 관에 있는 사람은 내 화면에 보이지 않습니다**.
  - 검수용 URL 파라미터: `?hall2=1`(해금 상태로 열기), `?hall2=1&zone=river`(2관에서 시작).
- **F17 상단 HUD 슬림화 · 등불 가림 방지 (2026-12-14)** — "메시지가 등불을 가려" 피드백으로 상단 UI 를 두 줄(브랜드 줄 + 한 줄 컨텍스트 바)로 압축했습니다. 모바일 390×844 에서 HUD 는 `y ≈ 84px`(아이폰 안전영역을 더해도 `≈ 122px`)에서 끝나고, 하늘 등불은 HUD 가 실제로 차지한 높이(DOM `getBoundingClientRect().bottom`)를 `GameEngine.setHudClearance()` 로 받아 **그 아래에서만** 뜹니다. `LANTERN_SKY` 밴드도 `top 190 / bottom 398` 로 내렸습니다. 하늘 영역이 HUD 아래로 거의 남지 않는 경우(2관처럼 카메라가 아래로 내려간 장면)에는 등불을 억지로 쌓지 않고 감추되, **물 위 등불 반사는 그대로** 남깁니다. 검수: `node tools/hud-clear-check.mjs` (390×844·430×932·320×568·1280×800·단일 HTML·안전영역 흉내, 스크린샷 `browser/lantern-hud/` · 리포지토리 `screenshots/42`(노치 흉내)·`43`(하늘 맨 위 등불 최악 케이스)·`44`(데스크톱 HUD)).
- **X1 미구현** — 계정/로그인, 댓글, 팔로우, 1:1 DM(광장 전체가 보는 한마디만 있음).

## 라이브 검수 (2026-12-13, Supabase 실연동)

- 배포: `https://lantern-plaza-2027.vercel.app` · GitHub `bhccy/lantern-plaza-2027`(`main`) · Vercel Production 환경변수 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- Supabase: 프로젝트 `lantern-plaza` (조직 `bhccy`, Free, 리전 Northeast Asia Seoul). 마이그레이션 0001 → 0002 → 0003 적용, `wish_ranking`·`my_wishes`·`contains_blocked` RPC 응답 확인.
- 실브라우저 2대(데스크톱·모바일)로 확인: 데모 배지 없음, 남/여 캐릭터 선택, 소원 등록이 DB에 저장(`avatar_gender` male/female), 다른 기기 랭킹에 표시, 불꽃 전송 후 열려 있던 랭킹 패널이 실시간으로 1 → 2 갱신, 내 소원 패널에 받은 불꽃 합계 표시, 비속어 문구는 입력 즉시 차단, X 공유 버튼 없음, 콘솔 에러 0건.
- 서버 차단 확인(REST): `씨발` 닉네임 / `ㅅㅂ` / `f.u.c.k` / `섹스` 문구 모두 `blocked_word`(HTTP 400), 정상 문구는 통과.

### 동시 접속·다른 사람 등불 검수 (2026-12-13 15:2x, 라이브)

사용자 피드백("다른 사람이 올린 게 보이지 않아. 동시에 접속하면 캐릭도 같이 보이면 좋겠어") 후 `tools/two-device-check.mjs` 로 두 브라우저 컨텍스트(데스크톱 1280×800 · 모바일 390×844, 각각 다른 `localStorage` = 다른 기기)를 동시에 접속시켜 확인했습니다. **11/11 통과.**

1. 서로의 HUD 에 `👥 2명 함께 보는 중` 표시, 두 캐릭터가 서로의 화면에 닉네임 라벨과 함께 보임 (`screenshots/26`, `27`)
2. 한쪽이 걷는 동안 다른 쪽 화면에서 그 캐릭터가 이동 (`screenshots/29`)
3. A 가 소원을 띄우면 B 화면 하늘에 새로고침 없이 등불이 추가되고(하늘 등불 픽셀 2679 → 3962), 그 등불을 눌러 A 의 소원 카드가 열림 (`screenshots/28`)
4. 접속만으로 기존 방문자 소원 2건이 B 하늘에 보임 (접속 시 `fetchWishes` 200건)
5. `Client presence rate limit exceeded`·`Too many messages` 같은 실시간 한도 오류 0건, 콘솔 오류 0건

검증 후 테스트로 올린 소원은 SQL Editor 에서 지워 **방문자가 올린 진짜 소원 2건만** 남겼습니다.

### 고친 원인 (요약)

| 증상 | 원인 | 수정 |
| --- | --- | --- |
| 다른 사람 캐릭터가 안 보임 | presence 를 200ms 마다 `track` → 30초 5회 한도 초과로 채널이 닫힘 | 신원은 1회 track, 이동은 Broadcast(초당 5회, 움직일 때만) + 재접속 워치독 |
| 두 사람이 겹쳐 보임 | 모든 기기가 같은 `SPAWN` 한 점에서 시작 | 기기 ID 해시로 반경 46~121px 분산 |
| 다른 사람 등불이 안 보임 | `(worldX - cam.x*0.6)*scale` — 390px 폭에서는 소원 x 0.26~0.50만 화면 안 | 등불 x 를 화면 폭 기준으로 배치(원경 시차는 소량) |
| 내 등불이 두 번 보임 | 실시간 INSERT + 띄우기 연출이 각각 등불 등록 | 내 기기 INSERT 무시 + 등불 id 중복 방지 |

## 성능·접근성

- 고정 타임스텝 1/60초, 탭 복귀 시 dt 100ms 클램프, 파티클 사전 할당 풀.
- `devicePixelRatio` 는 `min(dpr, 2)` 한 번만 적용.
- `prefers-reduced-motion: reduce` → 흔들림 진폭 50%, 파티클 40%.
- `hardwareConcurrency <= 4` 또는 30fps 3초 지속 → 별·눈 파티클 50%.
- 모달 포커스 트랩, 모든 버튼 `aria-label`, `Esc` 닫기, `touch-action: none`, `env(safe-area-inset-bottom)`.

## 캐릭터 — 동물의 숲풍 둥근 SD 캐릭터 (2026-12-14 전면 리디자인)

`src/game/renderer.ts` 의 `drawAvatar()` 하나로 입장 미리보기·광장·다른 사람(presence) 아바타를 모두 그린다.

- **비율**: 머리 지름 54 : 몸통 높이 44 ≈ **1.25 : 1** — 머리가 몸통보다 큰 아기 비율(동물의 숲 주민 느낌), 디자인 높이 108유닛.
- **크기**: `PLAYER.bodyScale = 1.3` → 월드 약 140px, 모바일(0.675배)에서 약 95 CSS px, 데스크톱에서 약 90 CSS px.
- **얼굴**: 머리 절반을 덮는 둥근 앞머리, 크고 반짝이는 눈(흰 하이라이트 2개 + 등불 색 반사), 3.2~4.6초 주기 눈 깜빡임(0.16초), **발그레한 볼터치**, 작고 동그란 코, 작은 미소.
- **발밑 원형 링**: 내 캐릭터는 **따뜻한 금빛 링**(맥동), 다른 사람은 **은은한 흰색 링** — 누가 나인지 바로 보입니다.
- **몸**: 아래로 퍼지는 배 모양 패딩 코트, 짧은 다리와 동그란 신발, 몸 밖으로 나온 짧은 소매팔 + 벙어리장갑, 목도리 자락.
- **성별 구분(2026-12-13)**: 여자 — 잔머리·속눈썹·짙은 볼터치·작은 입/붉은 비니, 남자 — 가르마 앞머리(이마 노출)·굵은 눈썹·속눈썹 없음·옅은 볼터치·넓게 미소/남색 비니. 프로필 값 `gender` 로 저장되고 소원의 `avatar_gender` 로 서버에 남습니다.
- **겨울 패션**: 털방울 비니(앞머리 살짝 보임)·귀마개·중절모 3종, 두꺼운 니트 목도리(늘어진 자락 + 술이 걸음에 맞춰 찰랑), 패딩 코트(지퍼·주머니·밑단 털), 벙어리장갑, 동글동글 부츠.
- **미니 등불**: 오른손에 등불 색 그대로 든 작은 등불, 바닥에 따뜻한 온기 빛.
- **애니메이션**: idle 숨쉬기 바운스, walk **아장아장**(좌우로 살짝 기우는 lean + 통통 튀는 hop + 몸통 스쿼시·스트레치 + 발 번갈아 들기 + 팔다리 스윙 + 목도리·술), 발밑 눈가루. `prefers-reduced-motion` 이면 진폭 35%.
- **색 옵션 반영**: 살색 3종 → 얼굴, 코트색 3종 → 코트, 모자 3종, 등불색 5종 → 지퍼·목도리 줄무늬·등불·온기 빛.
- **시작 위치**: `SPAWN = (1330, 1075)` 을 기준으로 **기기마다 반경 46~121px 안에서 조금씩 다른 자리**에 선다(해시된 기기 ID) — 여러 사람이 동시에 들어와도 캐릭터가 한 점에 겹치지 않습니다. 가로등(1200, 1090) 기둥에 가리지 않고 눈밭에 서며, 안내 토스트는 캐릭터 머리 위로 32px 이상 띄웠다(모바일 `bottom +284px`, 데스크톱 `+250px`).

캐릭터만 확대해 확인하는 검수 도구: `tools/avatar-lab.ts` + `tools/shot-lab.mjs`(`tools/avatar-lab.html` 을 esbuild 로 묶어 Playwright 로 촬영).

## 검수 결과 (2026-12-13)

`npm run build` · `npm run build:miniapp` 통과. 헤드리스 Chromium(Playwright)으로 `dist`를 실제로 띄워 51개 항목을 자동 확인했고(`tools/e2e-check.mjs`), 스크린샷은 `browser/` 에 남겼다. 전 항목 통과.

- 입장 모달 → 성별(여자/남자) 선택 · 아바타 미리보기 → 광장 진입(HUD·데모 배지), 키보드 이동, 조이스틱·탭 이동
- 응원 불꽃 랭킹 TOP 20(불꽃 내림차순·아바타 표시·행 클릭 → 소원 카드), 내 소원 빈 상태/1건·받은 불꽃 수
- 소원 작성(칩·글자수·1자 차단·60자 초과 차단) → 등불 띄우기 연출 → 내 소원 카드
- 등불 클릭 → 소원 카드 → 응원 불꽃 1회 전송/재전송 차단, 하루 3개 한도와 4번째 차단 문구
- 포춘쿠키 결정론 결과, 인증샷 **1080×1350 PNG** 다운로드 및 육안 확인, X 공유 버튼 없음
- 닉네임·소원 문구 금칙어 차단(씨발·f.u.c.k·ㅅㅂ·섹스)과 정상 문구 통과
- 데스크톱 1280×800 · 모바일 390×844 · 320px 폭(가로 넘침 없음)
- 단일 HTML을 `file://` 로 열어 외부 요청 0건·콘솔 에러 0건으로 동작

### 2026-12-13 캐릭터 리디자인 후 재검수

`tsc --noEmit` · `npm run build` · `npm run build:miniapp` 통과, `tools/e2e-check.mjs` **29/29 통과**.
헤드리스 Chromium(Playwright)으로 모바일 390×844 / 데스크톱 1280×800 / 320×568 / 단일 HTML(file://)을 촬영해 눈으로 확인했고 스크린샷은 `browser/lantern-avatar/` 에 있다.

## 검수 결과 (2026-12-14, 캐릭터·응원존·2관 업데이트)

`tsc --noEmit` · `npm run build` · `npm run build:miniapp` 통과. 헤드리스 Chromium(Playwright) 자동 검수:

| 스위트 | 결과 | 내용 |
| --- | --- | --- |
| `node tools/e2e-check.mjs` | **51/51** | 기존 기능 회귀 — 입장·이동·소원·등불·응원·랭킹·내 소원·포춘쿠키·인증샷·금칙어·320px·단일 HTML |
| `node tools/features-check.mjs` | **20/20** | `현재 N명` 배지, 2관 잠금/안내/진행 게이지, 60개 시드 → 자동 해금·전환·1관 복귀, 빠른 문구·직접 입력 말풍선, 금칙어 차단, 1.6초 쿨타임, 390/320px 넘침 |
| `node tools/live-chat-check.mjs` | **10/10** | 라이브 2-기기(데스크톱 1280×800 · 모바일 390×844) — 양쪽 `현재 2명`, `소원 3/50`·2관 잠금, A→B·B→A 말풍선 실시간 도달, 한쪽 종료 시 1명, 콘솔 에러 0, 외부 요청 Supabase 뿐 |

`node tools/hall-check.mjs` 로 장면 스크린샷(1관 응원·위로 존, 한마디 창·말풍선, 2관 다리, 모바일 390)을 `browser/lantern-hall/` 에 남겼습니다.

### 데이터 보존

- Supabase `wishes` 는 검수 중 **쓰기·삭제를 하지 않았습니다**(라이브 검수는 presence/broadcast 만 사용).
- 검수 시점 실제 방문자 소원 **3건** 확인: `산천어 낚시꾼`(2026-12-13 06:07Z) · `하무`(06:06Z) · `굶은`(07:08Z). 이전 문서의 "2건"은 12-13 16시 이후 `굶은` 님이 추가된 상태입니다.

## 알려진 한계

- 기기당 제한은 `device_id`(randomUUID, localStorage) 기준이라 localStorage 를 지우면 초기화됩니다. 계정이 없는 구조상 완전한 차단은 불가능합니다.
- 데모 모드의 rate limit 은 브라우저 저장소 기준입니다.
- 다른 사람 아바타(presence)와 실시간 등불은 Supabase 연결 시에만 동작합니다(데모 모드·단일 HTML 에서는 샘플 등불 12개가 하늘에 떠 있습니다).
