import { LANTERN_COLOR_KEYS, LIMITS, STORAGE_KEYS } from '../game/constants';
import type { GenderKey, LanternColorKey } from '../game/constants';
import type { Wish } from '../game/types';
import { validateMessage, validateNickname } from '../lib/profanity';
import { supabase, isDemoMode } from '../lib/supabase';

export interface NewWishInput {
  nickname: string;
  message: string;
  lanternColor: LanternColorKey;
  avatarSeed: number;
  avatarGender: GenderKey;
  x: number;
  y: number;
}

export class WishError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export const ERROR_MESSAGES: Record<string, string> = {
  rate_limited: '오늘은 3개까지 띄울 수 있어요.',
  blocked_word: '비속어나 성적인 표현, 광고성 문구는 쓸 수 없어요.',
  invalid_message: '2자 이상 60자 이하로 써 주세요.',
  invalid_nickname: '닉네임은 1~12자로 정해 주세요.',
  duplicate_message: '같은 소원을 하루에 두 번 띄울 수는 없어요.',
  network: '지금은 등불 목록만 보여 드릴게요.',
};

const DEMO_WISHES_KEY = STORAGE_KEYS.wishes;
const DEMO_CHEERS_KEY = STORAGE_KEYS.cheers;

interface DemoWish extends Wish {
  deviceId: string;
}

/** 첫 방문에도 빈 하늘이 아니도록 넣어 두는 샘플 등불 */
const SAMPLE_WISHES: { nickname: string; message: string; color: LanternColorKey; x: number; y: number; cheers: number }[] = [
  { nickname: '겨울나그네', message: '2027년엔 매일 아침 30분씩 걷고 싶어요.', color: 'amber', x: 0.12, y: 0.46, cheers: 4 },
  { nickname: '별빛', message: '가족 모두 아프지 않고 오래오래 함께하기를.', color: 'rose', x: 0.26, y: 0.66, cheers: 7 },
  { nickname: '새벽산책', message: '올해는 꼭 이직에 성공해서 새 책상에서 일하고 싶어요.', color: 'azure', x: 0.38, y: 0.36, cheers: 2 },
  { nickname: '눈사람', message: '빚 없이 사는 한 해가 되면 좋겠어요.', color: 'jade', x: 0.47, y: 0.78, cheers: 3 },
  { nickname: '달토끼', message: '오래 미뤄 둔 여행을 드디어 다녀오고 싶습니다.', color: 'violet', x: 0.55, y: 0.58, cheers: 5 },
  { nickname: '은하수', message: '매일 밤 11시엔 핸드폰을 내려놓는 사람이 되기.', color: 'amber', x: 0.63, y: 0.86, cheers: 1 },
  { nickname: '첫눈', message: '작은 가게를 열 수 있게 해 주세요.', color: 'rose', x: 0.71, y: 0.44, cheers: 6 },
  { nickname: '등대지기', message: '부모님 두 분이 편안하게 지내시길 바랍니다.', color: 'azure', x: 0.79, y: 0.7, cheers: 3 },
  { nickname: '포근', message: '올해는 좋아하는 사람에게 마음을 전할 수 있으면 좋겠어요.', color: 'jade', x: 0.86, y: 0.52, cheers: 2 },
  { nickname: '솔방울', message: '그만두고 싶었던 일을 정리하고 나를 돌보는 한 해.', color: 'violet', x: 0.93, y: 0.8, cheers: 4 },
  { nickname: '밤바다', message: '책 12권 읽기가 목표예요. 하나씩.', color: 'amber', x: 0.19, y: 0.9, cheers: 0 },
  { nickname: '호기심', message: '새해엔 눈이 많이 와서 아이와 눈싸움을 하고 싶어요.', color: 'rose', x: 0.33, y: 0.62, cheers: 1 },
];

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function readDemoWishes(): DemoWish[] {
  const raw = localStorage.getItem(DEMO_WISHES_KEY);
  if (raw === null) {
    const seeded = seedSamples();
    writeDemoWishes(seeded);
    return seeded;
  }
  return safeParse<DemoWish[]>(raw, []);
}

function writeDemoWishes(list: DemoWish[]): void {
  try {
    localStorage.setItem(DEMO_WISHES_KEY, JSON.stringify(list.slice(0, LIMITS.maxLanterns + 40)));
  } catch {
    /* ignore */
  }
}

