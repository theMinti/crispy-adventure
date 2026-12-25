# Efekt modülü (src/render/fx) — kaynaklar

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| `k2rgb` karacisim (kelvin → RGB) rampası; yalnız <6500 K dalı, doğrusal renge üs eklendi | LYGIA `color/space/k2rgb.glsl` — https://github.com/patriciogonzalezvivo/lygia (npm paketinden okundu) | Patricio Gonzalez Vivo | Prosperity Public License 3.0.0 (yalnız ticari olmayan). Tam metin: `src/render/fx/LICENSE-lygia.md` | `shaders.ts` → `BLACKBODY` (alev, ateş topu, köz) |
| Curl gürültüsünün sonlu fark kurulumu (GLSL → TypeScript; simplex yerine periyodik Perlin) | `glsl-curl-noise/curl.glsl` — https://github.com/cabbibo/glsl-curl-noise (npm paketinden okundu) | Isaac Cohen (cabbibo) | BSD (paketin `package.json` alanı; ayrı LICENSE dosyası yok) | `bake.ts` → `curlVolume` |
| Duman/ateş topu atlası, parçacık havuzu, duman ve parıltı shader iskeleti | KÜL HATTI (aynı depo, `../src/render/fx`) | bu proje | kendi kodumuz | `bake.ts`, `pool.ts`, `shaders.ts` |

## Yalnız teknik (kod alınmadı)

Bu sayfalar bu oturumdan açılamadı (ağ izni yok) ya da yalnız arama özetinden görüldü; kodları okunmadı, yöntem genel bilgiden yazıldı.

| Teknik | Kaynak | Yazar | Nerede |
|---|---|---|---|
| Alan bükme (domain warping) | https://iquilezles.org/articles/warp | Inigo Quilez | `bake.ts`, `shaders.ts` → `FLAME_FRAG` |
| 6 yönlü duman ışık haritası | https://unity.com/blog/engine-platform/realistic-smoke-with-6-way-lighting-in-vfx-graph | Unity Technologies | `bake.ts`, `shaders.ts` |
| Piroklastik yer değiştirmiş küre | https://jtessen.people.clemson.edu/cpsc8190/volumemodelingandrendering.pdf | Jerry Tessendorf | `bake.ts` |
| Küresel tahta yumuşak kesişim | "Spherical Billboards and their Application to Rendering Explosions", 2006 | Umenhoffer, Szirmay-Kalos, Szijártó | `shaders.ts` → `PUFF_FRAG` |
| Gradyan gürültüsü | "Improving Noise", 2002 | Ken Perlin | `bake.ts` → `perlin` |

Alev dili shader'ı, sinek bulutu, köz, namlu yıldızı, mermi izi, kan/mermi deliği/is atlası ve malzemesi (`marks.ts`), kovan ve parça fiziği (`debris.ts`), olay reçeteleri (`events.ts`) bu proje için yazıldı.

**Not:** LYGIA parçası yüzünden modül olduğu gibi ticari üründe kullanılamaz.
