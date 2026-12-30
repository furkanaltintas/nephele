import { KINGDOMS, type KingdomId } from "@/modules/kingdoms";

/**
 * In a human voice the low band is always the strongest. Dividing the raw values by the
 * usual balance of speech shows which way a voice leans.
 */
const USUAL = [0.5, 0.36, 0.14] as const;

export interface BandSum {
  low: number;
  mid: number;
  high: number;
}

/** The god whose ear is closest to the balance of the voice */
export function allegiance({ low, mid, high }: BandSum): KingdomId {
  const lifted = [low, mid, high].map((v, i) => v / USUAL[i]);
  const total = lifted[0] + lifted[1] + lifted[2];
  if (total <= 0) return "eos";
  const share = lifted.map((v) => v / total);
  const far = (ear: readonly number[]) => ear.reduce((s, e, i) => s + (e - share[i]) ** 2, 0);
  return KINGDOMS.reduce((best, k) => (far(k.ear) < far(best.ear) ? k : best)).id;
}
