"use client";

import { useRef } from "react";

/** Mikrofon yerine parmakla dalga çizme alanı. */
export function DrawPad({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const last = useRef<{ i: number; v: number } | null>(null);
  const n = value.length;

  const paint = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * n)));
    const v = Math.round(Math.min(1, Math.max(0.02, 1 - (e.clientY - box.top) / box.height)) * 100);
    const next = [...value];
    const from = last.current ?? { i, v };
    const steps = Math.abs(i - from.i);
    for (let k = 0; k <= steps; k++) {
      const t = steps ? k / steps : 1;
      next[Math.round(from.i + (i - from.i) * t)] = Math.round(from.v + (v - from.v) * t);
    }
    last.current = { i, v };
    onChange(next);
  };

  return (
    <svg
      viewBox={`0 0 ${n * 5} 100`}
      data-own-drag
      preserveAspectRatio="none"
      role="img"
      aria-label="Çizim alanı. Klavye kullanıyorsan Rüzgâra bırak düğmesi senin yerine bir dalga çizer."
      className="h-[clamp(6rem,18vh,10rem)] w-full cursor-crosshair touch-none"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        last.current = null;
        paint(e);
      }}
      onPointerMove={(e) => e.buttons > 0 && paint(e)}
      onPointerUp={() => (last.current = null)}
    >
      {value.map((v, i) => (
        <line
          key={i}
          x1={i * 5 + 1.2}
          x2={i * 5 + 3.4}
          y1={97}
          y2={97 - Math.max(3, v * 0.92)}
          stroke={v ? "#d8480f" : "currentColor"}
          strokeOpacity={v ? 1 : 0.35}
          strokeWidth="4"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}
