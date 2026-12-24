# look — ışık, ortam haritası, son-işlem
| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| N8AO ortam kapatması (paket) | https://github.com/N8python/n8ao | N8python | CC0-1.0 | `src/render/look/post.ts` |
| Mipmap bloom, SMAA, FXAA (paket) | https://github.com/pmndrs/postprocessing | Raoul van Rüschen (vanruesc) | Zlib | `src/render/look/post.ts` |
| Tek geçişli bokeh alan derinliği (uyarlama) | http://blog.tuxedolabs.com/2018/05/04/bokeh-depth-of-field-in-single-pass.html · lygia `sample/dof.glsl` https://github.com/patriciogonzalezvivo/lygia | Dennis Gustafsson; lygia: Patricio Gonzalez Vivo | lygia: Prosperity 3.0 (yalnız ticari olmayan) | `src/render/look/shaders.ts` `DOF_GATHER_FRAG` |
| ACES, AgX, Khronos Neutral ton eğrileri | https://github.com/mrdoob/three.js `tonemapping_pars_fragment` | three.js katkıcıları (Stephen Hill, Benjamin Wrensch, Filament, Khronos) | MIT | `src/render/look/shaders.ts` `FINAL_FRAG` |
| PMREM süzme ve küp hedef düzeni; PCF gölge parçası (örnek sayısı 5→9) | https://github.com/mrdoob/three.js `extras/PMREMGenerator.js`, `shadowmap_pars_fragment` | three.js katkıcıları | MIT | `src/render/look/envmap.ts`, `lights.ts` |
| Interleaved gradient noise (teknik) | "Next Generation Post Processing in Call of Duty: Advanced Warfare", SIGGRAPH 2014 | Jorge Jimenez | yayımlanmış teknik (tek satır) | `src/render/look/shaders.ts` |

Özgün: 6 kanallı "ışık temeli" ortam haritası, pencereli oda ve cadde ortamı, ton karışımı, renk derecesi, CoC ön süzgeci/karo/birleştirme geçişleri, saydam-geç-çizim, saat/hava tablosu, ışık düzeneği.
