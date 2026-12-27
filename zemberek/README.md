# ZEMBEREK: Kurmalı Orkestra

Tarayıcıda oynanan bir orkestra şefliği oyunu. Kürsüdesin; karşında 56 kurmalı ahşap müzisyen. Bagetle vuruşu çizer, bölümlere giriş verir, kreşendoları büyütür, son akoru kesersin. Müzik kayıt değil: gerçek partisyonlar, gerçek orkestra örnekleriyle o anda çalınır; tempo ve gürlük seninle esner. İyi yönetim zembereği kurar, hatalar boşaltır.

Ticari olmayan, eğlence amaçlı bir demodur.

## Çalıştırma

```bash
npm install
npm run dev      # geliştirme sunucusu (http://127.0.0.1:5200)
npm run build    # dist/: statik site, olduğu gibi yüklenebilir (yollar göreceli)
```

Kamerayla el takibi için sayfa `https` (ya da `localhost`) üzerinden açılmalıdır; görüntü aygıttan çıkmaz. Sayfayı `<iframe>` içine koyarsan `allow="camera; autoplay; fullscreen"` ekle.

## Yönetme

| | Fare + klavye | Dokunma | Kamera |
|---|---|---|---|
| Vuruş | fareyi ışık telinde yürüt | sağ yarıda sürükle | sağ el |
| Giriş | `A` `S` `D` `F` | bölgeye dokun | sol elle göster |
| Nüans | `Boşluk` basılı: büyüt | sol yarıda yukarı/aşağı | sol eli kaldır/indir |
| Kesiş | sol tık | iki parmakla dokun | sol yumruk |

`Esc` duraklatır. Zorluklar: Çırak, Kalfa, Usta. **Konser** puanlıdır; **Serbest kürsü**'de orkestra tempoyu doğrudan senden alır.

## Yapı

- `src/core/`: ortak tipler, sahne yerleşimi, arayüz sözleşmesi
- `src/game/`: işaret çıkarma (`chart`), değerlendirme (`judge`), akış (`game`), kamera
- `src/audio/`: WebAudio örnekleyici orkestra ve sentez efektler
- `src/input/`: fare, dokunma, MediaPipe el takibi
- `src/render/`: salon, müzisyenler, çalgılar, eller, işaretler, dekorlar, seyirci, ışık ve son işlem
- `tools/`: örnek ve partisyon dönüştürücüleri, sınamalar (`npx tsx tools/judgetest.ts`)

## Kaynaklar ve lisanslar

Partisyonlar OpenScore/Hauptstimme (CC0, tema açıklamaları CC BY-SA) ve Mutopia Project (CC0 / CC BY-SA 4.0) veri kümelerinden; ses örnekleri VSCO 2 Community Edition (CC0); el takibi MediaPipe (Apache-2.0). Shader ve diğer kaynakların tam listesi `docs/credits/` altında ve oyundaki Künye ekranında. Bazı shader parçaları yalnız ticari olmayan kullanıma açıktır.
