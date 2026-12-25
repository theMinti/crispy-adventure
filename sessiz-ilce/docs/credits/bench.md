# Künye: silah tezgâhı (src/ui/bench)

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| Lamba huzmesi: tepeye uzaklık sönümü, normale göre kenar yumuşaması (`SpotLightMaterial`) | https://github.com/pmndrs/drei-vanilla (npm `@pmndrs/vanilla`) | Poimandres, © 2023 | MIT | `src/ui/bench/shaders.ts` `lampBeam` |
| Asılı toz: gürültülü salınım, uzaklıkla nokta boyu, parlama profili (`Sparkles`) | https://github.com/pmndrs/drei-vanilla (npm `@pmndrs/vanilla`) | Poimandres, © 2023 | MIT | `src/ui/bench/shaders.ts` `dustMotes` |
| Hayalet parça Fresnel'i: `schlick`, `pow5` | https://github.com/patriciogonzalezvivo/lygia | Patricio Gonzalez Vivo | Prosperity Public License 3.0.0 (ticari olmayan) | `src/ui/bench/shaders.ts` `ghostMaterial` |
| Hayalet parça tane deseni: sinüssüz `random` | https://github.com/patriciogonzalezvivo/lygia (`generative/random.glsl`), özgünü https://www.shadertoy.com/view/4djSRW | David Hoskins, © 2014 | MIT | `src/ui/bench/shaders.ts` `ghostMaterial` |
| Çekiç gömüğü ve metal çukuru: `cellular2D` | https://github.com/stegu/webgl-noise | Stefan Gustavson, © 2011 | MIT | `src/ui/bench/shaders.ts` `CELLULAR` |

Bu proje için yazıldı: huzmedeki toz bulutu, tarama çizgisi ve soldan sağa açılma, kalas/damar/yağ lekesi/bıçak izi düzeni, pas karışımı, sahne modelleri, ses ve savurma krokileri, etiket yerleşimi, kurulum sayacı ve öneri araması.
