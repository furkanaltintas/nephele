import type { Metadata } from "next";
import { Page } from "@/components/Page";
import { Tabs } from "@/components/Tabs";
import { KINGDOMS, OTHER_ART } from "@/modules/kingdoms";

export const metadata: Metadata = {
  title: "Künye",
  description: "Bulutname’deki tabloların kaynakları, gerçek ile kurgunun sınırı ve kayıtlarının nasıl saklandığı.",
};

const [hera, eirene] = OTHER_ART;
const WORKS = [hera, ...KINGDOMS.map((k) => ({ role: k.god, ...k.art })), eirene];

const story = (
  <div className="grid max-w-[110ch] gap-x-16 gap-y-4 md:grid-cols-2">
    <p>
      Kura ve kapıdaki Horalar İlyada’dan, yağmursuz Olympos Odysseia’dan gelir. Zeus’un Hera biçiminde bir bulut yaptığını Pindaros
      anlatır.
    </p>
    <p>
      Bulut adlarını Luke Howard 1802’de bir konuşmada tanıttı, ertesi yıl yayımladı. Cirrus, cumulus ve stratus onun üç temel türüydü.
    </p>
    <p>
      Yırtılan portre, her tanrıya bir bulut türü düşmesi ve sesle beslenen ateş bizim uydurmamız. Tablolar da bu hikâye için yapılmadı.
    </p>
  </div>
);

const privacy = (
  <div className="grid max-w-[110ch] gap-x-16 gap-y-4 md:grid-cols-2">
    <p>
      Mikrofon yalnızca sen açınca çalışır. Ses cihazında çözümlenir, sunucuya kayıt gönderilmez. “Ateşe ver” dediğinde kırk sekiz
      sayıdan oluşan dalga biçimi, üç bandın toplamı ve yazdığın ad gider.
    </p>
    <p>
      Kendi sesini silebilmen için tarayıcına rastgele bir anahtar çerezi bırakılır. Çerezi silersen o sesleri artık kaldıramazsın.
    </p>
  </div>
);

const works = (
  <>
    <p className="max-w-[70ch] max-sm:text-kucuk">Hepsi kamu malı ya da CC0. Burada kırpılmış, renkleri açılmış ve yırtılmış hâlleri görünür.</p>
    <dl className="mt-3 grid gap-x-16 border-t-2 border-murekkep lg:grid-cols-2">
      {WORKS.map((w) => (
        <div key={w.role} className="grid grid-cols-[5.5rem_1fr] gap-x-4 border-b-2 border-murekkep/15 py-[clamp(0.3rem,1.3vh,0.9rem)] leading-tight max-sm:text-kucuk">
          <dt className="font-medium">{w.role}</dt>
          <dd>
            <a href={w.url} className="bag">
              {w.painter}, {w.title}, {w.year}
            </a>
            <span className="mt-0.5 block text-kucuk max-sm:hidden">{w.place}</span>
          </dd>
        </div>
      ))}
    </dl>
  </>
);

export default function About() {
  return (
    <Page>
      <h1 className="mb-[clamp(0.8rem,3vh,2rem)] text-(length:--text-baslik) font-bold">Künye</h1>
      <Tabs
        label="Künye bölümleri"
        items={[
          { name: "Gerçek ve kurgu", body: story },
          { name: "Sesin nereye gidiyor", body: privacy },
          { name: "Tablolar", body: works },
        ]}
      />
    </Page>
  );
}
