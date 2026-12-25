// Etiket sözlükleri (tr/en).
import type { BodyPart, ItemCat, ItemInst, MoodId, T2, WearSlot, WoundKind } from '../../core/types';
import type { StatKey } from '../../data/skills';
import { ITEMS } from '../../data/items';

export const CAT_N: Record<ItemCat, T2> = { food: ['Yiyecek', 'Food'], drink: ['İçecek', 'Drink'], medical: ['Tıbbi', 'Medical'], tool: ['Alet', 'Tool'], melee: ['Yakın dövüş', 'Melee'], gun: ['Ateşli silah', 'Firearm'], part: ['Silah parçası', 'Weapon part'], ammo: ['Fişek', 'Ammunition'], mag: ['Şarjör', 'Magazine'], clothing: ['Giysi', 'Clothing'], bag: ['Çanta', 'Bag'], material: ['Malzeme', 'Material'], book: ['Kitap', 'Book'], electronics: ['Elektronik', 'Electronics'], seed: ['Tohum', 'Seed'], junk: ['Ivır zıvır', 'Junk'], throw: ['Atılan', 'Throwable'] };
/** Süzgeçler: anahtar, ad, kategoriler, çizgi simge (24×24 yol) */
export const FILTERS: { k: string; n: T2; c: ItemCat[]; p: string }[] = [
  { k: 'all', n: ['Hepsi', 'All'], c: [], p: 'M4 6h16M4 12h16M4 18h16' },
  { k: 'weapon', n: ['Silah', 'Weapons'], c: ['gun', 'melee', 'throw'], p: 'M3 8h17v4h-7l-1 3H9l-1 5H4l2-8H3z' },
  { k: 'part', n: ['Parça', 'Parts'], c: ['part', 'mag'], p: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2' },
  { k: 'ammo', n: ['Fişek', 'Ammo'], c: ['ammo'], p: 'M5 20v-9c0-3 1-5 2-6 1 1 2 3 2 6v9zM14 20v-9c0-3 1-5 2-6 1 1 2 3 2 6v9zM5 17h4M14 17h4' },
  { k: 'food', n: ['Yiyecek', 'Food'], c: ['food', 'drink'], p: 'M5 8c0-2 14-2 14 0v10c0 2-14 2-14 0zM5 8c0 2 14 2 14 0M5 13c0 2 14 2 14 0' },
  { k: 'med', n: ['Tıbbi', 'Medical'], c: ['medical'], p: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z' },
  { k: 'wear', n: ['Giysi', 'Clothing'], c: ['clothing', 'bag'], p: 'M8 4l-5 4 2 4 3-1v9h8v-9l3 1 2-4-5-4c-1 2-7 2-8 0z' },
  { k: 'tool', n: ['Alet', 'Tools'], c: ['tool', 'electronics'], p: 'M14 5l5 5-2 2-5-5zM12.500 8.500L4 17l3 3 8.500-8.500' },
  { k: 'mat', n: ['Malzeme', 'Materials'], c: ['material', 'junk', 'seed'], p: 'M3 9l9-4 9 4-9 4zM3 9v6l9 4 9-4V9M12 13v6' },
  { k: 'book', n: ['Kitap', 'Books'], c: ['book'], p: 'M4 5h7c1 0 1 1 1 1s0-1 1-1h7v14h-7c-1 0-1 1-1 1s0-1-1-1H4zM12 6v14' },
];
export const SLOT_NM: Record<WearSlot, T2> = { head: ['Baş', 'Head'], face: ['Yüz', 'Face'], torso: ['Üst', 'Top'], jacket: ['Ceket', 'Jacket'], vest: ['Yelek', 'Vest'], hands: ['El', 'Hands'], legs: ['Bacak', 'Legs'], feet: ['Ayak', 'Feet'], back: ['Sırt', 'Back'], belt: ['Bel', 'Belt'] };
export const PART_N: Record<BodyPart, T2> = { head: ['Baş', 'Head'], torso: ['Gövde', 'Torso'], lArm: ['Sol kol', 'Left arm'], rArm: ['Sağ kol', 'Right arm'], lHand: ['Sol el', 'Left hand'], rHand: ['Sağ el', 'Right hand'], lLeg: ['Sol bacak', 'Left leg'], rLeg: ['Sağ bacak', 'Right leg'], lFoot: ['Sol ayak', 'Left foot'], rFoot: ['Sağ ayak', 'Right foot'] };
export const WOUND_N: Record<WoundKind, T2> = { scratch: ['Çizik', 'Scratch'], cut: ['Kesik', 'Cut'], bite: ['Isırık', 'Bite'], deep: ['Derin yara', 'Deep wound'], fracture: ['Kırık', 'Fracture'], burn: ['Yanık', 'Burn'], bullet: ['Kurşun yarası', 'Bullet wound'], glass: ['Cam batması', 'Embedded glass'] };
export const TOOL_N: Record<string, T2> = { hammer: ['Çekiç', 'Hammer'], saw: ['Testere', 'Saw'], screwdriver: ['Tornavida', 'Screwdriver'], wrench: ['İngiliz anahtarı', 'Wrench'], punch: ['Zımba takımı', 'Punch set'], pliers: ['Pense', 'Pliers'], torch: ['Kaynak hamlacı', 'Welding torch'], shovel: ['Kürek', 'Shovel'], crowbar: ['Levye', 'Crowbar'], axe: ['Balta', 'Axe'], knife: ['Bıçak', 'Knife'], fire: ['Çakmak ya da kibrit', 'Lighter or matches'], needle: ['Dikiş kutusu', 'Sewing kit'], sharpen: ['Bileği taşı', 'Whetstone'], pot: ['Tencere ya da tava', 'Pot or pan'], opener: ['Konserve açacağı', 'Can opener'], clean: ['Silah yağı ya da temizlik kiti', 'Gun oil or cleaning kit'], sledge: ['Balyoz', 'Sledgehammer'] };
export const NEAR_N: Record<string, T2> = { fire: ['Yanan ateş ya da ocak', 'A lit fire or stove'], bench: ['Tezgâh', 'Workbench'], reload: ['Dolum presi', 'Reloading press'], sewing: ['Dikiş makinesi', 'Sewing machine'], water: ['Su kaynağı', 'Water source'] };
export const RCAT_N: Record<string, T2> = { weapon: ['Silah', 'Weapons'], ammo: ['Fişek', 'Ammo'], medical: ['Tıbbi', 'Medical'], food: ['Yemek', 'Food'], tool: ['Alet', 'Tools'], material: ['Malzeme', 'Materials'], clothing: ['Giysi', 'Clothing'], trap: ['Tuzak', 'Traps'] };
/** Kap türü → ad (kap bir nesneye bağlı değilse) */
export const CONT_N: Record<string, T2> = { corpse: ['Ceset', 'Corpse'], zombie: ['Ceset', 'Corpse'], body: ['Ceset', 'Corpse'], trunk: ['Bagaj', 'Boot'], truckbed: ['Kasa', 'Truck bed'], empty: ['Sandık', 'Crate'] };
export const MTYPE_N: Record<string, T2> = { blade: ['Kesici', 'Blade'], blunt: ['Künt', 'Blunt'], axe: ['Balta', 'Axe'], spear: ['Mızrak', 'Spear'] };
export const MODE_N: Record<string, T2> = { semi: ['tek', 'semi'], auto: ['seri', 'auto'], burst: ['üçlü', 'burst'], pump: ['pompalı', 'pump'], bolt: ['sürgülü', 'bolt'] };

/** Stat adı ve yön: 1 artış iyi, -1 azalış iyi */
export const STAT_N: Record<StatKey, [string, string, 1 | -1]> = {
  melee_dmg: ['Yakın hasar', 'Melee damage', 1], melee_speed: ['Vuruş hızı', 'Swing speed', 1], melee_reach: ['Menzil', 'Reach', 1], blade_dmg: ['Kesici hasarı', 'Blade damage', 1], blunt_dmg: ['Künt hasarı', 'Blunt damage', 1], axe_dmg: ['Balta hasarı', 'Axe damage', 1], spear_dmg: ['Mızrak hasarı', 'Spear damage', 1], crit: ['Kritik', 'Critical', 1], knock: ['Savurma', 'Knockback', 1], stealth_dmg: ['Gizli hasar', 'Stealth damage', 1],
  gun_spread: ['Dağılım', 'Spread', -1], gun_recoil: ['Geri tepme', 'Recoil', -1], gun_dmg_head: ['Kafa hasarı', 'Head damage', 1], aim_speed: ['Nişan hızı', 'Aim speed', 1], reload_speed: ['Doldurma', 'Reload speed', 1], jam: ['Tutukluk', 'Jams', -1], gun_wear: ['Silah aşınması', 'Gun wear', -1], gun_ergo: ['Ergonomi', 'Ergonomics', 1],
  speed: ['Yürüme', 'Walk speed', 1], run_speed: ['Koşu', 'Run speed', 1], carry: ['Taşıma', 'Carry', 1], end_cost: ['Efor', 'Exertion', -1], end_regen: ['Toparlanma', 'Recovery', 1], fall: ['Düşme', 'Falls', -1], armor: ['Zırh', 'Armour', 1], noise: ['Çıkardığın ses', 'Noise', -1], visibility: ['Görünürlük', 'Visibility', -1], sight: ['Görüş', 'Sight', 1],
  loot: ['Ganimet', 'Loot', 1], search_speed: ['Arama hızı', 'Search speed', 1], craft_speed: ['Üretim hızı', 'Craft speed', 1], material_save: ['Malzeme tasarrufu', 'Material saving', 1], build_hp: ['Yapı canı', 'Build HP', 1], dur: ['Silah ömrü', 'Durability', 1], cook: ['Yemek doyumu', 'Nourishment', 1], crop: ['Hasat', 'Harvest', 1], forage: ['Toplama', 'Foraging', 1], xp: ['Deneyim', 'XP', 1], read_speed: ['Okuma hızı', 'Reading speed', 1],
  hunger: ['Açlık', 'Hunger', -1], thirst: ['Susuzluk', 'Thirst', -1], fatigue: ['Yorgunluk', 'Fatigue', -1], sleep: ['Uyku verimi', 'Sleep quality', 1], panic: ['Panik', 'Panic', -1], stress: ['Stres', 'Stress', -1], mood: ['Moral', 'Mood', 1], pain: ['Ağrı', 'Pain', -1], heal: ['İyileşme', 'Healing', 1], bleed: ['Kanama', 'Bleeding', -1], infect: ['Yara enfeksiyonu', 'Wound infection', -1], zinfect: ['Zombi enfeksiyonu', 'Zombie infection', -1], warm: ['Giysi ısısı', 'Clothing warmth', 1],
};

/** Ruh hâli: 4 kademe adı + etkisi */
export const MOOD_N: Record<MoodId, { n: [T2, T2, T2, T2]; d: T2; good?: boolean }> = {
  hungry: { n: [['Atıştırsan iyi olur', 'Peckish'], ['Aç', 'Hungry'], ['Çok aç', 'Very hungry'], ['Açlıktan kırılıyorsun', 'Starving']], d: ['Vuruşların zayıflar, iyileşmen yavaşlar.', 'Weaker swings, slower healing.'] },
  thirsty: { n: [['Ağzın kurudu', 'Dry mouth'], ['Susuz', 'Thirsty'], ['Çok susuz', 'Parched'], ['Susuzluktan bayılacaksın', 'Dehydrated']], d: ['Nefesin geç toplanır. Uzarsa can kaybı.', 'Slower recovery. Left alone, it costs health.'] },
  tired: { n: [['Uykun var', 'Drowsy'], ['Yorgun', 'Tired'], ['Bitkin', 'Exhausted'], ['Ayakta uyuyorsun', 'Asleep on your feet']], d: ['Görüşün daralır, nişanın kayar.', 'Narrower sight, wandering aim.'] },
  winded: { n: [['Nefesin hızlandı', 'Breathing hard'], ['Nefes nefese', 'Winded'], ['Bacakların tutmuyor', 'Legs giving out'], ['Tükendin', 'Spent']], d: ['Yavaş yürür, yavaş vurursun. Dur, soluklan.', 'Slow steps, slow swings. Stop and breathe.'] },
  pain: { n: [['Hafif ağrı', 'Minor pain'], ['Ağrılı', 'In pain'], ['Şiddetli ağrı', 'Severe pain'], ['Dayanılmaz ağrı', 'Agony']], d: ['Uyumak zorlaşır, ellerin titrer.', 'Hard to sleep, unsteady hands.'] },
  panic: { n: [['Tedirgin', 'Uneasy'], ['Ürkmüş', 'Frightened'], ['Panik', 'Panicking'], ['Dehşet içinde', 'Terrified']], d: ['Nişan dağılır, kritik vuruş azalır.', 'Aim scatters, fewer critical hits.'] },
  stress: { n: [['Gergin', 'Tense'], ['Stresli', 'Stressed'], ['Sinirlerin bozuk', 'Frayed'], ['Patlamak üzeresin', 'Breaking point']], d: ['Hasarın düşer. Kitap, çay, sigara iyi gelir.', 'Less damage. A book, tea or a smoke helps.'] },
  sad: { n: [['Keyifsiz', 'Low'], ['Üzgün', 'Sad'], ['Çökkün', 'Depressed'], ['Umutsuz', 'Hopeless']], d: ['Her iş daha uzun sürer. Sıcak yemek toparlar.', 'Everything takes longer. A hot meal helps.'] },
  bored: { n: [['Canın sıkkın', 'Bored'], ['Sıkıntılı', 'Restless'], ['Bunaldın', 'Stir-crazy'], ['Duvarlar üstüne geliyor', 'The walls are closing in']], d: ['Keyfin kaçar. Dışarı çık ya da oku.', 'Your mood slips. Get out, or read.'] },
  sick: { n: [['Miden bulanıyor', 'Queasy'], ['Hasta', 'Sick'], ['Ateşli', 'Feverish'], ['Yataklık', 'Bedridden']], d: ['Can yenilenmez, gücün düşer. Dinlen.', 'No healing, less strength. Rest.'] },
  cold: { n: [['Üşüyorsun', 'Chilly'], ['Üşümüş', 'Cold'], ['Donuyorsun', 'Freezing'], ['Hipotermi', 'Hypothermic']], d: ['Ellerin yavaşlar. Kat giy, ateşe yaklaş.', 'Slow hands. Add layers, find a fire.'] },
  hot: { n: [['Terliyorsun', 'Warm'], ['Sıcakladın', 'Hot'], ['Kavruluyorsun', 'Overheated'], ['Sıcak çarptı', 'Heatstroke']], d: ['Daha çabuk susarsın. Üstünden bir kat çıkar.', 'You thirst faster. Take a layer off.'] },
  wet: { n: [['Nemli', 'Damp'], ['Islak', 'Wet'], ['Sırılsıklam', 'Soaked'], ['Suyun içinden çıktın', 'Drenched']], d: ['Daha çabuk üşürsün. İçeri gir, kurulan.', 'You chill faster. Get inside and dry off.'] },
  bleeding: { n: [['Hafif kanama', 'Minor bleeding'], ['Kanıyorsun', 'Bleeding'], ['Ağır kanama', 'Heavy bleeding'], ['Kan kaybediyorsun', 'Bleeding out']], d: ['Sarmazsan durmaz.', 'It will not stop until you bandage it.'] },
  heavy: { n: [['Yükün ağır', 'Heavy load'], ['Fazla yük', 'Overloaded'], ['Belin bükülüyor', 'Buckling'], ['Kımıldayamıyorsun', 'Barely moving']], d: ['Yavaşlar, çabuk yorulursun. Bir şey bırak.', 'Slower, and tiring faster. Drop something.'] },
  injured: { n: [['Örselenmiş', 'Bruised'], ['Yaralı', 'Injured'], ['Ağır yaralı', 'Badly injured'], ['Ölümün eşiğinde', 'Near death']], d: ['Yavaş ve güçsüzsün. Saklan, tedavi ol.', 'Slow and weak. Hide, treat yourself.'] },
  infected: { n: [['İyi hissetmiyorsun', 'Not feeling right'], ['Ateşin var', 'Feverish'], ['Ateşin düşmüyor', 'The fever will not break'], ['Ellerin sana ait değil gibi', 'Your hands feel like someone else’s']], d: ['Nedeni belirsiz. Dinlenmek yetmiyor.', 'Cause unclear. Rest is not enough.'] },
  drunk: { n: [['Çakırkeyif', 'Tipsy'], ['Sarhoş', 'Drunk'], ['Zil zurna', 'Very drunk'], ['Körkütük', 'Blind drunk']], d: ['Ağrı ve panik azalır, nişan dağılır.', 'Less pain and panic, worse aim.'] },
  fed: { n: [['Karnın doydu', 'Satisfied'], ['Tok', 'Well fed'], ['Tıka basa', 'Full'], ['Kıpırdayacak hâlin yok', 'Stuffed']], d: ['İyileşmen hızlanır, taşıman artar.', 'Faster healing, more carry.'], good: true },
};
export const WHERE_N: Record<string, T2> = { inv: ['Üstüm', 'On me'], ground: ['Yer', 'Ground'] };
export const catOf = (it: ItemInst) => ITEMS[it.id]?.cat ?? 'junk';
