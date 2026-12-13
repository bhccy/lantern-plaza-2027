/**
 * 모든 수치·색상은 이 파일 한 곳에 모은다.
 * 값은 01_lantern_plaza_spec.md 의 값을 그대로 옮겼다.
 */

export const WORLD = { width: 2400, height: 1600, tile: 40 } as const;

/** 광장 아래로 더 그려 두는 눈밭 (카메라가 아래까지 내려갈 수 있게) */
export const WORLD_SKIRT = 220;

/** 위에서부터의 지형 밴드(월드 좌표) */
export const SKY = { top: 0, bottom: 420 } as const;
export const HORIZON = { top: 420, bottom: 470 } as const;
export const RIVER = { top: 470, bottom: 980 } as const;
export const DOCK = { top: 980, bottom: 1040 } as const;
export const PLAZA = { top: 1040, bottom: 1600 } as const;

/** 등불이 떠 있는 하늘 밴드(등불 좌표를 옮길 때 쓰는 구간) — HUD 아래부터 수평선 위까지 */
export const LANTERN_SKY = { top: 168, bottom: 384 } as const;

/** 걸을 수 있는 영역 */
export const WALK = {
  plazaMinY: 1050,
  dockMinY: 992,
  dockMaxY: 1050,
  dockMinX: 900,
  dockMaxX: 1500,
} as const;

export const COLORS = {
  skyTop: '#070B1E',
  skyMid: '#16204A',
  skyLow: '#2B2A5C',
  star: '#FFFFFF',
  moon: '#FFF4D6',
  mountainFar: '#1B2444',
  mountainNear: '#141B33',
  river: '#0E2233',
  riverWave: '#9FD4E8',
  dock: '#4A3526',
  dockDark: '#3A2A1E',
  dockSnow: '#E8EDF6',
  snow: '#DDE3EE',
  snowPatch: '#FFFFFF',
  treeTrunk: '#3B2C21',
  treeLeaf: '#1F3B34',
  treeSnow: '#EEF3FA',
  benchWood: '#5A4433',
  lampPost: '#2C2A38',
  lampWarm: '#FFC978',
  signBoard: '#6B533C',
  sparkA: '#FFD27A',
  sparkB: '#FF9A6B',
} as const;

export type LanternColorKey = 'amber' | 'rose' | 'jade' | 'azure' | 'violet';

export const LANTERN_COLORS: Record<LanternColorKey, string> = {
  amber: '#FFB74D',
  rose: '#FF8A9B',
  jade: '#7FD6B0',
  azure: '#7FC4FF',
  violet: '#B79BFF',
};

export const LANTERN_COLOR_KEYS: LanternColorKey[] = ['amber', 'rose', 'jade', 'azure', 'violet'];

/** 살색·캐릭터 톤 — 자연스러운 피부톤 6 + 파스텔 톤 2 */
export const BODY_TONES: { hex: string; label: string }[] = [
  { hex: '#F2C6A0', label: '내추럴 베이지' },
  { hex: '#E7B48F', label: '웜 샌드' },
  { hex: '#D9A6A0', label: '로지 베이지' },
  { hex: '#C08868', label: '어프리콧' },
  { hex: '#9C6B4D', label: '딥 브라운' },
  { hex: '#6F4A33', label: '코코아' },
  { hex: '#A8B7D6', label: '스카이 톤' },
  { hex: '#C9B6E4', label: '라일락 톤' },
];

/** 코트·외투 색 — 겨울 톤 6 + 파스텔 톤 6 */
export const COAT_TONES: { hex: string; label: string }[] = [
  { hex: '#2F3B4C', label: '미드나잇 네이비' },
  { hex: '#4A3B52', label: '딥 플럼' },
  { hex: '#3A4A3F', label: '포레스트 그린' },
  { hex: '#EFE3D0', label: '크림 아이보리' },
  { hex: '#B9A7E0', label: '라벤더 퍼플' },
  { hex: '#F2B8C6', label: '베이비 핑크' },
  { hex: '#A9DCC3', label: '민트 그린' },
  { hex: '#A8C8EC', label: '스카이 블루' },
  { hex: '#C9A882', label: '캐멀 베이지' },
  { hex: '#7E2F3B', label: '버건디 레드' },
  { hex: '#D9A93B', label: '머스타드 옐로우' },
  { hex: '#4F5560', label: '차콜 그레이' },
];

export const BODY_COLORS: readonly string[] = BODY_TONES.map((t) => t.hex);
export const COAT_COLORS: readonly string[] = COAT_TONES.map((t) => t.hex);

