# Sokak nesneleri ve araçlar — kaynaklar

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| 2B hücresel (Worley) gürültü: pas kabarcığı, cam çatlağı, köz, kül | https://github.com/stegu/webgl-noise (`src/cellular2D.glsl`) | Stefan Gustavson | MIT | `src/render/street/material.ts` → `stCell` (adlar değişti, makrolar açıldı) |
| Schlick Fresnel | https://github.com/patriciogonzalezvivo/lygia (`lighting/common/schlick.glsl`) | Patricio Gonzalez Vivo | Prosperity 3.0.0 (yalnız ticari olmayan) | `material.ts` → `stSchlick` |
| Vernik (clear coat) katmanı: alt katmanı (1-Fc) ile zayıflatma, vernik lobu kazancı | https://github.com/patriciogonzalezvivo/lygia (`lighting/pbrClearCoat.glsl`) | Patricio Gonzalez Vivo | Prosperity 3.0.0 (yalnız ticari olmayan) | `material.ts` → `stCoat` (ortam haritası yerine gök/yer rengi) |
| Türevden yüzey eğme (bump) yöntemi | three.js `bumpmap_pars_fragment` — https://github.com/mrdoob/three.js; Mikkelsen, "Bump Mapping Unparametrized Surfaces on the GPU", 2010 | three.js yazarları / Morten S. Mikkelsen | MIT / yayın (yalnız yöntem) | `material.ts` → `FRAG_NORMAL` |

LYGIA parçaları için: Contributor: Patricio Gonzalez Vivo (patriciogonzalezvivo.com) · Source Code: https://github.com/patriciogonzalezvivo/lygia · lisans metni oyunla birlikte verilmelidir (`../docs/credits/LICENSE-lygia.md`).

Bu proje için yazıldı: bütün araç ve sokak modelleri, tabela atlası, solmuş boya + pas akıntısı + çamur/toz/kan/yaprak katmanları, bez dalgası, cam tozu ve silecek yayı, akan su, direk ağı ve teller, ışık haleleri.

Araştırılıp açılamayan: godotshaders.com ve shadertoy.com bu oturumun ağ izinlerinde kapalıydı; arama sonuçlarındaki sayfalardan kod alınmadı.
