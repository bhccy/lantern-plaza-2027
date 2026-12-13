import { useCallback, useEffect, useState } from 'react';
import { LANTERN_COLORS } from '../game/constants';
import type { Wish } from '../game/types';
import { fetchMyWishes } from '../net/api';
import { MiniAvatar } from './MiniAvatar';

interface Props {
  deviceId: string;
  liveCheers: Record<string, number>;
  remaining: number;
  onPick: (wish: Wish) => void;
  onClose: () => void;
  onWrite: () => void;
}

function when(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const hours = Math.floor(diff / 3_600_000);
  if (hours < 1) return '방금 전';
  if (hours < 24) return `${hours}시간 전`;
  return `${Math.floor(hours / 24)}일 전`;
}

export function MyWishesModal({ deviceId, liveCheers, remaining, onPick, onClose, onWrite }: Props) {
  const [list, setList] = useState<Wish[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setList(await fetchMyWishes(deviceId));
    } catch {
      setError('내 소원을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
    }
  }, [deviceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = (list ?? []).map((w) => ({ ...w, cheers: Math.max(w.cheers, liveCheers[w.id] ?? 0) }));
  const totalCheers = rows.reduce((sum, w) => sum + w.cheers, 0);

  return (
    <div className="modal-layer" role="presentation" onClick={onClose}>
      <div
        className="panel-card my-wishes-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="my-wishes-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-head">
          <div>
            <h2 id="my-wishes-title" className="panel-title">
              🏮 내 소원
            </h2>
            <p className="panel-sub">
              이 기기에서 띄운 등불 {rows.length}개 · 받은 응원 불꽃 <strong>{totalCheers}개</strong>
            </p>
          </div>
          <button type="button" className="close-x" onClick={onClose} aria-label="내 소원 닫기">
            ✕
          </button>
        </div>

        {!list && !error && <p className="panel-note">불러오는 중…</p>}
        {error && (
          <div className="panel-empty">
            <p>{error}</p>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => void load()}>
              다시 시도
            </button>
          </div>
        )}
        {list && rows.length === 0 && (
          <div className="panel-empty">
            <p>이 기기에서 띄운 소원이 아직 없어요.</p>
            <button type="button" className="btn btn-primary btn-small" onClick={onWrite}>
              첫 소원 등불 띄우기
            </button>
          </div>
        )}

        {rows.length > 0 && (
          <ul className="my-wish-list">
            {rows.map((wish) => (
              <li key={wish.id}>
                <button
                  type="button"
                  className="my-wish-row"
                  onClick={() => onPick(wish)}
                  aria-label={`내 소원: ${wish.message}, 응원 불꽃 ${wish.cheers}개`}
                >
                  <MiniAvatar
                    gender={wish.avatarGender}
                    avatarSeed={wish.avatarSeed}
                    lanternColor={wish.lanternColor}
                    size={38}
                  />
                  <span className="my-wish-body">
                    <span className="my-wish-text">{wish.message}</span>
                    <span className="my-wish-meta">
                      <span className="rank-dot" style={{ background: LANTERN_COLORS[wish.lanternColor] }} />
                      {when(wish.createdAt)}
                    </span>
                  </span>
                  <span className="my-wish-cheers">
                    <span aria-hidden="true">🔥</span>
                    {wish.cheers}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="panel-foot">
          <p className="panel-note">
            {remaining > 0 ? `오늘 ${remaining}개 더 띄울 수 있어요.` : '오늘은 3개를 다 띄웠어요. 내일 다시 만나요.'}
          </p>
          {remaining > 0 && (
            <button type="button" className="btn btn-primary btn-small" onClick={onWrite}>
              소원 쓰기
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
