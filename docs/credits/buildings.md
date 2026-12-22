# Binalar modülü — kaynaklar

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| 8×8 Bayer eşik tablosu (kesit geçişi, birim inceltme) | https://github.com/hughsk/glsl-dither (npm `glsl-dither` 1.0.1) | Hugh Kennedy | MIT | `src/render/buildings/shader.ts` → `BAYER8`, `bayer8` (if zinciri sabit diziye çevrildi) |
| 3B simplex gürültü (kırık kenar biçimi, çökerken ufalanma) | https://github.com/ashima/webgl-noise, glslify uyarlaması https://github.com/hughsk/glsl-noise | Ian McEwan, Ashima Arts (© 2011) | MIT | `src/render/buildings/shader.ts` → `snoise` (yardımcı işlevler yeniden adlandırıldı) |
| 2B Worley/hücresel gürültü (çatlaklar) | https://github.com/Erkaman/glsl-worley (npm `glsl-worley` 1.0.2) | Eric Arnebäck | MIT | `src/render/buildings/shader.ts` → `worley` (Manhattan seçeneği çıkarıldı) |

Kalan her şey bu proje için yazıldı: bütün bina ve yıkıntı modelleri, tuğla/kiremit/oluklu sac/panel/ahşap/kerpiç desenleri,
`fwidth` tabanlı kenar yumuşatma, hasar oyuğu alanı (SDF), kesit kapağı, çökme animasyonu ve bayrak dalgası.
lygia, gl-noise ve three örneklerinden kod alınmadı.
