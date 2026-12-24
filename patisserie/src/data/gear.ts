import type { L } from '../core/i18n'; import type { Upgrades } from '../core/types';
// Ekipman kademeleri. Etkiler gearFx() içinde toplanır; metinler yalnız gerçekten olan etkiyi söyler.
export interface Tier { name: L; note: L; fx: L[]; price: number }
export type GearId = 'mixer' | 'blender' | 'oven' | 'scale' | 'showcase' | 'coffee' | 'ovenDecks' | 'secondFridge' | 'apprentice' | 'terrace';
/** base: oyunun başındaki kademe. 0 ise alet hiç yok, ilk kademe satın alınır. */
export interface Gear { id: GearId; icon: string; name: L; base: 0 | 1; tiers: Tier[] }
const T = (tr: string, en: string): L => ({ tr, en });
export const GEAR: Gear[] = [
  { id: 'mixer', icon: 'mixer', name: T('Mikser', 'Mixer'), base: 1, tiers: [
    { price: 0, name: T('Ucuz mikser, 300 W', 'Bargain mixer, 300 W'), note: T('İkinci el, plastik gövde. Hamurda titrer, ısınır.', 'Second-hand, plastic body. It shakes and heats up on dough.'), fx: [T('%20 yavaş çırpar', 'Mixes 20% slower'), T('Karıştırma puanı en çok 92', 'Mixing score tops out at 92')] },
    { price: 2400, name: T('Ayaklı mikser, 800 W', 'Stand mixer, 800 W'), note: T('Emaye gövde, dengeli taban. Evde çoğu işi görür.', 'Enamel body, steady base. Handles most home baking.'), fx: [T('Tam hızında çırpar', 'Mixes at full speed'), T('Karıştırma puanında sınır yok', 'No cap on the mixing score')] },
    { price: 7000, name: T('Metal dişlili mikser, 1200 W', 'Metal-gear mixer, 1200 W'), note: T('Büyük kazan, metal dişli. Mayalı hamurda zorlanmaz.', 'Large bowl, metal gears. Yeast dough does not trouble it.'), fx: [T('%25 hızlı çırpar', 'Mixes 25% faster'), T('×3 parti açılır', 'Unlocks ×3 batches')] },
    { price: 16000, name: T('Usta serisi mikser', 'Pro series mixer'), note: T('Bakır gövde, kıvam sensörü. Dalgın ustayı kurtarır.', 'Copper body with a consistency sensor. Saves a distracted baker.'), fx: [T('%50 hızlı çırpar', 'Mixes 50% faster'), T('Kıvam gelince kendi durur', 'Stops by itself when the texture is right')] } ] },
  { id: 'blender', icon: 'blender', name: T('El blenderi', 'Hand blender'), base: 0, tiers: [
    { price: 900, name: T('Plastik el blenderi', 'Plastic hand blender'), note: T('Market rafından. Topağı alır, kesilen kremayı yarı yarıya kurtarır.', 'Off a supermarket shelf. Clears lumps and half-rescues a split cream.'), fx: [T('Ocakta ve unsuz karışımda pürüzsüzleştirir', 'Smooths stove creams and flourless mixes'), T('Kesilme hasarını yarıya indirir', 'Halves curdling damage')] },
    { price: 4200, name: T('Alpin çelik blender', 'Alpin steel blender'), note: T('İsviçre usulü, tek parça çelik mil. Ganajı ayna gibi yapar.', 'Swiss style, one-piece steel shaft. Turns ganache into a mirror.'), fx: [T('Kesilme hasarının beşte dördünü siler', 'Removes four fifths of curdling damage'), T('Adım puanına +8', '+8 on the step score')] } ] },
  { id: 'oven', icon: 'oven', name: T('Fırın', 'Oven'), base: 1, tiers: [
    { price: 0, name: T('Eski fırın', 'Old oven'), note: T('Önceki kiracıdan kaldı. Isısı oynar.', 'Left by the last tenant. Its heat wanders.'), fx: [T('Sıcaklık ±5° oynar', 'Temperature drifts by ±5°')] },
    { price: 5200, name: T('Fanlı fırın', 'Convection oven'), note: T('Isıyı sabit tutar, sabahları çabuk hazır olur.', 'Holds its heat and is ready sooner in the morning.'), fx: [T('Isı sabit kalır', 'Heat stays steady'), T('%40 hızlı ısınır', 'Heats up 40% faster')] },
    { price: 13500, name: T('Taş tabanlı fırın', 'Stone deck oven'), note: T('Taş ısıyı saklar, kapak açılınca hemen toparlar.', 'The stone stores heat, so it recovers fast after the door opens.'), fx: [T('Kapak açılınca ısı kaybı yarıya iner', 'Half the heat loss when the door opens'), T('%25 az elektrik yakar', 'Uses 25% less power')] } ] },
  { id: 'scale', icon: 'scale', name: T('Terazi', 'Scale'), base: 1, tiers: [
    { price: 0, name: T('Mutfak terazisi', 'Kitchen scale'), note: T('Doğru tartar, durmak sana kalır.', 'Accurate, but stopping is up to you.'), fx: [T('Elle durdurursun', 'You stop the pour')] },
    { price: 2200, name: T('Duraklı hassas terazi', 'Precision scale with auto-stop'), note: T('Hedef gramda uyarır, dökmeyi keser.', 'Signals at the target weight and stops the pour.'), fx: [T('Hedefte dökme kendi durur', 'The pour stops at the target')] } ] },
  { id: 'showcase', icon: 'display', name: T('Vitrin', 'Showcase'), base: 1, tiers: [
    { price: 0, name: T('Düz cam vitrin', 'Plain glass counter'), note: T('Gösterir ama korumaz.', 'It shows, but it does not protect.'), fx: [T('Ürünler normal hızda bayatlar', 'Products go stale at the normal rate')] },
    { price: 5500, name: T('Soğutmalı vitrin', 'Chilled showcase'), note: T('Kremalılar ertesi güne kalabilir.', 'Cream cakes can last into the next day.'), fx: [T('Ürünler %45 yavaş bayatlar', 'Products go stale 45% slower')] } ] },
  { id: 'coffee', icon: 'coffee', name: T('Kahve makinesi', 'Coffee machine'), base: 0, tiers: [
    { price: 2800, name: T('Filtre kahve makinesi', 'Filter coffee machine'), note: T('Kurabiyenin yanına bir fincan. Kârı yüksek, işi az.', 'A cup beside the cookie. High margin, little work.'), fx: [T('Müşterilerin %40’ı kahve de alır', '40% of customers add a coffee')] },
    { price: 11000, name: T('Espresso makinesi', 'Espresso machine'), note: T('Kokusu sokağa çıkar, bekleyen de sıkılmaz.', 'The smell reaches the street and nobody minds waiting.'), fx: [T('Müşterilerin %65’i daha pahalı kahve alır', '65% of customers add a pricier coffee'), T('Müşteriler %25 daha sabırlı', 'Customers are 25% more patient')] } ] },
  { id: 'ovenDecks', icon: 'oven', name: T('Fırın katı', 'Oven decks'), base: 1, tiers: [
    { price: 0, name: T('Tek kat', 'One deck'), note: T('Aynı anda tek parti pişer.', 'One batch at a time.'), fx: [T('1 parti', '1 batch')] }, { price: 4500, name: T('İki kat', 'Two decks'), note: T('Biri pişerken öbürünü sür.', 'Slide one in while the other bakes.'), fx: [T('Aynı anda 2 parti', '2 batches at once')] }, { price: 9000, name: T('Üç kat', 'Three decks'), note: T('Kalabalık günlerin fırını.', 'The oven for busy days.'), fx: [T('Aynı anda 3 parti', '3 batches at once')] } ] },
  { id: 'secondFridge', icon: 'fridge', name: T('İkinci dolap', 'Second fridge'), base: 0, tiers: [{ price: 3500, name: T('İkinci dolap', 'Second fridge'), note: T('Süt, krema ve meyve için ayrı yer.', 'A separate home for milk, cream and fruit.'), fx: [T('Taze malzeme iki kat uzun dayanır', 'Fresh ingredients last twice as long')] }] },
  { id: 'apprentice', icon: 'bench', name: T('Çırak', 'Apprentice'), base: 0, tiers: [{ price: 5000, name: T('Çırak', 'Apprentice'), note: T('Eli hızlı, gözü terazide.', 'Quick hands, eyes on the scale.'), fx: [T('Tartıyı tek dokunuşla yapar', 'Does the weighing with one tap')] }] },
  { id: 'terrace', icon: 'dinein', name: T('Kaldırım masaları', 'Pavement tables'), base: 0, tiers: [{ price: 8000, name: T('Kaldırım masaları', 'Pavement tables'), note: T('Oturanı gören girer.', 'People come in when they see others sitting.'), fx: [T('%25 daha çok müşteri', '25% more customers')] }] },
];
export const GEAR_OF = Object.fromEntries(GEAR.map(g => [g.id, g])) as Record<GearId, Gear>;
/** Sahip olunan kademe: 0 = yok, 1..n */
export const tierOf = (u: Upgrades, id: GearId): number => { const v = u[id]; return v === true ? 1 : v === false || v === undefined ? 0 : (v as number); };
/** Bir sonraki kademe ya da undefined (en üstte) */
export const nextTier = (u: Upgrades, id: GearId): Tier | undefined => GEAR_OF[id].tiers[tierOf(u, id)];
export interface GearFx { mixRate: number; mixCap: number; heat: number; autoMix: boolean; triple: boolean; /** 0 yok; hasarın kalan oranı */ blend: number; blendPlus: number; wobble: number; preheat: number; doorLoss: number; power: number; autoPour: boolean; stale: number; coffee: { odds: number; price: number; cost: number } | null; patience: number }
export const gearFx = (u: Upgrades): GearFx => { const m = clampT(u.mixer, 4), o = clampT(u.oven, 3); return { mixRate: [0.8, 1, 1.25, 1.5][m - 1], mixCap: m === 1 ? 0.92 : 1, heat: m === 1 ? 1.7 : 1, autoMix: m === 4, triple: m >= 3, blend: [0, 0.5, 0.2][u.blender] ?? 0, blendPlus: [0, 0.03, 0.08][u.blender] ?? 0, wobble: o === 1 ? 5 : 0, preheat: o === 1 ? 1 : 1.4, doorLoss: o === 3 ? 0.5 : 1, power: o === 3 ? 0.75 : 1, autoPour: u.scale >= 2, stale: u.showcase >= 2 ? 0.55 : 1, coffee: u.coffee === 1 ? { odds: 0.4, price: 60, cost: 9 } : u.coffee >= 2 ? { odds: 0.65, price: 95, cost: 16 } : null, patience: u.coffee >= 2 ? 0.8 : 1 }; };
const clampT = (x: number, n: number) => Math.max(1, Math.min(n, Math.round(x) || 1));
export const START_GEAR: Upgrades = { mixer: 1, blender: 0, oven: 1, scale: 1, showcase: 1, coffee: 0, ovenDecks: 1, secondFridge: false, apprentice: false, terrace: false };
export const FULL_GEAR: Upgrades = { mixer: 4, blender: 2, oven: 3, scale: 2, showcase: 2, coffee: 2, ovenDecks: 3, secondFridge: true, apprentice: true, terrace: true };
