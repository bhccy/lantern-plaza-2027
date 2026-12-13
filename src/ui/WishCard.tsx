import { LANTERN_COLORS } from '../game/constants';
import type { Wish } from '../game/types';

interface Props {
  wish: Wish;
  cheered: boolean;
  sending: boolean;
  mine?: boolean;
  onCheer: () => void;
  onClose: () => void;
}

function daysAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const days = Math.floor(diff / 86_400_000);
  if (days <= 0) {
    const hours = Math.max(1, Math.floor(diff / 3_600_000));
    return `${hours}시간 전`;
  }
  return `${days}일 전`;
}

export function WishCard({ wish, cheered, sending, mine, onCheer, onClose }: Props) {
  const color = LANTERN_COLORS[wish.lanternColor];
  return (
    <div className="modal-layer modal-layer-bottom" role="presentation" onClick={onClose}>
      <div
        className="wish-card"
        role="dialog"
        aria-modal="true"
        aria-label="등불에 담긴 소원"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="wish-card-bar" style={{ background: color }} />
        <div className="wish-card-body">
          <div className="wish-card-head">
            <span className="wish-nick">
              {wish.nickname}
              {mine && <span className="mine-tag">내 등불</span>}
            </span>
            <span className="wish-time">{daysAgo(wish.createdAt)}</span>
          </div>
          <p className="wish-message">{wish.message}</p>
          <p className="wish-cheers">
            <span aria-hidden="true">🔥</span> 응원 불꽃 {wish.cheers}개
          </p>
          <div className="sheet-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              닫기
            </button>
            <button
              type="button"
              className="btn btn-flame"
              onClick={onCheer}
              disabled={cheered || sending}
              aria-label={cheered ? '이미 불꽃을 보냈어요' : '응원 불꽃 보내기'}
            >
              {cheered ? '이미 불꽃을 보냈어요' : sending ? '보내는 중…' : '🔥 응원 불꽃 보내기'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
