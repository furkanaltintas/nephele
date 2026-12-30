# Bulutname

Sese duyarlı, tek ekranlık bir bulut hikâyesi. Hera'nın portresi on bir parçaya ayrılır, beş tanrının göğünden geçilir, parçalar ateşle birleşir, kâğıt yanar ve yol Olympos'un kapısına çıkar.

Sayfa kaymaz. Tekerlek, parmak, ok tuşları ya da alttaki fitil hikâyeyi ileri ve geri sarar.

## Çalıştırma

Node 26 gerekir (`node:sqlite` kullanılır). Hesap ya da anahtar gerekmez.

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

## Ses

Gökyüzü üç kaynaktan birini dinler: üretilen rüzgâr, mikrofon ya da kendi müzik dosyan. Ses cihazda çözümlenir, sunucuya gönderilmez.

Portreyi birleştiren alevin boyu veritabanındaki seslerden gelir. Her ses 48 sayılık bir dalga biçimi ve üç bandın toplamı olarak saklanır; dağılımı hangi tanrının göğüne ait olduğunu belirler. İlk kurulumda altı örnek ses gelir. Ses eklemek ve silmek için arayüz yoktur; `/api/voices` uç noktaları kullanılır.

## Yapı

| Klasör | Sorumluluk |
|---|---|
| `src/modules/story` | Zaman çizelgesi, yolculuk denetimi, sahne döngüsü |
| `src/modules/sky` | Altı bulut türü ve baskı geçişi (WebGL2) |
| `src/modules/paper` | Yırtık kâğıt, ateş ve kıvılcımlar |
| `src/modules/olympos` | Kapı, merdiven, avlu: geometri, gölge, yansıma |
| `src/modules/statues` | Tanrı heykelleri: her birinin ışığı, havası ve kamerası |
| `src/modules/audio` | Ses kaynakları, bant çözümleme, rüzgâr üretimi |
| `src/modules/voices` | Ateşi besleyen sesler: şema, API, depo |
| `src/modules/kingdoms` | Tanrılar, metinleri, bulut ve ses eşleşmeleri |

Hikâyedeki her an `src/modules/story/timeline.ts` içinde tek bir sayıdan hesaplanır. Yeni bir tanrı eklemek için `kingdoms/index.ts` dosyasına bir kayıt girilir. `form: "kagit"` ise `npm run art` ile bir tablo, `form: "heykel"` ise `npm run statue` ile bir tarama ve `statues/scenes.ts` içinde bir sahne gerekir.

## Ortam değişkenleri

| Ad | Varsayılan | Açıklama |
|---|---|---|
| `DATABASE_FILE` | `data/bulutname.db` | SQLite dosyası |
| `SITE_URL` | `http://localhost:3210` | Paylaşım kartlarındaki adres |

## Yayına almadan önce

- SQLite kalıcı bir disk ister. Diski olmayan bir ortamda `VoiceRepository` arayüzünün PostgreSQL uygulaması yazılmalıdır.
- Hız sınırı bellektedir ve `x-forwarded-for` başlığına güvenir. Uygulama, bu başlığı kendisi yazan bir vekil sunucunun arkasında çalışmalıdır.
- Mikrofon yalnızca HTTPS üzerinde açılır.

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
