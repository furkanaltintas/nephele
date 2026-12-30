export const KINGDOM_IDS = ["athena", "eos", "zeus", "artemis", "afrodit"] as const;
export type KingdomId = (typeof KINGDOM_IDS)[number];

export interface Kingdom {
  id: KingdomId;
  god: string;
  /** Türkçe bulut adı ve bilimsel karşılığı */
  cloud: string;
  latin: string;
  /** Sahnede yırtık tablo mu, 3B heykel mi */
  form: "kagit" | "heykel";
  about: string;
  /** Hangi sesi duyar */
  hears: string;
  /** Sesin kalın, orta, tiz payları olağan konuşmaya göre bu dağılıma en yakınsa krallık seçilir */
  ear: readonly [low: number, mid: number, high: number];
  /** Bulut motorundaki ağırlıklar: saçak, küme, katman, nimbus, tül, yumak */
  weather: readonly [number, number, number, number, number, number];
}

/** Sıra, hikâyedeki sahne sırasıdır. Yeni bir tanrı eklemek için burası ve bir tablo yeter. */
export const KINGDOMS: readonly Kingdom[] = [
  {
    id: "athena",
    god: "Athena",
    cloud: "Saçak",
    latin: "Cirrus",
    form: "heykel",
    about: "Zeus’un başından zırhıyla doğdu. Göğü altı bin metrenin üstünde, buzdan taranmış ince tellerdir.",
    hears: "Tiz sesleri duyar. Islık çal, anahtarlarını salla.",
    ear: [0, 0, 1],
    weather: [1, 0, 0, 0, 0, 0],
  },
  {
    id: "eos",
    god: "Eos",
    cloud: "Katman",
    latin: "Stratus",
    form: "kagit",
    about: "Şafağın tanrıçası, her sabah göğün kapılarını gül parmaklarıyla açar. Ülkesi alçak ve düzdür; yere değince adı sis olur.",
    hears: "Orta sesleri duyar. Mırıldan, uzun bir ünlü tut.",
    ear: [0.2, 0.6, 0.2],
    weather: [0, 0, 1, 0, 0, 0],
  },
  {
    id: "zeus",
    god: "Zeus",
    cloud: "Küme",
    latin: "Cumulus",
    form: "heykel",
    about: "Homeros ona bulut toplayan der. Öğleye doğru kurduğu kulelerin tek biri yüzlerce ton su taşır.",
    hears: "Kalın sesleri duyar. Masaya vur, göğsünden konuş.",
    ear: [1, 0, 0],
    weather: [0, 1, 0, 0, 0, 0],
  },
  {
    id: "artemis",
    god: "Artemis",
    cloud: "Tül",
    latin: "Cirrostratus",
    form: "heykel",
    about: "Avın tanrıçası, kurban edilen İfigenia’yı kaçırıp yerine bir geyik bıraktı. Göğü ince bir tüldür; ay arkasına geçince çevresine hale çizer.",
    hears: "Fısıltıyı duyar. Uzun bir “ş” sesi çıkar.",
    ear: [0, 0.5, 0.5],
    weather: [0, 0, 0, 0, 1, 0],
  },
  {
    id: "afrodit",
    god: "Afrodit",
    cloud: "Yumak",
    latin: "Cirrocumulus",
    form: "heykel",
    about: "Deniz köpüğünden doğdu, göğü de köpüğe benzer. Yüzlerce küçük yumak yan yana dizilir, balık pulu gibi parlar.",
    hears: "Kalınla tizi birlikte duyar. Ellerini çırp.",
    ear: [0.5, 0, 0.5],
    weather: [0, 0, 0, 0, 0, 1],
  },
];
