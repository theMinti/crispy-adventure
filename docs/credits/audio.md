# Ses ve müzik

Oyundaki bütün sesler, telsiz mırıltıları ve müzik çalışma anında WebAudio ile sentezlenir. Dış ses dosyası, örnek (sample), kitaplık ya da kopyalanmış kod yoktur.

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| Silah, patlama, isabet, araç, dron, ortam ve arayüz sesleri | özgün | Kül Hattı | proje | `src/audio/recipes.ts`, `src/audio/dsp.ts` |
| Telsiz konuşması sentezi (kaynak-süzgeç/formant modeli, anlamsız heceler) | özgün | Kül Hattı | proje | `src/audio/radio.ts` |
| Üretken müzik: motif, armoni, ritim, çalgılar | özgün | Kül Hattı | proje | `src/audio/music.ts` |
| Karıştırıcı, yankı dürtü yanıtları, uzamsallaştırma | özgün | Kül Hattı | proje | `src/audio/mixer.ts`, `src/audio/loops.ts` |

Kod alınmadan başvurulan genel bilgi:

- [Web Audio API belirtimi](https://webaudio.github.io/web-audio-api/) (W3C): sıkıştırıcının otomatik telafi kazancı ve `OfflineAudioContext.suspend` davranışı.
- `mulberry32` rastgele sayı üreteci ve FNV-1a özeti yaygın bilinen kısa algoritmalardır; `src/audio/dsp.ts` içinde yeniden yazıldı.
