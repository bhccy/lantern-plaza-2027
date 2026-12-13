import type { Fortune } from './fortunes';
import { FORTUNES } from './fortunes';

/**
 * 포춘쿠키 '오늘의 행운 아이템' — 쿠팡 파트너스 링크 21개.
 * 링크는 사용자가 직접 전달한 것이라 순서·개수·URL 을 바꾸지 않는다.
 */
export type LuckyCategory = 'diary' | 'mood' | 'diffuser' | 'yuja' | 'piggy' | 'cookie';

export interface LuckyCategoryInfo {
  label: string;
  /** 카드 왼쪽 점 색 */
  color: string;
}

export interface LuckyItem {
  category: LuckyCategory;
  name: string;
  reason: string;
  url: string;
}

export const LUCKY_CATEGORIES: Record<LuckyCategory, LuckyCategoryInfo> = {
  diary: { label: '계획·성취·기록운', color: '#8FB8E8' },
  mood: { label: '휴식·감성·소원운', color: '#F2C978' },
  diffuser: { label: '힐링·기분전환운', color: '#B8A6E0' },
  yuja: { label: '온기·건강운', color: '#F0A868' },
  piggy: { label: '재물·금전운', color: '#7FD6B0' },
  cookie: { label: '오늘의 행운·재미운', color: '#F2A0B5' },
};

export const LUCKY_ITEMS: Record<LuckyCategory, LuckyItem[]> = {
  diary: [
    {
      category: 'diary',
      name: '2027 위클리 다이어리',
      reason: '한 주 계획을 펼쳐 두면 미뤄 둔 일이 하나씩 줄어요.',
      url: 'https://link.coupang.com/a/jrjBGLwy84',
    },
    {
      category: 'diary',
      name: '하루 한 줄 기록 노트',
      reason: '하루 한 줄이면 연말에 나만의 기록 한 권이 남아요.',
      url: 'https://link.coupang.com/a/jrjXjvSt2q',
    },
    {
      category: 'diary',
      name: '포켓 다이어리',
      reason: '가방에 넣고 다니며 떠오른 생각을 바로 적어 두세요.',
      url: 'https://link.coupang.com/a/jrjZtGX09s',
    },
    {
      category: 'diary',
      name: '2027 플래너 세트',
      reason: '목표를 적고 하나씩 지우는 재미가 꾸준함을 만들어요.',
      url: 'https://link.coupang.com/a/jrj4dPNADA',
    },
  ],
  mood: [
    {
      category: 'mood',
      name: '달 무드등',
      reason: '달빛처럼 은은한 불빛이 잠들기 전 마음을 눕혀요.',
      url: 'https://link.coupang.com/a/jrjGw4hn0S',
    },
    {
      category: 'mood',
      name: '무드등 · 방 한 켠',
      reason: '방 한 켠의 작은 불빛이 하루의 긴장을 풀어 줘요.',
      url: 'https://link.coupang.com/a/jrj5ZqeXuK',
    },
    {
      category: 'mood',
      name: '무드등 · 저녁 무렵',
      reason: '저녁에 불을 낮추면 생각이 천천히 가라앉아요.',
      url: 'https://link.coupang.com/a/jrj7WbMdCm',
    },
    {
      category: 'mood',
      name: '무드등 · 침대 옆',
      reason: '침대 옆에 하나 두면 잠자리가 조금 더 포근해져요.',
      url: 'https://link.coupang.com/a/jrj9vX1kAe',
    },
    {
      category: 'mood',
      name: '무드등 · 책상 위',
      reason: '책 읽는 자리에 은은한 빛을 더해 보세요.',
      url: 'https://link.coupang.com/a/jrkbDA0ifk',
    },
    {
      category: 'mood',
      name: '무드등 · 창가 자리',
      reason: '겨울밤 창가에 두면 방이 한 뼘 따뜻해져요.',
      url: 'https://link.coupang.com/a/jrkedp5w1k',
    },
    {
      category: 'mood',
      name: '무드등 · 혼자인 밤',
      reason: '혼자 있는 시간이 조금 덜 적적해져요.',
      url: 'https://link.coupang.com/a/jrkgwkwmLQ',
    },
    {
      category: 'mood',
      name: '무드등 · 소원 적는 자리',
      reason: '소원을 적어 두는 자리에 따뜻한 빛 한 점을.',
      url: 'https://link.coupang.com/a/jrkiyfIko0',
    },
  ],
  diffuser: [
    {
      category: 'diffuser',
      name: '디퓨저',
      reason: '집 안 공기가 바뀌면 기분도 같이 바뀌어요.',
      url: 'https://link.coupang.com/a/jrjIPU7BBI',
    },
    {
      category: 'diffuser',
      name: '디퓨저 · 새해 첫 향',
      reason: '새해 첫 향을 정해 두면 하루의 리듬이 생겨요.',
      url: 'https://link.coupang.com/a/jrkk4QdYaW',
    },
    {
      category: 'diffuser',
      name: '디퓨저 · 손님 오는 날',
      reason: '좋아하는 향 하나가 사람을 불러 모아요.',
      url: 'https://link.coupang.com/a/jrkn2twtOe',
    },
    {
      category: 'diffuser',
      name: '디퓨저 · 기분 전환',
      reason: '마음이 무거울 때 향부터 바꿔 보세요.',
      url: 'https://link.coupang.com/a/jrkqZtIQFw',
    },
  ],
  yuja: [
    {
      category: 'yuja',
      name: '유자차',
      reason: '따뜻한 차 한 잔이 몸을 먼저 깨워요.',
      url: 'https://link.coupang.com/a/jrjM3YD4tU',
    },
  ],
  piggy: [
    {
      category: 'piggy',
      name: '저금통',
      reason: '동전 하나가 모여 연말의 여유가 돼요.',
      url: 'https://link.coupang.com/a/jrjPK2micK',
    },
    {
      category: 'piggy',
      name: '저금통 · 목표 금액',
      reason: '목표 금액을 적어 두면 저축이 조금 더 즐거워져요.',
      url: 'https://link.coupang.com/a/jrktjNkuPc',
    },
    {
      category: 'piggy',
      name: '저금통 · 눈에 보이는 습관',
      reason: '눈에 보이는 저금통 하나가 습관을 만들어요.',
      url: 'https://link.coupang.com/a/jrkv3fxiCG',
    },
  ],
  cookie: [
    {
      category: 'cookie',
      name: '포춘쿠키',
      reason: '쿠키 안쪽 쪽지 하나가 오늘의 이야깃거리가 돼요.',
      url: 'https://link.coupang.com/a/jrjSX0fsYK',
    },
  ],
};

