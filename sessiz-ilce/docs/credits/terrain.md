# Arazi — kaynaklar

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| Altıgen (hex) stokastik döşeme (`tTile`) — uyarlandı: `sampler2DArray`, iki dizi tek ağırlıkla, sinüssüz karma, kontrast/sRGB düzeltmesi çıkarıldı | https://github.com/Ameobea/three-hex-tiling (npm `three-hex-tiling`, paketten okundu) | Casey Primozic ve katkıda bulunanlar; köken paketteki `textureNoTileNeyret` adıyla Fabrice Neyret | MIT | `src/render/terrain/glsl.ts` |
| Sinüssüz karma (`th`, `th2`) — uyarlandı | "Hash without Sine", https://www.shadertoy.com/view/4djSRW (LYGIA `generative/random.glsl` içindeki kopya ve lisans kaydından; sayfanın kendisi açılamadı) | David Hoskins, 2014 | MIT | `src/render/terrain/glsl.ts` |

## Yalnız fikir/yöntem — kod alınmadı

| Ne | Kaynak | Not |
|---|---|---|
| Yağmur halkaları (`tRipple`) | "Rainier mood", Zavie, https://www.shadertoy.com/view/ldfyzl | shadertoy/godotshaders oturumun ağ izninde olmadığı için kaynak **okunamadı**; kod KÜL HATTI'daki kendi halkamızdan uyarlandı |
| Çift fazlı akış normali | Alex Vlachos, "Water Flow", SIGGRAPH 2010 | `water.ts` bu proje için yazıldı |
| Kesin uzaklık dönüşümü | Felzenszwalb & Huttenlocher, 2012 | `maps.ts` `edt` bu proje için yazıldı |

Bu proje için yazılanlar: doku pişirme (`bake.ts`), splat ve bütün dış/iç yüzey desenleri, bordür, birikinti/kar maskesi, sahte yansıma, ot, yaprak, su, çıkartma atlası.
