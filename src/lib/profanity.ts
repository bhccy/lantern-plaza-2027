/** 금칙어 목록 + 검사 (서버 blocked_words 와 같은 취지의 클라이언트 1차 검사) */

export const BLOCKED_WORDS: string[] = [
  // 광고·홍보·연락 유도
  'http',
  'https',
  'www.',
  '.com',
  '카톡',
  '카카오톡',
  '오픈채팅',
  '텔레그램',
  '디엠',
  'dm',
  '인스타',
  '팔로우',
  '구독',
  '광고',
  '홍보',
  '판매',
  '대출',
  '금리',
  '투자',
  '주식',
  '코인',
  '비트코인',
  '도박',
  '스포츠토토',
  '성인',
  '야동',
  '조건만남',
  '원조교제',
  '알바',
  '고수익',
  '부업',
  '재택알바',
  // 욕설·비하
  '씨발',
  '시발',
  'ㅅㅂ',
  '병신',
  '븅신',
  '지랄',
  '존나',
  '좆',
  '좃',
  '개새끼',
  '새끼',
  '미친놈',
  '미친년',
  '엠창',
  '꺼져',
  '죽어',
  '닥쳐',
];

/** URL 자동 제거 */
export function stripUrls(text: string): string {
  return text.replace(/(https?:\/\/|www\.)\S+/gi, '').trim();
}

export function hasBlockedWord(text: string): boolean {
  const lower = text.toLowerCase().replace(/\s+/g, '');
  return BLOCKED_WORDS.some((w) => {
    const word = w.toLowerCase();
    // 짧은 영문 약어(dm 등)는 단어 경계에서만 검사
    if (/^[a-z.]{1,3}$/.test(word)) return new RegExp(`(^|[^a-z])${escapeReg(word)}([^a-z]|$)`).test(text.toLowerCase());
    return lower.includes(word);
  });
}

function escapeReg(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export type TextCheck = { ok: true } | { ok: false; message: string };

export function validateMessage(raw: string): TextCheck {
  const cleaned = stripUrls(raw).replace(/\s+/g, ' ').trim();
  if (cleaned.length < 2) return { ok: false, message: '2자 이상 60자 이하로 써 주세요.' };
  if (cleaned.length > 60) return { ok: false, message: '2자 이상 60자 이하로 써 주세요.' };
  if (hasBlockedWord(cleaned)) return { ok: false, message: '쓸 수 없는 단어가 들어 있어요.' };
  return { ok: true };
}

export function validateNickname(raw: string): TextCheck {
  const cleaned = raw.trim();
  if (cleaned.length < 1 || cleaned.length > 12) {
    return { ok: false, message: '닉네임은 1~12자로 정해 주세요.' };
  }
  if (hasBlockedWord(cleaned)) return { ok: false, message: '닉네임에 쓸 수 없는 단어가 있어요.' };
  return { ok: true };
}
