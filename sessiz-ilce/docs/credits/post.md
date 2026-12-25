# Son işlem ve hava — kaynaklar

**Baktığım ama almadığım**
- "Heartfelt" (BigWings / Martijn Steinrucken, https://www.shadertoy.com/view/ltffzl) ve godotshaders.com "Rain on Glass": sayfalar bu ortamdan açılamadı, kaynak ve lisans okunamadığı için kod alınmadı. Cam damlası için MIT lisanslı `@earthkit/weather` kullanıldı.
- "Just snow" (https://www.shadertoy.com/view/ldsGDn): aynı neden.
- three-good-godrays (Casey Primozic, Zlib): incelendi; gölge haritasını her karede kopyalıyor ve ayrı geçiş istiyor. Huzme, sisle aynı ışın yürüyüşüne yazıldı.
- three-ultra-snow (STELIDE, MIT) ve @adatechnology/game-weather-three (Anderson Fernandes, MIT): incelendi, yöntem yakın plan kameraya göre.
- glsl-worley 2×2 (MIT): F2 kesintili olduğundan damar için uygun değil. lygia `voronoise`: hücre sınırı vermiyor.
- ACES eğrisi: yalnız tezgâhta karşılaştırma için duruyor (`?tone=aces`); oyunda AgX (ACES otu ve kiremidi fazla doyuruyor).

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| Ortam tıkanması (`N8AOPostPass`, paket) | https://github.com/N8python/n8ao | N8python | CC0-1.0 | `src/render/post/post.ts` |
| Mip bloom, SMAA, FXAA (paket) | https://github.com/pmndrs/postprocessing | Raoul van Rüschen | Zlib | `src/render/post/post.ts` |
| AgX + ASC-CDL (uyarlama) | https://github.com/dmnsgn/shaders-tone-map (npm `glsl-tone-map` 2.3.1); kökü Benjamin Wrensch "Minimal AgX", three.js, Google Filament | Damien Seguin; Benjamin Wrensch; three.js ve Filament yazarları | MIT; Filament Apache-2.0 | `src/render/post/composite.ts` |
| ACES eğrisi (yalnız karşılaştırma) | https://github.com/mrdoob/three.js `tonemapping_pars_fragment` | three.js yazarları; Stephen Hill | MIT | `src/render/post/composite.ts` |
| Kontrasta uyarlı keskinleştirme (uyarlama) | https://lygia.xyz `filter/sharpen/contrastAdaptive.glsl`; kökü AMD FidelityFX CAS | deus0ww; AMD | lygia Prosperity 3.0 (**ticari olmayan**) | `src/render/post/composite.ts` |
| Kenar renk sapması (uyarlama) | https://lygia.xyz `distort/chromaAB.glsl` | Patricio Gonzalez Vivo, Johan Ismael | Prosperity 3.0 (**ticari olmayan**) | `src/render/post/composite.ts` |
| Üstel yükseklik sisi integrali (uyarlama) | https://iquilezles.org/articles/fog/ (lygia `lighting/raymarch/fog.glsl` üzerinden okundu) | Inigo Quilez | lygia Prosperity 3.0 (**ticari olmayan**) | `src/render/post/air.ts` |
| Damar ağı: Voronoi hücre sınırı (uyarlama) | https://github.com/paper-design/shaders `shaders/voronoi` | Paper; yöntem Inigo Quilez | Apache-2.0 | `src/render/post/veins.ts` |
| Camda yağmur damlası (TSL→GLSL uyarlama) | https://github.com/Romainlg29/earthkit (npm `@earthkit/weather` 0.1.0-beta.6) | Romain Le Gall | MIT | `src/render/post/composite.ts` |
| Yağmur/kar çizgisi dağılımı, düzensizlik (uyarlama) | aynı paket, `precipitationDrops` | Romain Le Gall | MIT | `src/render/post/field.ts` |
| Damla kırılması ve parıltısı (uyarlama) | https://github.com/SardineFish/raindrop-fx `compose.glsl` | SardineFish | MIT | `src/render/post/composite.ts` |
| Grenin parlaklık tepkisi (uyarlama) | https://github.com/mattdesl/glsl-film-grain | Matt DesLauriers | MIT | `src/render/post/composite.ts` |
| `hash12`, `hash22` | "Hash without Sine" https://www.shadertoy.com/view/4djSRW (lygia `random.glsl` içindeki bildirimle) | David Hoskins | MIT | `src/render/post/common.ts` |

Bu proje için yazıldı: renk ayarları ve geçişleri, göz uyumu, sis parçaları, huzme yürüyüşü, derinliğe duyarlı büyütme, oyuncu durumu örtüleri, göz kapağı, `Weather`. Zincir iskeleti, bloom ön süzgeci ve sarmalı yağış kutusu eski oyunumuz KÜL HATTI'ndan.
Not: lygia parçaları nedeniyle bu modül bu hâliyle ticari kullanılamaz.
