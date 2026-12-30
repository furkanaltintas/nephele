export const KINGDOM_IDS = ["athena", "eos", "zeus", "artemis", "aphrodite"] as const;
export type KingdomId = (typeof KINGDOM_IDS)[number];

export interface Kingdom {
  id: KingdomId;
  god: string;
  /** Common name of the cloud and its scientific name */
  cloud: string;
  latin: string;
  /** A torn painting or a 3D statue */
  form: "paper" | "statue";
  about: string;
  /** Which sound the god hears */
  hears: string;
  /** A voice belongs to the kingdom whose low, mid and high shares are closest to it, relative to normal speech */
  ear: readonly [low: number, mid: number, high: number];
  /** Weights in the cloud engine: cirrus, cumulus, stratus, nimbus, cirrostratus, cirrocumulus */
  weather: readonly [number, number, number, number, number, number];
}

/** The order is the order of the scenes. A new god needs an entry here plus a painting or a scan. */
export const KINGDOMS: readonly Kingdom[] = [
  {
    id: "athena",
    god: "Athena",
    cloud: "Mares’ tails",
    latin: "Cirrus",
    form: "statue",
    about: "Born armoured from the head of Zeus. Her sky is ice combed fine, six thousand metres up.",
    hears: "She hears high notes. Whistle, shake your keys.",
    ear: [0, 0, 1],
    weather: [1, 0, 0, 0, 0, 0],
  },
  {
    id: "eos",
    god: "Eos",
    cloud: "Layer cloud",
    latin: "Stratus",
    form: "paper",
    about: "Rosy-fingered goddess of dawn. Her realm lies low and flat; on the ground we call it fog.",
    hears: "She hears middle tones. Hum a long note.",
    ear: [0.2, 0.6, 0.2],
    weather: [0, 0, 1, 0, 0, 0],
  },
  {
    id: "zeus",
    god: "Zeus",
    cloud: "Heap cloud",
    latin: "Cumulus",
    form: "statue",
    about: "Homer calls him the cloud-gatherer. One of his towers can carry hundreds of tonnes of water.",
    hears: "He hears low sounds. Knock on the table.",
    ear: [1, 0, 0],
    weather: [0, 1, 0, 0, 0, 0],
  },
  {
    id: "artemis",
    god: "Artemis",
    cloud: "Veil cloud",
    latin: "Cirrostratus",
    form: "statue",
    about: "Goddess of the hunt, she put a deer in Iphigenia’s place. Her thin veil gives the moon a halo.",
    hears: "She hears whispers. Make a long “sh”.",
    ear: [0, 0.5, 0.5],
    weather: [0, 0, 0, 0, 1, 0],
  },
  {
    id: "aphrodite",
    god: "Aphrodite",
    cloud: "Mackerel sky",
    latin: "Cirrocumulus",
    form: "statue",
    about: "Born of sea foam, and her sky looks like it: small puffs in rows, bright as fish scales.",
    hears: "She hears low and high at once. Clap your hands.",
    ear: [0.5, 0, 0.5],
    weather: [0, 0, 0, 0, 0, 1],
  },
];
