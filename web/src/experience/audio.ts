/**
 * Experience audio: one AudioContext, a master gain, an analyser for the reactive pills,
 * a cache of real clip elements, a short Web Audio riser for the intro gate and UI ticks.
 * Nothing plays until the visitor enters the experience or turns sound on.
 */

export interface PlayOptions {
  loop?: boolean;
  volume?: number;
  onEnded?: () => void;
}

export class ExperienceAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private data: Uint8Array<ArrayBuffer> | null = null;
  private enabled = false;
  private current: HTMLAudioElement | null = null;
  private currentUrl = "";
  private cache = new Map<string, HTMLAudioElement>();
  private sources = new WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>();
  private level = 0;
  private sequence: string[] = [];
  private seqIndex = 0;
  private seqOnChange: ((index: number, url: string) => void) | null = null;
  private seqOnDone: (() => void) | null = null;
  private seqToken = 0;

  get isEnabled(): boolean {
    return this.enabled;
  }

  get playingUrl(): string {
    return this.currentUrl;
  }

  get isPlaying(): boolean {
    return Boolean(this.current && !this.current.paused && !this.current.ended);
  }

  ensure(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.enabled ? 1 : 0;
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.smoothingTimeConstant = 0.82;
        this.master.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
        this.data = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      } catch {
        this.ctx = null;
        this.master = null;
        this.analyser = null;
        this.data = null;
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    const ctx = this.ensure();
    if (ctx && this.master) {
      const t = ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(on ? 1 : 0, t, 0.025);
    }
    if (!on) this.stop();
  }

  private connect(el: HTMLAudioElement): void {
    const ctx = this.ensure();
    if (!ctx || !this.master || this.sources.has(el)) return;
    try {
      const src = ctx.createMediaElementSource(el);
      src.connect(this.master);
      this.sources.set(el, src);
    } catch {
      // Already connected or unsupported; the element still plays through the default output.
    }
  }

  private element(url: string): HTMLAudioElement {
    let el = this.cache.get(url);
    if (!el) {
      el = new Audio(url);
      el.preload = "auto";
      this.cache.set(url, el);
      this.connect(el);
    }
    return el;
  }

  /** Plays one real clip. Returns false when sound is off. */
  playClip(url: string, opts: PlayOptions = {}): boolean {
    if (!this.enabled) return false;
    this.ensure();
    this.stop();
    const el = this.element(url);
    el.loop = Boolean(opts.loop);
    el.volume = Math.max(0, Math.min(1, opts.volume ?? 1));
    el.onended = () => {
      if (this.current === el) {
        this.current = null;
        this.currentUrl = "";
      }
      opts.onEnded?.();
    };
    try {
      el.currentTime = 0;
    } catch {
      /* not ready yet */
    }
    this.current = el;
    this.currentUrl = url;
    const p = el.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => {
        if (this.current === el) {
          this.current = null;
          this.currentUrl = "";
        }
      });
    }
    return true;
  }

  /** Plays clips in order (for example raw then shielded). */
  playSequence(
    urls: string[],
    onChange?: (index: number, url: string) => void,
    onDone?: () => void,
  ): boolean {
    if (!this.enabled || urls.length === 0) return false;
    this.ensure();
    this.stop();
    const token = ++this.seqToken;
    this.sequence = [...urls];
    this.seqIndex = 0;
    this.seqOnChange = onChange ?? null;
    this.seqOnDone = onDone ?? null;
    const step = () => {
      if (token !== this.seqToken) return;
      const i = this.seqIndex;
      if (i >= this.sequence.length) {
        this.seqOnDone?.();
        this.sequence = [];
        return;
      }
      const url = this.sequence[i];
      this.seqOnChange?.(i, url);
      const el = this.element(url);
      el.loop = false;
      el.volume = 1;
      el.onended = () => {
        if (token !== this.seqToken) return;
        this.seqIndex++;
        step();
      };
      try {
        el.currentTime = 0;
      } catch {
        /* not ready yet */
      }
      this.current = el;
      this.currentUrl = url;
      const p = el.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {
          if (token === this.seqToken) {
            this.current = null;
            this.currentUrl = "";
          }
        });
      }
    };
    step();
    return true;
  }

  stop(): void {
    this.seqToken++;
    this.sequence = [];
    this.seqOnChange = null;
    this.seqOnDone = null;
    if (this.current) {
      const el = this.current;
      this.current = null;
      this.currentUrl = "";
      el.onended = null;
      try {
        el.pause();
        el.currentTime = 0;
      } catch {
        /* ignore */
      }
    }
  }

  /** Smoothed 0..1 level from the analyser, used by the hero pills and meters. */
  getLevel(): number {
    if (!this.analyser || !this.data) return 0;
    this.analyser.getByteTimeDomainData(this.data);
    let sum = 0;
    for (let i = 0; i < this.data.length; i++) {
      const v = (this.data[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / this.data.length);
    const target = Math.min(1, rms * 3.4);
    this.level = target > this.level ? target : this.level * 0.9 + target * 0.1;
    return this.level;
  }

  /** Synthesized intro riser: filtered noise sweep plus a rising sine. No external asset. */
  playRiser(): void {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    const dur = 1.5;
    try {
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.Q.value = 1.1;
      bp.frequency.setValueAtTime(180, t);
      bp.frequency.exponentialRampToValueAtTime(3200, t + dur);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.exponentialRampToValueAtTime(0.32, t + dur * 0.82);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(this.master);
      noise.start(t);
      noise.stop(t + dur);

      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(110, t);
      osc.frequency.exponentialRampToValueAtTime(440, t + dur * 0.9);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.0001, t);
      og.gain.exponentialRampToValueAtTime(0.14, t + dur * 0.8);
      og.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(og);
      og.connect(this.master);
      osc.start(t);
      osc.stop(t + dur);
    } catch {
      /* audio graph unavailable */
    }
  }

  /** Short UI tick for nav and toggles. */
  playTick(freq = 720): void {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t = ctx.currentTime;
    try {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.35, t + 0.06);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.07, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.1);
    } catch {
      /* ignore */
    }
  }

  destroy(): void {
    this.stop();
    this.cache.forEach((el) => {
      try {
        el.pause();
        el.removeAttribute("src");
        el.load();
      } catch {
        /* ignore */
      }
    });
    this.cache.clear();
    this.sources = new WeakMap();
    if (this.ctx) {
      this.ctx.close().catch(() => undefined);
    }
    this.ctx = null;
    this.master = null;
    this.analyser = null;
    this.data = null;
    this.level = 0;
  }
}
