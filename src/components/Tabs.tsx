"use client";

import { useId, useRef, useState } from "react";

export function Tabs({ label, items }: { label: string; items: { name: string; body: React.ReactNode }[] }) {
  const id = useId();
  const [open, setOpen] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (e: React.KeyboardEvent) => {
    const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!by) return;
    const next = (open + by + items.length) % items.length;
    setOpen(next);
    tabs.current[next]?.focus();
  };
  return (
    <>
      <div role="tablist" aria-label={label} className="flex flex-wrap gap-2 sm:gap-3" onKeyDown={move}>
        {items.map((t, i) => (
          <button
            key={t.name}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${id}-t${i}`}
            aria-controls={`${id}-p${i}`}
            aria-selected={i === open}
            tabIndex={i === open ? 0 : -1}
            className="dugme bos"
            onClick={() => setOpen(i)}
          >
            {t.name}
          </button>
        ))}
      </div>
      {items.map((t, i) => (
        <div key={t.name} role="tabpanel" id={`${id}-p${i}`} aria-labelledby={`${id}-t${i}`} hidden={i !== open} className="mt-[clamp(1rem,4vh,2.5rem)]">
          {t.body}
        </div>
      ))}
    </>
  );
}
