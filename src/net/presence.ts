import { supabase, isDemoMode } from '../lib/supabase';
import { CHAT_LIMITS, SPAWN, type ZoneId } from '../game/constants';
import type { GenderKey, HatKey, LanternColorKey } from '../game/constants';
import type { Wish } from '../game/types';

/** 다른 기기 캐릭터의 신원 정보 — 접속(presence) 때 한 번만 보낸다 */
export interface PresenceIdentity {
  nickname: string;
  gender: GenderKey;
  bodyColor: string;
  coatColor: string;
  hat: HatKey;
  lanternColor: LanternColorKey;
}

export interface PresenceAvatar extends PresenceIdentity {
  key: string;
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  moving: boolean;
  updatedAt: number;
  /** 그 사람이 서 있는 구역 — 다른 관에 있으면 이쪽 화면에는 보이지 않는다 */
  zone: ZoneId;
}

export interface IncomingChat {
  key: string;
  text: string;
}

export interface LocalPosition {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  moving: boolean;
}

/**
 * Supabase Presence 호출 한도는 "클라이언트당 30초에 5회"다.
 * 예전 구현은 200ms 마다 track() 을 불러 1~2초 만에 `Client presence rate limit exceeded` 로
 * 채널이 닫혔고, 그래서 서로의 캐릭터가 사라졌다.
 * 지금은 신원만 presence 로 한 번 track 하고, 위치는 Broadcast(초당 5회, 움직일 때만)로 보낸다.
 */
const MOVE_INTERVAL = 200; // ms — 위치 브로드캐스트 최소 간격 (초당 5회)
const MOVE_EPSILON = 0.6; // px — 이보다 작은 흔들림은 보내지 않는다
const HEARTBEAT_MS = 10000; // ms — 가만히 있어도 10초마다 생존 신호를 한 번 보낸다
const STALE_MS = 25000; // ms — 이 시간 동안 소식이 없으면 흐리게
const RECONNECT_DELAY = 4000; // ms

interface TrackMeta extends PresenceIdentity {
  x: number;
  y: number;
  zone: ZoneId;
}

// supabase-js 채널 타입을 그대로 쓰지 않고 필요한 부분만 좁혀 쓴다(버전차 흡수)
type RealtimeLike = {
  on: (type: string, filter: Record<string, unknown>, cb: (payload: any) => void) => RealtimeLike;
  subscribe: (cb?: (status: string) => void) => RealtimeLike;
  presenceState: () => Record<string, unknown[]>;
  track: (meta: Record<string, unknown>) => Promise<unknown>;
  untrack: () => Promise<unknown>;
  send: (args: { type: 'broadcast'; event: string; payload: Record<string, unknown> }) => Promise<unknown>;
};

function toWish(row: Record<string, unknown>, deviceId?: string): Wish {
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
    mine: deviceId ? String(row.device_id ?? '') === deviceId : false,
  };
}

