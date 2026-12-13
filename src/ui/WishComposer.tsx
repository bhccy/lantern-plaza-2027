import { useEffect, useRef, useState } from 'react';
import { LIMITS } from '../game/constants';
import { validateMessage } from '../lib/profanity';

interface Props {
  remaining: number;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (message: string) => void;
}

const QUICK_CHIPS = ['건강하게', '이직 성공', '가족 모두 무탈하게', '빚 없이', '여행 한 번'];

export function WishComposer({ remaining, submitting, error, onClose, onSubmit }: Props) {
  const [message, setMessage] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const t = window.setTimeout(() => ref.current?.focus(), 160);
    return () => window.clearTimeout(t);
  }, []);

  const count = message.trim().length;
  // 입력하는 즉시 금칙어 검사 (서버 검사와 같은 규칙의 1차 검사)
  const live = count >= LIMITS.messageMin ? validateMessage(message) : null;
  const liveError = live && !live.ok ? live.message : null;
  const canSubmit =
    count >= LIMITS.messageMin && count <= LIMITS.messageMax && remaining > 0 && !submitting && !liveError;

  const addChip = (chip: string) => {
    setMessage((prev) => {
      const next = prev.trim() ? `${prev.trim()} ${chip}` : chip;
      return next.slice(0, LIMITS.messageMax);
    });
    ref.current?.focus();
  };

  return (
    <div className="modal-layer modal-layer-bottom" role="presentation" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="composer-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-grip" aria-hidden="true" />
        <h2 id="composer-title" className="sheet-title">
          2027년, 어떤 한 해가 되길 바라나요?
        </h2>

        <textarea
          ref={ref}
          className="wish-textarea"
          value={message}
          maxLength={LIMITS.messageMax}
          rows={3}
          placeholder="예: 올해는 매일 30분씩 걸을 수 있으면 좋겠어요."
          onChange={(e) => setMessage(e.target.value)}
          aria-label="소원 내용 (2~60자)"
        />
        <div className="composer-meta">
          <span className="counter">
            {count}/{LIMITS.messageMax}
          </span>
          <span className="remaining">
            {remaining > 0 ? `오늘 ${remaining}개 남음` : '오늘은 더 띄울 수 없어요'}
          </span>
        </div>

        <div className="chip-row chip-row-wrap">
          {QUICK_CHIPS.map((chip) => (
            <button key={chip} type="button" className="chip" onClick={() => addChip(chip)}>
              {chip}
            </button>
          ))}
        </div>

        <p className="hint-text">하루에 3개까지 띄울 수 있어요.</p>
        {(liveError || error) && <p className="error-text">{liveError ?? error}</p>}

        <div className="sheet-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            취소
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canSubmit}
            onClick={() => onSubmit(message.trim())}
          >
            {submitting ? '띄우는 중…' : '등불 띄우기'}
          </button>
        </div>
      </div>
    </div>
  );
}
