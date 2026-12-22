# KÜL HATTI — ekip brifingi

Tarayıcıda çalışan, izometrik bakışlı, gerçek zamanlı taktik strateji oyunu. **Özgün bir oyun**: adı, grupları, haritaları, modelleri,
sesleri ve arayüzü bize ait. Var olan hiçbir oyunun adını, logosunu, haritasını, arayüz düzenini, birim tasarımını ya da müziğini taklit etme.
Gerçek marka/ordu amblemi, gerçek ülke bayrağı, gerçek dini/siyasi simge kullanma. Araç ve silah modelleri kurgusal tasarımlar.

## Görünüm: "masa üstünde bir cephe maketi"
Gerçekçi oranlar, hafif iri okunur parçalar; düz yüzeyli (faceted) ama zengin ışıklı ve kirli. Kamera ~48° eğik, dar açılı (FOV 26), 35–160 m uzaktan.
Bir asker ekranda 20–60 piksel: **siluet her şeydir**. Detayı siluete, renk bloklarına ve harekete harca; 2 cm'lik detaya değil.
- Toprak: `#5b4a35` nemli, `#8a7350` kuru. Ot: `#6f7040` solgun, `#4f5a34` gür. Beton `#8c8a82`. Pas `#7c4429`. Ahşap `#6b543b`.
- Meridyen (west): kum-zeytin kamuflaj `#8d8763/#6c6a49`, vurgu `#4fa8e0`. Temiz, modüler, köşeli donanım.
- Voskar (east): koyu yeşil-gri `#4d5644/#39402f`, vurgu `#e0523a`. Ağır, yuvarlak kuleli, kalabalık.
- Kül Ağı (rebel): karışık sivil giysi, kahve/hâki/siyah, `#6b5a41/#3d3a36/#8a6a3c`, vurgu `#e6b13c`. Derme çatma, kaynaklı levha, branda.
Grup vurgusu küçük ama hep görünür: kol bandı, araç üzerinde bant, bayrak. Doygun renk yalnız grup vurgusu, ateş ve arayüzde.
Işık: alçak güneş (-X tarafından), sıcak; gölge soğuk. Kan minimal, vahşet yok (koyu leke yeter).

## Teknik kurallar
- TypeScript, three r187 WebGL2 (`WebGLRenderer`), GLSL. Import uzantısız (`'../shared/env'`). three belgesine ihtiyaç olursa Context7 ya da `node_modules/three`.
- **Sözleşme dosyaları salt okunur**: `src/core/*`, `src/render/shared/*`, `src/dev/{mock,harness}.ts`, `src/game/controller.ts`, `src/sim/*`, `package.json`, `vite.config.ts`, `tools/shot.mjs`. Değişiklik gerekiyorsa yapma, raporunda söyle. Yalnız kendi klasörüne yaz.
- Yön: yaw=0 → +X. `obj.rotation.y = -yaw`. Modellerin önü +X, tabanı y=0. Bkz. `types.ts` başı, `layout.ts` (ölçü/mevziler), `env.ts` (`RenderModule`, `FrameCtx`, uniformlar), `worldfx.ts` (`uberMaterial`, `applyWorldFx`), `geo.ts` (`GeoBuilder`).
- Dünya yüzeyi olan her malzeme `applyWorldFx`/`uberMaterial`'dan geçsin (savaş sisi, bulut gölgesi, ıslaklık, kar böyle geliyor). `customProgramCacheKey` için farklı enjeksiyona farklı `key`.
- Görünürlük: `ctx.reveal || sim.visible(ctx.viewer, unit)`; yapılar `sim.structureVisible`. `ctx.underground` iken yüzey nesneleri gizlenir, `layer===1` olanlar çizilir; değilken tersi.
- Konum = `lerp(px,x,alpha)`; yaw = `lerpAngle(pyaw,yaw,alpha)`.
- **Performans bütçesi**: hedef dizüstü entegre GPU'da 60 fps, ~150 asker, 25 araç, 40 yapı, 400 prop. InstancedMesh/BatchedMesh kullan; modülün başına ~10–25 çizim çağrısı. Karede tahsis yapma (nesne/dizi yaratma), matrisleri tekrar kullan. Kırpma: `ctx.focus`, `ctx.viewRadius`. Yalnız değişeni güncelle.
- Dinamik ışık (PointLight) sayısı sabit kalsın (sonradan ekleme yok → shader yeniden derlenir). Işık havuzu yalnız fx modülünde.
- Hata toleransı: bilinmeyen tür gelirse çökme; varsayılana düş.
- `init` 1.5 sn'yi geçmesin.

## Shader kaynakları
İnternetten araştırılan ve paket içinden lisansı doğrulanan kaynaklar `/tmp/claude-0/s/085826408178/scratchpad/shaders/` altında açılmış durumda (okumak için):
`lygia` (Prosperity, **yalnız ticari olmayan** — kullanabiliriz), `n8ao` (CC0), `postprocessing` (Zlib), `realism-effects`, `three-hex-tiling`, `glsl-noise`, `glsl-worley`,
`gl-noise`, `three.quarks`, `_takram_three-clouds`, `_takram_three-atmosphere`, `_pmndrs_vanilla`, `three` örnekleri (hepsi MIT), `glsl-curl-noise` (BSD), `three-good-godrays` (Zlib).
Alanına uygun başka shader için WebSearch ile kısa araştırma yap (2–4 arama yeter; Shadertoy varsayılanı CC BY-NC-SA 3.0, iquilezles.org makale kodları MIT). Oyun ticari değil, NC lisanslar serbest.
**Şart**: aldığın/uyarladığın her parça için kod üstüne kaynak+yazar+lisans yorumu koy ve `docs/credits/<modül>.md` dosyasına satır ekle: `| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |`. Lisansı bulunamayan kodu alma; tekniği kendin yaz. Kaynağı okumadan "aldım" deme; kendi yazdığını kendin yazdım diye yaz.
GitHub'a doğrudan erişme (`gh`, `git clone`, raw.githubusercontent yok): kaynak npm paketleri ve web sayfaları.

## Çalışma şekli
- Tezgâh: `dev/<modül>.html` + `src/dev/<modül>.ts` yaz (örnek: `dev/example.html`, `src/dev/example.ts`). Çekim: `node tools/shot.mjs "/dev/<modül>.html?still&t=1&dist=40" shots/<modül>-1.png 1280 720 <PORT>`. Sana verilen PORT'u kullan.
- Makine 4 çekirdek ve yazılımsal GPU; 11 ajan paylaşıyor. Aynı anda tek çekim yap, gereksiz çekimden kaçın (toplam ~8–14 çekim hedefle), `?still` kullan.
- Çektiğin görüntüyü **Read ile gerçekten bak**, eleştir, düzelt. En az iki tur iyileştirme. Oyun kamerasından (dist 60–90) da bak, sadece yakından değil.
- `npx tsc --noEmit 2>&1 | grep <klasörün>` temiz olmalı. Başkasının klasöründeki hata senin işin değil.
- git commit/push yapma; bunu ana oturum yapar. Yeni npm paketi kurma. Alt ajan başlatma.
- Süreyi uzatma: önce çalışan sürüm, sonra güzelleştirme.
- Son mesajın kısa rapor: dışa aktarılan sınıflar + kurucu imzaları, entegrasyon notları, bilinen eksikler, kullanılan shader kaynakları.
