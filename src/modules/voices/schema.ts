import { z } from "zod";
import { KINGDOM_IDS } from "@/modules/kingdoms";

export const ENVELOPE_SIZE = 48;
export const NAME_MAX = 24;
export const PAGE_MAX = 48;

const share = z.number().finite().min(0).max(1e6);

export const newVoiceSchema = z.object({
  name: z
    .string()
    .transform((s) => s.normalize("NFC").replace(/\s+/g, " ").trim())
    .pipe(
      z
        .string()
        .max(NAME_MAX, `Ad en çok ${NAME_MAX} harf olabilir.`)
        .regex(/^[\p{L}\p{N} .'’-]*$/u, "Adda yalnızca harf, rakam, boşluk, nokta ve kesme olabilir."),
    ),
  envelope: z
    .array(z.number().int().min(0).max(100))
    .length(ENVELOPE_SIZE, "Ses dalgası eksik.")
    .refine((e) => e.some((v) => v > 0), "Hiç ses duyulmadı."),
  bands: z.object({ low: share, mid: share, high: share }),
});

export const listVoicesSchema = z.object({
  kingdom: z.enum(KINGDOM_IDS).optional(),
  before: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(PAGE_MAX).default(12),
});

export type NewVoice = z.input<typeof newVoiceSchema>;

export interface VoiceView {
  id: number;
  name: string | null;
  kingdom: (typeof KINGDOM_IDS)[number];
  envelope: number[];
  createdAt: string;
  /** Kurulumla gelen örnek kayıt */
  sample: boolean;
  /** İsteği yapan kişinin kendi sesi */
  mine: boolean;
}

export interface VoicePage {
  voices: VoiceView[];
  next: number | null;
}

export type KingdomTotals = Record<(typeof KINGDOM_IDS)[number], number>;
