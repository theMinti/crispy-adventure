# Ses ve müzik — künye

Dış ses dosyası, örnek kitaplığı ya da kopyalanmış kod **yoktur**. Bütün sesler, çalgılar ve ezgiler bu oyun için yazıldı ve çalışma anında sentezlenir. Aşağıdakiler alınan kod değil, kullanılan genel teknikler ve özgün malzemedir.

| Ne | Kaynak (URL) | Yazar | Lisans | Nerede |
|---|---|---|---|---|
| Mutfak/dükkân sesleri, ortamlar, kısa ezgiler | özgün | Vanilya Sokağı | proje | `src/audio/recipes.ts` |
| Beş besteden oluşan üretken müzik, "Vanilya motifi" | özgün | Vanilya Sokağı | proje | `src/audio/compose.ts` |
| Çalgılar (elektro piyano, naylon gitar, kontrbas, klarnet, akordeon, çelesta, vurmalılar) | özgün | Vanilya Sokağı | proje | `src/audio/instruments.ts` |
| Müşteri konuşması | özgün | Vanilya Sokağı | proje | `src/audio/voice.ts` |

Teknik esinler (yayımlanmış yöntemler, kod alınmadı): telli çalgı için Karplus–Strong algoritması; konuşma için Klatt türü art arda formant rezonatörleri; sıvı için perdesi yükselen kabarcık modeli (van den Doel); durum değişkenli süzgeç için topoloji korumalı dönüşüm (Zavalishin); tohumlu rastgele için kamu malı mulberry32 yöntemi.
