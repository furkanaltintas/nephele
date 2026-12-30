import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { SceneId } from "@/modules/story/timeline";
import { LAST_BEAT, restZone, sampleStory, scene, SCENES, sceneText } from "@/modules/story/timeline";

const beats = Array.from({ length: 263 }, (_, i) => (i / 262) * LAST_BEAT);
const numbers = (v: unknown): number[] =>
  typeof v === "number" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(numbers) : [];

describe("story", () => {
  it("scenes follow each other without gaps", () => {
    SCENES.slice(1).forEach((s, i) => expect(s.from).toBe(SCENES[i].to));
    expect(SCENES.at(-1)!.to).toBe(LAST_BEAT);
  });

  it.each([0.46, 0.75, 1.78, 2.4])("gives valid numbers on every beat at aspect ratio %f", (view) => {
    for (const b of beats) expect(numbers(sampleStory(b, view)).every(Number.isFinite)).toBe(true);
  });

  it("a beat gives the same frame going forward and backward", () => {
    const forward = beats.map((b) => JSON.stringify(sampleStory(b, 1.78)));
    const backward = [...beats].reverse().map((b) => JSON.stringify(sampleStory(b, 1.78)));
    expect(backward.reverse()).toEqual(forward);
  });

  it("the paper parts first, then joins in fire, then burns up", () => {
    expect(sampleStory(2, 1.78).hera.spread).toBeGreaterThan(2);
    const whole = sampleStory(scene("mending").to, 1.78);
    expect([whole.hera.spread, whole.burn]).toEqual([0, 0]);
    expect(whole.forge).toBeGreaterThan(0.8);
    expect(sampleStory(scene("gate").from, 1.78).burn).toBe(1);
  });

  it("the gate is open at the end of the way, the camera always moves forward", () => {
    expect(sampleStory(scene("gate").from, 1.78).olympus.door).toBe(0);
    expect(sampleStory(scene("court").from, 1.78).olympus.door).toBe(1);
    const z = beats.filter((b) => b >= scene("gate").from).map((b) => sampleStory(b, 1.78).olympus.eye[2]);
    z.slice(1).forEach((v, i) => expect(v).toBeGreaterThanOrEqual(z[i] - 1e-9));
  });

  it("the text of the scene is fully readable at every stop", () => {
    for (const s of SCENES)
      for (const b of restZone(s)) expect(sceneText(s.id, b)).toMatchObject({ enter: 1, leave: 0 });
  });

  it("every scene named on the page is in the timeline, an unknown one stays hidden", () => {
    const page = readFileSync("src/modules/story/StoryStage.tsx", "utf8");
    const named = [...page.matchAll(/data-scene="([^"]+)"/g)].map((m) => m[1]);
    expect(named.length).toBeGreaterThan(0);
    for (const id of named) expect(SCENES.map((s) => s.id)).toContain(id);
    expect(sceneText("gone" as SceneId, 1).visible).toBe(false);
  });

  it("only one scene shows its text at a time", () => {
    for (const b of beats)
      expect(SCENES.filter((s) => sceneText(s.id, b).visible).length).toBeLessThanOrEqual(1);
  });

  it("the first and last scene show their text fully at the ends", () => {
    expect(sceneText("opening", 0)).toMatchObject({ enter: 1, leave: 0 });
    expect(sceneText("olympus", LAST_BEAT)).toMatchObject({ enter: 1, leave: 0 });
  });
});
