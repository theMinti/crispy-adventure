# ZEMBEREK — ekip brifingi

Tarayıcıda oynanan bir **orkestra şefliği** oyunu. Oyuncu kürsüde (birinci şahıs), karşısında kurmalı ahşap figürlerden bir orkestra: sağ elde baget vuruş kalıbını çizer,
sol el nüansı (kreşendo) yönetir, bölümlere giriş verir, son akoru keser. Müzik gerçekten çalınır: tempo ve gürlük oyuncuya göre esner.
İyi yönetim **zembereği kurar**; hatalar boşaltır; biterse orkestra bozuk müzik kutusu gibi yavaşlayıp susar.
**Özgün oyun**: adı, dünyası, modelleri, arayüzü bize ait. Var olan hiçbir oyunun adını, logosunu, arayüzünü, mekânını taklit etme. Ticari değil; kişisel sitede demo.

## Dünya ve görünüm: "gece kendi kendine çalan oyuncak opera"
1900'lerin bir Pera pasajındaki oyuncakçının yaptığı, **insan boyutunda bir müzik kutusu**. Figürler cilalı ahşap mankenler: küre eklemler, porselen yüz (boyalı kaş, ince burun, pembe yanak), kadife ceket, sırtlarında pirinç kurma anahtarı.
Salon: petrol yeşili kadife, ceviz, pirinç, soluk çini. Kırmızı-altın klişe opera DEĞİL. Sahnenin arkasında **oyuncak tiyatro perde ağzı**: kâğıt kesme dekor katmanları her eserde başka bir düş sahnesi kurar, dişli ve raylarla müziğe göre oynar.
Palet `src/render/shared/stage.ts` → `PAL`. Bölge renkleri: mercan (kemanlar), su yeşili (tahta), güneş sarısı (bakır/vurmalı), leylak (alçak yaylılar). Doygun renk yalnız bölge ışığı, işaretler ve dekorda. Baget izi fildişi-sıcak beyaz.
Işık: sıcak sahne, soğuk petrol gölgeler, bol ışıltı; ama okunurluk önce gelir: müzisyenler siluet kalmasın.
Arayüz yazı tipleri (Google Fonts): başlık **"Limelight"** (yalnız büyük başlıklar), metin **"Alegreya Sans"**; Türkçe karakter desteği şart (ğ ş ı İ). Arayüz dili Türkçe, cümle düzeni; TAMAMI BÜYÜK HARF etiket, monospace ve orta-nokta dizileri yok.

## Eserler (PieceId → dekor sahnesi)
mozart: Küçük Bir Gece Müziği I (gece bahçesi, fenerler, ay) · carmen: Carmen Prelüdü (güneşli meydan, bayraklar, taç yaprakları) · nese: Beethoven 9, Neşeye Övgü (gün doğumu, bulutlar, kuşlar) ·
grieg: Dağ Kralının Salonunda (mağara, trol gözleri, giderek çöken kristaller) · yedi: Beethoven 7/II (yağmur, fener alayı, sis) · dvorak: Yeni Dünyadan IV (buharlı tren, bozkır, yıldızlar) · bes: Beethoven 5/I (fırtınalı deniz, şimşek, gemi)

