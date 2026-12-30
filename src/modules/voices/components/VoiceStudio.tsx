"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { toEnvelope } from "@/modules/audio/bands";
import { sound } from "@/modules/audio/engine";
import { kingdomById } from "@/modules/kingdoms";
import { bandsFromDrawing } from "../allegiance";
import { announceVoices, fetchVoices, saveVoice } from "../client";
import { ENVELOPE_SIZE, NAME_MAX, type VoiceView } from "../schema";
import { DrawPad } from "./DrawPad";
import { Flame } from "./Flame";
import { VoiceList } from "./VoiceList";

const SECONDS = 4;
const LATEST = 3;
const empty = () => new Array<number>(ENVELOPE_SIZE).fill(0);

type Draft = { envelope: number[]; bands: { low: number; mid: number; high: number } };
type Step =
  | { at: "choose" }
  | { at: "record"; progress: number; bars: number[] }
  | { at: "draw"; envelope: number[] }
  | { at: "review"; draft: Draft; saving: boolean }
  | { at: "done"; voice: VoiceView; count: number };

export function VoiceStudio() {
  const [step, setStep] = useState<Step>({ at: "choose" });
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [latest, setLatest] = useState<VoiceView[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    fetchVoices({ limit: LATEST }).then(
      (p) => {
        setLatest(p.voices);
        setListError(null);
      },
      (e: Error) => setListError(e.message),
    );
  }, []);
  useEffect(() => {
    load();
    return () => abort.current?.abort();
  }, [load]);

  const record = async () => {
    setError(null);
    abort.current = new AbortController();
    const bars: number[] = [];
    try {
      const heard = await sound.capture(
        SECONDS,
        (progress, level) => {
          bars.push(level);
          setStep({ at: "record", progress, bars: toEnvelope(bars, Math.max(1, Math.round(progress * ENVELOPE_SIZE))) });
        },
        abort.current.signal,
      );
      if (Math.max(...heard.levels) < 0.015) {
        setError("Hiç ses duyulmadı. Mikrofona biraz daha yaklaşıp yeniden dene.");
        setStep({ at: "choose" });
        return;
      }
      setStep({ at: "review", saving: false, draft: { envelope: toEnvelope(heard.levels, ENVELOPE_SIZE), bands: heard.bands } });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setError((e as Error).message);
      setStep({ at: "choose" });
    } finally {
      if (sound.getStatus().source === "mic") void sound.use("off");
    }
  };

  const review = (envelope: number[]) =>
    setStep({ at: "review", saving: false, draft: { envelope, bands: bandsFromDrawing(envelope) } });

  const save = async (draft: Draft) => {
    setError(null);
    setStep({ at: "review", draft, saving: true });
    try {
      const { voice, totals } = await saveVoice({ name, ...draft });
      setStep({ at: "done", voice, count: totals[voice.kingdom] });
      load();
      announceVoices();
    } catch (e) {
      setError((e as Error).message);
      setStep({ at: "review", draft, saving: false });
    }
  };

  const restart = () => {
    setError(null);
    setName("");
    setStep({ at: "choose" });
  };

  const idle = step.at === "choose";

  return (
    <div className="grid content-start gap-x-20 gap-y-[clamp(1rem,3vh,2.5rem)] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div>
        <h2 className="text-[clamp(2.6rem,min(6.4vw,11vh),7rem)] font-bold">Ocağa bir ses ver</h2>
        <p className="mt-[clamp(0.6rem,2vh,1.25rem)] max-w-[40ch]">
          Olympos’un ocağını Hestia bekler. Dört saniye konuş, söyle ya da vur: sesin bir aleve dönüşür, hangi tanrının göğüne ait
          olduğu da belli olur.
        </p>
        <p className="mt-2 max-w-[46ch] text-kucuk max-sm:hidden">
          Kayıt cihazından çıkmaz. Yalnızca dalganın biçimi ve yazarsan adın kaydedilir; ikisini de herkes görür.
        </p>
      </div>

      <div className={`${idle ? "lg:min-h-[clamp(9rem,34vh,20rem)]" : "min-h-[clamp(9rem,34vh,20rem)]"} lg:pt-3`} aria-live="polite">
        {error && (
          <p role="alert" className="mb-4 font-medium text-kor">
            {error}
          </p>
        )}

        {step.at === "choose" && (
          <div className="flex flex-wrap gap-3">
            <button type="button" className="dugme" onClick={record}>
              Kaydı başlat
            </button>
            <button type="button" className="dugme bos" onClick={() => setStep({ at: "draw", envelope: empty() })}>
              Mikrofonsuz çiz
            </button>
          </div>
        )}

        {step.at === "record" && (
          <div>
            <p className="text-[1.75rem] leading-none font-medium">
              {step.progress >= 1 ? "Tamam" : `${Math.max(1, Math.ceil(SECONDS * (1 - step.progress)))} saniye daha dinliyorum`}
            </p>
            <div className="mt-4" style={{ width: `${Math.max(3, step.progress * 100)}%` }}>
              <Flame envelope={step.bars} className="h-[clamp(4rem,14vh,7rem)] w-full" />
            </div>
            <button type="button" className="dugme bos mt-5" onClick={() => abort.current?.abort()}>
              Vazgeç
            </button>
          </div>
        )}

        {step.at === "draw" && (
          <div>
            <p className="max-w-[46ch]">Alanın üstünde sürükle. Ağır dalgalar kalın, sık iniş çıkışlar tiz sayılır.</p>
            <div className="mt-3 border-y-2 border-murekkep/25">
              <DrawPad value={step.envelope} onChange={(envelope) => setStep({ at: "draw", envelope })} />
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              <button type="button" className="dugme" disabled={!step.envelope.some((v) => v > 0)} onClick={() => review(step.envelope)}>
                Bu dalgayı kullan
              </button>
              <button type="button" className="dugme bos" onClick={() => setStep({ at: "draw", envelope: windEnvelope() })}>
                Rüzgâra bırak
              </button>
              <button type="button" className="dugme bos" onClick={restart}>
                Vazgeç
              </button>
            </div>
          </div>
        )}

        {step.at === "review" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save(step.draft);
            }}
          >
            <Flame envelope={step.draft.envelope} className="h-[clamp(3.5rem,11vh,6rem)] w-full" />
            <label className="mt-3 block font-medium" htmlFor="ses-adi">
              Bu sese bir ad ver
            </label>
            <input
              id="ses-adi"
              value={name}
              maxLength={NAME_MAX}
              autoComplete="off"
              placeholder="Adsız ses"
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full max-w-md border-b-2 border-murekkep bg-transparent py-1 text-[1.5rem] outline-none placeholder:text-murekkep/60 focus-visible:border-erguvan"
            />
            <div className="mt-4 flex flex-wrap gap-3">
              <button type="submit" className="dugme" disabled={step.saving}>
                {step.saving ? "Tutuşuyor" : "Ateşe ver"}
              </button>
              <button type="button" className="dugme bos" onClick={restart} disabled={step.saving}>
                Baştan al
              </button>
            </div>
          </form>
        )}

        {step.at === "done" && (
          <div>
            <Flame envelope={step.voice.envelope} className="h-[clamp(3.5rem,11vh,6rem)] w-full" />
            <p className="mt-3 font-gotik text-[clamp(1.9rem,3.6vw,3rem)] leading-none font-semibold">
              {kingdomById(step.voice.kingdom).god} seni duydu.
            </p>
            <p className="mt-2 max-w-[46ch]">
              Göğünde {step.count} ses var. Geri gidersen Hera’nın parçalarını birleştiren ateşte kendi alevini görürsün.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button type="button" className="dugme" onClick={() => sound.playVoice(step.voice.envelope, kingdomById(step.voice.kingdom).pitch)}>
                Bu sesi çal
              </button>
              <button type="button" className="dugme bos" onClick={restart}>
                Bir ses daha ver
              </button>
            </div>
          </div>
        )}
      </div>

      <div className={`${idle ? "" : "max-lg:hidden"} max-md:[&_li:nth-child(n+3)]:hidden lg:col-span-2 [@media(max-height:680px)]:hidden`}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
          <h3 className="text-[clamp(1.6rem,2.4vw,2.2rem)] font-semibold">Ocaktaki son sesler</h3>
          <Link href="/defter" className="bag">
            Bütün defteri aç
          </Link>
        </div>
        <div className="mt-2 border-t-2 border-murekkep">
          {listError ? (
            <p className="py-4">
              {listError}{" "}
              <button type="button" className="bag cursor-pointer" onClick={load}>
                Yeniden dene
              </button>
            </p>
          ) : latest === null ? (
            <p className="py-4">Defter açılıyor…</p>
          ) : latest.length === 0 ? (
            <p className="py-4">Ocak sönük. İlk alevi sen ver.</p>
          ) : (
            <VoiceList voices={latest} onRemoved={load} />
          )}
        </div>
      </div>
    </div>
  );
}

function windEnvelope() {
  const rough = 0.15 + Math.random() * 0.85;
  const beat = 1 + Math.random() * 4;
  const shift = Math.random() * 6;
  return Array.from({ length: ENVELOPE_SIZE }, (_, i) => {
    const t = i / (ENVELOPE_SIZE - 1);
    const swell = 0.35 + 0.65 * Math.abs(Math.sin(t * Math.PI * beat + shift));
    const v = swell * (1 - rough * 0.8 * Math.random()) * (0.4 + 0.6 * Math.sin(Math.PI * t));
    return Math.round(Math.max(0.03, v) * 100);
  });
}
