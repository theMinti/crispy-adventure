# Arazi modülü — kaynaklar

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| Altıgen (hex) stokastik doku döşeme (`kTile`, `kRnd22`) — uyarlandı: `sampler2DArray`, iki dizi tek ağırlıkla, kontrast/sRGB düzeltmesi çıkarıldı | https://github.com/Ameobea/three-hex-tiling (npm `three-hex-tiling` 0.1.5; paketin LICENSE dosyasından doğrulandı) | Casey Primozic ve katkıda bulunanlar; algoritma kökeni paketteki `textureNoTileNeyret` adıyla Fabrice Neyret | MIT | `src/render/terrain/ground.ts` |
| Sinüssüz karma (`kh`, `gh4`, `whh`) — uyarlandı | "Hash without Sine", https://www.shadertoy.com/view/4djSRW (lisans, lygia `generative/random.glsl` başlığındaki kayıttan doğrulandı; sayfa açılamadı) | David Hoskins, 2014 | MIT | `ground.ts`, `grass.ts`, `water.ts` |
| Interleaved gradient noise (yüzey ↔ yeraltı geçiş taraması) | three.js `shadowmap_pars_fragment.glsl.js`, https://github.com/mrdoob/three.js | Formül: Jorge Jimenez (2014); three.js yazarları | MIT (three.js) | `ground.ts` |

## Yalnız teknik (kod kopyalanmadı, bu proje için yazıldı)

| Teknik | Fikrin sahibi / kaynağı | Nerede |
|---|---|---|
| Yükseklik-tabanlı malzeme harmanı (burada üstel yumuşak-maks biçiminde) | Yaygın "height blend" tekniği; ör. https://www.gamedeveloper.com/programming/advanced-terrain-texture-splatting (arama sonucunda görüldü, makale okunmadı) | `ground.ts` `kMix` |
| Hücre kenarına uzaklık veren iki geçişli voronoi | Inigo Quilez'in bilinen yöntemi, https://iquilezles.org/articles/voronoilines/ (siteye erişilemedi) | `bake.ts` `vor` |
| Çift fazlı akış haritası (su normali) | Alex Vlachos, Valve, SIGGRAPH 2010 "Water Flow" | `water.ts` |

Diğer her şey (12 katmanlı malzeme pişirme, siper/krater yüzeyi ve gradyanları, yol ekseni çözümü, sürüm izleri, kar/su birikintisi/toz,
yağmur halkaları, leke biriktirme dokusu, ot tutamları, topografik yeraltı haritası, maket kaidesi) bu proje için yazıldı.
