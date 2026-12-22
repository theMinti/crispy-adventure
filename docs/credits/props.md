| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| Yaprak rüzgârı: üç oktavlı sinüs toplamı (0.5/0.3/0.2 genlik, 1/2/5 frekans, 1/1.3/1.5 faz) ve gürültüden faz kaydırma. Uyarlandı: simplex yerine ortak gürültü dokusu, bora dalgası, titreme ve örnek dönüşümü bize ait | https://github.com/dgreenheck/ez-tree (npm `@dgreenheck/ez-tree` 1.1.0, `src/lib/tree.js`) | Daniel Greenheck | MIT | `src/render/props/materials.ts` `WIND_GLSL` |
| Yaprak ışık geçirgenliği: yarım vektör + üs yaklaşımı. Uyarlandı: izometrik kamera için ışık/bakış yataya yaklaştırıldı, kalınlık yaprak kenarından | https://github.com/mrdoob/three.js (`examples/jsm/shaders/SubsurfaceScatteringShader.js`), dayandığı sunum: Barré-Brisebois & Bouchard, GDC 2011 | three.js yazarları | MIT | `src/render/props/materials.ts` `fragLit` |
| Aralıklı gradyan gürültüsü (taç seyreltme ve kafes tel dither'ı): yalnız sabitler ve tek satırlık formül | https://lygia.xyz (`color/dither/interleavedGradientNoise.glsl`), özgün formül: J. Jimenez, SIGGRAPH 2014 | Patricio Gonzalez Vivo | Prosperity 3.0 (ticari olmayan) | `src/render/props/materials.ts` `kulIgn` |

Bu modül için yazılanlar (dış kaynak yok): bütün geometriler, yaprak kenarı kesme maskesi, kafes tel deseni, yapraklara özel kar/ıslaklık, ilgi noktası seyreltmesi, ezme/kırma deformasyonu, devrilme eğrisi, tel hesabı.
GPU Gems 3 bölüm 16 (Crysis bitki örtüsü) arandı ama sayfaya ağdan erişilemedi; metni okunmadı, kodu kullanılmadı.
