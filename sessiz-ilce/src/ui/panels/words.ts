// Etiket sözlükleri (tr/en).
import type { BodyPart, ItemCat, ItemInst, T2, WearSlot, WoundKind } from '../../core/types';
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

export const WHERE_N: Record<string, T2> = { inv: ['Üstüm', 'On me'], ground: ['Yer', 'Ground'] };
export const catOf = (it: ItemInst) => ITEMS[it.id]?.cat ?? 'junk';
