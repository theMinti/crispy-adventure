# Binalar modülü — kaynaklar

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| Sahte iç mekân (interior mapping): `imHash`, `imWindowEmissive`, oda kutusu ışın kesişimi (`imRoomHit`, aslı `imRoomBoxUV`). Uyarlama: oda fotoğrafı atlası yerine çarpılan yüze göre prosedürel duvar/zemin/eşya | https://github.com/codedgar/three-fenestra (npm `three-fenestra` 0.3.0, `src/shader/chunks.ts`) | Edgar Perez (© 2026); teknik: Joost van Dongen, 2008 | MIT | `src/render/buildings/glsl.ts` |
| Tuğla döşeme `bBrick` (`space/brickTile.glsl` + `space/sqTile.glsl` birleştirildi) | https://github.com/patriciogonzalezvivo/lygia | Patricio Gonzalez Vivo (© 2021) | Prosperity 3.0.0 (ticari olmayan; metin: `src/render/buildings/LICENSE-lygia.md`) | `glsl.ts` |
| Hücresel gürültü `bWorley` (taş duvar, çatlak); Manhattan seçeneği çıkarıldı | https://github.com/Erkaman/glsl-worley (npm `glsl-worley`) | Eric Arnebäck | MIT | `glsl.ts` |
| Sinüssüz karma `bh` (lygia `generative/random.glsl` üzerinden) | https://www.shadertoy.com/view/4djSRW (sayfa açılamadı; lisans lygia dosya başlığından) | David Hoskins (© 2014) | MIT | `glsl.ts` |
| `fwidth` tabanlı kenar yumuşatma biçimi `bAA` | https://github.com/glslify/glsl-aastep (npm `glsl-aastep`) | Matt DesLauriers | MIT | `glsl.ts` |

## Yalnız teknik (kod kopyalanmadı, bu proje için yazıldı)

| Teknik | Fikrin sahibi | Nerede |
|---|---|---|
| Ekran türeviyle yükseklikten normal | Morten Mikkelsen, 2010 | `glsl.ts` `bBump` |

Kalan her şey bu proje için yazıldı: duvar/çatı/cephe geometrisi, kesit sistemi, sıva dökülmesi, kiremit, sac, ahşap, fayans, duvar kâğıdı desenleri,
cam, kapı/pencere/barikat örnekleme, oyuncu yapıları ve tabela atlası (işletme adları kurgudur).
