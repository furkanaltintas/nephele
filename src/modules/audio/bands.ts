/** Ses çözümlemesinin saf kısmı: tarayıcıya bağlı değildir, test edilebilir. */

export interface Bands {
  low: number;
  mid: number;
  high: number;
  level: number;
}

export const SILENCE: Bands = { low: 0, mid: 0, high: 0, level: 0 };

export const BAND_EDGES = {
  low: [40, 260],
  mid: [260, 2000],
  high: [2000, 9000],
} as const;

function average(data: ArrayLike<number>, from: number, to: number) {
  const a = Math.max(0, Math.floor(from));
  const b = Math.min(data.length, Math.max(a + 1, Math.ceil(to)));
  let sum = 0;
  for (let i = a; i < b; i++) sum += data[i];
  return b > a ? sum / (b - a) / 255 : 0;
}

/** Frekans verisini (0..255) üç banda indirger. */
export function readBands(freq: ArrayLike<number>, sampleRate: number): Bands {
  const hz = sampleRate / 2 / freq.length;
  const low = average(freq, BAND_EDGES.low[0] / hz, BAND_EDGES.low[1] / hz);
  const mid = average(freq, BAND_EDGES.mid[0] / hz, BAND_EDGES.mid[1] / hz);
  const high = average(freq, BAND_EDGES.high[0] / hz, BAND_EDGES.high[1] / hz);
  return { low, mid, high, level: (low + mid + high) / 3 };
}

/**
 * Kısık mikrofonla yüksek müziği aynı aralığa getirir.
 * Her bandın yakın geçmişteki tepe ve taban değerini izler.
 */
export class BandLeveler {
  private peak = { low: 0.25, mid: 0.2, high: 0.12 };
  private floor = { low: 0.1, mid: 0.06, high: 0.03 };
  private out: Bands = { ...SILENCE };

  push(raw: Bands, dt: number): Bands {
    const next = { ...SILENCE };
    for (const key of ["low", "mid", "high"] as const) {
      const v = raw[key];
      this.peak[key] = Math.max(v, this.peak[key] - dt * 0.03, 0.1);
      this.floor[key] += (v - this.floor[key]) * (v < this.floor[key] ? 1 - Math.exp(-dt * 6) : 1 - Math.exp(-dt * 0.12));
      const span = Math.max(0.08, this.peak[key] - this.floor[key]);
      const norm = Math.min(1, Math.max(0, (v - this.floor[key]) / span - 0.06));
      const rate = norm > this.out[key] ? 18 : 5;
      next[key] = this.out[key] + (norm - this.out[key]) * (1 - Math.exp(-dt * rate));
    }
    next.level = Math.max(next.low, next.mid, next.high) * 0.6 + ((next.low + next.mid + next.high) / 3) * 0.4;
    this.out = next;
    return next;
  }
}

/** Değişken sayıda ses şiddeti örneğini sabit sayıda çubuğa indirger (0..100). */
export function toEnvelope(samples: readonly number[], size: number): number[] {
  if (samples.length === 0) return new Array(size).fill(0);
  const bars = Array.from({ length: size }, (_, i) => {
    const a = Math.floor((i * samples.length) / size);
    const b = Math.max(a + 1, Math.floor(((i + 1) * samples.length) / size));
    let max = 0;
    for (let j = a; j < b && j < samples.length; j++) max = Math.max(max, samples[j]);
    return max;
  });
  const top = Math.max(...bars);
  if (top <= 0.0001) return bars.map(() => 0);
  return bars.map((v) => Math.round(Math.pow(v / top, 0.8) * 100));
}