export const PARTNERS_DISCLOSURE =
  '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.';

/** 운세 키워드 → 행운 아이템 카테고리 (운세 문구의 결에 맞춰 묶었다) */
const CATEGORY_BY_KEYWORD: Record<string, LuckyCategory> = {
  // 계획 · 성취 · 기록
  연락: 'diary',
  시작: 'diary',
  용기: 'diary',
  정리: 'diary',
  재능: 'diary',
  아이디어: 'diary',
  도전: 'diary',
  꾸준함: 'diary',
  자신감: 'diary',
  신뢰: 'diary',
  여행: 'diary',
  // 휴식 · 감성 · 소원
  기다림: 'mood',
  여유: 'mood',
  웃음: 'mood',
  집: 'mood',
  아침: 'mood',
  마음: 'mood',
  기억: 'mood',
  휴식: 'mood',
  비움: 'mood',
  행운: 'mood',
  쉼: 'mood',
  // 힐링 · 기분전환
  다정: 'diffuser',
  사랑: 'diffuser',
  표현: 'diffuser',
  전환: 'diffuser',
  // 온기 · 건강
  건강: 'yuja',
  인연: 'yuja',
  함께: 'yuja',
  가족: 'yuja',
  재회: 'yuja',
  감사: 'yuja',
  // 재물 · 금전
  결실: 'piggy',
  저축: 'piggy',
  나눔: 'piggy',
  // 오늘의 행운 · 재미
  호기심: 'cookie',
  대화: 'cookie',
  취미: 'cookie',
  관계: 'cookie',
};

/**
 * 운세 40개 전체에 아이템을 하나씩 붙인다.
 * 카테고리 안에서 라운드로빈으로 돌려 21개 링크가 고르게 노출되게 한다.
 */
function assignLuckyItems(): LuckyItem[] {
  const cursor: Record<string, number> = {};
  return FORTUNES.map((f) => {
    const category = CATEGORY_BY_KEYWORD[f.keyword] ?? 'cookie';
    const list = LUCKY_ITEMS[category];
    const i = cursor[category] ?? 0;
    cursor[category] = i + 1;
    return list[i % list.length];
  });
}

export const FORTUNE_LUCKY: LuckyItem[] = assignLuckyItems();

/** 오늘의 운세에 어울리는 행운 아이템 (운세 객체 → 아이템) */
export function luckyForFortune(fortune: Fortune): { item: LuckyItem; category: LuckyCategoryInfo } {
  let index = FORTUNES.indexOf(fortune);
  if (index < 0) index = FORTUNES.findIndex((f) => f.text === fortune.text);
  const item = FORTUNE_LUCKY[index < 0 ? 0 : index];
  return { item, category: LUCKY_CATEGORIES[item.category] };
}