/** 새 등불 실시간 구독 (wishes 테이블 INSERT). 데모 모드에서는 no-op */
export function subscribeNewWishes(
  onWish: (wish: Wish) => void,
  onCheer?: (id: string, cheers: number) => void,
  deviceId?: string,
): () => void {
  if (isDemoMode || !supabase) return () => {};
  const channel = supabase
    .channel('wishes')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'wishes' }, (payload) => {
      const row = payload.new as Record<string, unknown>;
      // 내가 방금 띄운 등불은 띄우기 연출이 직접 그리므로 중복으로 넣지 않는다
      if (deviceId && String(row.device_id ?? '') === deviceId) return;
      onWish(toWish(row, deviceId));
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
 * 광장 동시 접속 — 다른 사람 캐릭터.
 * - presence: 접속/신원/성별·코트·피부색·모자·등불색/닉네임 (접속할 때 한 번 track)
 * - broadcast('move'): 이동 좌표(초당 5회, 실제로 움직일 때만)
 * - 채널이 닫히면(네트워크·한도 오류) 4초 뒤 다시 붙고, 붙은 뒤 신원을 다시 track 한다.
 */
export class PlazaPresence {
  private channel: RealtimeLike | null = null;
  private deviceId = '';
  private identity: PresenceIdentity | null = null;
  private joined = false;
  private disposed = false;
  private reconnectTimer = 0;
  private reconnectAttempts = 0;
  private remote = new Map<string, PresenceAvatar>();
  private onUpdate: ((avatars: PresenceAvatar[]) => void) | null = null;
  private onViewers: ((count: number) => void) | null = null;
  private onChat: ((chat: IncomingChat) => void) | null = null;
  private viewers = 1;
  private zone: ZoneId = 'plaza';
  private lastChatAt = 0;

  private lastSend = 0;
  private lastX = Number.NaN;
  private lastY = Number.NaN;
  private lastDirX = 0;
  private lastDirY = 1;
  private lastMoving = false;

  /** 신원(닉네임·색)을 정한 뒤 한 번 호출한다. 바뀌면 다시 호출해도 된다(30초 5회 한도 내). */
  setIdentity(identity: PresenceIdentity, at?: LocalPosition): void {
    this.identity = identity;
    this.trackIdentity(at);
  }

  connect(
    deviceId: string,
    onUpdate: (avatars: PresenceAvatar[]) => void,
    onViewers?: (count: number) => void,
    onChat?: (chat: IncomingChat) => void,
  ): void {
    if (isDemoMode || !supabase) return;
    this.deviceId = deviceId;
    this.onUpdate = onUpdate;
    this.onViewers = onViewers ?? null;
    this.onChat = onChat ?? null;
    this.disposed = false;
    this.openChannel();
  }

  private openChannel(): void {
    const client = supabase;
    if (!client) return;
    this.closeChannel();

    const channel = client.channel('plaza', {
      config: {
        broadcast: { self: false, ack: false },
        presence: { key: this.deviceId },
      },
    }) as unknown as RealtimeLike;

    channel
      .on('presence', { event: 'sync' }, () => this.handleSync())
      .on('presence', { event: 'join' }, () => this.handleSync())
      .on('presence', { event: 'leave' }, () => this.handleSync())
      .on('broadcast', { event: 'move' }, (msg: { payload?: Record<string, unknown> }) => this.handleMove(msg?.payload))
      .on('broadcast', { event: 'chat' }, (msg: { payload?: Record<string, unknown> }) => this.handleChat(msg?.payload));

    this.channel = channel;

    channel.subscribe((status: string) => {
      if (status === 'SUBSCRIBED') {
        this.joined = true;
        this.reconnectAttempts = 0;
        this.trackIdentity();
        // 새로 붙었으니 다음 틱에 내 위치를 한 번 보내 상대 화면을 채운다
        this.lastX = Number.NaN;
        this.lastSend = 0;
        this.emitViewers();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        this.joined = false;
        this.scheduleReconnect();
      }
    });
  }

  private scheduleReconnect(): void {
    if (this.disposed || !this.deviceId) return;
    window.clearTimeout(this.reconnectTimer);
    const delay = RECONNECT_DELAY + Math.min(6000, this.reconnectAttempts * 2000);
    this.reconnectAttempts += 1;
    this.reconnectTimer = window.setTimeout(() => {
      if (!this.disposed) this.openChannel();
    }, delay);
  }

  private closeChannel(): void {
    const channel = this.channel;
    this.channel = null;
    this.joined = false;
    if (channel && supabase) void supabase.removeChannel(channel as never);
  }

  private trackIdentity(at?: LocalPosition): void {
    if (!this.channel || !this.joined || !this.identity) return;
    const meta: TrackMeta = {
      ...this.identity,
      x: at?.x ?? SPAWN.x,
      y: at?.y ?? SPAWN.y,
      zone: this.zone,
    };
    void this.channel.track(meta as unknown as Record<string, unknown>);
  }

  /** 위치 브로드캐스트 — 움직일 때만, 초당 5회 이하 */
  update(pos: LocalPosition): void {
    if (!this.channel || !this.joined) return;
    const now = Date.now();
    const moved = !Number.isFinite(this.lastX) || Math.hypot(pos.x - this.lastX, pos.y - this.lastY) > MOVE_EPSILON;
    const turned = pos.moving !== this.lastMoving || pos.dirX !== this.lastDirX || pos.dirY !== this.lastDirY;
    const heartbeat = now - this.lastSend > HEARTBEAT_MS;
    if (!moved && !turned && !heartbeat) return;
    if (now - this.lastSend < MOVE_INTERVAL) return;

    this.lastSend = now;
    this.lastX = pos.x;
    this.lastY = pos.y;
    this.lastDirX = pos.dirX;
    this.lastDirY = pos.dirY;
    this.lastMoving = pos.moving;

    void this.channel.send({
      type: 'broadcast',
      event: 'move',
      payload: {
        key: this.deviceId,
        x: Math.round(pos.x * 10) / 10,
        y: Math.round(pos.y * 10) / 10,
        dirX: pos.dirX,
        dirY: pos.dirY,
        moving: pos.moving,
        zone: this.zone,
      },
    });
  }

  /** 내가 서 있는 구역을 알린다 — 다음 위치 브로드캐스트에 실려 나간다 */
  setLocalZone(zone: ZoneId): void {
    if (this.zone === zone) return;
    this.zone = zone;
    this.lastX = Number.NaN;
    this.lastSend = 0;
  }

  /**
   * 실시간 말풍선 한마디 (broadcast 'chat').
   * presence.track 은 30초 5회 한도가 있어 쓰지 않고, 초당 5회 한도인 broadcast 로 보낸다.
   * 스팸 방지를 위해 1.6초 쿨타임을 둔다. 보냈으면 true.
   */
  sendChat(text: string): boolean {
    const clean = text.trim().slice(0, CHAT_LIMITS.maxLength);
    if (!clean) return false;
    const channel = this.channel;
    if (!channel || !this.joined) return false;
    const now = Date.now();
    if (now - this.lastChatAt < CHAT_LIMITS.cooldownMs) return false;
    this.lastChatAt = now;
    void channel.send({
      type: 'broadcast',
      event: 'chat',
      payload: { key: this.deviceId, text: clean },
    });
    return true;
  }

  private handleChat(payload: Record<string, unknown> | undefined): void {
    if (!payload) return;
    const key = String(payload.key ?? '');
    if (!key || key === this.deviceId) return;
    const text = String(payload.text ?? '').slice(0, CHAT_LIMITS.maxLength);
    if (!text.trim()) return;
    this.onChat?.({ key, text });
  }

  get remoteAvatars(): PresenceAvatar[] {
    return Array.from(this.remote.values());
  }

  private handleSync(): void {
    const state = (this.channel?.presenceState() ?? {}) as Record<string, unknown[]>;
    const now = Date.now();
    const keys = Object.keys(state);
    const next = new Map<string, PresenceAvatar>();
    let appeared = false;

    for (const key of keys) {
      if (key === this.deviceId) continue;
      const metas = state[key] as Record<string, unknown>[];
      const meta = metas[metas.length - 1] ?? {};
      const prev = this.remote.get(key);
      if (!prev) appeared = true;
      next.set(key, {
        key,
        nickname: String(meta.nickname ?? prev?.nickname ?? ''),
        gender: meta.gender === 'male' ? 'male' : prev?.gender ?? 'female',
        bodyColor: String(meta.bodyColor ?? prev?.bodyColor ?? '#F2C6A0'),
        coatColor: String(meta.coatColor ?? prev?.coatColor ?? '#2F3B4C'),
        hat: (meta.hat as HatKey) ?? prev?.hat ?? 'beanie',
        lanternColor: (meta.lanternColor as LanternColorKey) ?? prev?.lanternColor ?? 'amber',
        x: Number(meta.x ?? prev?.x ?? SPAWN.x),
        y: Number(meta.y ?? prev?.y ?? SPAWN.y),
        dirX: prev?.dirX ?? 0,
        dirY: prev?.dirY ?? 1,
        moving: prev?.moving ?? false,
        updatedAt: prev?.updatedAt ?? now,
        zone: (meta.zone as ZoneId) ?? prev?.zone ?? 'plaza',
      });
    }

    this.remote = next;
    // 새로 들어온 사람에게는 내 위치를 곧바로 한 번 보내 준다
    if (appeared) {
      this.lastX = Number.NaN;
      this.lastSend = 0;
    }
    this.viewers = Math.max(1, keys.length);
    this.emit();
    this.emitViewers();
  }

  private handleMove(payload: Record<string, unknown> | undefined): void {
    if (!payload) return;
    const key = String(payload.key ?? '');
    if (!key || key === this.deviceId) return;
    const x = Number(payload.x);
    const y = Number(payload.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;

    const entry = this.remote.get(key);
    if (!entry) return; // 신원은 presence sync 에서 채운다
    entry.x = x;
    entry.y = y;
    entry.moving = Boolean(payload.moving);
    if (payload.zone === 'plaza' || payload.zone === 'river') entry.zone = payload.zone;
    const dx = Number(payload.dirX);
    const dy = Number(payload.dirY);
    if (Number.isFinite(dx) && dx !== 0) entry.dirX = dx > 0 ? 1 : -1;
    if (Number.isFinite(dy) && dy !== 0) entry.dirY = dy > 0 ? 1 : -1;
    entry.updatedAt = Date.now();
    this.emit();
  }

  private emit(): void {
    const now = Date.now();
    const list = Array.from(this.remote.values());
    void now;
    this.onUpdate?.(list);
  }

  private emitViewers(): void {
    this.onViewers?.(this.viewers);
  }

  /** 채널이 오류로 닫혔을 때 다시 붙이는 watchdog (외부 타이머 없이 스스로) */
  disconnect(): void {
    this.disposed = true;
    window.clearTimeout(this.reconnectTimer);
    const channel = this.channel;
    this.channel = null;
    this.joined = false;
    this.remote.clear();
    if (channel && supabase) {
      void channel.untrack().catch(() => undefined);
      void supabase.removeChannel(channel as never);
    }
    this.onUpdate = null;
    this.onViewers = null;
    this.onChat = null;
  }
}

export const PRESENCE_STALE_MS = STALE_MS;
