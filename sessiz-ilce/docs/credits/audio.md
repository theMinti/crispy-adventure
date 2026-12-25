# Ses ve müzik

Bütün sesler ve müzik çalışma anında WebAudio ile sentezlenir. Ses dosyası, örnek (sample), kitaplık ya da kopyalanmış üçüncü taraf kodu yoktur. Ezgiler kuraldan üretilir; var olan bir eser alıntılanmaz.

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| Sentez takımı (Kit), ölçüm araçları | önceki oyunumuz KÜL HATTI (`../src/audio`) uyarlaması | proje | proje | `src/audio/dsp.ts`, `src/audio/analyze.ts` |
| Silah, mekanizma, darbe, adım, kapı, ortam, arayüz sesleri | bu proje için yazıldı | proje | proje | `src/audio/{guns,foley,ambient}.ts` |
| Zombi, insan, hayvan sesleri (gırtlak kaynağı + formant) | bu proje için yazıldı | proje | proje | `src/audio/voices.ts` |
| Karıştırıcı, mekân yankısı, sahne, üretken müzik | bu proje için yazıldı | proje | proje | `src/audio/{mixer,scene,music,bank,index}.ts` |

Yalnız teknik fikir olarak bilinen yayınlar (kod alınmadı, metinleri bu iş için baştan sona okunmadı):

- Karplus & Strong, "Digital Synthesis of Plucked-String and Drum Timbres" (Computer Music Journal, 1983): telli çalgı.
- Loscos & Bonada, [DAFx 2004, P_049](https://dafx.de/paper-archive/2004/P_049.PDF): hırıltıda alt harmonikler.
- R. C. Maher, [silah sesi akustiği](https://exponent.montana.edu/rmaher/publications/maher_ieeesafe_0407_109-113.pdf): ağız patlaması ile mermi şok dalgasının ayrılığı; susturucunun ikincisini etkilememesi.
- `mulberry32` ve FNV-1a yaygın kısa algoritmalardır; `dsp.ts` içinde yeniden yazıldı.
