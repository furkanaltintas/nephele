/** The pure part of the sound analysis: independent of the browser, testable. */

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

/** Reduces frequency data (0..255) to three bands. */
export function readBands(freq: ArrayLike<number>, sampleRate: number): Bands {
  const hz = sampleRate / 2 / freq.length;
  const low = average(freq, BAND_EDGES.low[0] / hz, BAND_EDGES.low[1] / hz);
  const mid = average(freq, BAND_EDGES.mid[0] / hz, BAND_EDGES.mid[1] / hz);
  const high = average(freq, BAND_EDGES.high[0] / hz, BAND_EDGES.high[1] / hz);
  return { low, mid, high, level: (low + mid + high) / 3 };
}

/**
 * Brings a quiet microphone and loud music into the same range.
 * Follows the recent peak and floor of each band.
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
