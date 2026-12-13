import type { Camera } from './camera';
import { PLAYER, WALK } from './constants';

export interface InputHooks {
  /** 등불 클릭 등 화면 오브젝트를 먼저 처리했으면 true */
  onPointerDown: (x: number, y: number) => boolean;
  onInteract: () => void;
  onToggleSound: () => void;
  onEscape: () => void;
  isBlocked: () => boolean;
}

const KEY_LEFT = ['a', 'A', 'ArrowLeft'];
const KEY_RIGHT = ['d', 'D', 'ArrowRight'];
const KEY_UP = ['w', 'W', 'ArrowUp'];
const KEY_DOWN = ['s', 'S', 'ArrowDown'];

export class InputManager {
  private keys = new Set<string>();
  private joyX = 0;
  private joyY = 0;
  tapTarget: { x: number; y: number } | null = null;
  private disposers: (() => void)[] = [];
  lastTapAt = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private camera: Camera,
    private hooks: InputHooks,
  ) {
    this.bindKeyboard();
    this.bindPointer();
  }

  private bindKeyboard(): void {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (e.key === 'Escape') {
        this.hooks.onEscape();
        return;
      }
      if (typing) return;
      if (this.hooks.isBlocked()) return;

      if (KEY_LEFT.includes(e.key) || KEY_RIGHT.includes(e.key) || KEY_UP.includes(e.key) || KEY_DOWN.includes(e.key)) {
        this.keys.add(e.key.toLowerCase());
        this.tapTarget = null;
        e.preventDefault();
        return;
      }
      if (e.key === 'e' || e.key === 'E' || e.key === ' ' || e.key === 'Enter') {
        this.hooks.onInteract();
        e.preventDefault();
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        this.hooks.onToggleSound();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.key.toLowerCase());
    };
    const onBlur = () => this.keys.clear();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    this.disposers.push(() => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    });
  }

  private bindPointer(): void {
    const onPointerDown = (e: PointerEvent) => {
      if (this.hooks.isBlocked()) return;
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (e.pointerType === 'touch') e.preventDefault();

      // 등불 클릭이 먼저
      if (this.hooks.onPointerDown(x, y)) return;

      const w = this.camera.screenToWorld(x, y);
      this.tapTarget = { x: w.x, y: w.y };
      this.lastTapAt = performance.now();
      this.keys.clear();
    };

    const onTouchStart = (e: TouchEvent) => {
      // 스크롤·줌이 캔버스를 방해하지 않게
      if (e.cancelable) e.preventDefault();
    };

    this.canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    this.canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    this.disposers.push(() => {
      this.canvas.removeEventListener('pointerdown', onPointerDown);
      this.canvas.removeEventListener('touchstart', onTouchStart);
    });
  }

  setJoystick(x: number, y: number): void {
    this.joyX = x;
    this.joyY = y;
    if (x !== 0 || y !== 0) {
      this.tapTarget = null;
    }
  }

  /** 키보드 + 조이스틱 합성. 대각선은 정규화하고 조이스틱은 데드존 0.15 */
  getMove(): { x: number; y: number; magnitude: number } {
    let x = 0;
    let y = 0;
    let analog = false;

    const joyMag = Math.hypot(this.joyX, this.joyY);
    if (joyMag > 0.15) {
      const k = Math.min(1, (joyMag - 0.15) / (1 - 0.15));
      x += (this.joyX / joyMag) * k;
      y += (this.joyY / joyMag) * k;
      analog = true;
    }

    if (!analog) {
      if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
      if (this.keys.has('w') || this.keys.has('arrowup')) y -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) y += 1;
    }

    const mag = Math.hypot(x, y);
    if (mag > 1) {
      x /= mag;
      y /= mag;
      return { x, y, magnitude: 1 };
    }
    void PLAYER;
    void WALK;
    return { x, y, magnitude: Math.min(1, mag) };
  }

  /** 탭 이동 목표를 소비 */
  consumeTapTarget(): { x: number; y: number } | null {
    const t = this.tapTarget;
    return t;
  }

  clearTapTarget(): void {
    this.tapTarget = null;
  }

  dispose(): void {
    for (const d of this.disposers) d();
    this.disposers = [];
  }
}
