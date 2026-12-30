import type { VoicePage } from "./schema";

async function read<T>(res: Response): Promise<T> {
  if (res.ok) return (res.status === 204 ? undefined : await res.json()) as T;
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  throw new Error(body?.error ?? "Sunucu yanıt vermedi. Biraz sonra yeniden dene.");
}

const call = <T,>(url: string, init?: RequestInit) =>
  fetch(url, init).then(
    (r) => read<T>(r),
    () => {
      throw new Error("Bağlantı kurulamadı. İnternetini kontrol edip yeniden dene.");
    },
  );

export const fetchVoices = (q: { kingdom?: string; before?: number; limit?: number }) => {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined) params.set(k, String(v));
  return call<VoicePage>(`/api/voices?${params}`);
};

export const deleteVoice = (id: number) => call<void>(`/api/voices/${id}`, { method: "DELETE" });

/** Defter değişince sahnedeki ateşi tazeler. */
export const VOICES_CHANGED = "bulutname:voices";
export const announceVoices = () => dispatchEvent(new Event(VOICES_CHANGED));
