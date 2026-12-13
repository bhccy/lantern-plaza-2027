import { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine } from './game/engine';
import { AmbientAudio } from './game/audio';
import { gameStore, useUi } from './game/store';
import { HUD } from './ui/HUD';
import { Joystick } from './ui/Joystick';
import { Toast } from './ui/Toast';
import { EntryModal } from './ui/EntryModal';
import { WishComposer } from './ui/WishComposer';
import { WishCard } from './ui/WishCard';
import { FortuneModal } from './ui/FortuneModal';
import { RankingModal } from './ui/RankingModal';
import { MyWishesModal } from './ui/MyWishesModal';
import { ShareCardButton } from './ui/ShareCardButton';
import {
  DEFAULT_PROFILE,
  getDeviceId,
  loadProfile,
  loadSoundPref,
  saveProfile,
  saveSoundPref,
  todayKST,
} from './lib/device';
import { LANTERN_COLORS, STORAGE_KEYS, WORLD } from './game/constants';
import type { Profile, Wish } from './game/types';
import { cheerWish, createWish, fetchMyCheers, fetchWishes, WishError } from './net/api';
import { PlazaPresence, subscribeNewWishes } from './net/presence';
import { isDemoMode } from './lib/supabase';
import { hashString } from './game/random';
import { pickFortune } from './share/fortunes';
import type { Fortune } from './share/fortunes';

const deviceId = getDeviceId();

