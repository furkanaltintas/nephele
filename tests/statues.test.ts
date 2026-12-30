import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { KINGDOMS } from "@/modules/kingdoms";
import { STATUES } from "@/modules/statues/scenes";
import { sampleStory, scene } from "@/modules/story/timeline";

const statues = KINGDOMS.filter((k) => k.form === "heykel");

describe("heykeller", () => {
  it.each(statues.map((k) => k.id))("%s için sahne ve sağlam bir tarama dosyası var", (id) => {
    expect(STATUES).toHaveProperty(id);
    const file = gunzipSync(readFileSync(`public/statues/${id}.bin`));
    const n = file.readUInt32LE(0);
    const m = file.readUInt32LE(4) * 3;
    expect(n).toBeLessThanOrEqual(65535);
    expect(file.length).toBe(20 + n * 6 + n * 4 + m * 2);
    const at = file.length - m * 2;
    let last = 0;
    let top = 0;
    for (let i = 0; i < m; i++) top = Math.max(top, (last = (last + file[at + i] + (file[at + m + i] << 8)) & 65535));
    expect(top).toBe(n - 1);
  });

  it("heykel yalnızca kendi sahnesinde görünür, sınırlarda gök kapanır", () => {
    for (const k of KINGDOMS) {
      const s = scene(k.id);
      const middle = sampleStory((s.from + s.to) / 2, 1.78).statue;
      expect(middle?.id).toBe(k.form === "heykel" ? k.id : undefined);
      if (middle) expect(middle.presence).toBe(1);
      expect(sampleStory(s.from + 1e-6, 1.78).statue?.presence ?? 0).toBeLessThan(0.001);
    }
  });
});
