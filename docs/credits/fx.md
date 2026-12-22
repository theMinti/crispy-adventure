# Efekt modülü (src/render/fx) — kaynaklar

## Alınan / uyarlanan kod

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| `k2rgb` karacisim (kelvin → RGB) rampası; yalnız <6500 K dalı, doğrusal renge üs eklendi | LYGIA `color/space/k2rgb.glsl` — https://github.com/patriciogonzalezvivo/lygia (npm `lygia` paketinden okundu) | Patricio Gonzalez Vivo | **Prosperity Public License 3.0.0 — yalnız ticari olmayan kullanım** (ticari için 30 gün deneme; Patron lisansı ayrıca satılır). Tam metin ve zorunlu bildirim: `src/render/fx/LICENSE-lygia.md` | `src/render/fx/shaders.ts` → `BLACKBODY` |
| Curl gürültüsünün sonlu fark kurulumu (GLSL → TypeScript; simplex yerine kendi periyodik Perlin'imiz, normalize kaldırıldı) | `glsl-curl-noise/curl.glsl` — https://github.com/cabbibo/glsl-curl-noise (npm `glsl-curl-noise@0.0.4` paketinden okundu) | Isaac Cohen (cabbibo) | BSD (paketin `package.json` alanı "BSD"; sürüm maddesi ve ayrı LICENSE dosyası yok) | `src/render/fx/bake.ts` → `curlVolume` |

## Yalnız teknik (kod alınmadı, bize ait)

Bu kaynakların sayfaları bu oturumdan açılamadı ya da yalnız arama özetinden görüldü; kodları okunmadı ve kopyalanmadı, yöntem genel bilgiden yeniden yazıldı.

| Teknik | Kaynak | Yazar | Nerede |
|---|---|---|---|
| 6 yönlü duman ışık haritası (six-way lighting) | https://unity.com/blog/engine-platform/realistic-smoke-with-6-way-lighting-in-vfx-graph | Unity Technologies | `bake.ts`, `shaders.ts` |
| Piroklastik (\|gürültü\| ile yer değiştirmiş) küre | https://jtessen.people.clemson.edu/cpsc8190/volumemodelingandrendering.pdf | Jerry Tessendorf | `bake.ts` |
| Alan bükme (domain warping) | https://iquilezles.org/articles/warp | Inigo Quilez | `bake.ts` |
| Küresel tahta (spherical billboard) yumuşak kesişim | "Spherical Billboards and their Application to Rendering Explosions", 2006 | Umenhoffer, Szirmay-Kalos, Szijártó | `shaders.ts` → `PUFF_FRAG` |
| Gradyan gürültüsü | "Improving Noise", 2002 | Ken Perlin | `bake.ts` → `perlin` |

Alev dili, namlu yıldızı, izli mermi, toz halkası, moloz fiziği, duman reçeteleri ve parçacık havuzu tümüyle bu proje için yazıldı.

**Not:** LYGIA parçası yüzünden bu modül ticari bir üründe olduğu gibi kullanılamaz. Ticari kullanım istenirse `BLACKBODY` içindeki `k2rgb` kendi rampamızla değiştirilmeli (tek işlev, tek çağıran: `fireCol`).