## Teknik kurallar
- Kök: `/home/user/crispy-adventure/zemberek`. **Üst klasördeki KÜL HATTI projesine dokunma** (okuyabilirsin). TypeScript, three r187 `WebGLRenderer`, GLSL. Import uzantısız. Üçüncü taraf API'si için `node_modules` içindeki tiplere/kaynağa ya da Context7'ye bak.
- **Sözleşme dosyaları salt okunur**: `src/core/*`, `src/render/shared/*`, `src/dev/{harness,example}.ts`, `src/game/*`, `src/main.ts`, `index.html`, `package.json`, `vite.config.ts`, `tsconfig.json`, `tools/shot.mjs`. Önce `types.ts`, `layout.ts`, `instruments.ts`, `stage.ts`, `geo.ts`, `harness.ts` oku. Değişiklik gerekiyorsa yapma, raporunda söyle. Yalnız kendi klasörüne/dosyalarına yaz.
- `RenderModule` yaz: `init(scene, renderer)`, `update(ctx)`, `onEvent?`. Zaman yalnız `ctx.time/beat/q`'dan; `Date.now` / `performance.now` / rAF yok. Malzemede `toyMaterial` (GeoBuilder ile) tercih et; kendi shader'ında `U` uniformlarını paylaş. Renderer çıkışı doğrusal HDR → post modülü ton eşler; shader'ların doğrusal renk yazsın, ShaderMaterial'lerde `#include <tonemapping_fragment>` ve `#include <colorspace_fragment>` bulunsun.
- **Performans**: hedef dizüstü entegre GPU'da 60 fps, tüm oyun ≤ ~150 çizim çağrısı ve ≤ ~900 bin üçgen. InstancedMesh/birleşik geometri. Karede nesne/dizi yaratma. `ctx.quality==='low'` iken ucuzla. Yeni ışık (Point/Spot) ekleme: ışıklar yalnız ışık modülünde; sahte ışığı emissive/additive ile yap. `init` ≤ 1 sn.
- `ctx.reducedMotion` ise sarsıntı ve yanıp sönmeyi kıs.
- Bilinmeyen değerde çökme.

## Shader kaynakları
npm'den açılmış kaynaklar (oku, uyarla): `/tmp/claude-0/s/449904809500/scratchpad/shaders/` → `lygia` (Prosperity, yalnız ticari olmayan: kullanabiliriz), `n8ao` (CC0), `postprocessing` (Zlib), `realism-effects`, `three-good-godrays`, `glsl-noise`, `glsl-worley`, `gl-noise`, `glsl-curl-noise`, `three-hex-tiling`, `_pmndrs_vanilla`; ayrıca `node_modules/three/examples/jsm`.
Oyun ticari değil: NC lisanslı shader'lar serbest (Shadertoy varsayılanı CC BY-NC-SA 3.0). Alanına uygun shader için WebSearch ile kısa araştırma yapabilirsin (en çok 3 arama; çoğu site ağ iznine takılır, takılırsa geç).
**Şart**: uyarladığın her parçanın üstüne kaynak+yazar+lisans yorumu ve `docs/credits/<modül>.md` satırı: `| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |`. Lisansını görmediğin kodu alma. Okumadığın kaynağı "aldım" diye yazma; kendi yazdığına "özgün" de.

## Çalışma şekli
- Tezgâh: `dev/<modül>.html` + `src/dev/<modül>.ts` (örnek `example`). Çekim: `node tools/shot.mjs "/dev/<modül>.html?still&t=1" shots/<modül>-1.png 1280 720 5200`. Ortak vite sunucusu 5200'de açık: KAPATMA, ikinci sunucu açma. `pkill`/`killall` yok; yalnız kendi başlattığın süreci kimliğiyle durdur.
- Makine 4 çekirdek, yazılımsal GPU, 14 ajan paylaşıyor. Aynı anda tek çekim; toplam ~8–14 çekim. Uzun işleri (dönüştürme vb.) parçala, her komut ~1 dk'da bitsin.
- Görüntüye **Read ile gerçekten bak**, acımasız eleştir, düzelt; en az iki tur. Oyun kamerasından (varsayılan) da bak: oyuncunun gördüğü odur.
- `npx tsc --noEmit 2>&1 | grep <klasörün>` temiz olsun; başkasının hatası senin işin değil.
- git kullanma (commit/push yok), yeni npm paketi kurma, alt ajan başlatma. Geçici dosyalar: `/tmp/claude-0/s/449904809500/scratchpad/<modül>/`.
- Önce çalışan sürüm, sonra güzelleştirme. Son mesajın kısa rapor: dışa aktarılanlar + imzalar, entegrasyon notları, bilinen eksikler, kullanılan kaynaklar.
