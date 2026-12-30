const SIZE = 48;

/** Sample voices that ship with the install, marked with `sample`. */
const SHAPES = {
  athena: (t: number, n: number) => 0.25 + 0.75 * n * (0.4 + 0.6 * Math.sin(Math.PI * t)),
  eos: (t: number, n: number) => 0.55 + 0.3 * Math.sin(t * 9) * Math.sin(Math.PI * t) + 0.12 * n,
  zeus: (t: number) => 0.15 + 0.85 * Math.pow(Math.abs(Math.sin(t * Math.PI * 3)), 0.7),
  artemis: (t: number, n: number) => (0.3 + 0.45 * n) * Math.pow(Math.sin(Math.PI * t), 0.5),
  aphrodite: (t: number, n: number) => Math.exp(-((t * 5) % 1) * 4) * (0.8 + 0.2 * n),
};

function envelope(id: keyof typeof SHAPES, seed: number) {
  return Array.from({ length: SIZE }, (_, i) => {
    const n = Math.abs(Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5453) % 1;
    return Math.round(Math.min(1, Math.max(0.04, SHAPES[id](i / (SIZE - 1), n))) * 100);
  });
}

const SAMPLES = (
  [
    ["Ferry horn", "zeus"],
    ["Distant tune", "eos"],
    ["Kettle", "athena"],
    ["Wind chime", "artemis"],
    ["Applause", "aphrodite"],
    ["Upstairs neighbour", "zeus"],
  ] as const
)
  .map(([name, id], i) => `('${name}', '${id}', '${JSON.stringify(envelope(id, i + 1))}', 1, '2026-12-${20 + i}T09:${10 + i * 7}:00.000Z')`)
  .join(",\n");

export const VOICE_MIGRATIONS = [
  `CREATE TABLE voices (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     name TEXT,
     kingdom TEXT NOT NULL,
     envelope TEXT NOT NULL,
     owner_hash TEXT,
     sample INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL
   );
   CREATE INDEX voices_kingdom_id ON voices (kingdom, id DESC);`,
  `INSERT INTO voices (name, kingdom, envelope, sample, created_at) VALUES ${SAMPLES};`,
];
