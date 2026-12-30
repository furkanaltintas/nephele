import { describe, expect, it } from "vitest";
import { BandLeveler, readBands, toEnvelope } from "@/modules/audio/bands";

const RATE = 48000;
const BINS = 1024;
const tone = (hz: number) => {
  const data = new Uint8Array(BINS);
  const i = Math.round(hz / (RATE / 2 / BINS));
  data.fill(255, i - 1, i + 2);
  return data;
};

describe("readBands", () => {
  it.each([
    [120, "low"],
    [900, "mid"],
    [5000, "high"],
  ] as const)("%i Hz sesi %s bandına düşer", (hz, band) => {
    const b = readBands(tone(hz), RATE);
    const others = (["low", "mid", "high"] as const).filter((k) => k !== band);
    expect(b[band]).toBeGreaterThan(0);
    others.forEach((k) => expect(b[k]).toBe(0));
  });
});

describe("BandLeveler", () => {
  it("sessizlikte sıfıra iner, ani seste yükselir ve 0..1 içinde kalır", () => {
    const lv = new BandLeveler();
    const quiet = { low: 0.02, mid: 0.02, high: 0.02, level: 0.02 };
    for (let i = 0; i < 120; i++) lv.push(quiet, 1 / 60);
    expect(lv.push(quiet, 1 / 60).level).toBeLessThan(0.05);
    let out = quiet;
    for (let i = 0; i < 20; i++) out = lv.push({ low: 0.9, mid: 0.1, high: 0.02, level: 0.3 }, 1 / 60);
    expect(out.low).toBeGreaterThan(0.7);
    Object.values(out).forEach((v) => {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    });
  });
});

describe("toEnvelope", () => {
  it("örnek sayısından bağımsız olarak istenen boyda çubuk verir", () => {
    for (const n of [1, 7, 48, 500]) {
      const e = toEnvelope(Array.from({ length: n }, (_, i) => i + 1), 48);
      expect(e).toHaveLength(48);
      expect(Math.max(...e)).toBe(100);
    }
  });
  it("sessizliği sıfır olarak bırakır", () => {
    expect(toEnvelope([], 4)).toEqual([0, 0, 0, 0]);
    expect(toEnvelope([0, 0], 4)).toEqual([0, 0, 0, 0]);
  });
});
