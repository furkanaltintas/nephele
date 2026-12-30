import { DatabaseSync } from "node:sqlite";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { DELETE } from "@/app/api/voices/[id]/route";
import { GET, POST } from "@/app/api/voices/route";
import { migrate } from "@/lib/db";
import { allegiance } from "@/modules/voices/allegiance";
import { newVoiceSchema } from "@/modules/voices/schema";
import { sqliteVoices, type VoiceRepository } from "@/modules/voices/server/repository";
import { listVoices } from "@/modules/voices/server/service";

const envelope = Array.from({ length: 48 }, (_, i) => (i * 7) % 100);
const bands = { low: 0.8, mid: 0.1, high: 0.02 };

describe("choosing a god", () => {
  it.each([
    [{ low: 0.9, mid: 0.08, high: 0.02 }, "zeus"],
    [{ low: 0.3, mid: 0.65, high: 0.05 }, "eos"],
    [{ low: 0.2, mid: 0.1, high: 0.7 }, "athena"],
    [{ low: 0.1, mid: 0.45, high: 0.2 }, "artemis"],
    [{ low: 0.6, mid: 0.05, high: 0.18 }, "aphrodite"],
    [{ low: 0.5, mid: 0.36, high: 0.14 }, "eos"],
    [{ low: 0, mid: 0, high: 0 }, "eos"],
  ] as const)("hears %o as %s", (heard, god) => expect(allegiance(heard)).toBe(god));
});

describe("validation", () => {
  const parse = (over: object) => newVoiceSchema.safeParse({ name: "", envelope, bands, ...over });
  it("cleans up the name", () => expect(parse({ name: "  Zoë   Ångström " }).data?.name).toBe("Zoë Ångström"));
  it.each([
    ["long name", { name: "a".repeat(25) }],
    ["name with markup", { name: "<b>x</b>" }],
    ["incomplete waveform", { envelope: envelope.slice(1) }],
    ["silent waveform", { envelope: envelope.map(() => 0) }],
    ["value out of range", { envelope: envelope.map(() => 101) }],
    ["negative band", { bands: { ...bands, low: -1 } }],
  ])("rejects: %s", (_, over) => expect(parse(over).success).toBe(false));
});

describe("storage", () => {
  let repo: VoiceRepository;
  beforeEach(() => {
    const db = new DatabaseSync(":memory:");
    migrate(db);
    migrate(db); // Running it twice must not duplicate the samples
    repo = sqliteVoices(db);
  });

  it("starts with six sample voices", () => {
    const { voices } = listVoices(repo, { limit: 48 }, "someone");
    expect(voices).toHaveLength(6);
    expect(voices.every((v) => v.sample && !v.mine)).toBe(true);
  });
  it("pages do not overlap and come to an end", () => {
    const seen: number[] = [];
    let before: number | undefined;
    do {
      const p = listVoices(repo, { limit: 4, before }, null);
      seen.push(...p.voices.map((v) => v.id));
      before = p.next ?? undefined;
    } while (before);
    expect(seen).toEqual([6, 5, 4, 3, 2, 1]);
  });
  it("only the owner can delete", () => {
    const v = repo.add({ name: null, kingdom: "zeus", envelope, ownerHash: "a" });
    expect(repo.removeOwned(v.id, "b")).toBe(false);
    expect(repo.removeOwned(v.id, "a")).toBe(true);
    expect(repo.totals()).toEqual({ athena: 1, eos: 1, zeus: 2, artemis: 1, aphrodite: 1 });
  });
});

describe("endpoints", () => {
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

  it("adds, lists, refuses a stranger's delete, accepts the owner's", async () => {
    const res = await call({ name: "Test", envelope, bands }, { "x-forwarded-for": "10.0.0.1" });
    expect(res.status).toBe(201);
    const setCookie = res.headers.get("set-cookie")!;
    expect(setCookie).toMatch(/HttpOnly/i);
    const cookie = setCookie.split(";")[0];
    const { voice } = await res.json();
    expect(voice).toMatchObject({ name: "Test", kingdom: "zeus", mine: true, sample: false });
    expect(JSON.stringify(voice)).not.toContain("wner");

    const asStranger = await (await GET(new NextRequest(url))).json();
    expect(asStranger.voices[0]).toMatchObject({ id: voice.id, mine: false });

    expect((await remove(voice.id)).status).toBe(404);
    expect((await remove(voice.id, `nephele_owner=${"0".repeat(48)}`)).status).toBe(404);
    expect((await remove(voice.id, cookie)).status).toBe(204);
    expect((await remove(voice.id, cookie)).status).toBe(404);
  });

  it("turns away a foreign origin and a broken or large body", async () => {
    expect((await call({ name: "", envelope, bands }, { origin: "https://other.example" })).status).toBe(403);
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
