import "server-only";
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "@/lib/db";
import type { KingdomId } from "@/modules/kingdoms";
import type { KingdomTotals } from "../schema";

export interface VoiceRecord {
  id: number;
  name: string | null;
  kingdom: KingdomId;
  envelope: number[];
  ownerHash: string | null;
  sample: boolean;
  createdAt: string;
}

/** Storage contract. Moving to PostgreSQL only takes a new implementation of this interface. */
export interface VoiceRepository {
  list(q: { kingdom?: KingdomId; before?: number; limit: number }): VoiceRecord[];
  add(v: { name: string | null; kingdom: KingdomId; envelope: number[]; ownerHash: string }): VoiceRecord;
  removeOwned(id: number, ownerHash: string): boolean;
  totals(): KingdomTotals;
}

interface Row {
  id: number;
  name: string | null;
  kingdom: KingdomId;
  envelope: string;
  owner_hash: string | null;
  sample: number;
  created_at: string;
}

const toRecord = (r: Row): VoiceRecord => ({
  id: r.id,
  name: r.name,
  kingdom: r.kingdom,
  envelope: JSON.parse(r.envelope) as number[],
  ownerHash: r.owner_hash,
  sample: r.sample === 1,
  createdAt: r.created_at,
});

export function sqliteVoices(db: DatabaseSync): VoiceRepository {
  return {
    list({ kingdom, before, limit }) {
      const rows = db
        .prepare(
          `SELECT * FROM voices
           WHERE (:kingdom IS NULL OR kingdom = :kingdom) AND (:before IS NULL OR id < :before)
           ORDER BY id DESC LIMIT :limit`,
        )
        .all({ kingdom: kingdom ?? null, before: before ?? null, limit }) as unknown as Row[];
      return rows.map(toRecord);
    },
    add({ name, kingdom, envelope, ownerHash }) {
      const row = db
        .prepare(
          `INSERT INTO voices (name, kingdom, envelope, owner_hash, created_at)
           VALUES (:name, :kingdom, :envelope, :ownerHash, :createdAt) RETURNING *`,
        )
        .get({
          name,
          kingdom,
          envelope: JSON.stringify(envelope),
          ownerHash,
          createdAt: new Date().toISOString(),
        }) as unknown as Row;
      return toRecord(row);
    },
    removeOwned(id, ownerHash) {
      return db.prepare("DELETE FROM voices WHERE id = ? AND owner_hash = ?").run(id, ownerHash).changes === 1;
    },
    totals() {
      const totals: KingdomTotals = { athena: 0, eos: 0, zeus: 0, artemis: 0, aphrodite: 0 };
      const rows = db.prepare("SELECT kingdom, COUNT(*) AS n FROM voices GROUP BY kingdom").all() as unknown as {
        kingdom: KingdomId;
        n: number;
      }[];
      rows.forEach((r) => (totals[r.kingdom] = r.n));
      return totals;
    },
  };
}

export const voices = () => sqliteVoices(getDb());
