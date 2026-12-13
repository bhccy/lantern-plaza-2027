export interface Fortune {
  text: string;
  keyword: string;
}

/** 한 줄 운세 40개 — 짧고 따뜻한 말투 */
export const FORTUNES: Fortune[] = [
  { text: '미뤄 둔 연락 하나가 새해의 문을 열어 줄 거예요.', keyword: '연락' },
  { text: '작은 시작이 큰 흐름을 만드는 해예요. 오늘 한 걸음이면 충분해요.', keyword: '시작' },
  { text: '마음먹은 일은 생각보다 빨리 자리를 잡아요.', keyword: '용기' },
  { text: '겨울이 지나면 반드시 따뜻한 자리가 와요.', keyword: '기다림' },
  { text: '오래 참아 온 일이 조용히 결실을 맺어요.', keyword: '결실' },
  { text: '당신의 다정함이 어딘가에서 이미 누군가를 살리고 있어요.', keyword: '다정' },
  { text: '낯선 길로 한 번 돌아가 보세요. 좋은 사람을 만나요.', keyword: '인연' },
  { text: '올해는 몸이 먼저 반응할 거예요. 잘 먹고 잘 걷는 게 답이에요.', keyword: '건강' },
  { text: '아껴 둔 말이 있다면 지금이 그때예요.', keyword: '표현' },
  { text: '돈보다 순서가 먼저예요. 정리 한 번이 한 해를 편하게 해요.', keyword: '정리' },
  { text: '손이 가는 일이 재능이에요. 자주 하는 쪽으로 가 보세요.', keyword: '재능' },
  { text: '누군가에게 배운 것을 오늘 한 번 써 보세요. 두 배가 되어 돌아와요.', keyword: '나눔' },
  { text: '새벽에 떠오른 생각을 적어 두세요. 그게 올해의 씨앗이에요.', keyword: '아이디어' },
  { text: '급하게 가지 않아도 돼요. 당신의 속도가 맞는 속도예요.', keyword: '여유' },
  { text: '한 번 웃어 둔 자리가 사람을 데려와요.', keyword: '웃음' },
  { text: '집 안의 작은 변화 하나가 마음을 크게 바꿔요.', keyword: '집' },
  { text: '돌아온 인연이 있어요. 반가운 마음으로 맞아 주세요.', keyword: '재회' },
  { text: '아침 햇살을 5분만 쬐어도 하루가 달라져요.', keyword: '아침' },
  { text: '당신이 미룬 그 일은 생각보다 어렵지 않아요.', keyword: '도전' },
  { text: '말수보다 표정이 먼저 통하는 한 해예요.', keyword: '마음' },
  { text: '작은 저축 하나가 연말에 큰 위로가 돼요.', keyword: '저축' },
  { text: '좋아하는 노래를 다시 들어 보세요. 그때의 용기가 돌아와요.', keyword: '기억' },
  { text: '여행은 멀리 가지 않아도 시작돼요. 한 정거장이면 충분해요.', keyword: '여행' },
  { text: '당신을 아끼는 사람이 생각보다 가까이 있어요.', keyword: '사랑' },
  { text: '새로운 이름 하나를 외우면 세계가 조금 넓어져요.', keyword: '호기심' },
  { text: '고맙다는 말을 먼저 하는 쪽이 올해 이겨요.', keyword: '감사' },
  { text: '잠을 충분히 자면 답이 보여요. 오늘은 일찍 누워요.', keyword: '휴식' },
  { text: '버리지 못한 물건 하나를 정리하면 마음이 가벼워져요.', keyword: '비움' },
  { text: '당신의 이야기를 들어 줄 사람이 곧 나타나요.', keyword: '대화' },
  { text: '올해의 행운은 익숙한 길이 아니라 한 칸 옆에 있어요.', keyword: '행운' },
  { text: '천천히 걷는 사람이 결국 멀리 가요.', keyword: '꾸준함' },
  { text: '첫 마디를 건네면 두 번째는 저절로 와요.', keyword: '용기' },
  { text: '요리 한 번이 사람을 부르는 초대장이 돼요.', keyword: '함께' },
  { text: '당신의 하루에 작은 침묵이 필요해요. 3분이면 좋아요.', keyword: '쉼' },
  { text: '잊고 있던 취미를 다시 꺼내면 새해가 반겨 줄 거예요.', keyword: '취미' },
  { text: '한 번의 거절이 더 좋은 자리로 데려다줘요.', keyword: '전환' },
  { text: '당신은 생각보다 많은 것을 이미 해냈어요.', keyword: '자신감' },
  { text: '오늘 만난 사람에게 이름을 기억해 주세요. 오래 갑니다.', keyword: '관계' },
  { text: '작은 약속을 지키는 습관이 운을 데려와요.', keyword: '신뢰' },
  { text: '새해의 첫 웃음은 꼭 가족과 나누게 될 거예요.', keyword: '가족' },
];

/** hash(dateKST + deviceId) 로 그날의 운세를 결정한다 */
export function pickFortune(hashValue: number): Fortune {
  return FORTUNES[hashValue % FORTUNES.length];
}
