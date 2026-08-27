/**
 * Procedural WebAudio SFX — zero assets, synthesized per event.
 * Context is created lazily on the first user gesture.
 */

type Wave = OscillatorType;

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private _muted = false;

  constructor() {
    try {
      this._muted = localStorage.getItem("goom.muted") === "1";
    } catch {
      this._muted = false;
    }
  }

  get muted() {
    return this._muted;
  }

  setMuted(m: boolean) {
    this._muted = m;
    try {
      localStorage.setItem("goom.muted", m ? "1" : "0");
    } catch {
      /* noop */
    }
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  }

  /** Must be called from a user gesture at least once. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const AC: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this._muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
  }

  private tone(f0: number, f1: number, dur: number, type: Wave, gain: number, delay = 0) {
    if (!this.ctx || !this.master || this._muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, f0), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  private noise(dur: number, gain: number, cutoff: number, delay = 0) {
    if (!this.ctx || !this.master || this._muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.setValueAtTime(cutoff, t0);
    filt.frequency.exponentialRampToValueAtTime(Math.max(40, cutoff * 0.2), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt).connect(g).connect(this.master);
    src.start(t0);
  }

  ui() {
    this.tone(840, 1180, 0.06, "triangle", 0.12);
  }

  jump() {
    this.tone(280, 640, 0.13, "sine", 0.16);
  }

  land() {
    this.noise(0.08, 0.1, 900);
  }

  /** Stomp pop — pitch climbs with the combo chain. */
  stomp(combo: number) {
    const step = Math.min(combo, 14);
    const f = 300 * Math.pow(2, step / 12);
    this.tone(f, f * 0.4, 0.1, "square", 0.2);
    this.noise(0.1, 0.16, 2400);
    if (combo >= 4) this.tone(f * 2, f * 2.4, 0.09, "triangle", 0.1, 0.02);
  }

  nearMiss() {
    this.tone(1500, 2100, 0.07, "sine", 0.08);
  }

  hit() {
    this.noise(0.22, 0.32, 700);
    this.tone(160, 46, 0.3, "sawtooth", 0.26);
  }

  heal() {
    this.tone(620, 620, 0.09, "triangle", 0.14);
    this.tone(830, 830, 0.09, "triangle", 0.14, 0.08);
    this.tone(1240, 1240, 0.14, "triangle", 0.14, 0.16);
  }

  milestone() {
    this.tone(880, 880, 0.07, "square", 0.09);
    this.tone(1320, 1320, 0.12, "square", 0.09, 0.07);
  }

  speedUp() {
    this.tone(300, 900, 0.24, "sawtooth", 0.1);
  }

  ko() {
    this.noise(0.5, 0.4, 1200);
    this.tone(400, 40, 0.7, "sawtooth", 0.24);
    this.tone(200, 30, 0.9, "square", 0.18, 0.1);
  }

  gameStart() {
    this.tone(220, 440, 0.12, "square", 0.12);
    this.tone(440, 880, 0.14, "square", 0.12, 0.1);
    this.tone(880, 1760, 0.2, "square", 0.12, 0.22);
  }
}

export const sfx = new Sfx();
