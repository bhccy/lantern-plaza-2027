import type { LanternColorKey, HatKey, GenderKey } from './constants';

/** 입장 모달에서 정하는 내 프로필 */
export interface Profile {
  nickname: string;
  /** 치비 캐릭터 성별 — 헤어·눈·볼·입 모양이 달라진다 */
  gender: GenderKey;
  bodyColor: string;
  coatColor: string;
  hat: HatKey;
  lanternColor: LanternColorKey;
  /** 아바타 결정론 시드(0~999) — 서버 스키마의 avatar_seed */
  avatarSeed: number;
}

/** 서버·데모 공통 소원 데이터 */
export interface Wish {
  id: string;
  nickname: string;
  message: string;
  lanternColor: LanternColorKey;
  avatarSeed: number;
  /** 소원을 올린 사람의 캐릭터 성별 (랭킹·카드 아바타) */
  avatarGender: GenderKey;
  /** 0~1 정규화 좌표 (0 = 왼쪽/위) */
  x: number;
  y: number;
  cheers: number;
  createdAt: string;
  mine?: boolean;
}

/** 화면에 떠 있는 등불 엔티티 */
export interface Lantern {
  wish: Wish;
  id: string;
  worldX: number;
  skyY: number;
  bobAmp: number;
  bobPeriod: number;
  driftAmp: number;
  driftPeriod: number;
  phase: number;
  sizeScale: number;
  /** 매 프레임 계산되는 화면 좌표(CSS px) */
  sx: number;
  sy: number;
  radius: number;
  visible: boolean;
  cheerFlash: number; // 0~1, 불꽃을 받았을 때 0.4초 밝아짐
}

export interface Spark {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface Footprint {
  active: boolean;
  x: number;
  y: number;
  born: number;
  left: boolean;
}

export interface MoveInput {
  x: number;
  y: number;
}
