# Bitki örtüsü — kaynaklar

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| Rüzgâr salınımı: üç oktavlı sinüs (0.5/0.3/0.2 genlik, 1/2/5 frekans, 1/1.3/1.5 faz) ve gürültüden faz. Uyarlandı: simplex yerine ortak gürültü dokusu; bora, dal ve titreşim terimleri bize ait | https://github.com/dgreenheck/ez-tree (npm `@dgreenheck/ez-tree` 1.1.0, `src/lib/tree.js`) | Daniel Greenheck | MIT | `src/render/foliage/material.ts` `siSway` |
| Çocuk dal yönü: eksenden açma + altın açı + ışığa çekme. Uyarlandı | https://github.com/mrdoob/three.js (`examples/jsm/generators/TreeGenerator.js`) | three.js yazarları | MIT | `src/render/foliage/build.ts` `childDir` |
| Yaprak saydamlığı: normalle bükülen ters ışık + üs. Uyarlandı: izometrik kamera için dikey bileşen bastırıldı, arka yüz dağınık terimi eklendi | https://github.com/mrdoob/three.js (`examples/jsm/shaders/SubsurfaceScatteringShader.js`; dayanağı Barré-Brisebois & Bouchard, GDC 2011) | three.js yazarları | MIT | `src/render/foliage/material.ts` `RE_Direct_Leaf` |
| Aralıklı gradyan gürültüsü (gölge geçişinde erime taraması); renk geçişi ortak `siDither` işlevini kullanır | three.js `shadowmap_pars_fragment.glsl.js`, https://github.com/mrdoob/three.js; formül: J. Jimenez, 2014 | three.js yazarları | MIT | `src/render/foliage/material.ts` `plantDepth` |

## Yalnız teknik (kod alınmadı)

| Teknik | Kaynak | Not |
|---|---|---|
| Gövde / dal / yaprak olarak üç katmanlı rüzgâr | GPU Gems 3, böl. 16, T. Sousa (Crytek) | NVIDIA sayfası ağdan açılamadı, okunmadı; formüller bu proje için yazıldı |
| Alfa kesimde mip başına örtü oranını koruma | Bilinen teknik (I. Castaño) | `atlas.ts`, kendi yazımımız |

Yaprak atlası (Canvas2D), türler, ekinler, tarla, kütük, düşen yaprak, yonga, devrilme ve taç erimesi bu proje için yazıldı. ez-tree'nin doku ve modelleri kullanılmadı.
