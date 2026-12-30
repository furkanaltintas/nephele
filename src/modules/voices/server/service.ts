import "server-only";
import type { z } from "zod";
import { allegiance } from "../allegiance";
import type { listVoicesSchema, newVoiceSchema, VoicePage, VoiceView } from "../schema";
import type { VoiceRecord, VoiceRepository } from "./repository";

const toView = (r: VoiceRecord, owner: string | null): VoiceView => ({
  id: r.id,
  name: r.name,
  kingdom: r.kingdom,
  envelope: r.envelope,
  createdAt: r.createdAt,
  sample: r.sample,
  mine: owner !== null && r.ownerHash === owner,
});

export function listVoices(
  repo: VoiceRepository,
  q: z.output<typeof listVoicesSchema>,
  owner: string | null,
): VoicePage {
  const rows = repo.list({ ...q, limit: q.limit + 1 });
  const page = rows.slice(0, q.limit);
  return {
    voices: page.map((r) => toView(r, owner)),
    next: rows.length > q.limit ? page[page.length - 1].id : null,
  };
}

/** The server decides the kingdom, not the client. */
export function addVoice(repo: VoiceRepository, input: z.output<typeof newVoiceSchema>, owner: string) {
  const record = repo.add({
    name: input.name || null,
    envelope: input.envelope,
    kingdom: allegiance(input.bands),
    ownerHash: owner,
  });
  return { voice: toView(record, owner), totals: repo.totals() };
}
