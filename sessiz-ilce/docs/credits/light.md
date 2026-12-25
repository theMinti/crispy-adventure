# Işık ve görüş — künye

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| Atmosfer saçılma yürüyüşü (CPU'ya uyarlandı) | https://github.com/patriciogonzalezvivo/lygia `lighting/atmosphere.glsl` | Patricio Gonzalez Vivo | Prosperity Public License 3.0.0 (ticari olmayan) | `src/render/light/sky.ts` |
| Henyey-Greenstein evre işlevi | https://github.com/patriciogonzalezvivo/lygia `lighting/common/henyeyGreenstein.glsl` | Patricio Gonzalez Vivo | Prosperity Public License 3.0.0 (ticari olmayan) | `sky.ts`, `torch.ts` |
| Rayleigh / Mie / ozon katsayıları | https://github.com/takram-design-engineering/three-geospatial (`@takram/three-atmosphere`, `AtmosphereParameters.ts`) | Takram | MIT | `sky.ts` |
| Hacimsel koni fikri (mesafe sönümü, toplamalı koni; ışın–koni yürüyüşüne genişletildi) | https://github.com/pmndrs/drei `SpotLightMaterial` (npm `@react-three/drei` 10.7.9) | react-spring / Poimandres | MIT | `torch.ts` |
| Interleaved gradient noise formülü | "Next Generation Post Processing in Call of Duty: Advanced Warfare" (SIGGRAPH 2014) | Jorge Jimenez | yayımlanmış formül | `torch.ts` |

Yalnız teknik (kod alınmadı, bu proje için yazıldı):
- Açı taramalı görünürlük çokgeni (`occl.ts`): Byron Knoll / Liang Chun Wong `visibility-polygon` (npm, MIT) kaynağı okundu; Red Blob Games "2D Visibility" (Amit Patel) yöntemin bilinen anlatımı, sayfa bu ortamdan açılamadı.
- Taşma + görüş hattı ışık ızgarası (`grid.ts`), titreşim/duvara saygılı birleştirme ve görüş maskesi geçişleri (`gpu.ts`), güneş konumu, palet, lazer, fener çerezi: bu proje için yazıldı.

lygia lisans metni: https://prosperitylicense.com/versions/3.0.0 — kopyası `docs/credits/LICENSE-lygia.md` dosyasında.
