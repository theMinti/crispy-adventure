# Piyade modülü — kaynaklar

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| Charlie kumaş parıltısı dağılımı (`charlie.glsl`) | https://github.com/patriciogonzalezvivo/lygia (`lighting/common/charlie.glsl`, npm `lygia` 1.4.1); kuram: Estevez & Kulla 2017, "Production Friendly Microfacet Sheen BRDF" | Patricio Gonzalez Vivo | Prosperity License 3.0 (yalnız ticari olmayan) | `src/render/infantry/shader.ts` → `infCharlie` |
| Interleaved gradient noise (ceset solarken eleme) | https://github.com/patriciogonzalezvivo/lygia (`color/dither/interleavedGradientNoise.glsl`, npm `lygia` 1.4.1); kuram: Jorge Jimenez 2014, "Next Generation Post Processing in Call of Duty" | Patricio Gonzalez Vivo | Prosperity License 3.0 (yalnız ticari olmayan) | `src/render/infantry/shader.ts` → `infIgn` |
| MeshStandardMaterial / MeshDepthMaterial shader parçaları (skinning bunlara enjekte edilir) | https://github.com/mrdoob/three.js (r187) | three.js yazarları | MIT | `src/render/infantry/shader.ts` |

Bu proje için yazılanlar (dış kod yok): iskelet, dördey matematiği ve iki kemikli IK (`rig.ts`; kosinüs teoremi, genel bilinen yöntem),
prosedürel pozlar (`pose.ts`), asker/silah/alet modelleri (`model.ts`), kemik dokusundan skinning, parça maskeleme, kamuflaj, kenar ışığı ve temas gölgesi (`shader.ts`).

Bakılıp **alınmayanlar**: iquilezles.org "simple ik" makalesi (sayfada lisans doğrulanamadı), `glsl-dither` 8×8 Bayer (MIT; yerine IGN kullanıldı).
