import { useEffect, useRef } from 'react';
import { BODY_TONES, COAT_TONES, HATS } from '../game/constants';
import type { GenderKey, LanternColorKey } from '../game/constants';
import type { Profile } from '../game/types';
import { drawAvatar } from '../game/renderer';

interface Props {
  gender: GenderKey;
  avatarSeed: number;
  lanternColor: LanternColorKey;
  size?: number;
  className?: string;
}

/** 랭킹·내 소원 목록용 작은 아바타 — 시드로 살색·코트·모자를 결정론적으로 고른다 */
export function MiniAvatar({ gender, avatarSeed, lanternColor, size = 42, className }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const seed = Math.abs(avatarSeed || 0);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const scale = (size * 0.9) / 94;
    const profile: Profile = {
      nickname: '',
      gender,
      bodyColor: BODY_TONES[seed % 6].hex,
      coatColor: COAT_TONES[seed % COAT_TONES.length].hex,
      hat: HATS[seed % HATS.length].key,
      lanternColor,
      avatarSeed: seed,
    };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    drawAvatar(ctx, size / 2, size * 0.94, scale, profile, 0.6, false, 0, { reducedMotion: true });
  }, [gender, seed, lanternColor, size]);

  return (
    <canvas
      ref={ref}
      className={`mini-avatar ${className ?? ''}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}
