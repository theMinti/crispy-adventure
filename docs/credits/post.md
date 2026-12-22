# Işık, hava, savaş sisi ve son-işlem — kaynaklar

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| Ortam tıkanması (N8AO 2.1, `N8AOPostPass`) | https://github.com/N8python/n8ao (npm `n8ao`) | N8python | CC0-1.0 | `src/render/post/pipeline.ts` (paket olarak) |
| Mip zincirli bloom bulanıklığı, SMAA, FXAA (`MipmapBlurPass`, `SMAAEffect`, `FXAAEffect`, `EffectPass`) | https://github.com/pmndrs/postprocessing (npm `postprocessing` 6.39) | Raoul van Rüschen | Zlib | `src/render/post/pipeline.ts` (paket olarak) |
| AgX ton eşleme + ASC-CDL "look" (`agxGrade`) — uyarlama | https://github.com/dmnsgn/glsl-tone-map (npm `glsl-tone-map` 2.3.1, `agx.glsl`); dosyanın andığı kökler: Benjamin Wrensch "Minimal AgX Implementation", three.js, Google Filament | Damien Seguin; Benjamin Wrensch; three.js yazarları; Filament yazarları | MIT (paket) | `src/render/post/shaders.ts` |
| Kontrasta uyarlı keskinleştirme — uyarlama (5 örnek, HDR uzayı) | https://lygia.xyz/filter/sharpen (npm `lygia`, `filter/sharpen/contrastAdaptive.glsl`); kökü AMD FidelityFX CAS https://github.com/GPUOpen-Effects/FidelityFX-CAS | deus0ww (lygia'ya katkı); AMD | lygia: Prosperity 3.0 (**yalnız ticari olmayan**) | `src/render/post/shaders.ts` |
| YIQ ↔ RGB dönüşümü (analog FPV görüntüsü) | https://www.npmjs.com/package/glsl-ntsc-video 2.0.2 (`rgb-to-yiq.glsl`, `yiq-to-rgb.glsl`) | James Halliday | BSD | `src/render/post/shaders.ts` |
| `hash12` (sinüssüz karma; gren, sinyal karı) | "Hash without Sine", https://www.shadertoy.com/view/4djSRW (lisansı lygia `generative/random.glsl` üzerinden doğrulandı) | David Hoskins | MIT | `src/render/post/shaders.ts` |

Özgün yazılanlar (kaynak alınmadı): ışık/hava ön ayar tabloları, prosedürel gökyüzü, güneş gölgesi sığdırma ve texel oturtma, savaş sisi dokusu,
tek çağrılı yağış/kül/toz alanı, masa zemini, bloom ön süzgeci, odak bulanıklığı, şok dalgası, termal görüntü, FPV satır titremesi/kar/kopma, ton ayrımı ve vinyet.
Genel bilinen teknikler (Karis ağırlığı, altın açı diski, Purkinje kayması) literatürden; kod kopyalanmadı.

Not: lygia parçası nedeniyle bu modül bu hâliyle ticari kullanılamaz. Ticari sürüm için `SHARPEN` bloğu çıkarılmalı ya da AMD'nin asıl MIT kodundan yeniden yazılmalı.
