"use client";

import { useRef } from "react";
import { sound, type SoundSource } from "./engine";
import { useSound } from "./useSound";

const CHOICES: { id: Exclude<SoundSource, "file">; label: string }[] = [
  { id: "wind", label: "Rüzgâr" },
  { id: "mic", label: "Mikrofon" },
];

/** Gökyüzünün neyi dinleyeceğini seçtirir. */
export function SoundDock() {
  const { source, busy, error, fileName } = useSound();
  const input = useRef<HTMLInputElement>(null);
  const item =
    "min-h-11 px-3 sm:px-4 text-[1.125rem] leading-none cursor-pointer transition-colors disabled:cursor-wait " +
    "aria-pressed:bg-erguvan aria-pressed:text-kagit hover:bg-current/12 aria-pressed:hover:bg-erguvan";

  return (
    <div className="relative">
      {error && (
        <p role="alert" className="absolute bottom-full left-0 mb-2 max-w-[34ch] bg-kagit px-3 py-2 text-kucuk text-kor">
          {error}
        </p>
      )}
      <div role="group" aria-label="Gökyüzü neyi dinlesin" className="flex w-fit items-center gap-x-1 bg-kagit text-murekkep sm:gap-x-2">
        <span className="mr-1 ml-4 hidden text-[1.125rem] md:inline">
          {source === "off" ? "Gökyüzü neyi dinlesin?" : "Gökyüzü dinliyor"}
        </span>
        {CHOICES.map((c) => (
          <button
            key={c.id}
            type="button"
            className={item}
            aria-pressed={source === c.id}
            disabled={busy}
            onClick={() => sound.use(source === c.id ? "off" : c.id)}
          >
            {c.label}
          </button>
        ))}
        <button
          type="button"
          className={`${item} max-w-[11rem] truncate`}
          aria-pressed={source === "file"}
          disabled={busy}
          title={fileName ?? undefined}
          onClick={() => (source === "file" ? sound.use("off") : input.current?.click())}
        >
          {fileName ?? "Kendi müziğim"}
        </button>
        <input
          ref={input}
          type="file"
          accept="audio/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void sound.use("file", file);
          }}
        />
      </div>
    </div>
  );
}
