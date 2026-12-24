# VANİLYA SOKAĞI — ekip brifingi

Tarayıcıda çalışan 3B pastane simülasyonu. Oyuncu gerçek gramajla tartar, karıştırır, pişirir, süsler, paketler, müşteriye satar ve ürününü fiyatlandırmayı öğrenir.
Bir hediye: oyunu, pastacılığı seven biri kendi dükkânını kurma hayaliyle oynayacak. Ticari olmayan bir demo. **Özgün**: gerçek marka, var olan oyunun adı/arayüzü/karakteri yok.

## Görünüm: "sabah güneşi vuran mahalle pastanesi"
Yemekler **iştah açıcı ve gerçeğe yakın** (en önemli şey bu: yakın plan, ışık geçiren krema, çatlayan kabuk, parlak glaze). Mekân sıcak, temiz, biraz oyuncaksı; oranlar gerçek.
- Dolaplar fıstık yeşili `#a9cda4`, koyu baskı `#1f5b4c`. Tezgâh üstü beyaz damarlı mermer. Metal: pirinç `#c79a4b` ve fırçalı çelik. Ahşap: balayı meşe `#b98552`. Vurgu: vişne `#d6233f`, tereyağı sarısı `#ffd35c`, soluk gök `#bfe0ea`.
- Zemin: beyaz/yeşil dama karo. Duvar altı: beyaz metro/zellige karo. Duvar üstü sıcak kırık beyaz.
- Kaçın: her şeyi kahverengi-bej yapmak, plastik görünüm, eşit dağılmış rastgele süs, dümdüz renk.
Ölçü **metre**, gerçek boyut (kurabiye 8,5 cm, tezgâh 92 cm).

## Teknik kurallar
- TypeScript, three r187 WebGL2 `WebGLRenderer` (WebGPU/TSL değil), GLSL. three'nin adını bilmediğin API'si için `node_modules/three`'ye ya da Context7'ye bak.
- **Sözleşme**: `src/render/contracts.ts` (modül imzaları), `src/core/types.ts`, `src/core/layout.ts` (dünya ölçüleri, istasyon kameraları), `src/data/*`, `src/render/shared/*`, `src/dev/harness.ts`, `tools/shot.mjs`, `package.json`, `src/render/products/index.ts`, `src/ui/kit.{ts,css}` **salt okunur**. Değişiklik gerekiyorsa yapma, raporunda söyle. Yalnız kendi klasörüne/dosyana yaz (yardımcı dosya ekleyebilirsin). İskelet dosyandaki dışa aktarılan imzaları koru.
- Yiyecek yüzeyi olan her şey `food(kind, params)` malzemesinden gelir (`src/render/food`, başka ajan aynı anda dolduruyor; şimdilik yer tutucu düz renktir, sonra kendiliğinden güzelleşir). Kendi yemek shader'ını yazma (food ajanı değilsen).
- Animasyon/shader zamanı: `env.uTime` (nesneyi bağla, kopyalama). Özel shader için `onBeforeCompile` + benzersiz `customProgramCacheKey`.
- **Performans**: hedef entegre GPU'lu dizüstünde 60 fps. Birleştir (merge), InstancedMesh kullan, malzeme paylaş. Karede tahsis yapma. Modül bütçesi: mekân ≤ 60 çizim çağrısı, tek ürün ≤ 5, üçgen: ürün ≤ 25 bin, mekân ≤ 150 bin. Saydam malzemede `transmission` KULLANMA (tüm sahneyi yeniden çizer); cam = düşük opacity + yüksek env yansıması.
- PointLight/SpotLight ekleme: ışıkların sahibi `look` modülü. Parlayan yüzey için `emissive`.
- `init`/kurma 400 ms'yi geçmesin. Bilinmeyen tür gelirse çökme, varsayılana düş.
- Dış model/doku/ses dosyası yok; her şey kodla üretilir (canvas doku serbest).

## Shader kaynakları
İndirilmiş, lisansı doğrulanmış kaynaklar `/tmp/claude-0/s/413845540177/scratchpad/shaders/` altında, **okuyup uyarla**: `lygia` (Prosperity: yalnız ticari olmayan, kullanabiliriz), `gl-noise` `glsl-noise` `glsl-worley` `glsl-dither` `tsl-textures` `three-hex-tiling` `three.quarks` `realism-effects` `_react-three_drei` `_pmndrs_vanilla` (MIT), `glsl-curl-noise` (BSD), `n8ao` (CC0), `postprocessing` (Zlib), `_paper-design_shaders` (Apache-2.0),
`raw/`: `three/SubsurfaceScatteringShader.js` (MIT), `filament/surface_brdf.fs` (Apache-2.0), `heartfelt/rain.glsl` (BigWings "Heartfelt" uyarlaması, Shadertoy varsayılanı CC BY-NC-SA 3.0), `fluid/script.js` (MIT), `webglwater/*` (Evan Wallace), `webgl-noise/*` (MIT). three örnekleri: `node_modules/three/examples/jsm`.
Alanına uygun başka kaynak için 1–3 WebSearch serbest; `raw.githubusercontent.com` ve `npm pack` açık, `shadertoy.com` ve `gist` kapalı. Oyun ticari değil, NC lisans serbest.
**Şart**: alınan/uyarlanan her parçanın üstünde kaynak+yazar+lisans yorumu ve `docs/credits/<modül>.md` dosyasında satır: `| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |`. Lisansı belirsiz kodu alma, tekniği kendin yaz. Kendi yazdığını "alındı" diye gösterme.

## Çalışma şekli
- Tezgâh: `dev/<modül>.html` + `src/dev/<modül>.ts` (örnek `dev/example.html`, `src/dev/example.ts`; parametreler `src/dev/harness.ts` başında).
- Çekim: `node tools/shot.mjs "/dev/<modül>.html?still&t=1" shots/<modül>-1.png 960 600`. Makine 4 çekirdek ve yazılımsal GPU, 16 ajan paylaşıyor: gereksiz çekme (toplam ~8–14), tek karede birden çok varyant göster, sıra beklersen sabret. `pkill` kullanma.
- Çektiğin görüntüyü **Read ile gerçekten aç, eleştir, düzelt**. En az iki tur. İstasyon kamerasından da bak (`?st=bench` vb.).
- `npx tsc --noEmit 2>&1 | grep <klasörün>` temiz olmalı; başkasının hatası senin işin değil.
- git commit/push yapma. npm paketi kurma. Alt ajan başlatma. Codex ya da başka bir yapay zekâ/üretim servisi (Meshy vb.) kullanma: her şeyi kendin yaz.
- Önce çalışan sürüm, sonra güzelleştirme. Süreyi uzatma.
- Son mesajın kısa rapor (≤ 25 satır): dışa aktarılanlar, entegrasyon notları, bilinen eksikler, kullanılan shader kaynakları.
