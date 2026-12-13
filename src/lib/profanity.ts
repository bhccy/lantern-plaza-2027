/**
 * 금칙어 목록 + 검사.
 * 클라이언트 1차 검사와 Supabase `create_wish` RPC(서버) 검사가 같은 취지로 동작한다.
 * 서버 목록은 `supabase/migrations/0003_profanity.sql` 의 blocked_words 시드와 맞춘다.
 */

/** 광고·홍보·연락 유도 (URL 은 별도 규칙으로 검사) */
const AD_WORDS: string[] = [
  '카톡',
  '카카오톡',
  '오픈채팅',
  '텔레그램',
  '디엠',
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
  '조건만남',
  '원조교제',
  '알바',
  '고수익',
  '부업',
  '재택알바',
];

/** 욕설·비하 (한국어) */
const KO_PROFANITY: string[] = [
  '씨발',
  '시발',
  '씨이발',
  '시이발',
  '씨빨',
  '시빨',
  '씹',
  '좆',
  '좃',
  '병신',
  '븅신',
  '지랄',
  '개새끼',
  '새끼',
  '미친놈',
  '미친년',
  '엠창',
  '꺼져',
  '닥쳐',
  '졸라',
  '존나',
  '엿먹',
  '빡대가리',
  '등신',
  'ㅅㅂ',
  'ㅆㅂ',
  'ㅂㅅ',
  'ㅈㄹ',
  'ㅁㅊ',
];

/** 성적 표현·은어 */
const SEXUAL_WORDS: string[] = [
  '섹스',
  '섹쓰',
  '야스',
  '야동',
  '야설',
  '자위',
  '오르가즘',
  '포르노',
  '딜도',
  '애널',
  '정액',
  '음경',
  '음부',
  '질내사정',
  '구강성교',
  '창녀',
  '걸레',
  '강간',
  '성폭행',
  '성추행',
  '매춘',
];

/** 영어 비속어·성적 표현 (단어 경계로 검사) */
const EN_WORDS: string[] = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'dick',
  'pussy',
  'cunt',
  'sex',
  'sexy',
  'porn',
  'penis',
  'vagina',
  'blowjob',
  'handjob',
  'slut',
  'whore',
  'rape',
  'nigger',
  'faggot',
  'dildo',
  'orgasm',
];

export const BLOCKED_WORDS: string[] = [...AD_WORDS, ...KO_PROFANITY, ...SEXUAL_WORDS, ...EN_WORDS];

const ZERO_WIDTH = /[\u200b-\u200d\u2060\ufeff\u00ad]/g;
/** 링크·전화·광고 유도 (정규화 전 원문 기준) */
const URL_RE = /(https?:\/\/|www\.|[a-z0-9-]+\.(?:com|net|org|kr|io|me|ly|co|shop|store|link)\b|링크\s*[:：]|프로필\s*확인)/i;
const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '6': 'g',
  '7': 't',
  '8': 'b',
  '9': 'g',
  '@': 'a',
  $: 's',
  '!': 'i',
  '|': 'i',
};

/**
 * 검사용 정규화 — 변형 우회를 최대한 흡수한다.
 * 1) NFKC: 전각 문자·호환 자모(ㅅ+ㅣ → 시)를 정규화
 * 2) 소문자 · 제로폭 문자 제거
 * 3) leet 치환(0→o, 1→i, @→a …) — 옵션
 * 4) 숫자·공백·문장부호·이모지 제거 (자모 자음은 유지, 단독 모음은 제거)
 * 5) 같은 글자 3회 이상 반복 축소 (ㅋㅋㅋ / fuuuck 같은 늘어쓰기 완화)
 */
export function normalizeText(raw: string, opts: { leet?: boolean } = {}): string {
  let s = raw.normalize('NFKC').toLowerCase().replace(ZERO_WIDTH, '');
  if (opts.leet) {
    s = s.replace(/[013456789@$!|]/g, (ch) => LEET_MAP[ch] ?? ch);
  }
  // 자모 단독 모음(ㅏ~ㅣ)은 우회용으로만 쓰이므로 버리고, 자음(ㄱ~ㅎ)은 남긴다.
  s = s.replace(/[ㅏ-ㅣ]/g, '');
  // 자모(호환 ㄱ~ㅎ · 조합용 ᄀ~ᅵ)는 우회 표기 검사에 필요하므로 남긴다.
  s = s.replace(/[^0-9a-z가-힣ㄱ-ㅎ\u1100-\u11ff]/g, '');
  if (!opts.leet) s = s.replace(/[0-9]/g, '');
  s = s.replace(/([가-힣a-z])\1{2,}/g, '$1$1');
  return s;
}

/** 띄어쓰기를 살린 소문자 토큰 목록 (영어 단어 경계 검사용) */
function latinTokens(raw: string): string[] {
  const s = raw
    .normalize('NFKC')
    .toLowerCase()
    .replace(ZERO_WIDTH, '')
    .replace(/[013456789@$!|]/g, (ch) => LEET_MAP[ch] ?? ch)
    .replace(/[^a-z]+/g, ' ');
  return s.trim() ? s.trim().split(/\s+/) : [];
}

export function hasUrl(text: string): boolean {
  return URL_RE.test(text);
}

export function hasBlockedWord(text: string): boolean {
  if (!text) return false;
  if (hasUrl(text)) return true;

  const compact = normalizeText(text);
  const leet = normalizeText(text, { leet: true });
  const tokens = latinTokens(text);

  return BLOCKED_WORDS.some((word) => {
    // 금칙어도 같은 규칙으로 정규화해야 자모(NFKC) 변형과 맞물린다.
    const w = normalizeText(word);
    // 구분자·숫자·기호를 없앤 압축 문자열에서 부분 일치 (f.u.c.k, 씨.발 …)
    if (compact.includes(w) || leet.includes(w)) return true;
    // 영어는 토큰이 금칙어로 시작하는 경우도 차단 (fucking, bitches …)
    if (/^[a-z]+$/.test(w)) return tokens.some((t) => t.startsWith(w));
    return false;
  });
}

/** URL 자동 제거 */
export function stripUrls(text: string): string {
  return text.replace(/(https?:\/\/|www\.)\S+/gi, '').trim();
}

export type TextCheck = { ok: true } | { ok: false; message: string };

export function validateMessage(raw: string): TextCheck {
  if (hasBlockedWord(raw)) {
    return { ok: false, message: '비속어나 성적인 표현, 광고성 문구는 쓸 수 없어요.' };
  }
  const cleaned = stripUrls(raw).replace(/\s+/g, ' ').trim();
  if (cleaned.length < 2 || cleaned.length > 60) {
    return { ok: false, message: '2자 이상 60자 이하로 써 주세요.' };
  }
  return { ok: true };
}

export function validateNickname(raw: string): TextCheck {
  const cleaned = raw.trim();
  if (cleaned.length < 1 || cleaned.length > 12) {
    return { ok: false, message: '닉네임은 1~12자로 정해 주세요.' };
  }
  if (hasBlockedWord(cleaned)) {
    return { ok: false, message: '닉네임에 비속어나 성적인 표현은 쓸 수 없어요.' };
  }
  return { ok: true };
}
