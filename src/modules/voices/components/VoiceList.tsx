"use client";

import { useState } from "react";
import { sound } from "@/modules/audio/engine";
import { kingdomById } from "@/modules/kingdoms";
import { announceVoices, deleteVoice } from "../client";
import type { VoiceView } from "../schema";
import { Flame } from "./Flame";

const day = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", timeZone: "Europe/Istanbul" });

export function VoiceList({ voices, onRemoved }: { voices: VoiceView[]; onRemoved: (id: number) => void }) {
  return (
    <ul>
      {voices.map((v) => (
        <VoiceRow key={v.id} voice={v} onRemoved={onRemoved} />
      ))}
    </ul>
  );
}

function VoiceRow({ voice, onRemoved }: { voice: VoiceView; onRemoved: (id: number) => void }) {
  const [playing, setPlaying] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const kingdom = kingdomById(voice.kingdom);
  const name = voice.name ?? "Adsız ses";

  const play = async () => {
    setPlaying(true);
    await sound.playVoice(voice.envelope, kingdom.pitch);
    window.setTimeout(() => setPlaying(false), 2500);
  };
  const remove = async () => {
    setRemoving(true);
    setError(null);
    try {
      await deleteVoice(voice.id);
      onRemoved(voice.id);
      announceVoices();
    } catch (e) {
      setError((e as Error).message);
      setRemoving(false);
    }
  };

  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-5 gap-y-1 border-b-2 border-murekkep/15 py-2 md:grid-cols-[15rem_1fr_auto]">
      <div className="min-w-0">
        <p className="truncate text-[1.5rem] leading-tight font-medium">{name}</p>
        <p className="text-kucuk leading-snug">
          {kingdom.land}, {voice.sample ? "örnek kayıt" : day.format(new Date(voice.createdAt))}
        </p>
      </div>
      <Flame envelope={voice.envelope} className="order-3 col-span-2 h-10 w-full md:order-none md:col-span-1" />
      <div className="flex gap-2">
        {voice.mine && (
          <button type="button" className="dugme bos" onClick={remove} disabled={removing} aria-label={`${name} sesini sil`}>
            {removing ? "Siliniyor" : "Sil"}
          </button>
        )}
        <button type="button" className="dugme bos" aria-pressed={playing} onClick={play} disabled={playing} aria-label={`${name} sesini çal`}>
          {playing ? "Çalıyor" : "Çal"}
        </button>
      </div>
      {error && (
        <p role="alert" className="order-4 col-span-full text-kucuk text-kor">
          {error}
        </p>
      )}
    </li>
  );
}
