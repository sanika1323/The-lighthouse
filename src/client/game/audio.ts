/* ===========================================================================
 * THE LIGHTHOUSE PROTOCOL — procedural audio engine (no downloaded assets).
 * One tiny WebAudio graph per page. Every scene now carries a proper MUSICAL
 * THEME — a bar-scheduled score (chord pad, bass, arpeggio, light percussion)
 * in a minor key matched to the record — plus a thin bed of in-world texture
 * (waves, drips, ventilation) kept far beneath the music, and one-shot SFX.
 *   Snd.init()             — call from a user gesture (start-overlay click)
 *   Snd.theme('caves')     — start a room's score
 *   Snd.reunion()          — the warm reunion cue under the meeting
 *   Snd.ending('expose')   — one of three finale scores
 *   Snd.success() / .fail() / .record() / ...   — one-shot effects
 * ==========================================================================*/

type Stop = () => void;
export type ThemeName = 'title' | 'surface' | 'archive' | 'caves' | 'ops' | 'cellar';

const rf = (a: number, b: number) => a + Math.random() * (b - a);
/** midi note → frequency */
const mf = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
/** chord builders (midi root → root, third, fifth, octave) */
const mi = (r: number) => [r, r + 3, r + 7, r + 12];
const ma = (r: number) => [r, r + 4, r + 7, r + 12];

/** one bar-looped score: chords + patterns. Patterns index into the bar's
 *  chord tones; null = rest. Pattern length divides the bar evenly. */
interface MusicCfg {
  bpm: number;
  bars: number[][];               // one chord (midi notes) per bar, looped
  bassPat?: (number | null)[];    // usually 8 slots (8th notes)
  arpPat?: (number | null)[];     // 8 or 16 slots
  arpOct?: number;                // octave lift for the arp voice (semitones)
  arpType?: OscillatorType;
  padGain?: number; bassGain?: number; arpGain?: number;
  hats?: boolean; kick?: boolean;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private mood: BiquadFilterNode | null = null;
  private layers: Stop[] = [];
  private timers: number[] = [];
  private noiseBuf: AudioBuffer | null = null;
  private nextBar = 0;
  private barIdx = 0;

