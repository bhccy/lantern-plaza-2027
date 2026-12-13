import { supabase, isDemoMode } from '../lib/supabase';
import type { GenderKey, LanternColorKey } from '../game/constants';
import type { Wish } from '../game/types';

export interface PresenceAvatar {
  key: string;
  nickname: string;
  gender: GenderKey;
  bodyColor: string;
  coatColor: string;
  hat: string;
  x: number;
  y: number;
  lanternColor: LanternColorKey;
  updatedAt: number;
}

function toWish(row: Record<string, unknown>): Wish {
  return {
    id: String(row.id),
    nickname: String(row.nickname ?? ''),
    message: String(row.message ?? ''),
    lanternColor: (row.lantern_color as LanternColorKey) ?? 'amber',
    avatarSeed: Number(row.avatar_seed ?? 0),
    avatarGender: row.avatar_gender === 'male' ? 'male' : 'female',
    x: Number(row.x ?? 0.5),
    y: Number(row.y ?? 0.75),
    cheers: Number(row.cheers ?? 0),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

/** 새 등불 실시간 구독 (wishes 테이블 INSERT). 데모 모드에서는 no-op */
export function subscribeNewWishes(onWish: (wish: Wish) => void, onCheer?: (id: string, cheers: number) => void): () => void {
  if (isDemoMode || !supabase) return () => {};
  const channel = supabase
    .channel('wishes')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'wishes' }, (payload) => {
      onWish(toWish(payload.new as Record<string, unknown>));
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'wishes' }, (payload) => {
      const row = payload.new as Record<string, unknown>;
      if (onCheer) onCheer(String(row.id), Number(row.cheers ?? 0));
    })
    .subscribe();
  return () => {
    if (supabase) void supabase.removeChannel(channel);
  };
}

/**
 * 다른 사람 아바타 presence (준실시간).
 * 200ms 스로틀로 위치를 보내고, 3초 무응답은 반투명·10초는 제거한다.
 */
export class PlazaPresence {
  private channel: {
    on: (event: string, opts: Record<string, unknown>, cb: () => void) => unknown;
    subscribe: () => unknown;
    presenceState: () => Record<string, unknown[]>;
    track: (meta: Record<string, unknown>) => Promise<unknown>;
  } | null = null;
  private remote = new Map<string, PresenceAvatar>();
  private lastSend = 0;

  connect(deviceId: string, onUpdate: (avatars: PresenceAvatar[]) => void): void {
    if (isDemoMode || !supabase) return;
    const client = supabase;
    this.channel = client.channel('plaza', {
      config: { presence: { key: deviceId } },
    }) as unknown as typeof this.channel;
    this.channel
      ?.on('presence', { event: 'sync' }, () => {
        const state = (this.channel?.presenceState() ?? {}) as Record<string, unknown[]>;
        const now = Date.now();
        const next = new Map<string, PresenceAvatar>();
        for (const [key, metas] of Object.entries(state)) {
          if (key === deviceId) continue;
          const meta = (metas as unknown as Record<string, unknown>[])[0];
          if (!meta) continue;
          next.set(key, {
            key,
            nickname: String(meta.nickname ?? ''),
            gender: meta.gender === 'male' ? 'male' : 'female',
            bodyColor: String(meta.bodyColor ?? '#F2C6A0'),
            coatColor: String(meta.coatColor ?? '#2F3B4C'),
            hat: String(meta.hat ?? 'beanie'),
            x: Number(meta.x ?? 1200),
            y: Number(meta.y ?? 1100),
            lanternColor: (meta.lanternColor as LanternColorKey) ?? 'amber',
            updatedAt: now,
          });
        }
        this.remote = next;
        onUpdate(Array.from(next.values()));
      });
    this.channel?.subscribe();
  }

  /** 초당 5회(200ms)로만 위치를 보낸다 */
  update(x: number, y: number, deviceId: string, meta: Omit<PresenceAvatar, 'x' | 'y' | 'key' | 'updatedAt'>): void {
    if (!this.channel) return;
    const now = Date.now();
    if (now - this.lastSend < 200) return;
    this.lastSend = now;
    void this.channel.track({ ...meta, x, y, key: deviceId });
  }

  disconnect(): void {
    if (this.channel && supabase) {
      void supabase.removeChannel(this.channel as never);
      this.channel = null;
    }
    this.remote.clear();
  }
}
