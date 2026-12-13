interface Props {
  demo: boolean;
  soundOn: boolean;
  remaining: number;
  /** 함께 접속한 사람 수(나 포함). null 이면 표시하지 않는다(데모 모드). */
  viewers: number | null;
  onToggleSound: () => void;
  onFortune: () => void;
  onWrite: () => void;
  onRanking: () => void;
  onMyWishes: () => void;
}

export function HUD({ demo, soundOn, remaining, viewers, onToggleSound, onFortune, onWrite, onRanking, onMyWishes }: Props) {
  return (
    <>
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

      {viewers !== null && viewers >= 2 && (
        <div className="hud-viewers" role="status" aria-live="polite" aria-label={`함께 접속한 사람 ${viewers}명`}>
          <span aria-hidden="true">👥</span>
          <strong>{viewers}명</strong> 함께 보는 중
        </div>
      )}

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
