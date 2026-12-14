import { Camera } from './camera';
import { CHAT_LIMITS, FX, LANTERN_COLORS, LAMPS, PLAYER, SPAWN, ZONES, type ZoneId } from './constants';
import type { Lantern, Profile, Wish } from './types';
import { LanternField } from './lanterns';
import { Footprints, SnowFall, SparkPool, StarField } from './particles';
import { GameRenderer, type BubbleView, type LaunchView, type RemoteAvatar } from './renderer';
import { InputManager } from './input';
import { GameLoop } from './loop';
import { inCheerZone, moveWithCollision, nearestWalkable } from './world';
import type { AmbientAudio } from './audio';
import { clamp } from './random';

export interface EngineCallbacks {
  onLanternClick: (lantern: Lantern) => void;
  onInteract: () => void;
  onSoundToggle: () => void;
  onEscape: () => void;
  onToast: (message: string) => void;
  onLaunchDone: () => void;
  onFpsLow: () => void;
  /** 응원·위로 존에 들어서고 나갈 때 (안내 문구용) */
  onCheerZone?: (inside: boolean) => void;
}

export class GameEngine {
  readonly camera = new Camera();
  readonly lanterns = new LanternField();
  readonly stars = new StarField();
  readonly snow = new SnowFall();
  readonly sparks = new SparkPool();
  readonly footprints = new Footprints();

  private renderer = new GameRenderer();
  private ctx: CanvasRenderingContext2D;
  private input: InputManager;
  private loop: GameLoop;
  private dpr = 1;
  private rafResize: ResizeObserver | null = null;
  private resizeTimer = 0;

