import { useState } from 'react';
import { drawShareCard, downloadShareCard, xShareUrl, type ShareCardOptions } from '../share/drawShareCard';
import { gameStore } from '../game/store';

interface Props {
  mode: 'wish' | 'fortune';
  nickname: string;
  lanternColor: string;
  message?: string;
  fortune?: { text: string; keyword: string };
  cheerCount?: number;
  label?: string;
  disabled?: boolean;
}

export function ShareCardButton(props: Props) {
  const [busy, setBusy] = useState(false);
  const [lastUrl, setLastUrl] = useState<string | null>(null);

  const options: ShareCardOptions = {
    mode: props.mode,
    nickname: props.nickname,
    lanternColor: props.lanternColor,
    message: props.message,
    fortune: props.fortune,
    cheerCount: props.cheerCount,
  };

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const blob = await drawShareCard(options);
      const { downloaded, url } = downloadShareCard(blob, props.nickname);
      setLastUrl(url);
      gameStore.showToast(
        downloaded
          ? '인증샷을 저장했어요. 이미지 저장 후 인스타에 올려 주세요.'
          : '아래 링크를 길게 눌러 이미지를 저장해 주세요.',
      );
    } catch {
      gameStore.showToast('인증샷을 만들지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="share-actions">
      <button
        type="button"
        className="btn btn-primary"
        onClick={save}
        disabled={props.disabled || busy}
        aria-label="인증샷 PNG(1080x1350) 저장"
      >
        {busy ? '만드는 중…' : props.label ?? '인증샷 저장'}
      </button>
      <a
        className="btn btn-ghost btn-small"
        href={xShareUrl(
          props.mode === 'fortune' && props.fortune
            ? `2027년 소원 등불 광장에서 오늘의 운세를 뽑았어요. "${props.fortune.text}"`
            : `2027년 소원 등불 광장에 소원을 띄웠어요. "${props.message ?? ''}"`,
        )}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="X(트위터)로 공유"
      >
        X로 공유
      </a>
      {lastUrl && (
        <a className="link-small" href={lastUrl} target="_blank" rel="noopener noreferrer" download>
          방금 만든 이미지 다시 열기
        </a>
      )}
    </div>
  );
}
