import { useEffect, useRef, useState } from 'react';
import { BODY_TONES, COAT_TONES, GENDERS, HATS, LANTERN_COLOR_KEYS, LANTERN_COLORS } from '../game/constants';
import type { GenderKey, HatKey, LanternColorKey } from '../game/constants';
import type { Profile } from '../game/types';
import { drawAvatar } from '../game/renderer';
import { DEFAULT_PROFILE, randomAnonymousNickname, randomAvatarSeed } from '../lib/device';
import { validateNickname } from '../lib/profanity';

interface Props {
  initial: Profile | null;
  onEnter: (profile: Profile) => void;
}

function AvatarPreview({ profile }: { profile: Profile }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = 96 * dpr;
    canvas.height = 96 * dpr;
    let raf = 0;
    let t = 0;
    const draw = () => {
      t += 0.016;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, 96, 96);
      drawAvatar(ctx, 48, 90, 0.94, profile, t, false, 0, { reducedMotion: false });
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [profile]);
  return <canvas ref={ref} className="avatar-preview" width={96} height={96} aria-label="아바타 미리보기" />;
}

export function EntryModal({ initial, onEnter }: Props) {
  const [nickname, setNickname] = useState(initial?.nickname ?? '');
  const [gender, setGender] = useState<GenderKey>(initial?.gender ?? 'female');
  const [bodyColor, setBodyColor] = useState(initial?.bodyColor ?? DEFAULT_PROFILE.bodyColor);
  const [coatColor, setCoatColor] = useState(initial?.coatColor ?? DEFAULT_PROFILE.coatColor);
  const [hat, setHat] = useState<HatKey>(initial?.hat ?? 'beanie');
  const [lanternColor, setLanternColor] = useState<LanternColorKey>(initial?.lanternColor ?? 'amber');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = window.setTimeout(() => inputRef.current?.focus(), 320);
    return () => window.clearTimeout(t);
  }, []);

  // 모달 포커스 트랩
  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const nodes = el.querySelectorAll<HTMLElement>(
        'button, input, textarea, [href], select, [tabindex]:not([tabindex="-1"])',
      );
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    el.addEventListener('keydown', onKeyDown);
    return () => el.removeEventListener('keydown', onKeyDown);
  }, []);

  const profile: Profile = { nickname, gender, bodyColor, coatColor, hat, lanternColor, avatarSeed: initial?.avatarSeed ?? 0 };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = nickname.trim() || randomAnonymousNickname();
    const check = validateNickname(name);
    if (!check.ok) {
      setError(check.message);
      return;
    }
    onEnter({ ...profile, nickname: name, avatarSeed: randomAvatarSeed() });
  };

  return (
    <div className="modal-layer" role="presentation">
      <div className="entry-card" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="entry-title">
        <p className="eyebrow">2027 NEW YEAR · LANTERN PLAZA</p>
        <h1 id="entry-title" className="entry-title">
          2027년 새해, 소원 등불 광장
        </h1>
        <p className="entry-sub">이름만 정하면 바로 들어갈 수 있어요.</p>

        <form onSubmit={submit} className="entry-form">
          <label className="field">
            <span className="field-label">닉네임</span>
            <input
              ref={inputRef}
              className="text-input"
              type="text"
              value={nickname}
              maxLength={12}
              placeholder="예: 겨울나그네 (비우면 익명)"
              onChange={(e) => {
                const value = e.target.value;
                setNickname(value);
                const check = value.trim() ? validateNickname(value) : null;
                setError(check && !check.ok ? check.message : null);
              }}
              aria-label="닉네임 (1~12자)"
            />
          </label>

          <div className="entry-row">
            <div className="entry-preview">
              <AvatarPreview profile={profile} />
            </div>
            <div className="entry-options">
              <div className="option-group">
                <span className="field-label">캐릭터</span>
                <div className="chip-row gender-row" role="group" aria-label="캐릭터 성별 고르기">
                  {GENDERS.map((g) => (
                    <button
                      key={g.key}
                      type="button"
                      className={`chip gender-chip ${gender === g.key ? 'is-on' : ''}`}
                      onClick={() => setGender(g.key)}
                      aria-pressed={gender === g.key}
                      aria-label={`캐릭터 ${g.label}`}
                    >
                      <span aria-hidden="true">{g.emoji}</span> {g.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="option-group">
                <span className="field-label">모자</span>
                <div className="chip-row">
                  {HATS.map((h) => (
                    <button
                      key={h.key}
                      type="button"
                      className={`chip ${hat === h.key ? 'is-on' : ''}`}
                      onClick={() => setHat(h.key)}
                      aria-pressed={hat === h.key}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>
              <p className="entry-hint">성별에 따라 머리·눈매·볼터치가 달라져요. 코트와 살색은 아래에서 골라 보세요.</p>
            </div>
          </div>

          <div className="option-group">
            <span className="field-label">
              코트 · <em className="field-value">{toneLabel(COAT_TONES, coatColor)}</em>
            </span>
            <div className="swatch-grid" role="group" aria-label="코트 색 고르기">
              {COAT_TONES.map((t) => (
                <button
                  key={t.hex}
                  type="button"
                  className={`swatch ${coatColor === t.hex ? 'is-on' : ''}`}
                  style={{ background: t.hex }}
                  onClick={() => setCoatColor(t.hex)}
                  aria-label={`코트 색 ${t.label}`}
                  title={t.label}
                  aria-pressed={coatColor === t.hex}
                />
              ))}
            </div>
          </div>

          <div className="option-group">
            <span className="field-label">
              살색 · <em className="field-value">{toneLabel(BODY_TONES, bodyColor)}</em>
            </span>
            <div className="swatch-grid swatch-grid--4" role="group" aria-label="살색 고르기">
              {BODY_TONES.map((t) => (
                <button
                  key={t.hex}
                  type="button"
                  className={`swatch ${bodyColor === t.hex ? 'is-on' : ''}`}
                  style={{ background: t.hex }}
                  onClick={() => setBodyColor(t.hex)}
                  aria-label={`살색 ${t.label}`}
                  title={t.label}
                  aria-pressed={bodyColor === t.hex}
                />
              ))}
            </div>
          </div>

          <div className="option-group">
            <span className="field-label">내 등불 색</span>
            <div className="lantern-row">
              {LANTERN_COLOR_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`lantern-swatch ${lanternColor === key ? 'is-on' : ''}`}
                  style={{ ['--lc' as string]: LANTERN_COLORS[key] }}
                  onClick={() => setLanternColor(key)}
                  aria-label={`등불 색 ${key}`}
                  aria-pressed={lanternColor === key}
                >
                  <span className="lantern-dot" />
                  <span className="lantern-name">{keyName(key)}</span>
                </button>
              ))}
            </div>
          </div>

          {error && <p className="error-text">{error}</p>}

          <button type="submit" className="btn btn-primary btn-wide">
            광장으로 들어가기
          </button>
          <p className="fineprint">남긴 소원은 누구나 볼 수 있어요. 개인정보는 쓰지 마세요.</p>
        </form>
      </div>
    </div>
  );
}

function toneLabel(tones: { hex: string; label: string }[], hex: string): string {
  return tones.find((t) => t.hex === hex)?.label ?? '기본';
}

function keyName(key: LanternColorKey): string {
  return { amber: '앰버', rose: '로즈', jade: '제이드', azure: '아주르', violet: '바이올렛' }[key];
}
