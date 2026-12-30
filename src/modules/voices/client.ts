import type { VoicePage } from "./schema";

async function read<T>(res: Response): Promise<T> {
  if (res.ok) return (await res.json()) as T;
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  throw new Error(body?.error ?? "The server did not answer. Try again in a moment.");
}

const call = <T,>(url: string) =>
  fetch(url).then(
    (r) => read<T>(r),
    () => {
      throw new Error("Could not connect. Check your internet and try again.");
    },
  );

export const fetchVoices = (q: { kingdom?: string; before?: number; limit?: number }) => {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined) params.set(k, String(v));
  return call<VoicePage>(`/api/voices?${params}`);
};
