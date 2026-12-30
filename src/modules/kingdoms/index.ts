export const KINGDOM_IDS = ["athena", "eos", "zeus", "artemis", "afrodit"] as const;
export type KingdomId = (typeof KINGDOM_IDS)[number];

export interface Artwork {
  painter: string;
  title: string;
  year: string;
  place: string;
  url: string;
}

export interface Kingdom {
  id: KingdomId;
  god: string;
  /** "Athena’nın göğü" */
  land: string;
  /** Türkçe bulut adı ve bilimsel karşılığı */
  cloud: string;
  latin: string;
  about: string;
  /** Hangi sesi duyar */
  hears: string;
  /** Sesin kalın, orta, tiz payları olağan konuşmaya göre bu dağılıma en yakınsa krallık seçilir */
  ear: readonly [low: number, mid: number, high: number];
  /** Bulut motorundaki ağırlıklar: saçak, küme, katman, nimbus, tül, yumak */
  weather: readonly [number, number, number, number, number, number];
  /** Defterdeki seslerin çalındığı perde, Hz */
  pitch: number;
  art: Artwork;
}

const commons = (file: string) => `https://commons.wikimedia.org/wiki/File:${file}`;

/** Sıra, hikâyedeki sahne sırasıdır. Yeni bir tanrı eklemek için burası ve bir tablo yeter. */
export const KINGDOMS: readonly Kingdom[] = [
  {
    id: "athena",
    god: "Athena",
    land: "Athena’nın göğü",
    cloud: "Saçak",
    latin: "Cirrus",
    about: "Zeus’un başından zırhıyla doğdu. Göğü altı bin metrenin üstünde, buzdan taranmış ince tellerdir.",
    hears: "Tiz sesleri duyar. Islık çal, anahtarlarını salla.",
    ear: [0, 0, 1],
    weather: [1, 0, 0, 0, 0, 0],
    pitch: 587.33,
    art: { painter: "Gustav Klimt", title: "Pallas Athene", year: "1898", place: "Wien Museum, Viyana", url: commons("Klimt_-_Pallas_Athene.jpeg") },
  },
  {
    id: "eos",
    god: "Eos",
    land: "Eos’un göğü",
    cloud: "Katman",
    latin: "Stratus",
    about: "Şafağın tanrıçası, her sabah göğün kapılarını gül parmaklarıyla açar. Ülkesi alçak ve düzdür; yere değince adı sis olur.",
    hears: "Orta sesleri duyar. Mırıldan, uzun bir ünlü tut.",
    ear: [0.2, 0.6, 0.2],
    weather: [0, 0, 1, 0, 0, 0],
    pitch: 293.66,
    art: { painter: "Evelyn De Morgan", title: "Eos", year: "1895", place: "Columbia Museum of Art", url: commons("Eos.jpg") },
  },
  {
    id: "zeus",
    god: "Zeus",
    land: "Zeus’un göğü",
    cloud: "Küme",
    latin: "Cumulus",
    about: "Homeros ona bulut toplayan der. Öğleye doğru kurduğu beyaz kulelerin tek biri yüzlerce ton su taşır.",
    hears: "Kalın sesleri duyar. Masaya vur, göğsünden konuş.",
    ear: [1, 0, 0],
    weather: [0, 1, 0, 0, 0, 0],
    pitch: 146.83,
    art: { painter: "Jean-Auguste-Dominique Ingres", title: "Jüpiter ve Thetis", year: "1811", place: "Musée Granet, Aix-en-Provence", url: commons("Jupiter_and_Thetis_(Ingres).jpg") },
  },
  {
    id: "artemis",
    god: "Artemis",
    land: "Artemis’in göğü",
    cloud: "Tül",
    latin: "Cirrostratus",
    about: "Avın tanrıçası, sonradan ayla bir tutuldu. Göğü ince bir tüldür; ay arkasına geçince çevresine hale çizer.",
    hears: "Fısıltıyı duyar. Uzun bir “ş” sesi çıkar.",
    ear: [0, 0.5, 0.5],
    weather: [0, 0, 0, 0, 1, 0],
    pitch: 440,
    art: { painter: "Jean-Marc Nattier", title: "Diana kılığında bir kadın", year: "1752", place: "The Cleveland Museum of Art", url: "https://clevelandart.org/art/1942.643" },
  },
  {
    id: "afrodit",
    god: "Afrodit",
    land: "Afrodit’in göğü",
    cloud: "Yumak",
    latin: "Cirrocumulus",
    about: "Deniz köpüğünden doğdu, göğü de köpüğe benzer. Yüzlerce küçük yumak yan yana dizilir, balık pulu gibi parlar.",
    hears: "Kalınla tizi birlikte duyar. Ellerini çırp.",
    ear: [0.5, 0, 0.5],
    weather: [0, 0, 0, 0, 0, 1],
    pitch: 220,
    art: { painter: "Sandro Botticelli", title: "Venüs’ün Doğuşu", year: "1485 dolayları", place: "Galleria degli Uffizi, Floransa", url: commons("The_Birth_of_Venus_(Botticelli)_1.jpg") },
  },
];

export const OTHER_ART: readonly (Artwork & { role: string })[] = [
  { role: "Hera", painter: "Rembrandt", title: "Juno", year: "1662–1665 dolayları", place: "Hammer Museum, Los Angeles", url: commons("Rembrandt_61035.jpg") },
  { role: "Eirene", painter: "Roma dönemi mermeri", title: "Eirene heykeli, Kephisodotos’un bronzundan kopya", year: "MS 14–68 dolayları", place: "The Metropolitan Museum of Art, New York", url: "https://www.metmuseum.org/art/collection/search/247173" },
];

export const kingdomById = (id: KingdomId) => KINGDOMS.find((k) => k.id === id)!;
