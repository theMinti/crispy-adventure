# Vanilya Sokağı

Tarayıcıda çalışan bir pastane simülasyonu. Gerçek gramlarla tartar, gerçek sürede pişirir, paketler, fiyatlar ve dükkânı işletirsin. Türkçe ve İngilizce.

Ticari olmayan bir demodur. İçindeki bazı shader'lar (LYGIA, Heartfelt) ticari kullanıma kapalıdır; ayrıntı aşağıda.

## Çalıştırma

```bash
npm install
```

```bash
npm run dev
```

| Komut | Ne yapar |
|---|---|
| `npm run build` | Siteye konacak sürüm, `dist/` |
| `npm run build:single` | Tek HTML dosyası, `dist-single/index.html` (çift tıklayınca da açılır) |
| `npm test` | Pişme, maliyet ve bir günlük satış denetimi |
| `node tools/play.mjs title,weigh,oven` | Sahneleri oynatıp `shots/` altına çeker |
| `node tools/e2e.mjs` | Geliştirme sunucusu 5210 portunda açıkken oyunu düğmelerle bir gün oynar (`npx vite --port 5210`) |

WebGL2 gerekir. Kayıt tarayıcının yerel deposunda durur, sunucu gerekmez.

## Oyun döngüsü

1. **Reçete:** 16 hazır reçeteden birini seç ya da Atölye'de kendi reçeteni kur (gram, süre, derece, süs). Atölye formülü pastacı yüzdesiyle değerlendirir.
2. **Mutfak:** tart, çırp ya da yoğur, ocakta pişir, dinlendir, şekil ver, fırınla, soğut, süsle. Hepsinin süresi reçeteden gelir; saat 1x, 60x, 180x ya da 600x akar.
3. **Paket:** siparişe bak (içeride, al götür, gelip alma, kurye, hediye) ve uygun kabı seç.
4. **Fiyat:** Fiyatlandırma ekranı malzeme, fire, enerji, paket, işçilik, kira payı ve KDV'yi kalem kalem gösterir; müşterinin fiyata tepkisini eğri olarak çizer.
5. **Gün sonu:** satış, fire, kâr ve müşteri yorumları.

## Yapı

- `src/data`: malzemeler (bileşim ve ₺ fiyat), reçeteler, paketler
- `src/sim`: pişme ısısı ve esmerleşme, formül çözümleme, maliyet, müşteri ve dükkân kuralları (ekrandan bağımsız)
- `src/render`: kodla üretilen modeller ve shader'lar; hazır model ya da doku dosyası yoktur
- `src/audio`: çalışırken sentezlenen sesler ve müzik
- `src/ui`: arayüz; `src/game`: bunları birleştiren sahne yönetmeni
- `dev/`: her modülün tek başına bakıldığı sayfalar

Fiyatlar oyun için seçilmiş örnek değerlerdir; gerçek dükkân için güncel alış fiyatları Market ekranındakilerin yerine konmalıdır.

## Kaynaklar ve lisans

Shader ve kitaplık kaynakları `docs/credits/` altında modül modül yazılıdır, oyunda Künye ekranında görünür. Lisans metinleri `public/licenses/third-party.txt` dosyasındadır.

- LYGIA parçaları Prosperity 3.0 ile gelir: ticari kullanım yok.
- Camdaki yağmur damlaları "Heartfelt" (BigWings) uyarlamasıdır: CC BY-NC-SA 3.0. Bu parçalar aynı lisansla paylaşılır.
