/** 고정 타임스텝(1/60) 루프 — 탭 복귀 시 dt 를 100ms 로 클램프한다 */
export class GameLoop {
  private raf = 0;
  private last = 0;
  private acc = 0;
  private running = false;
  readonly step = 1 / 60;

  constructor(
    private update: (dt: number) => void,
    private render: (dt: number) => void,
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.acc = 0;
    const tick = (now: number) => {
      if (!this.running) return;
      let delta = (now - this.last) / 1000;
      this.last = now;
      if (delta > 0.1) delta = 0.1; // 탭 복귀·프레임 끊김 클램프
      this.acc += delta;
      let guard = 0;
      while (this.acc >= this.step && guard < 8) {
        this.update(this.step);
        this.acc -= this.step;
        guard++;
      }
      if (guard >= 8) this.acc = 0;
      this.render(delta);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
}