let sampleCounter = 0;
function seedSamples(): DemoWish[] {
  const now = Date.now();
  return SAMPLE_WISHES.map((s, i) => {
    sampleCounter = i;
    return {
      id: `sample-${i + 1}`,
      nickname: s.nickname,
      message: s.message,
      lanternColor: s.color,
      avatarSeed: (i * 137) % 1000,
      avatarGender: i % 2 === 0 ? 'male' : 'female',
      x: s.x,
      y: s.y,
      cheers: s.cheers,
      createdAt: new Date(now - (6 + i * 9) * 3600 * 1000).toISOString(),
      deviceId: 'sample-device',
    };
  });
}

function startOfTodayKST(): number {
  const now = new Date();
  const kstOffset = 9 * 60;
  const kstNow = new Date(now.getTime() + (kstOffset + now.getTimezoneOffset()) * 60 * 1000);
  kstNow.setHours(0, 0, 0, 0);
  return kstNow.getTime() - (kstOffset + now.getTimezoneOffset()) * 60 * 1000;
}

function stripDevice(w: DemoWish, deviceId: string): Wish {
  const { deviceId: _deviceId, ...rest } = w;
  void _deviceId;
  return { ...rest, mine: w.deviceId === deviceId };
}

function toClientWish(row: Record<string, unknown>, deviceId: string | null): Wish {
  return {
    id: String(row.id),
    nickname: String(row.nickname ?? ''),
    message: String(row.message ?? ''),
    lanternColor: (row.lantern_color as LanternColorKey) ?? 'amber',
    avatarSeed: Number(row.avatar_seed ?? 0),
    avatarGender: row.avatar_gender === 'male' ? 'male' : 'female',
    x: Number(row.x ?? 0.5),
    y: Number(row.y ?? 0.75),
    cheers: Number(row.cheers ?? 0),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    mine: deviceId ? Boolean(row.device_id && row.device_id === deviceId) : false,
  };
}

