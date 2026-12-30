"use client";

import { useState, useSyncExternalStore } from "react";
import { KINGDOMS, type KingdomId } from "@/modules/kingdoms";
import { fetchVoices } from "../client";
import type { KingdomTotals, VoicePage } from "../schema";
import { VoiceList } from "./VoiceList";

const watchSize = (fn: () => void) => {
  addEventListener("resize", fn);
  return () => removeEventListener("resize", fn);
};
/** Ekrana kaç satır sığar: sayfa kaymadığı için defter yaprak yaprak çevrilir. */
const rowsThatFit = () => {
  const narrow = innerWidth < 768;
  return Math.max(2, Math.min(8, Math.floor((innerHeight - (narrow ? 470 : 442)) / (narrow ? 117 : 73))));
};

export function Ledger({ first, totals }: { first: VoicePage; totals: KingdomTotals }) {
  const rows = useSyncExternalStore(watchSize, rowsThatFit, () => 5);
  const [filter, setFilter] = useState<KingdomId | undefined>();
  const [page, setPage] = useState(first);
  const [at, setAt] = useState(0);
  const [count, setCount] = useState(totals);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (kingdom: KingdomId | undefined, before?: number) => {
    setBusy(true);
    setError(null);
    try {
      const next = await fetchVoices({ kingdom, before, limit: 24 });
      setPage((p) => (before ? { ...next, voices: [...p.voices, ...next.voices] } : next));
      setFilter(kingdom);
      if (!before) setAt(0);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const removed = (id: number) => {
    const gone = page.voices.find((v) => v.id === id);
    setPage((p) => ({ ...p, voices: p.voices.filter((v) => v.id !== id) }));
    if (gone) setCount((c) => ({ ...c, [gone.kingdom]: c[gone.kingdom] - 1 }));
  };

  const all = Object.values(count).reduce((a, b) => a + b, 0);
  const total = filter ? count[filter] : all;
  const start = Math.min(at, Math.max(0, total - 1));
  const shown = page.voices.slice(start, start + rows);
  const older = start + rows < total;

  const turn = async () => {
    const next = start + rows;
    if (next + rows > page.voices.length && page.next && !(await load(filter, page.next))) return;
    setAt(next);
  };

  return (
    <>
      <div role="group" aria-label="Tanrıya göre süz" className="flex flex-wrap gap-2 sm:gap-3">
        <button type="button" className="dugme bos" aria-pressed={!filter} disabled={busy} onClick={() => load(undefined)}>
          Hepsi ({all})
        </button>
        {KINGDOMS.map((k) => (
          <button key={k.id} type="button" className="dugme bos" aria-pressed={filter === k.id} disabled={busy} onClick={() => load(k.id)}>
            {k.god} ({count[k.id]})
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-4 text-kor">
          {error}
        </p>
      )}
      <div className="mt-5 border-t-2 border-murekkep" aria-busy={busy}>
        {shown.length ? <VoiceList voices={shown} onRemoved={removed} /> : <p className="py-5">Bu gökte henüz ses yok.</p>}
      </div>
      {(start > 0 || older) && (
        <div className="mt-5 flex items-center gap-3">
          <button type="button" className="dugme bos" disabled={busy || start === 0} onClick={() => setAt(Math.max(0, start - rows))}>
            Daha yeni
          </button>
          <button type="button" className="dugme bos" disabled={busy || !older} onClick={turn}>
            Daha eski
          </button>
          <p className="text-kucuk" aria-live="polite">
            {total} sesin {start + 1}–{Math.min(total, start + rows)} arası
          </p>
        </div>
      )}
    </>
  );
}
