# İç mekân eşyaları — kaynaklar

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| Ahşap: gövde merkezi, uzay bükme, yıl halkası, gözenek, yumuşak ışık karışımı (TSL → GLSL uyarlaması; gürültü ve voronoi ortak dokuyla değiştirildi) | https://github.com/mrdoob/three.js/blob/dev/examples/jsm/materials/WoodNodeMaterial.js (`node_modules/three`) | three.js authors | MIT, © 2010-2026 three.js authors | `src/render/interior/surface.ts` → `WOOD` |
| `random(vec2)` sinüssüz karma (TV karıncalanması) | https://github.com/patriciogonzalezvivo/lygia/blob/main/generative/random.glsl (özgün: https://www.shadertoy.com/view/4djSRW) | David Hoskins; P. Gonzalez Vivo, Inigo Quilez | MIT, © 2014 David Hoskins | `src/render/interior/surface.ts` → `siRandom` |

Bu proje için yazıldı: emaye/pas, metal, dokuma kumaş, karton, porselen, tuğla, saman, ambalaj, fayans, cam, alev, kor, su ve buhar yüzeyleri; kilim, halı, yorgan, muşamba, dantel ve kara tahta desenleri (`atlas.ts`); bütün modeller. Hazır model ya da doku yok.