  profile: Profile;
  player: { x: number; y: number; dirX: number; dirY: number; moving: boolean } = {
    x: SPAWN.x,
    y: SPAWN.y,
    dirX: 0,
    dirY: 1,
    moving: false,
  };
  remotes: RemoteAvatar[] = [];
  launch: LaunchView | null = null;
  /** 지금 서 있는 구역 */
  zone: ZoneId = 'plaza';
  /** 상단 HUD 가 화면에서 끝나는 y(px). 등불 하늘은 이 아래에서 시작한다. */
  hudClearance = 96;
  /** 구역별로 마지막에 서 있던 자리 */
  private zonePos: Record<ZoneId, { x: number; y: number } | null> = { plaza: null, river: null };
  /** 머리 위 말풍선 (최대 24개, 5.6초) */
  private bubbles: BubbleView[] = [];
  private inCheer = false;
  private launchWish: Wish | null = null;
  private launchRegistered = false;
  private t = 0;
  private blocked = false;
  private footTimer = 0;
  private footSide = false;
  private quality = 1;
  private reducedMotion = false;
  private fpsSamples: number[] = [];
  private lowFpsSeconds = 0;
  private fpsReported = false;
  private started = false;
  private lampCheck = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private audio: AmbientAudio,
    private callbacks: EngineCallbacks,
    initialProfile: Profile,
    private spawnSeed = 0,
  ) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D 를 사용할 수 없어요.');
    this.ctx = ctx;
    this.profile = initialProfile;
    const spawn = this.spawnPoint();
    this.player.x = spawn.x;
    this.player.y = spawn.y;
    this.player = { ...this.player };

    this.reducedMotion =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    this.input = new InputManager(canvas, this.camera, {
      onPointerDown: (x, y) => {
        const lantern = this.lanterns.hitTest(x, y);
        if (lantern) {
          this.callbacks.onLanternClick(lantern);
          return true;
        }
        return false; // 연출 중에도 이동은 막지 않는다
      },
      onInteract: () => this.callbacks.onInteract(),
      onToggleSound: () => this.callbacks.onSoundToggle(),
      onEscape: () => this.callbacks.onEscape(),
      isBlocked: () => this.blocked,
    });

    this.loop = new GameLoop(
      (dt) => this.update(dt),
      (dt) => this.render(dt),
    );

    this.resize();
    this.camera.update(this.player.x, this.player.y, 0, true);

    if (typeof ResizeObserver !== 'undefined') {
      this.rafResize = new ResizeObserver(() => {
        window.clearTimeout(this.resizeTimer);
        this.resizeTimer = window.setTimeout(() => this.resize(), 100);
      });
      this.rafResize.observe(canvas);
    }
    window.addEventListener('resize', this.handleWindowResize);
  }

  private handleWindowResize = (): void => {
    window.clearTimeout(this.resizeTimer);
    this.resizeTimer = window.setTimeout(() => this.resize(), 100);
  };

  start(): void {
    if (this.started) return;
    this.started = true;
    this.loop.start();
  }

  stop(): void {
    this.loop.stop();
    this.started = false;
  }

  dispose(): void {
    this.loop.stop();
    this.input.dispose();
    this.rafResize?.disconnect();
    window.removeEventListener('resize', this.handleWindowResize);
    window.clearTimeout(this.resizeTimer);
  }

  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.camera.resize(w, h);
    this.snow.resize(w, h);
    this.renderer.resize(w, h, dpr);
    this.camera.update(this.player.x, this.player.y, 0, true);
    this.render(0);
  }

  /**
   * HUD 가 차지하는 화면 높이를 알려 준다 (App 이 실제 DOM 높이를 재서 넘긴다).
   * 기기 폭·안전영역·글꼴에 따라 HUD 높이가 달라도 등불이 그 아래에서만 떠서 메시지가 등불을 가리지 않는다.
   */
  setHudClearance(px: number): void {
    const next = Math.max(0, Math.min(320, px));
    if (Math.abs(next - this.hudClearance) < 0.5) return;
    this.hudClearance = next;
  }

  setProfile(profile: Profile): void {
    this.profile = profile;
    const spawn = this.spawnPoint();
    this.player.x = spawn.x;
    this.player.y = spawn.y;
    this.camera.update(this.player.x, this.player.y, 0, true);
  }

  /**
   * 기기마다 조금 다른 자리에서 시작한다.
   * 예전에는 모두 SPAWN 한 점에 서서 두 사람의 캐릭터가 정확히 겹쳤다.
   */
  private spawnPoint(): { x: number; y: number } {
    const seed = Math.abs(Math.floor(this.spawnSeed)) % 100000;
    const angle = ((seed % 360) / 360) * Math.PI * 2;
    const radius = 46 + ((seed >> 3) % 100) * 0.75;
    const base = ZONES[this.zone].spawn;
    const x = base.x + Math.cos(angle) * radius;
    const y = base.y + Math.sin(angle) * radius * 0.5;
    return nearestWalkable(x, y, PLAYER.radius, base.x, base.y, this.zone);
  }

  /** 구역 전환 — 서 있던 자리를 기억하고, 새 구역의 시작점(또는 마지막 자리)으로 옮긴다 */
  setZone(zone: ZoneId): void {
    if (zone === this.zone) return;
    this.zonePos[this.zone] = { x: this.player.x, y: this.player.y };
    this.zone = zone;
    const target = this.zonePos[zone] ?? ZONES[zone].spawn;
    const safe = nearestWalkable(target.x, target.y, PLAYER.radius, ZONES[zone].spawn.x, ZONES[zone].spawn.y, zone);
    this.player.x = safe.x;
    this.player.y = safe.y;
    this.player.moving = false;
    this.inCheer = false;
    this.camera.update(this.player.x, this.player.y, 0, true);
  }

  /** 실시간 말풍선 한마디 — 같은 사람 것은 새 말로 교체한다 */
  pushBubble(key: string, text: string): void {
    const clean = text.trim().slice(0, CHAT_LIMITS.maxLength);
    if (!clean) return;
    const now = Date.now();
    this.bubbles = this.bubbles.filter((b) => b.key !== key && b.until > now);
    this.bubbles.push({ key, text: clean, born: now, until: now + CHAT_LIMITS.bubbleMs });
    if (this.bubbles.length > CHAT_LIMITS.maxBubbles) this.bubbles.shift();
  }

  setBlocked(blocked: boolean): void {
    this.blocked = blocked;
    if (blocked) this.input.clearTapTarget();
  }

  setWishes(wishes: Wish[]): void {
    this.lanterns.setWishes(wishes);
  }

  addWish(wish: Wish): void {
    this.lanterns.add({ ...wish, mine: wish.mine ?? false });
  }

  updateCheer(id: string, cheers: number): void {
    this.lanterns.updateCheer(id, cheers);
  }

  setRemotes(list: RemoteAvatar[]): void {
    const prev = new Map(this.remotes.map((r) => [r.key, r]));
    this.remotes = list.map((r) => {
      const old = prev.get(r.key);
      return old ? { ...r, drawX: old.drawX, drawY: old.drawY } : { ...r, drawX: r.x, drawY: r.y };
    });
  }

  /** 다른 사람 캐릭터를 부드럽게 따라가게 하고, 소식이 끊기면 흐리게 */
  private updateRemotes(dt: number): void {
    if (!this.remotes.length) return;
    const now = Date.now();
    const k = Math.min(1, dt * 9);
    for (const r of this.remotes) {
      r.drawX += (r.x - r.drawX) * k;
      r.drawY += (r.y - r.drawY) * k;
      r.stale = now - r.updatedAt > 25000;
    }
  }

  setJoystick(x: number, y: number): void {
    this.input.setJoystick(x, y);
  }

  /** 소원 등록 직후: 손 위의 빛 → 등불 상승 연출 (0~2.6s) */
  startLaunch(wish: Wish): void {
    this.launch = {
      t: 0,
      x: this.player.x,
      y: this.player.y,
      color: LANTERN_COLORS[wish.lanternColor],
    };
    this.launchWish = wish;
    this.launchRegistered = false;
    const p = this.camera.worldToScreen(this.player.x, this.player.y - 72);
    this.sparks.embers(p.x, p.y);
  }

  get isLaunching(): boolean {
    return this.launch !== null;
  }

  /** 응원 불꽃: 카드 뒤 배경에서 파티클이 터지고 등불이 0.4초 밝아진다 */
  cheerBurst(wishId: string): void {
    const l = this.lanterns.get(wishId);
    this.lanterns.flash(wishId);
    const x = l ? l.sx : this.camera.viewW / 2;
    const y = l ? l.sy + 26 : this.camera.viewH * 0.35;
    const count = FX.sparkBurstMin + Math.floor(Math.random() * (FX.sparkBurstMax - FX.sparkBurstMin + 1));
    this.sparks.burst(x, y, count, 1);
  }

  private update(dt: number): void {
    this.t += dt;

    if (!this.blocked) {
      this.updatePlayer(dt);
    } else {
      this.player.moving = false;
    }

    this.camera.update(this.player.x, this.player.y, dt);
    this.updateRemotes(dt);

    // 응원·위로 존에 들어서면 한 번 안내
    const inside = this.zone === 'plaza' && inCheerZone(this.player.x, this.player.y);
    if (inside !== this.inCheer) {
      this.inCheer = inside;
      this.callbacks.onCheerZone?.(inside);
    }

    // 만료된 말풍선 정리
    if (this.bubbles.length) {
      const now = Date.now();
      if (this.bubbles.some((b) => b.until <= now)) {
        this.bubbles = this.bubbles.filter((b) => b.until > now);
      }
    }

    if (!this.reducedMotion) {
      this.snow.update(dt, this.t);
    }
    this.footprints.update(this.t);
    this.sparks.update(dt);
    this.lanterns.layout(this.camera, this.t, this.reducedMotion, dt, this.hudClearance);

    // 등불 띄우기 연출 타임라인
    if (this.launch) {
      this.launch.t += dt;
      if (this.launch.t >= 1.4 && !this.launchRegistered && this.launchWish) {
        this.launchRegistered = true;
        this.lanterns.add({ ...this.launchWish, mine: true });
      }
      if (this.launch.t >= FX.launchDuration) {
        this.launch = null;
        this.launchWish = null;
        this.callbacks.onLaunchDone();
      }
    }

    // 가로등 근처 잔불 소리
    this.lampCheck += dt;
    if (this.lampCheck > 0.4) {
      this.lampCheck = 0;
      let minDist = Infinity;
      for (const lamp of LAMPS) {
        const d = Math.hypot(lamp.x - this.player.x, lamp.y - this.player.y);
        if (d < minDist) minDist = d;
      }
      this.audio.setFireProximity(clamp(1 - minDist / 220, 0, 1));
    }

    if (this.blocked) this.input.clearTapTarget();
  }

  private updatePlayer(dt: number): void {
    const mv = this.input.getMove();
    let dx = 0;
    let dy = 0;
    let moving = false;
    let dirX = this.player.dirX;
    let dirY = this.player.dirY;

    if (mv.magnitude > 0.02) {
      const speed = PLAYER.speed * Math.min(1, mv.magnitude);
      dx = mv.x * speed * dt;
      dy = mv.y * speed * dt;
      moving = true;
      if (Math.abs(mv.x) > 0.15) dirX = Math.sign(mv.x);
      if (Math.abs(mv.y) > 0.15) dirY = Math.sign(mv.y);
    } else {
      const target = this.input.consumeTapTarget();
      if (target) {
        const pulled = nearestWalkable(target.x, target.y, PLAYER.radius, this.player.x, this.player.y, this.zone);
        const tx = pulled.x - this.player.x;
        const ty = pulled.y - this.player.y;
        const dist = Math.hypot(tx, ty);
        if (dist < PLAYER.tapStopRadius) {
          this.input.clearTapTarget();
        } else {
          const step = Math.min(dist, PLAYER.speed * dt);
          dx = (tx / dist) * step;
          dy = (ty / dist) * step;
          moving = true;
          if (Math.abs(tx / dist) > 0.2) dirX = Math.sign(tx);
          if (Math.abs(ty / dist) > 0.2) dirY = Math.sign(ty);
        }
      }
    }

    if (dx !== 0 || dy !== 0) {
      const next = moveWithCollision(this.player.x, this.player.y, dx, dy, PLAYER.radius, this.zone);
      this.player.x = next.x;
      this.player.y = next.y;
    }
    this.player.moving = moving;
    this.player.dirX = dirX;
    this.player.dirY = dirY;

    if (moving) {
      this.footTimer += dt;
      if (this.footTimer > 0.28) {
        this.footTimer = 0;
        this.footSide = !this.footSide;
        if (this.player.y > 1060) {
          this.footprints.spawn(this.player.x, this.player.y + 2, this.t, this.footSide);
        }
      }
    } else {
      this.footTimer = 0.2;
    }
  }

  private render(dt: number): void {
    this.renderer.draw(this.ctx, {
      camera: this.camera,
      player: {
        x: this.player.x,
        y: this.player.y,
        dirX: this.player.dirX,
        dirY: this.player.dirY,
        moving: this.player.moving,
        profile: this.profile,
      },
      remotes: this.remotes,
      lanterns: this.lanterns,
      stars: this.stars,
      snow: this.snow,
      sparks: this.sparks,
      footprints: this.footprints,
      t: this.t,
      dt,
      reducedMotion: this.reducedMotion,
      quality: this.quality,
      launch: this.launch,
      zone: this.zone,
      bubbles: this.bubbles,
    });

    // 저사양 자동 감소: 30fps 미만이 3초 지속되면 파티클 수 50%
    if (dt > 0) {
      this.fpsSamples.push(dt);
      if (this.fpsSamples.length > 60) this.fpsSamples.shift();
      if (this.fpsSamples.length === 60) {
        const avg = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;
        if (avg > 1 / 30) {
          this.lowFpsSeconds += avg === 0 ? 0 : 1 / 60;
        } else {
          this.lowFpsSeconds = 0;
        }
        if (this.lowFpsSeconds > 3 && this.quality > 0.5) {
          this.quality = 0.5;
          if (!this.fpsReported) {
            this.fpsReported = true;
            this.callbacks.onFpsLow();
          }
        }
      }
    }
  }
}
