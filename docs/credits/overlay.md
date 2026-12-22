# Taktik işaretler (overlay)

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| `kSeg()`: doğru parçasına uzaklık (2B SDF). Lygia'daki `lineSDF` uyarlandı, `saturate` yerine `clamp` | lygia 1.4.1 `sdf/lineSDF.glsl` (https://github.com/patriciogonzalezvivo/lygia) | Inigo Quilez (dosyadaki katkıcı kaydı); paket: Patricio Gonzalez Vivo | Prosperity Public License 3.0.0 (yalnız ticari olmayan kullanım) | `src/render/overlay/shaders.ts` (INK) |
| `pxw()`: türevden piksel boyu. `aastep`'teki `length(vec2(dFdx, dFdy))` ifadesi, eşik css pikseline çevrildi | https://github.com/glslify/glsl-aastep, lygia `math/aastep.glsl` kopyasından okundu | Matt DesLauriers | MIT (npm paket kaydı) | `src/render/overlay/shaders.ts` (INK) |

Lygia lisans metni: `src/render/overlay/LICENSE-lygia.md`.

Lygia `draw/stroke.glsl` ve `draw/fill.glsl` yalnızca okundu, kod alınmadı. Çizgi, hale ve kurşun kalem dokusu (`inkPx`, `ink`, `blot`, `put`), kesik/iletki/tarama/cephe
biçemleri, bütün yama şekilleri, can panosu, hayalet gölgelendiricisi, araziyi izleyen şerit geometrisi ve simge atlası bu proje için yazıldı.
