/** Kâğıt sayfanın yırtık üst kenarı. Önde kâğıt, arkada beyaz lif. */
function edge(seed: number, lift: number) {
  const r = (n: number) => {
    const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  let d = "M0 60";
  for (let i = 0; i <= 160; i++) {
    const slow = Math.sin(i * 0.11 + seed) * 7 + Math.sin(i * 0.037 + seed * 2) * 9;
    d += `L${i * 10} ${(30 - lift + slow + (r(i) - 0.5) * 7).toFixed(1)}`;
  }
  return `${d}L1600 60Z`;
}

const FRONT = edge(3, 0);
const FIBRE = edge(3.02, 7);

export function TornEdge() {
  return (
    <svg viewBox="0 0 1600 60" preserveAspectRatio="none" aria-hidden className="absolute inset-x-0 bottom-full -mb-px h-10 w-full sm:h-14">
      <path d={FIBRE} fill="#fbfcf8" />
      <path d={FRONT} fill="var(--color-kagit)" />
    </svg>
  );
}
