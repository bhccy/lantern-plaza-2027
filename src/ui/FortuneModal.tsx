import { useEffect, useState } from 'react';
import { FORTUNE } from '../game/constants';
import type { Fortune } from '../share/fortunes';
import { PARTNERS_DISCLOSURE, luckyForFortune } from '../share/luckyItems';
import { ShareCardButton } from './ShareCardButton';

interface Props {
  nickname: string;
  lanternColor: string;
  fortune: Fortune;
  already: boolean;
  onClose: () => void;
}

export function FortuneModal({ nickname, lanternColor, fortune, already, onClose }: Props) {
  const [revealed, setRevealed] = useState(already);
  const { item: luckyItem, category: luckyCategory } = luckyForFortune(fortune);

  useEffect(() => {
    if (already) return;
    const t = window.setTimeout(() => setRevealed(true), FORTUNE.revealMs);
    return () => window.clearTimeout(t);
  }, [already]);

  return (
    <div className="modal-layer" role="presentation" onClick={onClose}>
      <div
        className="fortune-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="fortune-title"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="eyebrow">오늘의 운세 · 2027</p>
        <div className={`cookie ${revealed ? 'is-open' : ''}`} aria-hidden="true">
          <span className="cookie-half cookie-left" />
          <span className="cookie-half cookie-right" />
          <span className="cookie-paper" />
        </div>

        <h2 id="fortune-title" className="fortune-title">
          {revealed ? fortune.text : '쿠키가 갈라지고 있어요…'}
        </h2>
        {revealed && (
          <p className="fortune-keyword" style={{ color: lanternColor }}>
            오늘의 소원 키워드 · {fortune.keyword}
          </p>
        )}

        {revealed && (
          <section className="lucky" aria-labelledby="lucky-title">
            <p className="lucky-head">
              <span className="lucky-dot" style={{ background: luckyCategory.color }} aria-hidden="true" />
              <span id="lucky-title" className="lucky-title">
                오늘의 행운 아이템
              </span>
              <span className="lucky-theme">{luckyCategory.label}</span>
            </p>
            <p className="lucky-name">{luckyItem.name}</p>
            <p className="lucky-reason">{luckyItem.reason}</p>
            <a
              className="lucky-cta"
              href={luckyItem.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${luckyItem.name} 쿠팡에서 구경하기 (새 창)`}
            >
              쿠팡에서 구경하기
              <span className="lucky-cta-arrow" aria-hidden="true">
                ↗
              </span>
            </a>
            <p className="lucky-disclosure">{PARTNERS_DISCLOSURE}</p>
          </section>
        )}

        <div className="fortune-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            닫기
          </button>
          <ShareCardButton
            mode="fortune"
            nickname={nickname}
            lanternColor={lanternColor}
            fortune={fortune}
            label="인증샷 저장"
            disabled={!revealed}
          />
        </div>
        <p className="fineprint">운세는 하루에 한 번, 기기 기준으로 정해져요. 내일 다시 만나요.</p>
      </div>
    </div>
  );
}
