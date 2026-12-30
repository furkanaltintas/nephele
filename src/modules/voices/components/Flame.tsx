import { useId } from "react";

/** Bir sesin alevi: şiddet eğrisi alevin boyuna dönüşür. Portredeki ateşle aynı kural. */
export function Flame({ envelope, className }: { envelope: readonly number[]; className?: string }) {
  const id = useId();
  const n = envelope.length;
  const at = (i: number) => (i / Math.max(1, n)) * 240 + 2;
  const step = 240 / Math.max(1, n);
  // Her değer bir alev dili: ucu hafifçe yana yatar
  const tongues = envelope.map((v, i) => {
    const h = 2 + (v / 100) * 31;
    const lean = (((i * 37) % 11) / 11 - 0.5) * step * 0.9;
    const x = at(i);
    return `Q${(x + step * 0.12).toFixed(1)} ${(36 - h * 0.55).toFixed(1)} ${(x + step * 0.5 + lean).toFixed(1)} ${(36 - h).toFixed(1)}Q${(x + step * 0.8).toFixed(1)} ${(36 - h * 0.5).toFixed(1)} ${(x + step).toFixed(1)} ${(35 - h * 0.12).toFixed(1)}`;
  });
  return (
    <svg viewBox="0 0 244 40" preserveAspectRatio="none" aria-hidden className={className}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#8f1d0a" />
          <stop offset=".45" stopColor="#d8480f" />
          <stop offset="1" stopColor="#f7a83a" />
        </linearGradient>
      </defs>
      <path d={`M2 37L2 35${tongues.join("")}L${(at(n) || 2).toFixed(1)} 37Z`} fill={`url(#${id})`} />
      <line x1="0" x2="244" y1="37.5" y2="37.5" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