export type GenderKey = 'female' | 'male';
export const GENDERS: { key: GenderKey; label: string; emoji: string }[] = [
  { key: 'female', label: '여자', emoji: '👧' },
  { key: 'male', label: '남자', emoji: '👦' },
];

export type HatKey = 'beanie' | 'earmuffs' | 'tophat';
export const HATS: { key: HatKey; label: string }[] = [
  { key: 'beanie', label: '비니' },
  { key: 'earmuffs', label: '귀마개' },
  { key: 'tophat', label: '중절모' },
];

/** 아바타 — SD 2등신 치비 (디자인 높이 94유닛 × 1.3 ≈ 122px 월드) */
export const PLAYER = {
  speed: 180, // px/s
  radius: 14, // 충돌 반지름
  bodyScale: 1.3, // 그리기 배율(디자인 단위 → 월드 px)
  bobAmplitude: 2,
  bobFrequency: 10,
  footprintLife: 1.5, // s
  footprintInterval: 0.28,
  tapStopRadius: 5,
} as const;

/** 카메라 */
export const CAMERA = {
  followBiasY: 0.82, // 아바타가 화면 세로의 82% 지점에 오도록 (하늘이 넉넉히 보이게)
  lanternParallax: 0.6,
  mountainParallaxNear: 0.5,
  mountainParallaxFar: 0.3,
  minScale: 0.55,
  maxScale: 1.15,
  /** 세로로 보이는 월드 높이 (값이 클수록 멀리서 본다) */
  viewWorldHeight: 1250,
  lerp: 8,
} as const;

/** 시작 위치 — 가로등(1200,1090) 기둥에 가리지 않도록 비껴 선다 */
export const SPAWN = { x: 1330, y: 1075 } as const;

/** 장애물 배치 */
export const TREES: { x: number; y: number; r: number }[] = [
  { x: 260, y: 1180, r: 26 },
  { x: 640, y: 1420, r: 26 },
  { x: 1020, y: 1250, r: 26 },
  { x: 1460, y: 1160, r: 26 },
  { x: 1820, y: 1400, r: 26 },
  { x: 2160, y: 1230, r: 26 },
];

export const BENCHES: { x: number; y: number; w: number; h: number }[] = [
  { x: 400, y: 1330, w: 120, h: 40 },
  { x: 860, y: 1470, w: 120, h: 40 },
  { x: 1620, y: 1300, w: 120, h: 40 },
  { x: 2050, y: 1480, w: 120, h: 40 },
];

export const LAMPS: { x: number; y: number; r: number }[] = [
  { x: 180, y: 1090, r: 10 },
  { x: 700, y: 1090, r: 10 },
  { x: 1200, y: 1090, r: 10 },
  { x: 1700, y: 1090, r: 10 },
  { x: 2200, y: 1090, r: 10 },
];

export const SIGN = { x: 1150, y: 1150, w: 100, h: 26 } as const;

/** 파티클·이펙트 */
export const FX = {
  starCount: 220,
  snowCount: 120,
  snowVyMin: 22,
  snowVyMax: 46,
  snowDrift: 8,
  snowPatchCount: 40,
  waveRows: 30,
  sparkBurstMin: 12,
  sparkBurstMax: 18,
  emberCount: 12,
  launchDuration: 2.6, // s
  launchRise: 220, // px
  footprintLife: 1.5, // s
  lowSpecRatio: 0.5,
  reducedMotionRatio: 0.4,
} as const;

/** 제한·검증 */
export const LIMITS = {
  maxLanterns: 200,
  nicknameMin: 1,
  nicknameMax: 12,
  messageMin: 2,
  messageMax: 60,
  wishesPerHour: 3,
  wishesPerDay: 10,
  wishesPerDayMine: 3,
  recentDaysForLabel: 7,
} as const;

/** 신년 포춘쿠키 */
export const FORTUNE = { revealMs: 1200 } as const;

/** 공유 카드 */
export const SHARE = {
  width: 1080,
  height: 1350,
  wishFontSize: 44,
  wishLineHeight: 1.4,
  wishMaxLines: 3,
  margin: 96,
  siteUrl: 'lp.wish',
  corner: 24,
} as const;

export const STORAGE_KEYS = {
  profile: 'lp_profile',
  sound: 'lp_sound',
  device: 'lp_device',
  wishes: 'lp_wishes',
  cheers: 'lp_cheers',
  fortuneSeen: 'lp_fortune',
} as const;
