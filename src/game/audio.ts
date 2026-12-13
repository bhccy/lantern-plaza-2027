/**
 * Web Audio API 만으로 합성하는 겨울밤 강가 앰비언트.
 * 외부 음원 파일은 쓰지 않는다. 첫 사용자 제스처 전에는 소리가 나지 않는다.
 */

const NOISE_SECONDS = 2;

export type AudioLayer = 'wave' | 'wind' | 'fire';

export class AmbientAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private waveGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private fireGain: GainNode | null = null;
  private fireBase = 0;
  private crackleTimer: number | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = false;
  private started = false;

  get isEnabled(): boolean {
    return this.enabled;
  }

  /** 사용자 제스처 안에서 호출 — iOS 자동재생 차단 회피 */
  unlock(): void {
    this.ensureContext();
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    this.noiseBuffer = this.makeNoise(ctx);
    return ctx;
  }

  private makeNoise(ctx: AudioContext): AudioBuffer {
    const buf = ctx.createBuffer(1, ctx.sampleRate * NOISE_SECONDS, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  private buildLayers(): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || !this.noiseBuffer || this.started) return;
    this.started = true;

    // 1) 파도/강물 — 노이즈 → lowpass 420Hz → LFO(0.07Hz)로 cutoff 스윕
    const waveSrc = ctx.createBufferSource();
    waveSrc.buffer = this.noiseBuffer;
    waveSrc.loop = true;
    const waveFilter = ctx.createBiquadFilter();
    waveFilter.type = 'lowpass';
    waveFilter.frequency.value = 420;
    waveFilter.Q.value = 0.7;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 170; // 420 ± 170 → 250~590Hz
    lfo.connect(lfoGain);
    lfoGain.connect(waveFilter.frequency);
    const g1 = ctx.createGain();
    g1.gain.value = 0.1;
    waveSrc.connect(waveFilter);
    waveFilter.connect(g1);
    g1.connect(master);
    waveSrc.start();
    lfo.start();
    this.waveGain = g1;

    // 2) 겨울 바람 — 노이즈 → bandpass 900Hz Q=0.6, LFO(0.13Hz)로 gain 0.02~0.05
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 900;
    windFilter.Q.value = 0.6;
    const g2 = ctx.createGain();
    g2.gain.value = 0.035;
    windSrc.connect(windFilter);
    windFilter.connect(g2);
    g2.connect(master);
    windSrc.start();
    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.13;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 0.015;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(g2.gain);
    windLfo.start();
    this.windGain = g2;

    // 3) 잔불/모닥불 — 0.05s 노이즈 버스트를 80~220ms 간격으로 (가로등 근처에서만)
    const g3 = ctx.createGain();
    g3.gain.value = 0;
    g3.connect(master);
    this.fireGain = g3;
    this.scheduleCrackle();
  }

  private scheduleCrackle = (): void => {
    const ctx = this.ctx;
    const fireGain = this.fireGain;
    if (!ctx || !fireGain || !this.noiseBuffer || !this.enabled) return;
    const dur = 0.05;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1200;
    const env = ctx.createGain();
    const t0 = ctx.currentTime + 0.02;
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(0.03, t0 + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(hp);
    hp.connect(env);
    env.connect(fireGain);
    src.start(t0);
    src.stop(t0 + dur + 0.01);
    this.crackleTimer = window.setTimeout(this.scheduleCrackle, 80 + Math.random() * 140);
  };

  /** 가로등 근처일수록 잔불 소리가 커진다 (0~1) */
  setFireProximity(k: number): void {
    const fireGain = this.fireGain;
    const ctx = this.ctx;
    if (!fireGain || !ctx) return;
    const target = 0.0125 * Math.max(0, Math.min(1, k));
    if (Math.abs(fireGain.gain.value - target) < 0.001) return;
    fireGain.gain.setTargetAtTime(target, ctx.currentTime, 0.25);
  }

  /** 토글: OFF→ON 0.4초 페이드인, ON→OFF 0.4초 페이드아웃 */
  toggle(): boolean {
    this.enabled = !this.enabled;
    if (this.enabled) this.on();
    else this.off();
    return this.enabled;
  }

  private on(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    void ctx.resume();
    this.buildLayers();
    if (document.hidden) {
      this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
      return;
    }
    this.master.gain.cancelScheduledValues(ctx.currentTime);
    this.master.gain.setTargetAtTime(1, ctx.currentTime, 0.13); // 약 0.4초
    this.scheduleCrackle();
  }

  private off(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    this.master.gain.cancelScheduledValues(ctx.currentTime);
    this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.13);
    if (this.crackleTimer !== null) {
      clearTimeout(this.crackleTimer);
      this.crackleTimer = null;
    }
  }

  /** 탭이 백그라운드면 소리만 끄고 루프는 유지 */
  handleVisibility(hidden: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    if (hidden) this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    else if (this.enabled) this.master.gain.setTargetAtTime(1, ctx.currentTime, 0.1);
  }

  dispose(): void {
    if (this.crackleTimer !== null) clearTimeout(this.crackleTimer);
    this.crackleTimer = null;
    if (this.ctx) void this.ctx.close();
    this.ctx = null;
    this.started = false;
  }
}
