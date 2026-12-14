import { useEffect, useRef, useState } from 'react';
import { CHAT_LIMITS, QUICK_PHRASES } from '../game/constants';

export type ChatSendResult = 'ok' | 'empty' | 'blocked' | 'cooldown' | 'offline';

interface Props {
  /** 지금 응원·위로 존 안에 있는가 */
  inZone: boolean;
  onSend: (text: string) => ChatSendResult;
}

const RESULT_MESSAGE: Record<Exclude<ChatSendResult, 'ok'>, string> = {
  empty: '한마디를 적어 주세요.',
  blocked: '비속어나 광고 문구는 보낼 수 없어요.',
  cooldown: '조금 천천히 보내 주세요 (1.6초).',
  offline: '연결이 잠시 끊겨 다른 사람에게는 안 보일 수 있어요.',
};

/** 화면 아래 「💬 한마디」 — 빠른 문구 4개 + 직접 입력(최대 24자) */
export function ChatDock({ inZone, onSend }: Props) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [flash, setFlash] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const flashTimer = useRef(0);

  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  const notify = (message: string): void => {
    setFlash(message);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(null), 2200);
  };

  const send = (raw: string): void => {
    const result = onSend(raw);
    if (result === 'ok') {
      setText('');
      setSentAt(Date.now());
      // 방금 띄운 말풍선이 가려지지 않도록 창을 닫는다
      setOpen(false);
      return;
    }
    notify(RESULT_MESSAGE[result]);
  };

  return (
    <div className={`chat-dock ${open ? 'is-open' : ''}`}>
      {open && (
        <div className="chat-panel" role="dialog" aria-label="응원·위로 한마디 보내기">
          <div className="chat-head">
            <strong>
              <span aria-hidden="true">💬</span> 응원·위로 한마디
            </strong>
            <button type="button" className="chat-close" onClick={() => setOpen(false)} aria-label="한마디 창 닫기">
              ✕
            </button>
          </div>
          <p className="chat-hint">
            {inZone
              ? '모닥불 앞에 모인 사람들의 머리 위로 말풍선이 떠요.'
              : '지금은 존 밖이에요. 광장 어디서나 보낼 수 있어요.'}
          </p>

          <div className="chat-quick">
            {QUICK_PHRASES.map((phrase) => (
              <button key={phrase} type="button" className="chat-chip" onClick={() => send(phrase)}>
                {phrase}
              </button>
            ))}
          </div>

          <form
            className="chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              send(text);
              inputRef.current?.focus();
            }}
          >
            <input
              ref={inputRef}
              type="text"
              value={text}
              maxLength={CHAT_LIMITS.maxLength}
              placeholder="따뜻한 한마디 (최대 24자)"
              aria-label="한마디 입력"
              onChange={(e) => setText(e.target.value)}
            />
            <button type="submit" className="chat-send" aria-label="한마디 보내기">
              보내기
            </button>
          </form>
          <div className="chat-meta">
            <span>
              {text.length}/{CHAT_LIMITS.maxLength}자
            </span>
            {flash ? (
              <span className="chat-flash" role="alert">
                {flash}
              </span>
            ) : (
              <span className="chat-cd">{sentAt ? '말풍선을 띄웠어요 ✓' : '1.6초에 한 번 보낼 수 있어요'}</span>
            )}
          </div>
        </div>
      )}

      <button
        type="button"
        className={`chat-toggle ${open ? 'is-open' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? '한마디 창 닫기' : '응원·위로 한마디 보내기'}
        aria-expanded={open}
      >
        <span aria-hidden="true">💬</span>
        <span className="chat-toggle-label">한마디</span>
      </button>
    </div>
  );
}
