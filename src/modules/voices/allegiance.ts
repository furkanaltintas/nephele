import { KINGDOMS, type KingdomId } from "@/modules/kingdoms";

/**
 * İnsan sesinde kalın bant her zaman daha güçlüdür. Ham değerleri konuşmanın
 * olağan dağılımına bölünce hangi yöne kaydığı ortaya çıkar.
 */
const USUAL = [0.5, 0.36, 0.14] as const;

export interface BandSum {
  low: number;
  mid: number;
  high: number;
}

/** Sesin dağılımına kulağı en yakın olan tanrı */
export function allegiance({ low, mid, high }: BandSum): KingdomId {
  const lifted = [low, mid, high].map((v, i) => v / USUAL[i]);
  const total = lifted[0] + lifted[1] + lifted[2];
  if (total <= 0) return "eos";
  const share = lifted.map((v) => v / total);
  const far = (ear: readonly number[]) => ear.reduce((s, e, i) => s + (e - share[i]) ** 2, 0);
  return KINGDOMS.reduce((best, k) => (far(k.ear) < far(best.ear) ? k : best)).id;
}

/** Çizilen dalganın pürüzü: ağır salınım kalına, sık iniş çıkış tize gider. */
const ROUGHNESS: readonly [upTo: number, id: KingdomId][] = [
  [0.05, "zeus"],
  [0.11, "eos"],
  [0.18, "artemis"],
  [0.28, "afrodit"],
  [Infinity, "athena"],
];

export function bandsFromDrawing(envelope: readonly number[]): BandSum {
  let turn = 0;
  for (let i = 1; i < envelope.length; i++) turn += Math.abs(envelope[i] - envelope[i - 1]);
  const rough = turn / Math.max(1, envelope.length - 1) / 100;
  const id = ROUGHNESS.find(([upTo]) => rough <= upTo)![1];
  const [low, mid, high] = KINGDOMS.find((k) => k.id === id)!.ear;
  return { low: low * USUAL[0], mid: mid * USUAL[1], high: high * USUAL[2] };
}