export default function App() {
  const ui = useUi();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const audioRef = useRef<AmbientAudio | null>(null);

  const [composerOpen, setComposerOpen] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [selectedWish, setSelectedWish] = useState<Wish | null>(null);
  const [cheering, setCheering] = useState(false);
  const [fortuneOpen, setFortuneOpen] = useState(false);
  const [rankingOpen, setRankingOpen] = useState(false);
  const [myWishesOpen, setMyWishesOpen] = useState(false);
  const [fortune, setFortune] = useState<Fortune | null>(null);
  const [fortuneAlready, setFortuneAlready] = useState(false);
  const [myWish, setMyWish] = useState<Wish | null>(null);

  const remaining = Math.max(0, 3 - ui.myTodayCount);

  // ── 엔진 준비 ───────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const stored = loadProfile();
    const startProfile: Profile = stored ?? {
      ...DEFAULT_PROFILE,
      nickname: '',
      bodyColor: '#F2C6A0',
      lanternColor: 'amber',
    };

    const soundPref = loadSoundPref();
    const audio = new AmbientAudio();
    audioRef.current = audio;

    const engine = new GameEngine(
      canvas,
      audio,
      {
        onLanternClick: (lantern) => {
          setSelectedWish(lantern.wish);
        },
        onInteract: () => {
          const snapshot = gameStore.getSnapshot();
          if (3 - snapshot.myTodayCount <= 0) {
            gameStore.showToast('오늘은 3개까지 띄울 수 있어요. 내일 다시 만나요.');
            return;
          }
          setComposerOpen(true);
        },
        onSoundToggle: () => {
          const on = audio.toggle();
          saveSoundPref(on);
          gameStore.set({ soundOn: on });
        },
        onEscape: () => {
          setSelectedWish(null);
          setComposerOpen(false);
          setFortuneOpen(false);
          setRankingOpen(false);
          setMyWishesOpen(false);
          setMyWish(null);
        },
        onToast: (message) => gameStore.showToast(message),
        onLaunchDone: () => {
          gameStore.showToast('다른 사람 등불을 눌러 소원을 읽고 불꽃을 쏠 수 있어요.', 4200);
        },
        onFpsLow: () => {
          /* 저사양 자동 감소: 별·눈 파티클 50% */
        },
      },
      startProfile,
    );
    engineRef.current = engine;
    engine.setBlocked(true);
    engine.start();

    gameStore.set({
      demo: isDemoMode,
      soundOn: soundPref,
      profile: stored,
    });

    const onVisibility = () => audio.handleVisibility(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);

    let cancelled = false;
    (async () => {
      try {
        const list = await fetchWishes(200, deviceId);
        if (cancelled) return;
        engine.setWishes(list);
        const cheered = await fetchMyCheers(deviceId);
        const myToday = list.filter((w) => w.mine && isToday(w.createdAt)).length;
        gameStore.set({ wishes: list, cheered: Array.from(cheered), myTodayCount: myToday });
      } catch {
        gameStore.showToast('지금은 등불 목록만 보여 드릴게요.');
      }
    })();

    const unsub = subscribeNewWishes(
      (wish) => {
        engine.addWish(wish);
        gameStore.set((s) => ({ wishes: [wish, ...s.wishes].slice(0, 200) }));
      },
      (id, cheers) => {
        engine.updateCheer(id, cheers);
        gameStore.set((s) => ({ wishes: s.wishes.map((w) => (w.id === id ? { ...w, cheers } : w)) }));
      },
    );

    const presence = new PlazaPresence();
    if (!isDemoMode) {
      presence.connect(deviceId, (avatars) => {
        const now = Date.now();
        engine.setRemotes(
          avatars.map((a) => ({
            x: a.x,
            y: a.y,
            stale: now - a.updatedAt > 3000,
            profile: {
              nickname: a.nickname,
              gender: a.gender,
              bodyColor: a.bodyColor,
              coatColor: a.coatColor,
              hat: (a.hat as Profile['hat']) ?? 'beanie',
              lanternColor: a.lanternColor,
              avatarSeed: 0,
            },
          })),
        );
      });
    }
    const presenceTimer = window.setInterval(() => {
      const p = engine.player;
      if (!isDemoMode && engine.profile.nickname) {
        presence.update(p.x, p.y, deviceId, {
          nickname: engine.profile.nickname,
          gender: engine.profile.gender,
          bodyColor: engine.profile.bodyColor,
          coatColor: engine.profile.coatColor,
          hat: engine.profile.hat,
          lanternColor: engine.profile.lanternColor,
        });
      }
    }, 200);

    return () => {
      cancelled = true;
      window.clearInterval(presenceTimer);
      presence.disconnect();
      unsub();
      document.removeEventListener('visibilitychange', onVisibility);
      engine.dispose();
      audio.dispose();
    };
  }, []);

  // 모달이 열려 있으면 이동 정지
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const blocked = ui.phase !== 'playing' || composerOpen || !!selectedWish || fortuneOpen || rankingOpen || myWishesOpen;
    engine.setBlocked(blocked);
  }, [ui.phase, composerOpen, selectedWish, fortuneOpen, rankingOpen, myWishesOpen]);

  const handleEnter = useCallback((profile: Profile) => {
    const engine = engineRef.current;
    const audio = audioRef.current;
    saveProfile(profile);
    gameStore.set({ phase: 'playing', profile });
    engine?.setProfile(profile);
    audio?.unlock();
    if (loadSoundPref()) {
      audio?.toggle();
      gameStore.set({ soundOn: true });
    }
    const touch = window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 720;
    gameStore.showToast(
      touch
        ? '조이스틱으로 걸어 보세요. 등불을 누르면 소원을 읽을 수 있어요.'
        : 'WASD·방향키로 걸어 보세요. 등불을 누르면 소원을 읽을 수 있어요.',
      3600,
    );
  }, []);

  const openComposer = useCallback(() => {
    if (remaining <= 0) {
      gameStore.showToast('오늘은 3개까지 띄울 수 있어요. 내일 다시 만나요.');
      return;
    }
    setComposerError(null);
    setComposerOpen(true);
  }, [remaining]);

  const submitWish = useCallback(
    async (message: string) => {
      const engine = engineRef.current;
      const profile = gameStore.getSnapshot().profile;
      if (!engine || !profile) return;
      setSubmitting(true);
      setComposerError(null);
      try {
        const x = Math.min(1, Math.max(0, engine.player.x / WORLD.width));
        const y = 0.62 + Math.random() * 0.28;
        const wish = await createWish(
          {
            nickname: profile.nickname,
            message,
            lanternColor: profile.lanternColor,
            avatarSeed: profile.avatarSeed,
            avatarGender: profile.gender,
            x,
            y,
          },
          deviceId,
        );
        setComposerOpen(false);
        engine.startLaunch(wish);
        gameStore.set((s) => ({
          wishes: [{ ...wish, mine: true }, ...s.wishes].slice(0, 200),
          myTodayCount: s.myTodayCount + 1,
        }));
        window.setTimeout(() => setMyWish({ ...wish, mine: true }), 1400);
        window.setTimeout(() => setMyWish((cur) => (cur && cur.id === wish.id ? null : cur)), 9000);
      } catch (err) {
        const msg =
          err instanceof WishError ? err.message : '등불을 띄우지 못했어요. 잠시 후 다시 시도해 주세요.';
        setComposerError(msg);
        gameStore.showToast(msg);
      } finally {
        setSubmitting(false);
      }
    },
    [],
  );

  const doCheer = useCallback(async () => {
    const current = selectedWish;
    if (!current) return;
    const state = gameStore.getSnapshot();
    if (state.cheered.includes(current.id)) return;

    const optimistic: Wish = { ...current, cheers: current.cheers + 1 };
    setSelectedWish(optimistic);
    setCheering(true);
    gameStore.set((s) => ({
      cheered: [...s.cheered, current.id],
      wishes: s.wishes.map((w) => (w.id === current.id ? optimistic : w)),
    }));
    engineRef.current?.cheerBurst(current.id);

    try {
      const count = await cheerWish(current.id, deviceId);
      engineRef.current?.updateCheer(current.id, count);
      setSelectedWish((s) => (s && s.id === current.id ? { ...s, cheers: count } : s));
      gameStore.set((s) => ({
        wishes: s.wishes.map((w) => (w.id === current.id ? { ...w, cheers: count } : w)),
      }));
    } catch {
      setSelectedWish(current);
      gameStore.set((s) => ({
        cheered: s.cheered.filter((id) => id !== current.id),
        wishes: s.wishes.map((w) => (w.id === current.id ? current : w)),
      }));
      gameStore.showToast('불꽃을 보내지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setCheering(false);
    }
  }, [selectedWish]);

  const openFortune = useCallback(() => {
    const today = todayKST();
    let already = false;
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.fortuneSeen);
      if (raw) {
        const parsed = JSON.parse(raw) as { date?: string };
        already = parsed.date === today;
      }
    } catch {
      /* ignore */
    }
    const fortuneForToday = pickFortune(hashString(`${today}:${deviceId}`));
    if (!already) {
      try {
        localStorage.setItem(STORAGE_KEYS.fortuneSeen, JSON.stringify({ date: today }));
      } catch {
        /* ignore */
      }
    }
    setFortune(fortuneForToday);
    setFortuneAlready(already);
    setFortuneOpen(true);
  }, []);

  const profile = ui.profile ?? gameStore.getSnapshot().profile;

  return (
    <div className="app">
      <canvas
        ref={canvasRef}
        className={`plaza-canvas ${ui.phase === 'entry' ? 'is-blurred' : ''}`}
        aria-label="겨울밤 강가 소원 등불 광장"
      />

      {ui.phase === 'playing' && (
        <>
          <HUD
            demo={ui.demo}
            soundOn={ui.soundOn}
            remaining={remaining}
            onToggleSound={() => {
              const audio = audioRef.current;
              if (!audio) return;
              audio.unlock();
              const on = audio.toggle();
              saveSoundPref(on);
              gameStore.set({ soundOn: on });
            }}
            onFortune={openFortune}
            onRanking={() => setRankingOpen(true)}
            onMyWishes={() => setMyWishesOpen(true)}
            onWrite={openComposer}
          />
          <Joystick onChange={(x, y) => engineRef.current?.setJoystick(x, y)} />
        </>
      )}

      {ui.phase === 'entry' && (
        <EntryModal initial={ui.profile ?? loadProfile() ?? null} onEnter={handleEnter} />
      )}

      {composerOpen && (
        <WishComposer
          remaining={remaining}
          submitting={submitting}
          error={composerError}
          onClose={() => setComposerOpen(false)}
          onSubmit={submitWish}
        />
      )}

      {selectedWish && (
        <WishCard
          wish={selectedWish}
          cheered={ui.cheered.includes(selectedWish.id)}
          sending={cheering}
          mine={selectedWish.mine}
          onCheer={doCheer}
          onClose={() => setSelectedWish(null)}
        />
      )}

      {rankingOpen && (
        <RankingModal
          liveCheers={cheersOf(ui.wishes)}
          onPick={(wish) => {
            setRankingOpen(false);
            setSelectedWish(wish);
          }}
          onClose={() => setRankingOpen(false)}
        />
      )}

      {myWishesOpen && (
        <MyWishesModal
          deviceId={deviceId}
          liveCheers={cheersOf(ui.wishes)}
          remaining={remaining}
          onPick={(wish) => {
            setMyWishesOpen(false);
            setSelectedWish(wish);
          }}
          onClose={() => setMyWishesOpen(false)}
          onWrite={() => {
            setMyWishesOpen(false);
            openComposer();
          }}
        />
      )}

      {fortuneOpen && fortune && profile && (
        <FortuneModal
          nickname={profile.nickname}
          lanternColor={LANTERN_COLORS[profile.lanternColor]}
          fortune={fortune}
          already={fortuneAlready}
          onClose={() => setFortuneOpen(false)}
        />
      )}

      {myWish && profile && (
        <div className="my-wish-float" role="status">
          <div className="my-wish-head">
            <span className="my-wish-dot" style={{ background: LANTERN_COLORS[profile.lanternColor] }} />
            <strong>내 등불이 떠올랐어요</strong>
            <button
              type="button"
              className="close-x"
              onClick={() => setMyWish(null)}
              aria-label="내 소원 카드 닫기"
            >
              ✕
            </button>
          </div>
          <p className="my-wish-message">{myWish.message}</p>
          <ShareCardButton
            mode="wish"
            nickname={profile.nickname}
            lanternColor={LANTERN_COLORS[profile.lanternColor]}
            message={myWish.message}
            label="인증샷 저장 (4:5)"
          />
        </div>
      )}

      <Toast
        message={ui.toast?.message ?? null}
        raised={composerOpen || !!selectedWish || fortuneOpen || !!myWish || rankingOpen || myWishesOpen}
      />
    </div>
  );
}

function cheersOf(wishes: Wish[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const w of wishes) map[w.id] = w.cheers;
  return map;
}

function isToday(iso: string): boolean {
  const d = new Date(iso);
  const now = new Date();
  const kst = (date: Date) => new Date(date.getTime() + (9 * 60 + date.getTimezoneOffset()) * 60 * 1000);
  const a = kst(d);
  const b = kst(now);
  return (
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  );
}
