# SESSİZ İLÇE

Tarayıcıda çalışan, izometrik bakışlı, 3B zombi hayatta kalma sandbox'ı. Yer: Karaçam, sonbaharda boşalmış küçük bir ilçe. Temel kural: **ses ölüleri çeker, sessizlik hayattır.**

Ticari olmayan bir demodur. Kod, modeller, dokular, simgeler ve sesler çalışma sırasında kodla üretilir; hazır model, doku ya da ses dosyası yoktur. Kullanılan shader parçalarının kaynak ve lisansları oyunun Künye ekranında, `docs/credits/` ve `public/licenses/third-party.txt` içindedir.

## Çalıştırma

```bash
npm install
```

```bash
npm run dev
```

Dağıtım için iki seçenek var: `npm run build` çıktıyı `dist/` klasörüne, `npm run build:single` ise tek bir HTML dosyası olarak `dist-single/` klasörüne yazar. İkisi de herhangi bir statik sunucuda çalışır.

## Görünüm

İzometrik hayatta kalma klasiklerini, en çok da Project Zomboid'i andıran bir bakış hedeflendi; ondan alınmış hiçbir görsel, model ya da simge yok.

- **Kamera** 2:1 dimetrik, perspektifsiz (30° eğim, 45° dönüş). Sahne oyun pikseline göre çizilir, kamera piksel ızgarasına oturur; böylece yürürken doku titremez. Kod: `src/game/view.ts`.
- **Piksel dokusu** Ayarlar'da: Kapalı, İnce, Kalın.
- **Kesit.** Oyuncunun önünde kalan duvar, çatı ve ağaçlar yuvarlak bir pencereden saydamlaşır. Görüş alanının dışı grileşir. Kod: `src/render/shared/worldfx.ts`.
- **Duraklatma.** Saatin ‖ düğmesi zamanı durdurur; yürümek ya da saldırmak oyunu kendiliğinden sürdürür. Klavye odağı oyunun dışındaysa ekranda uyarı çıkar.
- **Arayüz.** Siyah yarı saydam pencereler, solda el gözleri ve pencere simgeleri, sağda saat ile durum kareleri. Renkler `src/ui/theme.css` içinde.

## Neler var

- **Modüler silah tezgâhı.** 11 ateşli silah platformu ve 4 yakın dövüş sapı, 193 parça. Namlu, mekanizma, tetik, dipçik, kundak, şarjör, dürbün, namlu ucu ve alt ray ayrı ayrı sökülüp takılır. Parçalar çap, ray ve bağlantı tipine göre uyar ya da uymaz; adaptörler uyumsuz parçaları birleştirir. Parça değişince silahın dağılımı, tepmesi, gürültüsü, ağırlığı ve arıza oranı değişir.
- **Hayatta kalma.** Açlık, susuzluk, uyku, ısı, ıslaklık, ağrı, stres, can sıkıntısı; vücut bölgesine göre yara, kanama, mikrop, dikiş, atel ve ısırık enfeksiyonu.
- **Beceriler.** Kullandıkça gelişen beceriler, her becerinin 3, 6 ve 9. düzeyinde seçilen yetkinlikler, meslekler ve artı/eksi özellikler.
- **Ses ve görüş.** Zombiler görür, duyar, kapı ve pencere kırar, birbirini uyarır. Koşmak, cam kırmak, ateş etmek farklı uzaklıklara yayılır.
- **Üs kurma.** Tahta ve levha barikat, duvar, kapı, çit, tuzak, jeneratör, yağmur fıçısı, tarım, ağaç kesme.
- **Ayarlanabilir dünya.** Zombi sayısı, hızı, duyuları, ganimet bolluğu, elektrik ve su kesilme günü, enfeksiyon kuralı, hava, deneyim hızı ve daha fazlası; hazır ayarlar ve paylaşılabilir kural kodu.

## Tuşlar

| Tuş | İş |
|---|---|
| WASD | Yürü |
| Shift / C | Koş / çömel |
| Sağ tuş (basılı) | Nişan al |
| Sağ tuş (kısa) | Yakındakilerin menüsü |
| Sol tuş | Vur, ateş et |
| Boşluk | İt |
| E / G | Etkileş / yerden al |
| R / X | Şarjör değiştir, tutukluk gider / atış modu |
| F | Fener |
| Q, Z / tekerlek | Kamerayı döndür / yakınlaştır |
| 1–8 | Hızlı yuvalar |
| T | Zaman hızı |
| Tab, J, H, K, B, M | Envanter, üretim, sağlık, beceriler, inşa, harita |
| V | Silah tezgâhı |
| F1 / Esc | Yardım / kapat, duraklat |

### Telefonda

Dokunmatik ekranda arayüz kendiliğinden değişir (`<html class="touch">`); yatay da dikey de oynanır. Bilgisayarda denemek için adrese `?dokunmatik` ekle.

| Hareket | İş |
|---|---|
| Yürüme çubuğu ya da boş bir yerden sürükle | Yürü; çemberin dışına itince koş |
| Kırmızı saldırı çubuğu, dokun | En yakındakine vur ya da ateş et |
| Kırmızı saldırı çubuğu, sürükle | Nişan al; kenara itince ateş et |
| Eşyaya, kapıya dokun | Etkileş ya da seçenekleri aç |
| İki parmak | Yakınlaş, kamerayı çevir |
| Envanterde ok | Eşyayı karşıya aktar; basılı tutunca sürükle |

Hızlı erişim en alt kenarda, etkileşim düğmesi sağ başparmağın üstünde durur; ekranın ortası boş kalır. Ayarlar → Kumanda düzeni ile kumandalar sol ele geçer.

Kod: `src/core/touch.ts` (kip), `src/game/touch.ts` (kumanda), `src/ui/mobile.css` (yerleşim). Beden fiziği: `src/sim/body.ts` (ivme, itki, çarpma), `src/render/characters/motion.ts` (yatma, yere basan ayak). Deneme: `DOKUN=1 SIZE=844x390 node tools/play.mjs <senaryo>`.

## Kod düzeni

| Klasör | İçerik |
|---|---|
| `src/core` | Ortak türler, matematik, karo ve kenar yardımcıları |
| `src/data` | Eşya, parça, tarif, ganimet, beceri ve dünya kuralı tabloları |
| `src/world` | İlçe haritası üreticisi |
| `src/sim` | Oyun kuralları; çizimden bağımsız, saniyede 30 adım |
| `src/render` | Zemin, bina, eşya, bitki, karakter, silah, efekt, ışık, hava ve son işlem |
| `src/ui` | HUD, menüler, paneller, tezgâh, simgeler |
| `src/audio` | Sentezlenen ses ve müzik |
| `src/game` | Döngü, girdi, kayıt, modülleri birleştirme |
| `dev`, `tools` | Modül deneme sayfaları, ekran görüntüsü aracı, sim testleri ve bot |

Sim denemeleri: `npm run sim`, `npx tsx tools/crafttest.ts`, `npx tsx tools/aimtest.ts`, `npx tsx tools/bot.ts 4 3`.
