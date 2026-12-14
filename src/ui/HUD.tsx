import { useCallback, useEffect, useRef } from 'react';
import { HALL2_UNLOCK, ZONES, type ZoneId } from '../game/constants';

interface Props {
  demo: boolean;
  soundOn: boolean;
  remaining: number;
  /** 함께 접속한 사람 수(나 포함). null 이면 1명으로 표시한다. */
  viewers: number | null;
  /** 누적 소원 등불 수 */
  totalWishes: number;
  /** 2관이 열렸는가 */
  hall2Unlocked: boolean;
  /** 지금 서 있는 구역 */
  zone: ZoneId;
  onZone: (zone: ZoneId) => void;
  onToggleSound: () => void;
  onFortune: () => void;
  onWrite: () => void;
  onRanking: () => void;
  onMyWishes: () => void;
  /** 상단 HUD 가 화면에서 끝나는 y(px) 를 알려 준다 — 등불이 그 아래에서만 떠야 해서 */
  onHeight?: (bottomPx: number) => void;
}

export function HUD({
  demo,
  soundOn,
  remaining,
  viewers,
  totalWishes,
  hall2Unlocked,
  zone,
  onZone,
  onToggleSound,
  onFortune,
  onWrite,
  onRanking,
  onMyWishes,
  onHeight,
}: Props) {
  const people = Math.max(1, viewers ?? 1);
  const remainToHall2 = Math.max(0, HALL2_UNLOCK - totalWishes);
  const progress = Math.max(0, Math.min(1, totalWishes / HALL2_UNLOCK));

  const stackRef = useRef<HTMLDivElement | null>(null);
  const lastBottom = useRef(0);

  const measure = useCallback(() => {
    const el = stackRef.current;
    if (!el) return;
    const bottom = el.getBoundingClientRect().bottom;
    if (bottom > 0 && Math.abs(bottom - lastBottom.current) > 0.5) {
      lastBottom.current = bottom;
      onHeight?.(bottom);
    }
  }, [onHeight]);

  useEffect(() => {
    measure();
    const el = stackRef.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure]);

  return (
    <>
    <div className="hud-stack" ref={stackRef}>
      <header className="hud-top">
        <div className="hud-brand">
          <span className="brand-mark" aria-hidden="true">
            🏮
          </span>
          <div className="brand-text">
            <strong>소원 등불 광장</strong>
            <span>2027 NEW YEAR</span>
          </div>
          {demo && (
            <span className="demo-badge" title="백엔드 없이 localStorage 로 동작하는 데모 모드">
              데모 모드
            </span>
          )}
        </div>
        <div className="hud-actions">
          <button type="button" className="icon-btn" onClick={onRanking} aria-label="응원 불꽃 랭킹 보기">
            <span aria-hidden="true">🔥</span>
            <span className="icon-label">응원 랭킹</span>
          </button>
          <button type="button" className="icon-btn" onClick={onMyWishes} aria-label="내 소원 보기">
            <span aria-hidden="true">🏮</span>
            <span className="icon-label">내 소원</span>
          </button>
          <button type="button" className="icon-btn" onClick={onFortune} aria-label="오늘의 운세 보기">
            <span aria-hidden="true">🥠</span>
            <span className="icon-label">오늘의 운세</span>
          </button>
          <button
            type="button"
            className={`icon-btn ${soundOn ? 'is-on' : ''}`}
            onClick={onToggleSound}
            aria-label={soundOn ? '앰비언트 사운드 끄기' : '앰비언트 사운드 켜기'}
            aria-pressed={soundOn}
          >
            <span aria-hidden="true">{soundOn ? '🔊' : '🔇'}</span>
            <span className="icon-label">{soundOn ? '소리 켜짐' : '소리 꺼짐'}</span>
          </button>
        </div>
      </header>

      {/* 한 줄 컨텍스트 바 — 접속 인원 · 구역 전환 · 2관 진행 */}
      <div className="hud-context">
        <div
          className="hud-viewers"
          role="status"
          aria-live="polite"
          aria-label={`현재 ${people}명이 함께 소원 비는 중`}
        >
          <span aria-hidden="true">👥</span>
          <span className="hud-viewers-long">
            현재 <strong>{people}명</strong> 함께 소원 비는 중
          </span>
          <span className="hud-viewers-short">
            <strong>{people}명</strong>
          </span>
        </div>

        <div className="zone-switch" role="group" aria-label="구역 선택">
          <button
            type="button"
            className={`zone-pill ${zone === 'plaza' ? 'is-active' : ''}`}
            onClick={() => onZone('plaza')}
            aria-pressed={zone === 'plaza'}
            title={ZONES.plaza.name}
            aria-label={`${ZONES.plaza.name} 으로 이동`}
          >
            <span aria-hidden="true">🏮</span>
            <span className="zone-name-long">{ZONES.plaza.name}</span>
            <span className="zone-name-short">{ZONES.plaza.short}</span>
          </button>
          <button
            type="button"
            className={`zone-pill ${zone === 'river' ? 'is-active' : ''} ${hall2Unlocked ? '' : 'is-locked'}`}
            onClick={() => onZone('river')}
            aria-pressed={zone === 'river'}
            title={ZONES.river.name}
            aria-label={
              hall2Unlocked
                ? `${ZONES.river.name} 으로 이동`
                : `${ZONES.river.name} — 등불 ${HALL2_UNLOCK}개가 모이면 열려요`
            }
          >
            <span aria-hidden="true">{hall2Unlocked ? '🌉' : '🔒'}</span>
            <span className="zone-name-long">{ZONES.river.name}</span>
            <span className="zone-name-short">{ZONES.river.short}</span>
          </button>
        </div>

        {hall2Unlocked ? (
          <div
            className="hall-progress is-open"
            aria-label={`누적 소원 ${totalWishes}개, 2관 열림`}
            title={`누적 소원 ${totalWishes}개 · 2관 열림`}
          >
            <span aria-hidden="true">🏮</span>
            <span className="hall-progress-num">
              <strong>{totalWishes}</strong>개
            </span>
            <span className="hall-progress-hint">· 2관 열림</span>
          </div>
        ) : (
          <div
            className="hall-progress"
            aria-label={`누적 소원 ${totalWishes}개, ${remainToHall2}개 더 모이면 2관이 열려요`}
            title={`${remainToHall2}개 더 모이면 2관이 열려요`}
          >
            <span aria-hidden="true">🏮</span>
            <span className="hall-progress-num">
              <strong>{totalWishes}</strong>/{HALL2_UNLOCK}
            </span>
            <span className="hall-progress-bar" aria-hidden="true">
              <i style={{ width: `${Math.round(progress * 100)}%` }} />
            </span>
            <span className="hall-progress-hint">{remainToHall2}개 더 모이면 2관 열려요</span>
          </div>
        )}
      </div>
    </div>

      <div className="hud-bottom">
        <button type="button" className="write-btn" onClick={onWrite} aria-label="소원 쓰기 (E 또는 Space)">
          <span className="write-emoji" aria-hidden="true">
            🏮
          </span>
          <span className="write-text">
            소원 쓰기
            <small>{remaining > 0 ? `오늘 ${remaining}개 남음` : '오늘 다 썼어요'}</small>
          </span>
        </button>
      </div>
    </>
  );
}
