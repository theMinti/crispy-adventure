# Silahlar ve eşyalar — kaynaklar

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| 3B simplex gürültüsü (`snoise`) — aynen | https://github.com/ashima/webgl-noise (npm `glsl-noise`) | Ian McEwan, Ashima Arts | MIT | `src/render/weapons/mats.ts` |
| `random3` + Worley (`wRand3`, `worley2`) — uyarlandı: yalnız F1/F2, Öklid uzaklığı | https://github.com/patriciogonzalezvivo/lygia (`generative/random.glsl`, `generative/worley.glsl`) | Patricio Gonzalez Vivo | Prosperity 3.0 (ticari kullanıma kapalı; metin `LICENSE-lygia.md`) | `src/render/weapons/mats.ts` |

Bu oyun için yazılanlar: bütün geometri (platformlar, parçalar, aletler, yer eşyaları), kenar aşınması, çizik, pas, is/yağ, ahşap damarı, kumaş dokusu ve yerdeki eşya parıltısı. Dışarıdan model ya da doku kullanılmadı.

godotshaders.com ve madebyevan.com oturumun ağ izninde değildi; oralardan kod alınmadı.
