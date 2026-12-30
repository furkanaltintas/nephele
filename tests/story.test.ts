import { describe, expect, it } from "vitest";
import { LAST_BEAT, restZone, sampleStory, scene, SCENES, sceneText } from "@/modules/story/timeline";

const beats = Array.from({ length: 263 }, (_, i) => (i / 262) * LAST_BEAT);
const numbers = (v: unknown): number[] =>
  typeof v === "number" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(numbers) : [];

describe("hikâye", () => {
  it("sahneler aralıksız dizilir", () => {
    SCENES.slice(1).forEach((s, i) => expect(s.from).toBe(SCENES[i].to));
    expect(SCENES.at(-1)!.to).toBe(LAST_BEAT);
  });

  it.each([0.46, 0.75, 1.78, 2.4])("en-boy %f için her vuruşta geçerli sayı üretir", (view) => {
    for (const b of beats) expect(numbers(sampleStory(b, view)).every(Number.isFinite)).toBe(true);
  });

  it("aynı vuruş ileri de geri de aynı kareyi verir", () => {
    const forward = beats.map((b) => JSON.stringify(sampleStory(b, 1.78)));
    const backward = [...beats].reverse().map((b) => JSON.stringify(sampleStory(b, 1.78)));
    expect(backward.reverse()).toEqual(forward);
  });

  it("kâğıt önce ayrılır, sonra yanarak birleşir, sonra bütünüyle yanar", () => {
    expect(sampleStory(2, 1.78).hera.spread).toBeGreaterThan(2);
    const whole = sampleStory(scene("birlesme").to, 1.78);
    expect([whole.hera.spread, whole.burn]).toEqual([0, 0]);
    expect(whole.forge).toBeGreaterThan(0.8);
    expect(sampleStory(scene("kapi").from, 1.78).burn).toBe(1);
  });

  it("kapı yolun sonunda açıktır, kamera hep ileri gider", () => {
    expect(sampleStory(scene("kapi").from, 1.78).olympos.door).toBe(0);
    expect(sampleStory(scene("avlu").from, 1.78).olympos.door).toBe(1);
    const z = beats.filter((b) => b >= scene("kapi").from).map((b) => sampleStory(b, 1.78).olympos.eye[2]);
    z.slice(1).forEach((v, i) => expect(v).toBeGreaterThanOrEqual(z[i] - 1e-9));
  });

  it("her durakta sahnenin yazısı tam okunur", () => {
    for (const s of SCENES)
      for (const b of restZone(s)) expect(sceneText(s.id, b)).toMatchObject({ enter: 1, leave: 0 });
  });

  it("aynı anda tek sahnenin yazısı görünür", () => {
    for (const b of beats)
      expect(SCENES.filter((s) => sceneText(s.id, b).visible).length).toBeLessThanOrEqual(1);
  });

  it("ilk ve son sahnenin yazısı uçlarda tam görünür", () => {
    expect(sceneText("acilis", 0)).toMatchObject({ enter: 1, leave: 0 });
    expect(sceneText("olympos", LAST_BEAT)).toMatchObject({ enter: 1, leave: 0 });
  });
});
