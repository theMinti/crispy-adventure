# Tahkimat, karargâh, bayrak ve tünel — kaynaklar

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| Bayrak kumaşı dalgası (`kuGerst`) — uyarlama: düşey düzleme taşındı, genlik uca doğru büyüyor | LYGIA `generative/gerstnerWave.glsl` — https://github.com/patriciogonzalezvivo/lygia (npm `lygia`) | Patricio Gonzalez Vivo | Prosperity 3.0.0 (**yalnız ticari olmayan**) | `src/render/forts/flags.ts` |
| Tünel duvarı ve zeminindeki taş/kazı dokusu (`kuVoro`) — uyarlama: zaman kaldırıldı, hücre kimliği döndürülüyor | LYGIA `generative/voronoi.glsl` — https://github.com/patriciogonzalezvivo/lygia (npm `lygia`) | Patricio Gonzalez Vivo | Prosperity 3.0.0 (**yalnız ticari olmayan**) | `src/render/forts/tunnelmat.ts` |
| `random2` (`kuR2`, sinüssüz karma) | LYGIA `generative/random.glsl` üzerinden; aslı "Hash without Sine", https://www.shadertoy.com/view/4djSRW | David Hoskins | MIT | `src/render/forts/tunnelmat.ts` |
| Çizgi parçası uzaklığı (`kuSeg`) | LYGIA `sdf/lineSDF.glsl` üzerinden | Inigo Quilez | LYGIA dağıtımı: Prosperity 3.0.0 | `src/render/forts/flags.ts` |
| Kenar yumuşatmalı eşik (`kuAa`, aastep) | https://github.com/glslify/glsl-aastep | Matt DesLauriers | MIT | `src/render/forts/fortmat.ts`, `flags.ts` |
| Pencere/kuyu içi "interior mapping" — yalnız teknik, kod burada yazıldı | "Interior Mapping" (2008) | Joost van Dongen | teknik (kod alınmadı) | `src/render/forts/fortmat.ts` |

LYGIA lisans metni: `docs/credits/LICENSE-lygia.md`.

Özgün yazılanlar (kaynak alınmadı): 13 tahkimat tipinin ve üç karargâhın geometrisi, kademeli yapım/hasar/yıkım gölgelendiricisi, kamuflaj ağı,
karıştırıcı halkası, bayrak amblemleri (gerçek bir amblem ya da bayrak değildir), tünel gövdesi (yürüyen kareler), tünel ışık haritası ve yeraltı
sisi, payanda/ampul/kablo/eşya yerleşimi, ampul hâlesi ve gün ışığı huzmesi. Dış model ya da doku dosyası kullanılmadı.
