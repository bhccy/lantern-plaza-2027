import { STORAGE_KEYS, GENDERS } from '../game/constants';
import type { Profile } from '../game/types';
import { HATS, LANTERN_COLOR_KEYS, BODY_COLORS, COAT_COLORS } from '../game/constants';

const FALLBACK_DEVICE_KEY = 'lp_device_fallback';

export function getDeviceId(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.device);
    if (saved) return saved;
    const id =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `dev-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    localStorage.setItem(STORAGE_KEYS.device, id);
    return id;
  } catch {
    let id = sessionStorage.getItem(FALLBACK_DEVICE_KEY);
    if (!id) {
      id = `dev-${Math.random().toString(36).slice(2)}`;
      sessionStorage.setItem(FALLBACK_DEVICE_KEY, id);
    }
    return id;
  }
}

export const DEFAULT_PROFILE: Profile = {
  nickname: '',
  gender: 'female',
  bodyColor: BODY_COLORS[0],
  coatColor: COAT_COLORS[0],
  hat: 'beanie',
  lanternColor: 'amber',
  avatarSeed: 0,
};

export function loadProfile(): Profile | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.profile);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Profile>;
    return {
      nickname: typeof parsed.nickname === 'string' ? parsed.nickname : '',
      gender: GENDERS.some((g) => g.key === parsed.gender) ? (parsed.gender as Profile['gender']) : 'female',
      bodyColor: parsed.bodyColor ?? DEFAULT_PROFILE.bodyColor,
      coatColor: parsed.coatColor ?? DEFAULT_PROFILE.coatColor,
      hat: HATS.some((h) => h.key === parsed.hat) ? (parsed.hat as Profile['hat']) : 'beanie',
      lanternColor: LANTERN_COLOR_KEYS.includes(parsed.lanternColor as never)
        ? (parsed.lanternColor as Profile['lanternColor'])
        : 'amber',
      avatarSeed: typeof parsed.avatarSeed === 'number' ? parsed.avatarSeed : 0,
    };
  } catch {
    return null;
  }
}

export function saveProfile(profile: Profile): void {
  try {
    localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
  } catch {
    /* 저장 실패는 무시 (시크릿 모드 등) */
  }
}

export function loadSoundPref(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.sound) === 'on';
  } catch {
    return false;
  }
}

export function saveSoundPref(on: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEYS.sound, on ? 'on' : 'off');
  } catch {
    /* ignore */
  }
}

/** 익명 닉네임: `익명의 여행자` + 랜덤 3자리 */
export function randomAnonymousNickname(): string {
  return `익명의 여행자${Math.floor(100 + Math.random() * 900)}`;
}

export function randomAvatarSeed(): number {
  return Math.floor(Math.random() * 1000);
}

/** KST 자정 기준 오늘 날짜 문자열 (YYYY-MM-DD) */
export function todayKST(): string {
  const now = new Date();
  const kst = new Date(now.getTime() + (9 * 60 + now.getTimezoneOffset()) * 60 * 1000);
  return `${kst.getFullYear()}-${String(kst.getMonth() + 1).padStart(2, '0')}-${String(
    kst.getDate(),
  ).padStart(2, '0')}`;
}

export function canUseStorage(): boolean {
  try {
    const k = '__lp_test__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}