/** 최근 등불 목록 (created_at desc, 최대 200개) */
export async function fetchWishes(limit = LIMITS.maxLanterns, deviceId?: string): Promise<Wish[]> {
  if (isDemoMode || !supabase) {
    const list = readDemoWishes();
    return list
      .filter((w) => w.lanternColor && LANTERN_COLOR_KEYS.includes(w.lanternColor))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .slice(0, limit)
      .map((w) => stripDevice(w, deviceId ?? ''));
  }

  const { data, error } = await supabase
    .from('wishes')
    .select('*')
    .gte('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new WishError('network', ERROR_MESSAGES.network);
  return (data ?? []).map((row) => toClientWish(row as Record<string, unknown>, deviceId ?? null));
}

/** 누적 소원 등불 수 — 2관 해금 진행률·상단 표기에 쓴다 */
export async function fetchWishCount(): Promise<number> {
  if (isDemoMode || !supabase) return readDemoWishes().length;
  const { count, error } = await supabase
    .from('wishes')
    .select('id', { count: 'exact', head: true })
    .gte('expires_at', new Date().toISOString());
  if (error) throw new WishError('network', ERROR_MESSAGES.network);
  return Number(count ?? 0);
}

/** 소원 등록 — 데모 모드에서도 서버와 같은 규칙(2~60자·하루 3개·중복)을 적용한다 */
export async function createWish(input: NewWishInput, deviceId: string): Promise<Wish> {
  const messageCheck = validateMessage(input.message);
  if (!messageCheck.ok) throw new WishError('invalid_message', messageCheck.message);
  const nickCheck = validateNickname(input.nickname);
  if (!nickCheck.ok) throw new WishError('invalid_nickname', nickCheck.message);

  const cleanMessage = input.message.replace(/(https?:\/\/|www\.)\S+/gi, '').replace(/\s+/g, ' ').trim();
  const cleanNick = input.nickname.trim();

  if (isDemoMode || !supabase) {
    const list = readDemoWishes();
    const mine = list.filter((w) => w.deviceId === deviceId);
    const todayStart = startOfTodayKST();
    const todayCount = mine.filter((w) => new Date(w.createdAt).getTime() >= todayStart).length;
    if (todayCount >= LIMITS.wishesPerDayMine) throw new WishError('rate_limited', ERROR_MESSAGES.rate_limited);
    const hourAgo = Date.now() - 3600 * 1000;
    const hourCount = mine.filter((w) => new Date(w.createdAt).getTime() >= hourAgo).length;
    if (hourCount >= LIMITS.wishesPerHour) throw new WishError('rate_limited', ERROR_MESSAGES.rate_limited);
    const dayAgo = Date.now() - 24 * 3600 * 1000;
    if (mine.some((w) => w.message === cleanMessage && new Date(w.createdAt).getTime() >= dayAgo)) {
      throw new WishError('duplicate_message', ERROR_MESSAGES.duplicate_message);
    }

    const wish: DemoWish = {
      id: `demo-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      nickname: cleanNick,
      message: cleanMessage,
      lanternColor: input.lanternColor,
      avatarSeed: input.avatarSeed,
      avatarGender: input.avatarGender,
      x: Math.min(1, Math.max(0, input.x)),
      y: Math.min(1, Math.max(0, input.y)),
      cheers: 0,
      createdAt: new Date().toISOString(),
      deviceId,
    };
    list.push(wish);
    writeDemoWishes(list);
    return stripDevice(wish, deviceId);
  }

  const { data, error } = await supabase.rpc('create_wish', {
    p_nickname: cleanNick,
    p_message: cleanMessage,
    p_lantern_color: input.lanternColor,
    p_avatar_seed: input.avatarSeed,
    p_avatar_gender: input.avatarGender,
    p_x: input.x,
    p_y: input.y,
    p_device_id: deviceId,
  });
  if (error) throw mapServerError(error.message);
  const row = Array.isArray(data) ? data[0] : data;
  return toClientWish(row as Record<string, unknown>, deviceId);
}

/** 응원 불꽃 — 등불 하나에 기기당 1회 */
export async function cheerWish(wishId: string, deviceId: string): Promise<number> {
  if (isDemoMode || !supabase) {
    const cheers = safeParse<Record<string, boolean>>(localStorage.getItem(DEMO_CHEERS_KEY), {});
    if (cheers[wishId]) {
      const list = readDemoWishes();
      const found = list.find((w) => w.id === wishId);
      return found ? found.cheers : 0;
    }
    cheers[wishId] = true;
    localStorage.setItem(DEMO_CHEERS_KEY, JSON.stringify(cheers));
    const list = readDemoWishes();
    const found = list.find((w) => w.id === wishId);
    if (!found) return 0;
    found.cheers += 1;
    writeDemoWishes(list);
    return found.cheers;
  }

  const { data, error } = await supabase.rpc('cheer_wish', { p_wish_id: wishId, p_device_id: deviceId });
  if (error) throw new WishError('network', '불꽃을 보내지 못했어요. 잠시 후 다시 시도해 주세요.');
  return Number(data ?? 0);
}

/** 응원 불꽃 랭킹 — 불꽃 많은 순(동률이면 먼저 올린 순) */
export async function fetchRanking(limit = 20): Promise<Wish[]> {
  if (isDemoMode || !supabase) {
    return readDemoWishes()
      .filter((w) => w.lanternColor && LANTERN_COLOR_KEYS.includes(w.lanternColor))
      .sort((a, b) => b.cheers - a.cheers || (a.createdAt < b.createdAt ? -1 : 1))
      .slice(0, limit)
      .map((w) => stripDevice(w, ''));
  }

  const { data, error } = await supabase.rpc('wish_ranking', { p_limit: limit });
  if (error) throw new WishError('network', ERROR_MESSAGES.network);
  return (data ?? []).map((row: Record<string, unknown>) => toClientWish(row, null));
}

/** 이 기기에서 올린 내 소원 목록 (최신순, 받은 불꽃 수 포함) */
export async function fetchMyWishes(deviceId: string): Promise<Wish[]> {
  if (isDemoMode || !supabase) {
    return readDemoWishes()
      .filter((w) => w.deviceId === deviceId)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .slice(0, 50)
      .map((w) => stripDevice(w, deviceId));
  }

  const { data, error } = await supabase.rpc('my_wishes', { p_device_id: deviceId });
  if (error) throw new WishError('network', ERROR_MESSAGES.network);
  return (data ?? []).map((row: Record<string, unknown>) => ({
    ...toClientWish(row, deviceId),
    mine: true,
  }));
}

/** 이 기기가 이미 불꽃을 보낸 등불 id 집합 */
export async function fetchMyCheers(deviceId: string): Promise<Set<string>> {
  if (isDemoMode || !supabase) {
    const cheers = safeParse<Record<string, boolean>>(localStorage.getItem(DEMO_CHEERS_KEY), {});
    return new Set(Object.keys(cheers));
  }
  const { data, error } = await supabase.from('cheers').select('wish_id').eq('device_id', deviceId).limit(1000);
  if (error) return new Set();
  return new Set((data ?? []).map((r) => String((r as { wish_id: string }).wish_id)));
}

function mapServerError(message: string): WishError {
  const msg = message.toLowerCase();
  for (const code of ['rate_limited', 'blocked_word', 'invalid_message', 'invalid_nickname', 'duplicate_message']) {
    if (msg.includes(code)) return new WishError(code, ERROR_MESSAGES[code]);
  }
  return new WishError('network', ERROR_MESSAGES.network);
}
