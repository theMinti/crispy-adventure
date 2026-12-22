# KÜL HATTI

Tarayıcıda oynanan, izometrik bakışlı, modern dönem taktik strateji oyunu (RTS). Üç asimetrik taraf siperlerde, binalarda ve tünellerde çarpışır; askerler kendi başına siper alır, köşeden eğilip ateş eder, mühimmat toplar, yaralıyı sürükleyip iyileştirir ve manga hâlinde hücum eder.

Ticari olmayan, eğlence amaçlı bir demodur. Kod, modeller, haritalar, arayüz, ses ve müzik bu proje için üretildi; harici model, doku ya da ses dosyası yoktur.

## Çalıştırma

```bash
npm install
npm run dev            # geliştirme sunucusu
npm run build          # dist/: statik site
npm run build:single   # dist-single/: tek HTML dosyası + lisans metinleri
```

`dist/` herhangi bir statik barındırmaya olduğu gibi yüklenebilir (yollar görecelidir). Klasördeki `licenses/` LYGIA lisansı gereği oyunla birlikte kalmalıdır.

## Taraflar

| Taraf | Güçlü yanı |
|---|---|
| Meridyen Koalisyonu (Batı) | İsabetli piyade, zırhlı araç, topçu, hava saldırısı, balistik füze |
| Voskar Cumhuriyeti (Doğu) | Ağır zırh, çoklu roketatar, kalabalık topçu |
| Kül Ağı (İsyancılar) | Tünel, EYP, bombalı kara dronu, FPV sürüsü, ucuz birlikler |

## Modlar

Çatışma, Cephe Hattı, Mangalar, Ara ve Yok Et, Savunma. Haritalar: Sarı Bozkır, Kırık Bulvar, Tuz Kapısı, Islak Orman, Dökümhane.

## Tuşlar

Sol tık seç, kutu çiz çoklu seç, Alt+tık tek asker. Sağ tık yürü/saldır/gir, sağ sürükle yön ver.

| Tuş | İş | Tuş | İş |
|---|---|---|---|
| A | saldırarak yürü | T | siper kaz |
| S / H | dur / mevzi tut | Y | tünel kaz |
| R | geri çekil | B | inşa menüsü |
| G / C | bomba / sis | N | takviye listesi |
| F | FPV dron | E | binadan ya da araçtan çık |
| U | yeraltı görünümü | V | dron kamerası |
| X | tahkimatı döndür | Q / W | kamerayı döndür |
| 1–9 | grup (Ctrl ya da Shift ile ata) | Tab | mangalar arasında gez |
| Boşluk | duraklat | `,` `.` | oyun hızı |

## Yapı

- `src/sim/`: 20 Hz'lik, çizimden bağımsız simülasyon (yapay zekâ, yol bulma, balistik, modlar). Node'da da çalışır: `npx tsx tools/simtest.ts skirmish steppe 5`
- `src/render/`: three.js + GLSL modülleri (arazi, bitki, bina, tahkimat, piyade, araç, efekt, ışık/son-işlem, taktik işaretler)
- `src/audio/`: WebAudio ile anlık sentezlenen ses ve müzik
- `src/ui/`: menü ve HUD (Türkçe, İngilizce)
- `tools/`: başsız denemeler ve tarayıcı çekimleri

## Shader kaynakları ve lisans

Her modülün kaynak listesi `docs/credits/` altında, oyunda ise Künye ekranındadır; lisans metinleri `public/licenses/third-party.txt` dosyasındadır. LYGIA parçaları (Prosperity 3.0.0) yüzünden oyun bu hâliyle **ticari olarak kullanılamaz**.