  /* ---- lifecycle ---- */
  init(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AC();
      const master = ctx.createGain(); master.gain.value = 0.85;
      const mood = ctx.createBiquadFilter(); mood.type = 'lowpass'; mood.frequency.value = 18000;
      master.connect(mood).connect(ctx.destination);
      this.ctx = ctx; this.master = master; this.mood = mood;
      // pre-render 3 s of soft brown-ish noise, reused by every noise voice
      const N = ctx.sampleRate * 3;
      const buf = ctx.createBuffer(1, N, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < N; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.0; }
      this.noiseBuf = buf;
    } catch { this.ctx = null; }
  }
  get ready(): boolean { return !!this.ctx; }
  /** Room-3 safelight: darken the whole mix when the work lights are killed. */
  moodDark(on: boolean): void {
    if (!this.ctx || !this.mood) return;
    this.mood.frequency.setTargetAtTime(on ? 950 : 18000, this.ctx.currentTime, 0.25);
  }

  /* ---- tiny voice builders ---- */
  private out(): GainNode | null { return this.master; }
  private noiseSrc(): AudioBufferSourceNode | null {
    if (!this.ctx || !this.noiseBuf) return null;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; return s;
  }
  /** looping filtered noise layer; returns its stop() */
  private noiseLayer(type: BiquadFilterType, freq: number, q: number, gain: number, lfoHz?: number, lfoDepth?: number): Stop {
    const ctx = this.ctx!; const src = this.noiseSrc()!;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(f).connect(g).connect(this.out()!); src.start();
    let lfo: OscillatorNode | undefined, lg: GainNode | undefined;
    if (lfoHz && lfoDepth) {
      lfo = ctx.createOscillator(); lfo.frequency.value = lfoHz;
      lg = ctx.createGain(); lg.gain.value = lfoDepth;
      lfo.connect(lg).connect(g.gain); lfo.start();
    }
    return () => { try { src.stop(); lfo?.stop(); } catch { /* done */ } };
  }
  /** looping detuned oscillator pad; returns its stop() */
  private padLayer(freqs: number[], type: OscillatorType, gain: number, wobbleHz = 0.13, wobbleDepth = 0.4): Stop {
    const ctx = this.ctx!;
    const g = ctx.createGain(); g.gain.value = gain; g.connect(this.out()!);
    const oscs = freqs.map((fq, i) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = fq * (i % 2 ? 1.003 : 0.998);
      o.connect(g); o.start(); return o;
    });
    const lfo = ctx.createOscillator(); lfo.frequency.value = wobbleHz;
    const lg = ctx.createGain(); lg.gain.value = gain * wobbleDepth;
    lfo.connect(lg).connect(g.gain); lfo.start();
    return () => { try { oscs.forEach((o) => o.stop()); lfo.stop(); } catch { /* done */ } };
  }
  /** one-shot tone */
  private blip(freq: number, dur: number, gain: number, type: OscillatorType = 'triangle', at = 0, bendTo?: number): void {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime + at;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (bendTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, bendTo), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.out()!); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  /** soft-attack sustained chord tone (the pad voice of the score) */
  private padHit(freq: number, dur: number, gain: number, at = 0): void {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime + at;
    for (const [m, gm] of [[1, 1], [2, 0.22]] as const) {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = freq * m * (m === 2 ? 1.002 : 1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(gain * gm, t0 + dur * 0.35);
      g.gain.setValueAtTime(gain * gm, t0 + dur * 0.72);
      g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(this.out()!); o.start(t0); o.stop(t0 + dur + 0.05);
    }
  }
  /** one-shot filtered noise burst */
  private burst(type: BiquadFilterType, freq: number, dur: number, gain: number, at = 0, sweepTo?: number): void {
    if (!this.ctx || !this.noiseBuf) return;
    const ctx = this.ctx, t0 = ctx.currentTime + at;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = 1;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(30, sweepTo), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(this.out()!); s.start(t0); s.stop(t0 + dur + 0.1);
  }
  private every(minS: number, maxS: number, fn: () => void): void {
    const tick = () => { fn(); this.timers.push(window.setTimeout(tick, rf(minS, maxS) * 1000)); };
    this.timers.push(window.setTimeout(tick, rf(minS, maxS) * 500));
  }

  /* ---- the score scheduler: loops a chord progression with patterns ---- */
  private startMusic(cfg: MusicCfg): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const spb = 60 / cfg.bpm;          // seconds per beat (4 beats per bar)
    const barLen = spb * 4;
    this.nextBar = ctx.currentTime + 0.12;
    this.barIdx = 0;
    const padGain = cfg.padGain ?? 0.045;
    const bassGain = cfg.bassGain ?? 0.065;
    const arpGain = cfg.arpGain ?? 0.04;
    const schedule = () => {
      if (!this.ctx) return;
      const now = ctx.currentTime;
      while (this.nextBar < now + barLen + 0.35) {
        const at0 = Math.max(0, this.nextBar - now);
        const chord = cfg.bars[this.barIdx % cfg.bars.length]!;
        chord.forEach((n, i) => this.padHit(mf(n), barLen * 1.04, padGain * (i === 0 ? 1 : 0.75), at0));
        if (cfg.bassPat) {
          const L = cfg.bassPat.length, slot = barLen / L;
          cfg.bassPat.forEach((d, s) => {
            if (d === null || d === undefined) return;
            this.blip(mf(chord[d % chord.length]! - 12), slot * 0.85, bassGain, 'triangle', at0 + s * slot);
          });
        }
        if (cfg.arpPat) {
          const L = cfg.arpPat.length, slot = barLen / L;
          cfg.arpPat.forEach((d, s) => {
            if (d === null || d === undefined) return;
            this.blip(mf(chord[d % chord.length]! + (cfg.arpOct ?? 12)), Math.min(0.3, slot * 1.4), arpGain, cfg.arpType ?? 'triangle', at0 + s * slot);
          });
        }
        if (cfg.hats) for (let s = 1; s < 8; s += 2) this.burst('highpass', 6800, 0.03, 0.013, at0 + s * (barLen / 8));
        if (cfg.kick) for (const b of [0, 2]) this.blip(115, 0.13, 0.1, 'sine', at0 + b * spb, 42);
        this.nextBar += barLen; this.barIdx++;
      }
    };
    schedule();
    this.timers.push(window.setInterval(schedule, 240) as unknown as number);
  }

  /* ---- scene scores (one per record + title/surface + finale cues) ---- */
  stopTheme(): void {
    this.layers.forEach((s) => s()); this.layers = [];
    this.timers.forEach((t) => clearTimeout(t)); this.timers = [];
  }
  theme(name: ThemeName): void {
    if (!this.ctx) return;
    this.stopTheme();
    if (name === 'title') {
      // The prologue — slow-burn cinematic: Am · F · C · E under a cold sea
      this.startMusic({
        bpm: 84,
        bars: [mi(45), ma(41), ma(48), ma(40)],
        bassPat: [0, null, null, null, 0, null, null, null],
        arpPat: [null, null, 2, null, 1, null, null, 3],
        arpOct: 24, arpType: 'sine',
        padGain: 0.05, bassGain: 0.055, arpGain: 0.035,
      });
      this.layers.push(this.noiseLayer('lowpass', 420, 0.7, 0.055, 0.09, 0.035)); // the sea below
      this.every(11, 22, () => { this.blip(98, 1.9, 0.05, 'sawtooth', 0, 65); this.blip(49, 2.1, 0.035, 'sine', 0.08, 40); }); // far foghorn
    } else if (name === 'surface') {
      // The pier — wistful and wide: Dm · Bb · F · C over real water
      this.startMusic({
        bpm: 76,
        bars: [mi(50), ma(46), ma(41), ma(48)],
        bassPat: [0, null, null, null, 0, null, 2, null],
        arpPat: [0, null, 2, null, 1, null, 3, null],
        arpOct: 24, arpType: 'sine',
        padGain: 0.048, bassGain: 0.05, arpGain: 0.034,
      });
      this.layers.push(this.noiseLayer('lowpass', 520, 0.7, 0.075, 0.11, 0.045)); // waves
      this.layers.push(this.noiseLayer('bandpass', 720, 0.7, 0.02, 0.06, 0.012)); // wind
      this.every(24, 38, () => { this.blip(98, 1.7, 0.06, 'sawtooth', 0, 70); this.blip(82, 1.8, 0.05, 'sawtooth', 1.5, 60); }); // foghorn
    } else if (name === 'archive') {
      // Record 1 — the hunt begins: Em · C · Am · B, a driving 16th ostinato
      this.startMusic({
        bpm: 104,
        bars: [mi(40), ma(48), mi(45), ma(47)],
        bassPat: [0, 0, null, 0, 0, null, 0, null],
        arpPat: [0, 2, 1, 2, 0, 2, 1, 2, 0, 2, 1, 2, 0, 2, 3, 2],
        arpOct: 12, arpType: 'triangle',
        padGain: 0.035, bassGain: 0.06, arpGain: 0.032, hats: true,
      });
      this.layers.push(this.noiseLayer('lowpass', 130, 0.6, 0.04, 0.09, 0.02));   // ventilation, far below
    } else if (name === 'caves') {
      // Record 2 — mystery on the water: Cm · Ab · Eb · Gm, glassy plucks
      this.startMusic({
        bpm: 88,
        bars: [mi(48), ma(44), ma(51), mi(43)],
        bassPat: [0, null, null, 0, null, null, 0, null],
        arpPat: [0, null, 2, 1, null, 0, null, 2],
        arpOct: 24, arpType: 'sine',
        padGain: 0.045, bassGain: 0.05, arpGain: 0.036,
      });
      this.layers.push(this.noiseLayer('lowpass', 300, 0.7, 0.05, 0.13, 0.03));   // water
      this.every(2.2, 5.5, () => { const p = rf(900, 1400); this.blip(p, 0.14, 0.028, 'sine'); this.blip(p * 0.995, 0.2, 0.012, 'sine', 0.19); }); // soft drips
    } else if (name === 'ops') {
      // Record 3 — the thriller floor: Bm · G · D · A, pulse + hats + kick
      this.startMusic({
        bpm: 112,
        bars: [mi(47), ma(43), ma(50), ma(45)],
        bassPat: [0, 0, 0, 0, 0, 0, 0, 0],
        arpPat: [0, null, null, 2, null, null, 1, null, 0, null, null, 2, null, 3, null, null],
        arpOct: 12, arpType: 'triangle',
        padGain: 0.034, bassGain: 0.055, arpGain: 0.03, hats: true, kick: true,
      });
      this.layers.push(this.noiseLayer('bandpass', 760, 2.2, 0.012, 0.2, 0.007)); // monitor bed, faint
    } else {
      // Record 4 — beneath the light: Dm · Bb · F · A, slow and warm
      this.startMusic({
        bpm: 64,
        bars: [mi(50), ma(46), ma(41), ma(45)],
        bassPat: [0, null, null, null, 0, null, null, null],
        arpPat: [0, null, null, null, 2, null, 1, null],
        arpOct: 24, arpType: 'sine',
        padGain: 0.058, bassGain: 0.05, arpGain: 0.03,
      });
      this.layers.push(this.noiseLayer('lowpass', 100, 0.6, 0.04, 0.06, 0.02));   // breathing stone
    }
  }
  /** the reunion cue — the same warm ground, slower, closer */
  reunion(): void {
    if (!this.ctx) return;
    this.stopTheme();
    this.startMusic({
      bpm: 56,
      bars: [mi(50), ma(46), ma(41), ma(48)],
      arpPat: [0, null, null, null, null, 2, null, null],
      arpOct: 24, arpType: 'sine',
      padGain: 0.065, arpGain: 0.03,
    });
  }

  /* ---- cinematic one-shots (title prologue) ---- */
  /** trailer-style low brass swell — the title card lands on it */
  braam(): void {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime;
    for (const [fq, det, g0] of [[36.7, 0, 0.30], [55, 4, 0.19], [73.4, -5, 0.14], [110.1, 7, 0.06]] as const) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fq; o.detune.value = det;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.setValueAtTime(220, t0);
      lp.frequency.exponentialRampToValueAtTime(950, t0 + 0.5);
      lp.frequency.exponentialRampToValueAtTime(110, t0 + 2.8);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(g0, t0 + 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 3.0);
      o.connect(lp).connect(g).connect(this.out()!); o.start(t0); o.stop(t0 + 3.1);
    }
    this.burst('lowpass', 160, 2.4, 0.11, 0.04, 55);
  }
  /** page-turn transition sweep */
  whoosh(): void { this.burst('bandpass', 320, 0.5, 0.07, 0, 2600); this.burst('lowpass', 900, 0.35, 0.04, 0.06, 200); }
  /** distant storm — pairs with the prologue lightning */
  thunder(): void {
    this.burst('lowpass', 130, 2.9, 0.17, 0, 42);
    this.burst('lowpass', 320, 0.5, 0.08, 0.1, 90);
    this.blip(34, 2.3, 0.1, 'sine', 0.05, 26);
  }

  /* ---- interaction SFX (kept musical and gentle) ---- */
  click(): void { this.blip(660, 0.05, 0.07, 'sine'); this.burst('highpass', 1800, 0.04, 0.04); }
  paper(): void { this.burst('lowpass', 1400, 0.2, 0.06); }
  tick(): void { this.blip(1180, 0.03, 0.04, 'sine'); }
  /** a soft minor-second shadow — "not that" without punishing the ears */
  fail(): void {
    this.blip(220, 0.22, 0.055, 'triangle');
    this.blip(207.7, 0.3, 0.05, 'triangle', 0.12);
    this.blip(110, 0.3, 0.05, 'sine', 0.02, 70);
  }
  success(): void {
    [392, 523.25, 659.25, 784].forEach((f, i) => { this.blip(f, 0.5, 0.085, 'triangle', i * 0.09); this.blip(f * 2, 0.4, 0.022, 'sine', i * 0.09 + 0.02); });
  }
  /** the RECORD SECURED stamp: thump + sting — used on every findings screen */
  record(): void {
    this.blip(72, 0.28, 0.32, 'sine', 0, 46);
    this.burst('lowpass', 420, 0.1, 0.12);
    [523.25, 659.25, 784, 1046.5].forEach((f, i) => this.blip(f, 0.6, 0.075, 'triangle', 0.22 + i * 0.1));
  }
  /** compass/sequence tone per direction index (0..3) */
  tone(i: number): void {
    const f = [523.25, 587.33, 659.25, 783.99][((i % 4) + 4) % 4]!;
    this.blip(f, 0.24, 0.11, 'triangle'); this.blip(f * 2, 0.18, 0.028, 'sine', 0.01);
  }
  /* ---- connecting-route foley ---- */
  drip(near = 1): void { const g = 0.035 * Math.max(0.15, Math.min(1, near)); this.blip(rf(1300, 1900), 0.09, g, 'sine', 0, rf(480, 700)); this.blip(rf(2400, 3000), 0.04, g * 0.4, 'sine', 0.012); }
  doorSlide(): void { this.burst('lowpass', 520, 1.1, 0.07, 0, 170); this.blip(74, 0.9, 0.06, 'sawtooth', 0, 56); this.thunk(); }
  doorCreak(): void { this.blip(140, 1.1, 0.05, 'sawtooth', 0, 92); this.blip(210, 0.7, 0.03, 'triangle', 0.25, 160); }
  gate(): void { this.blip(210, 0.18, 0.07, 'square', 0, 120); this.burst('highpass', 2600, 0.25, 0.06); this.blip(160, 0.2, 0.05, 'square', 0.16, 90); }
  locked(): void { this.blip(120, 0.12, 0.08, 'square'); this.blip(95, 0.14, 0.07, 'square', 0.14); }
  hiss(): void { this.burst('highpass', 3200, 1.6, 0.05, 0, 1400); }
  private motor: Stop | null = null;
  motorStart(): void {
    if (!this.ctx || this.motor) return;
    const rumble = this.noiseLayer('lowpass', 170, 0.8, 0.06, 6.5, 0.02);
    const whine = this.padLayer([55, 82.6], 'sawtooth', 0.007, 2.6, 0.5);
    this.blip(90, 0.35, 0.09, 'square', 0, 60);
    this.motor = () => { rumble(); whine(); };
  }
  motorStop(): void { this.motor?.(); this.motor = null; this.thunk(); }
  creak(): void { this.blip(96, 0.55, 0.07, 'sawtooth', 0, 64); this.burst('bandpass', 420, 0.4, 0.035, 0.05); }
  splash(): void { this.burst('lowpass', 900, 0.5, 0.13, 0, 240); }
  surge(): void { this.burst('lowpass', 1200, 1.6, 0.17, 0, 180); this.blip(46, 0.9, 0.13, 'sine', 0, 30); }
  drain(): void { this.burst('lowpass', 260, 3.2, 0.17, 0, 1400); this.blip(60, 2.2, 0.07, 'sine', 0.3, 38); }
  slosh(): void { this.burst('lowpass', 700, 0.35, 0.1, 0, 300); }
  shutter(): void { this.burst('highpass', 2200, 0.06, 0.08); this.blip(330, 0.08, 0.055, 'square', 0.05); }
  thunk(): void { this.blip(58, 0.22, 0.4, 'sine', 0, 40); this.burst('highpass', 1500, 0.05, 0.08); }
  sparks(): void {
    for (let i = 0; i < 9; i++) this.burst('highpass', rf(2800, 6000), rf(0.02, 0.05), rf(0.04, 0.09), i * rf(0.02, 0.05));
    this.blip(140, 0.28, 0.07, 'sawtooth', 0, 70);
  }
  lampRise(): void { this.blip(52, 1.8, 0.1, 'sawtooth', 0, 104); this.blip(104, 1.8, 0.045, 'triangle', 0.2, 208); this.burst('lowpass', 200, 1.8, 0.045, 0.2, 900); }
  rumbleOpen(): void { this.blip(38, 2.6, 0.17, 'sine', 0, 30); this.burst('lowpass', 140, 2.4, 0.12); }

  /* ---- long-running one-offs with their own stop ---- */
  private tape: Stop | null = null;
  tapeStart(): void {
    if (!this.ctx || this.tape) return;
    const hiss = this.noiseLayer('lowpass', 5200, 0.6, 0.022);
    const murmur = this.padLayer([112, 167], 'sawtooth', 0.01, 0.9, 0.9);
    this.blip(520, 0.06, 0.08, 'square'); // play-head clack
    this.tape = () => { hiss(); murmur(); };
  }
  tapeStop(): void { this.tape?.(); this.tape = null; this.blip(380, 0.05, 0.06, 'square'); }

  private heart: Stop | null = null;
  heartbeat(): void {
    if (!this.ctx || this.heart) return;
    const beat = () => { this.blip(50, 0.16, 0.2, 'sine', 0, 36); this.blip(46, 0.14, 0.13, 'sine', 0.34, 34); };
    beat();
    const id = window.setInterval(beat, 1150);
    this.heart = () => clearInterval(id);
  }
  heartbeatStop(): void { this.heart?.(); this.heart = null; }

  /* ---- the three endings: each gets a real score, not just a sting ---- */
  ending(kind: 'expose' | 'destroy' | 'bury'): void {
    if (!this.ctx) return;
    this.heartbeatStop();
    this.stopTheme();
    if (kind === 'expose') {
      // triumph: C · G · Am · F, bright bells, the beacon ringing out
      this.startMusic({
        bpm: 100,
        bars: [ma(48), ma(43), mi(45), ma(41)],
        bassPat: [0, null, 0, null, 0, null, 0, null],
        arpPat: [0, 2, 1, 3, 0, 2, 1, 3],
        arpOct: 24, arpType: 'sine',
        padGain: 0.055, bassGain: 0.055, arpGain: 0.045, hats: true, kick: true,
      });
      this.every(1.6, 1.7, () => this.blip(1046.5, 0.5, 0.04, 'sine')); // the light, sweeping
    } else if (kind === 'destroy') {
      // embers: Dm · Dm · Bb · A, low and slow, fire crackling through it
      this.startMusic({
        bpm: 60,
        bars: [mi(50), mi(50), ma(46), ma(45)],
        bassPat: [0, null, null, null, 0, null, null, null],
        arpPat: [null, null, 0, null, null, 2, null, null],
        arpOct: 12, arpType: 'triangle',
        padGain: 0.055, bassGain: 0.055, arpGain: 0.028,
      });
      this.blip(40, 2.6, 0.2, 'sine', 0, 28);
      this.every(0.14, 0.5, () => this.burst('bandpass', rf(900, 2400), rf(0.03, 0.09), rf(0.02, 0.06))); // fire
    } else {
      // the long goodnight: Am · Em · F · Am, pad only, the sea returning
      this.startMusic({
        bpm: 52,
        bars: [mi(45), mi(40), ma(41), mi(45)],
        arpPat: [null, null, null, 0, null, null, null, null],
        arpOct: 24, arpType: 'sine',
        padGain: 0.06, arpGain: 0.022,
      });
      this.layers.push(this.noiseLayer('lowpass', 300, 0.7, 0.045, 0.11, 0.028)); // the sea, again
    }
  }
}

export const Snd = new SoundEngine();
