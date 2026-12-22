# Araç, dron ve mermi modülü — kaynaklar

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| 3B simplex gürültü (kamuflaj, is, pas, kor bölgesi) | https://github.com/ashima/webgl-noise (npm `glsl-noise`, `simplex/3d.glsl`) | Ian McEwan, Ashima Arts | MIT | `src/render/vehicles/material.ts` → `kvNoise` (adlar değişti, sıkıştırıldı) |
| 3B Worley F1/F2 (kor çatlakları) | https://github.com/patriciogonzalezvivo/lygia (`generative/worley.glsl`) | Patricio Gonzalez Vivo | Prosperity 3.0.0 (yalnız ticari olmayan) | `material.ts` → `kvWorley` (kısaltıldı) |
| `random3` karması | https://www.shadertoy.com/view/4djSRW (LYGIA `generative/random.glsl` üzerinden) | David Hoskins | MIT | `material.ts` → `kvRnd3` |
| Kara cisim rengi (kor ışıması) | https://github.com/patriciogonzalezvivo/lygia (`color/space/k2rgb.glsl`) | Patricio Gonzalez Vivo | Prosperity 3.0.0 (yalnız ticari olmayan) | `material.ts` → `kvBlackbody` (6500 K altı dalı) |
| Kenar uzaklığını köşe niteliğinde taşıma fikri (kod alınmadı) | https://people.compute.dtu.dk/janba/Wireframe/Siggraph06.pdf | J. A. Bærentzen ve ark., "Single-pass Wireframe Rendering", 2006 | Yayın; yalnız fikir | `kit.ts` → `hardEdges` (uygulama özgün) |

Prosperity lisans metni `lygia` paketindeki `LICENSE.md` dosyasındadır; bu lisans LYGIA parçaları içeren kopyaların yanında lisans metninin de verilmesini ister.
Contributor: Patricio Gonzalez Vivo (patriciogonzalezvivo.com) · Source Code: https://github.com/patriciogonzalezvivo/lygia

Bu modül için yazılanlar: tüm araç, dron, mermi, füze ve jet modelleri (yordamsal, kurgusal), eklem/süspansiyon köşe gölgelendiricisi,
üç grubun kamuflaj desenleri, kenar aşınması, çamur, palet deseni, pervane bulanıklığı, motor alevi ve şok elması, enkaz animasyonu.
