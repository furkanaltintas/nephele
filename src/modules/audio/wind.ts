/**
 * Sitenin kendi sesi. Kayıt dosyası yoktur; göklerin rüzgârı, tutuşma,
 * ateş ve yağmur Web Audio ile o anda üretilir.
 */

export interface WindMix {
  sacak: number;
  kume: number;
  katman: number;
  fire: number;
  rain: number;
}

const SCALE = [146.83, 155.56, 185.0, 196.0, 220.0, 233.08, 261.63, 293.66]; // re hicaz

function noiseBuffer(ctx: BaseAudioContext, seconds: number, brown: boolean) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = brown ? last * 3.2 : white;
  }
  return buffer;
}

export class Wind {
  readonly output: GainNode;
  private gains: Record<keyof WindMix, GainNode>;
  private sources: AudioScheduledSourceNode[] = [];
  private lastPluck = 0;

  constructor(private ctx: AudioContext) {
    this.output = ctx.createGain();
    this.output.gain.value = 0;
    const gain = () => {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(this.output);
      return g;
    };
    this.gains = { sacak: gain(), kume: gain(), katman: gain(), fire: gain(), rain: gain() };

    const white = noiseBuffer(ctx, 3, false);
    const brown = noiseBuffer(ctx, 4, true);

    // Saçak: buz ıslığı
    for (const [freq, q, lfo] of [
      [2350, 14, 0.11],
      [3520, 18, 0.17],
    ]) {
      const f = this.filter("bandpass", freq, q);
      this.loop(white).connect(f).connect(this.lfoGain(lfo, 0.5, 0.5)).connect(this.gains.sacak);
      this.lfo(lfo * 0.7, freq * 0.18, f.frequency);
    }
    // Küme: göğüs hizasında gök gürültüsü
    const rumble = this.filter("lowpass", 150, 0.8);
    this.loop(brown).connect(rumble).connect(this.lfoGain(0.23, 0.55, 0.45)).connect(this.gains.kume);
    this.osc("sine", 55, 0.16).connect(this.lfoGain(0.31, 0.5, 0.5)).connect(this.gains.kume);
    // Katman: bitmeyen mırıltı
    const hum = this.filter("lowpass", 720, 0.6);
    this.osc("triangle", 146.83, 0.09).connect(hum);
    this.osc("triangle", 147.6, 0.09).connect(hum);
    this.osc("sawtooth", 220, 0.025).connect(hum);
    this.osc("triangle", 293.2, 0.035).connect(hum);
    hum.connect(this.lfoGain(0.09, 0.7, 0.3)).connect(this.gains.katman);
    // Ateş ve yağmur
    this.loop(brown).connect(this.filter("highpass", 380, 0.7)).connect(this.gains.fire);
    this.loop(white).connect(this.filter("bandpass", 5200, 0.5)).connect(this.gains.rain);
  }

  setMix(mix: WindMix) {
    const t = this.ctx.currentTime;
    const scale: WindMix = { sacak: 0.34, kume: 0.85, katman: 0.75, fire: 0.75, rain: 0.05 };
    for (const key of Object.keys(scale) as (keyof WindMix)[])
      this.gains[key].gain.setTargetAtTime(mix[key] * scale[key], t, 0.35);
    if (mix.fire > 0.05 && Math.random() < mix.fire * 0.22) this.crackle();
  }

  setVolume(v: number) {
    this.output.gain.setTargetAtTime(v, this.ctx.currentTime, 0.4);
  }

  /** Yarıklar kapandıkça çalınan tel sesi. `step` 0..1 */
  pluck(step: number, amount = 0.16) {
    const { ctx } = this;
    const t = ctx.currentTime;
    if (t - this.lastPluck < 0.07) return;
    this.lastPluck = t;
    const note = SCALE[Math.floor(step * 997) % SCALE.length] * (step > 0.55 ? 2 : 1);
    this.tone(note, amount, 0.7, "triangle");
  }

  /** Kayıtlı bir sesi, krallığının perdesinde yeniden seslendirir. */
  playEnvelope(envelope: readonly number[], base: number, seconds: number) {
    const { ctx } = this;
    const t0 = ctx.currentTime + 0.03;
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = base;
    const g = ctx.createGain();
    g.gain.value = 0;
    envelope.forEach((v, i) => {
      const t = t0 + (i / envelope.length) * seconds;
      g.gain.linearRampToValueAtTime((v / 100) * 0.3, t);
      osc.frequency.linearRampToValueAtTime(base * (1 + (v / 100) * 0.12), t);
    });
    g.gain.linearRampToValueAtTime(0, t0 + seconds + 0.12);
    osc.connect(g).connect(this.output);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.2);
  }

  dispose() {
    this.sources.forEach((s) => s.stop());
    this.output.disconnect();
  }

  private tone(freq: number, amount: number, decay: number, type: OscillatorType) {
    const { ctx } = this;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amount, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    osc.connect(g).connect(this.output);
    osc.start(t);
    osc.stop(t + decay + 0.05);
  }

  private crackle() {
    this.tone(900 + Math.random() * 2600, 0.03 + Math.random() * 0.06, 0.03, "square");
  }

  private filter(type: BiquadFilterType, freq: number, q: number) {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }

  private loop(buffer: AudioBuffer) {
    const s = this.ctx.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    s.start();
    this.sources.push(s);
    return s;
  }

  private osc(type: OscillatorType, freq: number, amount: number) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.start();
    this.sources.push(o);
    const g = this.ctx.createGain();
    g.gain.value = amount;
    o.connect(g);
    return g;
  }

  private lfo(freq: number, depth: number, target: AudioParam) {
    const o = this.ctx.createOscillator();
    o.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = depth;
    o.connect(g).connect(target);
    o.start();
    this.sources.push(o);
  }

  private lfoGain(freq: number, center: number, depth: number) {
    const g = this.ctx.createGain();
    g.gain.value = center;
    this.lfo(freq, depth, g.gain);
    return g;
  }
}
