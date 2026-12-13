import { useCallback, useEffect, useState } from 'react';
import { LANTERN_COLORS } from '../game/constants';
import type { Wish } from '../game/types';
import { fetchRanking } from '../net/api';
import { MiniAvatar } from './MiniAvatar';

interface Props {
  /** 실시간으로 갱신된 불꽃 수 (id → cheers) */
  liveCheers: Record<string, number>;
  onPick: (wish: Wish) => void;
  onClose: () => void;
}

const MEDALS = ['🥇', '🥈', '🥉'];

export function RankingModal({ liveCheers, onPick, onClose }: Props) {
  const [list, setList] = useState<Wish[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setList(await fetchRanking(20));
    } catch {
      setError('랭킹을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = (list ?? [])
    .map((w) => ({ ...w, cheers: Math.max(w.cheers, liveCheers[w.id] ?? 0) }))
    .sort((a, b) => b.cheers - a.cheers || (a.createdAt < b.createdAt ? -1 : 1));

  return (
    <div className="modal-layer" role="presentation" onClick={onClose}>
      <div
        className="panel-card ranking-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ranking-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-head">
          <div>
            <h2 id="ranking-title" className="panel-title">
              🔥 응원 불꽃 랭킹
            </h2>
            <p className="panel-sub">불꽃을 가장 많이 받은 소원 TOP 20</p>
          </div>
          <button type="button" className="close-x" onClick={onClose} aria-label="랭킹 닫기">
            ✕
          </button>
        </div>

        {!list && !error && <p className="panel-note">랭킹을 불러오는 중…</p>}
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
            <p>아직 불꽃을 받은 소원이 없어요.</p>
            <p className="panel-note">첫 등불을 띄우고 응원을 모아 보세요.</p>
          </div>
        )}

        {rows.length > 0 && (
          <ol className="rank-list">
            {rows.map((wish, i) => {
              const cheers = wish.cheers;
              return (
                <li key={wish.id}>
                  <button
                    type="button"
                    className={`rank-row ${i < 3 ? 'is-top' : ''}`}
                    onClick={() => onPick(wish)}
                    aria-label={`${i + 1}위 ${wish.nickname}의 소원, 응원 불꽃 ${cheers}개 — 소원 읽기`}
                  >
                    <span className="rank-badge" aria-hidden="true">
                      {MEDALS[i] ?? i + 1}
                    </span>
                    <MiniAvatar
                      gender={wish.avatarGender}
                      avatarSeed={wish.avatarSeed}
                      lanternColor={wish.lanternColor}
                      size={40}
                    />
                    <span className="rank-body">
                      <span className="rank-nick">
                        <span className="rank-dot" style={{ background: LANTERN_COLORS[wish.lanternColor] }} />
                        {wish.nickname}
                      </span>
                      <span className="rank-message">{wish.message}</span>
                    </span>
                    <span className="rank-cheers">
                      <span aria-hidden="true">🔥</span>
                      {cheers}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}

        <p className="panel-note rank-footnote">행을 누르면 그 소원을 읽고 응원 불꽃을 보낼 수 있어요.</p>
      </div>
    </div>
  );
}
