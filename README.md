# Bulutname

![Açılış: Hera'nın on bir parçaya ayrılmış portresi bulutların önünde](docs/gorseller/acilis.webp)

Sese duyarlı, tek ekranlık bir bulut hikâyesi. Olympos'un kraliçesi Hera'nın portresi on bir parçaya ayrılır. Beş tanrının göğünden geçilir, parçalar ateşle birleşir, kâğıt yanar ve yol Olympos'un kapısına çıkar.

Sayfa kaymaz. Tekerlek, parmak, ok tuşları ya da alttaki fitil hikâyeyi ileri ve geri sarar. `Home` başa, `End` Olympos'a götürür.

## Ateş

![Parçalar alev alarak birleşir, kâğıt yanar ve Hera buluta dönüşür](docs/gorseller/ates.webp)

Portreyi birleştiren alevin boyu veritabanındaki ses kayıtlarının dalgasından gelir. Kâğıt yanınca Hera buluta dönüşür.

## Beş tanrı, beş gök

Her tanrı bir bulut türünün sahibidir ve kendine ait bir sesi duyar.

| Tanrı | Bulutu | Duyduğu ses | Dene |
|---|---|---|---|
| Athena | Saçak, *Cirrus* | Tiz | Islık çal, anahtarlarını salla |
| Eos | Katman, *Stratus* | Orta | Mırıldan, uzun bir ünlü tut |
| Zeus | Küme, *Cumulus* | Kalın | Masaya vur, göğsünden konuş |
| Artemis | Tül, *Cirrostratus* | Fısıltı | Uzun bir "ş" sesi çıkar |
| Afrodit | Yumak, *Cirrocumulus* | Kalın ve tiz birlikte | Ellerini çırp |

![Zeus bulut denizinin içinde, şimşek kaldırdığı ele iniyor](docs/gorseller/zeus.webp)

<table>
  <tr>
    <td width="50%"><img src="docs/gorseller/athena.webp" alt="Athena, şafakta suyun içindeki sütunların arasında"></td>
    <td width="50%"><img src="docs/gorseller/artemis.webp" alt="Artemis, dolunayın önünde geyiği ve İfigenia ile"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/gorseller/eos.webp" alt="Eos, yırtık kâğıt üzerinde"></td>
    <td width="50%"><img src="docs/gorseller/afrodit.webp" alt="Afrodit, gün doğarken denizin üstünde"></td>
  </tr>
</table>

Dört heykel, Kopenhag'daki Statens Museum for Kunst'un 3B taramalarından gelir. Eos ve Hera yırtık kâğıt üzerindeki tablolardır.

## Olympos

![Olympos'un kapısı, iki yanında yanan ateşlerle](docs/gorseller/kapi.webp)

<table>
  <tr>
    <td width="50%"><img src="docs/gorseller/avlu.webp" alt="Eirene'nin avlusu, havuz ve kemer"></td>
    <td width="50%"><img src="docs/gorseller/olympos.webp" alt="Son sahne: bulutların üstünde Olympos"></td>
  </tr>
</table>

## Telefonda

<p>
  <img src="docs/gorseller/telefon-acilis.webp" width="24%" alt="Telefonda açılış">
  <img src="docs/gorseller/telefon-athena.webp" width="24%" alt="Telefonda Athena">
  <img src="docs/gorseller/telefon-artemis.webp" width="24%" alt="Telefonda Artemis">
  <img src="docs/gorseller/telefon-avlu.webp" width="24%" alt="Telefonda Eirene'nin avlusu">
</p>

## Çalıştırma

Node 22.13 ya da üstü gerekir (`node:sqlite` kullanılır); proje Node 26 ile geliştirildi. Hesap ya da anahtar gerekmez.

```bash
npm install
npm run dev
```

Adres: http://localhost:3210

| Komut | İş |
|---|---|
| `npm run dev` | Geliştirme sunucusu |
| `npm run build`, `npm start` | Üretim derlemesi ve sunucusu |
| `npm test` | Birim ve uç nokta testleri |
| `npm run lint`, `npm run typecheck` | Kod denetimi |
| `npm run art -- <ad>` | Tabloyu kırpar, yırtar ve parça haritasını üretir |
| `npm run statue -- <ad>` | 3B taramayı (STL) web için küçültür, kuytu gölgesini hesaplar |

Son iki komutun okuduğu özgün tablolar ve taramalar depoda yoktur; `art-source` klasörüne konur. Siteyi çalıştırmak için gerekmezler.

## Ses

Gökyüzü üç kaynaktan birini dinler: üretilen rüzgâr, mikrofon ya da kendi müzik dosyan. Ses cihazda çözümlenir, sunucuya gönderilmez.

Veritabanındaki her ses 48 sayılık bir dalga biçimi ve üç bandın toplamı olarak saklanır; dağılımı hangi tanrının göğüne ait olduğunu belirler. İlk kurulumda altı örnek ses gelir. Ses eklemek ve silmek için arayüz yoktur; `/api/voices` uç noktaları kullanılır.

## Yapı

Next.js (App Router), React, TypeScript, Tailwind CSS ve SQLite. Bütün sahneler doğrudan WebGL2 ile çizilir, 3B kütüphanesi kullanılmaz.

| Klasör | Sorumluluk |
|---|---|
| `src/modules/story` | Zaman çizelgesi, yolculuk denetimi, sahne döngüsü |
| `src/modules/sky` | Altı bulut türü ve baskı geçişi |
| `src/modules/paper` | Yırtık kâğıt, ateş ve kıvılcımlar |
| `src/modules/statues` | Tanrı heykelleri: her birinin ışığı, havası ve kamerası |
| `src/modules/olympos` | Kapı, merdiven, avlu: geometri, gölge, yansıma |
| `src/modules/audio` | Ses kaynakları, bant çözümleme, rüzgâr üretimi |
| `src/modules/voices` | Ateşi besleyen sesler: şema, API, depo |
| `src/modules/kingdoms` | Tanrılar, metinleri, bulut ve ses eşleşmeleri |

Hikâyedeki her an `src/modules/story/timeline.ts` içinde tek bir sayıdan hesaplanır.

Yeni bir tanrı eklemek için `kingdoms/index.ts` dosyasına bir kayıt girilir. `form: "kagit"` ise `npm run art` ile bir tablo, `form: "heykel"` ise `npm run statue` ile bir tarama ve `statues/scenes.ts` içinde bir sahne gerekir.

## Ortam değişkenleri

| Ad | Varsayılan | Açıklama |
|---|---|---|
| `DATABASE_FILE` | `data/bulutname.db` | SQLite dosyası |
| `SITE_URL` | `http://localhost:3210` | Paylaşım kartlarındaki adres |

## Yayına almadan önce

- SQLite kalıcı bir disk ister. Diski olmayan bir ortamda `VoiceRepository` arayüzünün PostgreSQL uygulaması yazılmalıdır.
- Hız sınırı bellektedir ve `x-forwarded-for` başlığına güvenir. Uygulama, bu başlığı kendisi yazan bir vekil sunucunun arkasında çalışmalıdır.
- Mikrofon yalnızca HTTPS üzerinde açılır (`localhost` dışında).

## Eserler

Hepsi kamu malı ya da CC0'dır. Tablolar kırpılmış, renkleri açılmış ve yırtılmış; heykel taramaları küçültülmüş hâldedir.

| Sahne | Eser | Bulunduğu yer |
|---|---|---|
| Hera | [Rembrandt, Juno, 1662–1665 dolayları](https://commons.wikimedia.org/wiki/File:Rembrandt_61035.jpg) | Hammer Museum, Los Angeles |
| Athena | [Athena Giustiniani, alçı döküm, KAS255](https://open.smk.dk/artwork/image/KAS255) | Statens Museum for Kunst, Kopenhag |
| Eos | [Evelyn De Morgan, Eos, 1895](https://commons.wikimedia.org/wiki/File:Eos.jpg) | Columbia Museum of Art |
| Zeus | [Artemision Burnu'ndan Zeus ya da Poseidon, alçı döküm, KAS2100](https://open.smk.dk/artwork/image/KAS2100) | Statens Museum for Kunst, Kopenhag |
| Artemis | [Artemis ve İfigenia, alçı döküm, KAS2207](https://open.smk.dk/artwork/image/KAS2207) | Statens Museum for Kunst, Kopenhag |
| Afrodit | [Milo Venüsü, alçı döküm, KAS434](https://open.smk.dk/artwork/image/KAS434) | Statens Museum for Kunst, Kopenhag |
| Eirene | [Roma dönemi mermeri, Kephisodotos'un bronzundan kopya, MS 14–68 dolayları](https://www.metmuseum.org/art/collection/search/247173) | The Metropolitan Museum of Art, New York |
