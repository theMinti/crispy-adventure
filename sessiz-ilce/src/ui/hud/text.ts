// Ruh hâli metinleri ve tuş tablosu.
import type { MoodId, T2 } from '../../core/types';
/** n: şiddet 1..4 adları; d: etkisi ve ne yapılacağı */
export const MOOD_T: Record<MoodId, { n: [T2, T2, T2, T2]; d: T2; good?: boolean }> = {
  hungry: { n: [['Karnın acıkıyor', 'Peckish'], ['Açsın', 'Hungry'], ['Çok açsın', 'Very hungry'], ['Açlıktan ölüyorsun', 'Starving']], d: ['Kuvvetin ve iyileşmen düşer. Bir şeyler ye.', 'Strength and healing drop. Eat something.'] },
  thirsty: { n: [['Ağzın kurudu', 'Dry mouth'], ['Susadın', 'Thirsty'], ['Çok susadın', 'Parched'], ['Susuzluktan ölüyorsun', 'Dying of thirst']], d: ['Dayanıklılığın geç dolar. Su bul.', 'Endurance refills slowly. Find water.'] },
  tired: { n: [['Uykun geldi', 'Drowsy'], ['Yorgunsun', 'Tired'], ['Bitkinsin', 'Exhausted'], ['Ayakta uyuyorsun', 'Asleep on your feet']], d: ['Vuruşların ve görüşün zayıflar. Uyu.', 'Weaker swings, shorter sight. Sleep.'] },
  winded: { n: [['Nefesin hızlandı', 'Breathing hard'], ['Soluk soluğasın', 'Winded'], ['Nefesin kesildi', 'Out of breath'], ['Tükendin', 'Spent']], d: ['Yavaşlar, zor vurursun. Dur, soluklan.', 'You slow down and swing weakly. Stop and breathe.'] },
  pain: { n: [['Sızı', 'Ache'], ['Ağrı', 'Pain'], ['Şiddetli ağrı', 'Severe pain'], ['Dayanılmaz ağrı', 'Agony']], d: ['Nişanın bozulur, uyuyamazsın. Yarana bak, ağrı kesici al.', 'Aim suffers, sleep is hard. Tend wounds, take painkillers.'] },
  panic: { n: [['Tedirginsin', 'Uneasy'], ['Korkuyorsun', 'Afraid'], ['Panikledin', 'Panicking'], ['Dehşet içindesin', 'Terrified']], d: ['Nişan dağılır, görüş daralır. Uzaklaş.', 'Aim scatters, vision narrows. Get away.'] },
  stress: { n: [['Gerginsin', 'Tense'], ['Streslisin', 'Stressed'], ['Sinirlerin bozuldu', 'Nerves shot'], ['Kopma noktasındasın', 'At breaking point']], d: ['Ellerin titrer. Dinlen, oku, bir çay demle.', 'Your hands shake. Rest, read, brew some tea.'] },
  sad: { n: [['Keyfin yok', 'Down'], ['Üzgünsün', 'Sad'], ['Çökkünsün', 'Depressed'], ['Umudun kalmadı', 'Hopeless']], d: ['Her iş uzun sürer. Sıcak yemek iyi gelir.', 'Everything takes longer. A hot meal helps.'] },
  bored: { n: [['Canın sıkılıyor', 'Restless'], ['Sıkıldın', 'Bored'], ['Çok sıkıldın', 'Very bored'], ['Duvarlar üstüne geliyor', 'Climbing the walls']], d: ['Zamanla üzüntüye döner. Dışarı çık ya da oku.', 'Turns to sadness in time. Go out or read.'] },
  sick: { n: [['Miden bulanıyor', 'Queasy'], ['Hastasın', 'Sick'], ['Ateşin var', 'Feverish'], ['Ölüm döşeğindesin', 'Deathly ill']], d: ['Canın yavaşça düşer. Dinlen, ye, iç.', 'Health drains slowly. Rest, eat, drink.'] },
  cold: { n: [['Serinledin', 'Chilly'], ['Üşüyorsun', 'Cold'], ['Donuyorsun', 'Freezing'], ['Hipotermi', 'Hypothermia']], d: ['Yavaşlarsın. Kat kat giyin, ateş yak.', 'You slow down. Layer up, light a fire.'] },
  hot: { n: [['Terledin', 'Warm'], ['Bunaldın', 'Hot'], ['Çok sıcakladın', 'Overheated'], ['Sıcak çarptı', 'Heatstroke']], d: ['Çabuk susarsın. Üstünden bir kat çıkar.', 'You thirst faster. Take a layer off.'] },
  wet: { n: [['Nemlendin', 'Damp'], ['Islandın', 'Wet'], ['Sırılsıklamsın', 'Soaked'], ['İliklerine kadar ıslaksın', 'Drenched']], d: ['Hızla üşürsün. Çatı altına gir, kuru giysi giy.', 'You lose heat fast. Find a roof, change clothes.'] },
  bleeding: { n: [['Hafif kanama', 'Light bleeding'], ['Kanıyorsun', 'Bleeding'], ['Çok kan kaybediyorsun', 'Heavy bleeding'], ['Kan kaybından ölüyorsun', 'Bleeding out']], d: ['Hemen sar. Bez de olur, sargı bezi daha iyi.', 'Bandage it now. A rag works, a bandage is better.'] },
  heavy: { n: [['Yükün ağır', 'Loaded'], ['Çok yüklüsün', 'Overloaded'], ['Belin bükülüyor', 'Straining'], ['Zor yürüyorsun', 'Barely moving']], d: ['Çabuk yorulur, yavaş koşarsın. Bir şeyler bırak.', 'You tire fast and run slow. Drop something.'] },
  injured: { n: [['Ufak yaraların var', 'Minor wounds'], ['Yaralısın', 'Wounded'], ['Ağır yaralısın', 'Badly wounded'], ['Ölmek üzeresin', 'Near death']], d: ['Sağlık panelinden yaralarına bak.', 'Check your wounds in the health panel.'] },
  infected: { n: [['Isırık zonkluyor', 'The bite throbs'], ['Damarların karardı', 'Dark veins'], ['Ateşin düşmüyor', 'The fever stays'], ['Az kaldı', 'Not long now']], d: ['Bunun bilinen bir çaresi yok.', 'There is no known cure.'] },
  drunk: { n: [['Çakırkeyifsin', 'Tipsy'], ['Sarhoşsun', 'Drunk'], ['Çok sarhoşsun', 'Very drunk'], ['Ayakta duramıyorsun', 'Can barely stand']], d: ['Ağrı ve panik azalır, nişan bozulur.', 'Less pain and panic, worse aim.'] },
  fed: { n: [['Toksun', 'Fed'], ['Karnın iyi doydu', 'Well fed'], ['Tıka basa toksun', 'Full'], ['Ziyafet çektin', 'Feasted']], d: ['Daha hızlı iyileşir, daha çok taşırsın.', 'You heal faster and carry more.'], good: true },
};
export const MODE_N: Record<string, T2> = { semi: ['Yarı otomatik', 'Semi-auto'], auto: ['Tam otomatik', 'Full auto'], burst: ['Üçlü atış', 'Three-round burst'], bolt: ['Sürgülü', 'Bolt action'], pump: ['Pompalı', 'Pump action'] };
/** Yardım ekranı (tuşları oyun döngüsü bağlar; değişirse burası güncellenir). */
import { touch } from '../../core/touch';
type KeyG = { g: T2; rows: [string[] | [T2], T2][] };
/** Dokunmatik kumanda tablosu */
const TOUCH_KEYS: KeyG[] = [
  { g: ['Sol başparmak', 'Left thumb'], rows: [[[['Sürükle', 'Drag']], ['Yürü', 'Walk']], [[['Dışına it', 'Push past the rim']], ['Koş (gürültülü)', 'Run (loud)']], [[['Çömel', 'Crouch']], ['Sessiz yürü', 'Move quietly']]] },
  { g: ['Sağ başparmak', 'Right thumb'], rows: [[[['Dokun', 'Tap']], ['En yakına vur, ateş et', 'Hit or shoot the nearest']], [[['Sürükle', 'Drag']], ['Nişan al', 'Aim']], [[['Kenara it', 'Push to the rim']], ['Nişanlıyken ateş et', 'Fire while aiming']], [[['İt', 'Shove']], ['Üstündekini uzaklaştır', 'Push them off you']], [[['Silah kartı', 'Weapon card']], ['Atış kipini değiştir', 'Change fire mode']]] },
  { g: ['Çevre', 'Surroundings'], rows: [[[['Kırmızı düğme', 'Red button']], ['En yakınla etkileş', 'Use what is nearest']], [[['Eşyaya, kapıya dokun', 'Tap an object or door']], ['Tüm seçenekler', 'All options']], [[['İki parmak', 'Two fingers']], ['Yakınlaş, kamerayı çevir', 'Zoom, turn the camera']]] },
  { g: ['Üst köşeler', 'Top corners'], rows: [[[['Çanta', 'Bag']], ['Envanter, üretim, sağlık, inşa, harita, tezgâh', 'Inventory, crafting, health, build, map, bench']], [[['Saat', 'Clock']], ['Zamanı hızlandır', 'Speed up time']], [[['Menü', 'Menu']], ['Duraklat, kaydet, ayarlar', 'Pause, save, settings']]] },
];
export const keyTable = (): KeyG[] => touch.on ? TOUCH_KEYS : KEYS;
export const KEYS: { g: T2; rows: [string[] | [T2], T2][] }[] = [
  { g: ['Hareket', 'Movement'], rows: [[['W', 'A', 'S', 'D'], ['Yürü', 'Walk']], [['Shift'], ['Koş (gürültülü)', 'Run (loud)']], [['C'], ['Çömel, sessiz yürü', 'Crouch, move quietly']], [['Q', 'Z'], ['Kamerayı çevir', 'Turn the camera']], [[['Tekerlek', 'Wheel']], ['Yakınlaş, uzaklaş', 'Zoom']]] },
  { g: ['Dövüş', 'Combat'], rows: [[[['Sağ tık, basılı', 'Hold right click']], ['Nişan al', 'Aim']], [[['Sol tık', 'Left click']], ['Vur, ateş et', 'Swing, fire']], [[['Boşluk', 'Space']], ['İt', 'Shove']], [['R'], ['Doldur, tutukluğu gider', 'Reload, clear a jam']], [['X'], ['Atış kipini değiştir', 'Change fire mode']], [['1', '8'], ['Hızlı erişim', 'Quick slots']]] },
  { g: ['Çevre', 'Surroundings'], rows: [[['E'], ['Etkileş', 'Interact']], [[['Sağ tık, kısa', 'Tap right click']], ['Tüm seçenekler', 'All options']], [['G'], ['Yerden al', 'Pick up']], [['F'], ['Fener', 'Flashlight']], [['T'], ['Zaman hızı', 'Time speed']], [['Esc'], ['Kapat, duraklat', 'Close, pause']]] },
  { g: ['Paneller', 'Panels'], rows: [[['Tab', 'I'], ['Envanter', 'Inventory']], [['J'], ['Üretim', 'Crafting']], [['H'], ['Sağlık', 'Health']], [['K'], ['Beceriler', 'Skills']], [['B'], ['İnşa', 'Build']], [['V'], ['Silah tezgâhı', 'Weapon bench']], [['M'], ['Harita', 'Map']], [['F1'], ['Yardım', 'Help']]] },
];
