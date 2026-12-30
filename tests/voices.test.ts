import { DatabaseSync } from "node:sqlite";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { DELETE } from "@/app/api/voices/[id]/route";
import { GET, POST } from "@/app/api/voices/route";
import { migrate } from "@/lib/db";
import { allegiance, bandsFromDrawing } from "@/modules/voices/allegiance";
import { newVoiceSchema } from "@/modules/voices/schema";
import { sqliteVoices, type VoiceRepository } from "@/modules/voices/server/repository";
import { listVoices } from "@/modules/voices/server/service";

const envelope = Array.from({ length: 48 }, (_, i) => (i * 7) % 100);
const bands = { low: 0.8, mid: 0.1, high: 0.02 };

describe("tanrı seçimi", () => {
  it.each([
    [{ low: 0.9, mid: 0.08, high: 0.02 }, "zeus"],
    [{ low: 0.3, mid: 0.65, high: 0.05 }, "eos"],
    [{ low: 0.2, mid: 0.1, high: 0.7 }, "athena"],
    [{ low: 0.1, mid: 0.45, high: 0.2 }, "artemis"],
    [{ low: 0.6, mid: 0.05, high: 0.18 }, "afrodit"],
    [{ low: 0.5, mid: 0.36, high: 0.14 }, "eos"],
    [{ low: 0, mid: 0, high: 0 }, "eos"],
  ] as const)("%o sesini %s duyar", (heard, god) => expect(allegiance(heard)).toBe(god));

  it.each([
    [80, "athena"],
    [22, "afrodit"],
    [15, "artemis"],
    [8, "eos"],
    [2, "zeus"],
  ] as const)("çizimde komşu çubuk farkı %i ise %s duyar", (jump, god) =>
    expect(allegiance(bandsFromDrawing(Array.from({ length: 48 }, (_, i) => 10 + (i % 2) * jump)))).toBe(god),
  );
});

describe("doğrulama", () => {
  const parse = (over: object) => newVoiceSchema.safeParse({ name: "", envelope, bands, ...over });
  it("adı temizler", () => expect(parse({ name: "  Nur   Işık " }).data?.name).toBe("Nur Işık"));
  it.each([
    ["uzun ad", { name: "a".repeat(25) }],
    ["işaretleme içeren ad", { name: "<b>x</b>" }],
    ["eksik dalga", { envelope: envelope.slice(1) }],
    ["sessiz dalga", { envelope: envelope.map(() => 0) }],
    ["aralık dışı değer", { envelope: envelope.map(() => 101) }],
    ["negatif bant", { bands: { ...bands, low: -1 } }],
  ])("%s kabul edilmez", (_, over) => expect(parse(over).success).toBe(false));
});

describe("depo", () => {
  let repo: VoiceRepository;
  beforeEach(() => {
    const db = new DatabaseSync(":memory:");
    migrate(db);
    migrate(db); // İkinci çalıştırma örnekleri çoğaltmamalı
    repo = sqliteVoices(db);
  });

  it("altı örnek sesle başlar", () => {
    const { voices } = listVoices(repo, { limit: 48 }, "biri");
    expect(voices).toHaveLength(6);
    expect(voices.every((v) => v.sample && !v.mine)).toBe(true);
  });
  it("sayfalar çakışmaz ve biter", () => {
    const seen: number[] = [];
    let before: number | undefined;
    do {
      const p = listVoices(repo, { limit: 4, before }, null);
      seen.push(...p.voices.map((v) => v.id));
      before = p.next ?? undefined;
    } while (before);
    expect(seen).toEqual([6, 5, 4, 3, 2, 1]);
  });
  it("yalnızca sahibi silebilir", () => {
    const v = repo.add({ name: null, kingdom: "zeus", envelope, ownerHash: "a" });
    expect(repo.removeOwned(v.id, "b")).toBe(false);
    expect(repo.removeOwned(v.id, "a")).toBe(true);
    expect(repo.totals()).toEqual({ athena: 1, eos: 1, zeus: 2, artemis: 1, afrodit: 1 });
  });
});

describe("uç noktalar", () => {
  const url = "http://localhost:3210/api/voices";
  const call = (body: unknown, headers: Record<string, string> = {}) =>
    POST(
      new NextRequest(url, {
        method: "POST",
        body: typeof body === "string" ? body : JSON.stringify(body),
        headers: { host: "localhost:3210", origin: "http://localhost:3210", ...headers },
      }),
    );
  const remove = (id: number, cookie?: string) =>
    DELETE(
      new NextRequest(`${url}/${id}`, {
        method: "DELETE",
        headers: { host: "localhost:3210", origin: "http://localhost:3210", ...(cookie ? { cookie } : {}) },
      }),
      { params: Promise.resolve({ id: String(id) }) },
    );

  it("bırakır, listeler, başkasına sildirmez, sahibine sildirir", async () => {
    const res = await call({ name: "Deneme", envelope, bands }, { "x-forwarded-for": "10.0.0.1" });
    expect(res.status).toBe(201);
    const setCookie = res.headers.get("set-cookie")!;
    expect(setCookie).toMatch(/HttpOnly/i);
    const cookie = setCookie.split(";")[0];
    const { voice } = await res.json();
    expect(voice).toMatchObject({ name: "Deneme", kingdom: "zeus", mine: true, sample: false });
    expect(JSON.stringify(voice)).not.toContain("wner");

    const asStranger = await (await GET(new NextRequest(url))).json();
    expect(asStranger.voices[0]).toMatchObject({ id: voice.id, mine: false });

    expect((await remove(voice.id)).status).toBe(404);
    expect((await remove(voice.id, `bulutname_sahip=${"0".repeat(48)}`)).status).toBe(404);
    expect((await remove(voice.id, cookie)).status).toBe(204);
    expect((await remove(voice.id, cookie)).status).toBe(404);
  });

  it("yabancı kökeni, bozuk ve büyük gövdeyi geri çevirir", async () => {
    expect((await call({ name: "", envelope, bands }, { origin: "https://baska.example" })).status).toBe(403);
    expect((await call("{")).status).toBe(400);
    expect((await call("x".repeat(5000))).status).toBe(413);
    expect((await call({ name: "", envelope: [], bands })).status).toBe(422);
    expect((await GET(new NextRequest(`${url}?limit=900`))).status).toBe(400);
  });

  it("on dakikada on ikiden fazla sesi durdurur", async () => {
    const from = { "x-forwarded-for": "10.0.0.2" };
    for (let i = 0; i < 12; i++) expect((await call({ name: "", envelope, bands }, from)).status).toBe(201);
    expect((await call({ name: "", envelope, bands }, from)).status).toBe(429);
    expect((await call({ name: "", envelope, bands }, { "x-forwarded-for": "10.0.0.3" })).status).toBe(201);
  });
});
