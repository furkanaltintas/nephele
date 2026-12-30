"use client";

import { useRef } from "react";
import { sound, type SoundSource } from "./engine";
import { useSound } from "./useSound";

const CHOICES: { id: Exclude<SoundSource, "file">; label: string }[] = [
  { id: "wind", label: "Wind" },
  { id: "mic", label: "Microphone" },
];

/** Lets the visitor choose what the sky listens to. */
export function SoundDock() {
  const { source, busy, error, fileName } = useSound();
  const input = useRef<HTMLInputElement>(null);
  const item =
    "min-h-11 px-3 sm:px-4 text-[1.125rem] leading-none cursor-pointer transition-colors disabled:cursor-wait " +
    "aria-pressed:bg-mulberry aria-pressed:text-paper hover:bg-current/12 aria-pressed:hover:bg-mulberry";

  return (
    <div className="relative">
      {error && (
        <p role="alert" className="absolute bottom-full left-0 mb-2 max-w-[34ch] bg-paper px-3 py-2 text-small text-ember">
          {error}
        </p>
      )}
      <div role="group" aria-label="What should the sky hear" className="flex w-fit items-center gap-x-1 bg-paper text-ink sm:gap-x-2">
        <span className="mr-1 ml-4 hidden text-[1.125rem] md:inline">
          {source === "off" ? "What should the sky hear?" : "The sky is listening"}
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
          {fileName ?? "My music"}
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
