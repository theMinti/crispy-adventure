import type { L, Lang } from './i18n';
import type { Allergen } from '../data/ingredients'; import type { GearId } from '../data/gear';
// ───────────── Reçete ─────────────
export type FormId = 'cookie' | 'cupcake' | 'cheesecake' | 'brownie' | 'loaf' | 'tart' | 'round-cake' | 'revani' | 'lava' | 'tiramisu' | 'macaron' | 'croissant' | 'eclair' | 'cinnamon-roll' | 'pogaca' | 'meringue';
export type BaseKind = 'cookie' | 'sponge' | 'cheesecake' | 'brownie' | 'loafcake' | 'enriched' | 'shortcrust' | 'choux' | 'semolina' | 'meringue' | 'cream-dessert' | 'macaron' | 'laminated';
export type VesselKind = 'bowl' | 'mixer-bowl' | 'saucepan';
export type ToolId = 'paddle' | 'whisk' | 'hook' | 'spatula';
export type RestPlace = 'room' | 'fridge' | 'freezer' | 'proof';
export type MixGoal = 'cream' | 'combine' | 'knead' | 'foam' | 'fold' | 'whip';
export type CookGoal = 'melt' | 'thicken' | 'panade' | 'syrup' | 'caramel';
export type Step =
  | { k: 'weigh'; part: string; items: [ing: string, g: number][]; vessel?: VesselKind }
  | { k: 'mix'; part: string; tool: ToolId; speed: number; min: number; goal: MixGoal; cue?: L }
  | { k: 'cook'; part: string; toC: number; min: number; goal: CookGoal; cue?: L }
  | { k: 'rest'; where: RestPlace; min: number; cue?: L }
  | { k: 'laminate'; folds: number; cue?: L }
  | { k: 'shape'; gEach: number }
  | { k: 'bake'; tempC: number; min: number }
  | { k: 'cool'; min: number }
  | { k: 'decorate' };
export type StepKind = Step['k'];
export interface Filling { kind: 'cream' | 'custard' | 'curd' | 'jam' | 'chocolate' | 'ganache' | 'cheese' | 'cinnamon'; color: string }
export interface Recipe {
  id: string; name: L; blurb: L; form: FormId; /** bir partiden fırına giren parça */ pieces: number; /** bir partiden satılan porsiyon */ sell: number; unit: L;
  /** bütün satılabilir mi (pasta) */ whole?: boolean; level: number; price: number; /** yaklaşık toplam süre */ minutes: number; difficulty: number;
  look: { base: BaseKind; color: string; filling?: Filling }; decor: Decor; steps: Step[]; custom?: boolean }
// ───────────── Süsleme ─────────────
export type Tip = 'round' | 'star' | 'petal' | 'leaf' | 'fine';
export type ToppingId = 'strawberry' | 'raspberry' | 'blueberry' | 'lemon-slice' | 'cherry' | 'mint' | 'sprinkles' | 'pearls' | 'choc-curl' | 'choc-chip' | 'walnut' | 'hazelnut' | 'pistachio' | 'almond' | 'coconut' | 'sesame' | 'macaron' | 'flower' | 'gold-leaf' | 'heart' | 'candle';
export interface Coat { kind: 'buttercream' | 'whipped' | 'ganache' | 'fondant' | 'naked' | 'mirror'; color: string; color2?: string; style: 'smooth' | 'rustic' | 'ridged' | 'ombre' }
export interface Drip { kind: 'chocolate' | 'caramel' | 'icing' | 'berry'; color: string; /** 0..1 */ amount: number }
export interface Piping { tip: Tip; color: string; material: 'buttercream' | 'whipped' | 'meringue' | 'ganache'; pattern: 'swirl' | 'rosettes' | 'shells' | 'ring' | 'dots' | 'ruffle' }
/** Serbest el süsleme: ürün yerel uzayında (metre), y yukarı, taban y=0. pts = x,y,z,nx,ny,nz tekrarları */
export interface Stroke { tip: Tip; color: string; size: number; pts: number[] }
export interface Placed { id: ToppingId; x: number; y: number; z: number; nx: number; ny: number; nz: number; rot: number; s: number }
export interface Decor { coat?: Coat; drip?: Drip; piping?: Piping; dust?: { kind: 'sugar' | 'cocoa'; amount: number }; /** otomatik dizilen süs */ toppings?: { id: ToppingId; n: number }[]; strokes?: Stroke[]; placed?: Placed[]; text?: { value: string; color: string } }
// ───────────── Parti (batch) ─────────────
/** Kâsedeki karışım. Bütün oranlar 0..1 */
export interface MixState { homog: number; air: number; gluten: number; /** 1 üstü: aşırı çırpılmış/kesilmiş */ over: number; tempC: number; mixMin: number }
export interface BakeState { min: number; coreC: number; crustC: number; /** 0 çiğ, 0.5 altın, 0.75 koyu, 1 yanık */ brown: number; /** 0..1.2 */ rise: number; /** 0..1.3 */ spread: number; crack: number; sink: number; moisture: number; set: number; doorLoss: number }
export interface PartState { part: string; vessel: VesselKind; contents: [ing: string, g: number][]; mix: MixState; cookedC?: number; scorched?: number; done: boolean }
export type BatchPlace = 'bench' | 'mixer' | 'stove' | 'oven' | 'room' | 'fridge' | 'freezer' | 'proof' | 'rack' | 'decor' | 'done';
export interface ScoreLine { key: 'weigh' | 'mix' | 'rest' | 'shape' | 'bake' | 'cool' | 'decor' | 'cook' | 'laminate'; label: L; value: number; note: L }
export interface Batch {
  id: number; recipeId: string; scale: number; step: number; place: BatchPlace; parts: PartState[];
  /** Etkin adımın ilerlemesi: dakika ya da adet */ progress: number; pieces: number[]; bake?: BakeState; ovenSlot?: number; chill: number; proof: number; folds: number;
  decor: Decor; score: ScoreLine[]; startedAt: number; /** 0..1; bitince */ quality?: number; cost: number; laborMin: number }
// ───────────── Dükkân ─────────────
export type PackKind = 'kraft-bag' | 'cookie-box' | 'cake-box' | 'cupcake-box' | 'macaron-box' | 'gift-tin' | 'delivery-bag' | 'plate' | 'cake-stand' | 'glass-cup';
export interface PackLook { kind: PackKind; color: string; ribbon?: { color: string; bow: boolean }; sticker?: boolean; card?: string; tissue?: boolean }
export interface PackSpec { id: PackKind; name: L; cost: number; /** en çok parça */ cap: number; fits: FormId[]; service: Service[]; note: L }
export type Service = 'dinein' | 'takeaway' | 'pickup' | 'delivery' | 'gift';
export interface OrderLine { recipeId: string; qty: number; whole?: boolean }
export type OrderStatus = 'asking' | 'accepted' | 'packing' | 'ready' | 'served' | 'lost';
export interface Order { id: number; customer: CustomerSpec; customerId?: number; service: Service; lines: OrderLine[]; /** müşterinin sözü */ say: L; note?: L; avoid?: Allergen; placedAt: number; /** gün*1440+dakika */ dueAt: number; status: OrderStatus; pack?: PackLook; total: number; tip: number; rating?: number; comment?: L; patience: number; /** yanına kahve */ coffee?: { n: number; price: number; cost: number }; regular?: boolean }
export interface CustomerSpec { seed: number; name: string; kind: 'adult' | 'child' | 'elder' | 'courier'; mood: number }
export interface DisplayItem { recipeId: string; count: number; quality: number; madeAt: number; decor: Decor; bake?: BakeState }
export interface MenuEntry { recipeId: string; price: number; active: boolean }
export interface OvenState { on: boolean; setC: number; tempC: number; fan: boolean; light: boolean; doorOpen: boolean; slots: (number | null)[]; /** kalan dk; -1 kapalı */ timer: number }
export interface MixerState { on: boolean; speed: number; tool: ToolId }
export interface StoveState { power: number; stirring: boolean }
/** Kademeler data/gear.ts içinde. Sayı: 0 yok, 1.. kademe */
export interface Upgrades { mixer: number; blender: number; oven: number; scale: number; showcase: number; coffee: number; ovenDecks: number; secondFridge: boolean; apprentice: boolean; terrace: boolean }
// ───────────── Yorumlar ve rakipler ─────────────
export type Aspect = 'taste' | 'price' | 'pack' | 'wait';
export type ReplyKind = 'thanks' | 'sorry' | 'explain' | 'gift';
export interface Review { id: number; day: number; clock: number; name: string; stars: number; text: L[]; recipeId: string; /** 0..1 */ asp: Record<Aspect, number>; /** şikâyetin konusu; yoksa memnun */ gripe?: Aspect; regular?: boolean; seen?: boolean; reply?: ReplyKind; /** müşterinin cevaba karşılığı */ after?: L; was?: number }
export interface Regular { seed: number; name: string; kind: CustomerSpec['kind']; visits: number; love: string }
/** price: sokak ortalamasına oran; today: bugünkü müşteri */
export interface Rival { id: string; price: number; quality: number; look: number; service: number; rep: number; hype: number; cups: number; today: number; sale?: { recipeId: string; off: number }; shut?: boolean; /** arkadaş kodundan gelen dükkân */ friend?: { shop: string; owner: string; level: number } }
export interface LeagueRow { id: string; customers: number; rating: number; price: number; score: number }
export interface League { /** sezonun ilk günü */ from: number; total: Record<string, number>; last: { day: number; rows: LeagueRow[] } | null; cups: number; /** son biten sezon */ done?: { rank: number; prize: number; winner: string; day: number } }
export interface ContestRow { id: string; taste: number; look: number; value: number; score: number }
export interface Contest { day: number; recipeId: string; entry?: { quality: number; look: number; price: number }; rows?: ContestRow[]; prize?: number }
export interface News { day: number; text: L; tone: 'info' | 'good' | 'warn'; who?: string }
export type PromoKind = 'tasting' | 'photo';
export interface DayLedger { day: number; revenue: number; tips: number; cogs: number; packaging: number; labor: number; rent: number; energy: number; waste: number; commission: number; purchases: number; served: number; lost: number; sold: Record<string, { qty: number; revenue: number; cost: number }>; ratings: number[]; coffee?: { qty: number; revenue: number; cost: number }; promo?: number }
export interface Settings { lang: Lang; music: number; sfx: number; quality: 'low' | 'med' | 'high'; calm: boolean; currency: '₺' | '€' | '$' | '₴' }
/** Dükkânın gerçek maliyetleri: oyuncu kendi dükkânına göre değiştirir */
export interface CostBook { ing: Record<string, number>; hourly: number; rentDay: number; kwh: number; packs: Partial<Record<PackKind, number>>; targetFoodCost: number; courierPct: number; vatPct: number }
export type StationId = 'title' | 'shop' | 'display' | 'bench' | 'mixer' | 'stove' | 'oven' | 'fridge' | 'rack' | 'decor' | 'pack' | 'office' | 'overview';
export type Weather = 'sun' | 'cloud' | 'rain' | 'snow';
export type Phase = 'title' | 'prep' | 'open' | 'closed';
export interface GameState {
  phase: Phase; mode: 'career' | 'free'; owner: string; shop: string; day: number; /** gün içi dakika */ clock: number; speed: number; weather: Weather; money: number; rep: number; xp: number; level: number;
  station: StationId; stock: Record<string, number>; packStock: Record<PackKind, number>; recipes: Recipe[]; menu: MenuEntry[]; mastery: Record<string, number>;
  batches: Batch[]; active: number | null; pouring: string | null; scaleG: number; oven: OvenState; mixer: MixerState; stove: StoveState;
  orders: Order[]; activeOrder: number | null; display: (DisplayItem | null)[]; upgrades: Upgrades; ledger: DayLedger; history: DayLedger[]; costs: CostBook; settings: Settings; tutorial: number; lessons: string[];
  reviews: Review[]; regulars: Regular[]; rivals: Rival[]; league: League; contest: Contest | null; news: News[]; promo: { kind: PromoKind; until: number } | null;
}
// ───────────── Hesaplar ─────────────
export interface CostBreakdown { ingredients: { id: string; g: number; cost: number }[]; food: number; packaging: number; labor: number; energy: number; overhead: number; waste: number; /** porsiyon başı toplam */ perUnit: number; foodPerUnit: number; batch: number; units: number }
export interface PriceAdvice { cost: CostBreakdown; price: number; foodCostPct: number; marginPct: number; markup: number; suggested: number; min: number; rival: number; /** beklenen günlük satış, fiyat ızgarası */ curve: { price: number; demand: number; profit: number }[]; best: number; verdict: L; tone: 'good' | 'warn' | 'bad' }
export interface Trait { key: string; label: L; /** 0..1 */ value: number; lo: number; hi: number; note: L }
/** Kendi reçetesi için fırıncı matematiği */
export interface Analysis { totalG: number; flourG: number; hydration: number; sugarPct: number; fatPct: number; traits: Trait[]; warnings: L[]; predicted: number; kcal: number; allergens: Allergen[]; bake?: { tempC: number; min: number } }
export type Toast = { id: number; text: L; tone: 'info' | 'good' | 'warn' | 'bad'; icon?: string };
export type GameEvent =
  | { e: 'toast'; toast: Toast } | { e: 'stepDone'; batch: number; line?: ScoreLine } | { e: 'batchDone'; batch: number; quality: number } | { e: 'ovenDing' } | { e: 'burning'; batch: number }
  | { e: 'customerIn'; order: number } | { e: 'served'; order: number; rating: number; total: number; tip: number } | { e: 'review'; id: number; order: number } | { e: 'blend'; sec: number } | { e: 'contest' } | { e: 'lost'; order: number } | { e: 'money'; delta: number } | { e: 'levelUp'; level: number }
  | { e: 'dayEnd' } | { e: 'station'; to: StationId } | { e: 'pour'; ing: string; on: boolean } | { e: 'egg'; ing: string } | { e: 'portion'; g: number } | { e: 'fold'; n: number } | { e: 'overmix'; batch: number } | { e: 'lesson'; id: string } | { e: 'ui'; id: string };
// ───────────── Oyun arayüzü (UI + 3B bunu kullanır; durum salt okunur) ─────────────
export interface GameApi {
  readonly s: GameState;
  /** her değişiklikte (en çok karede bir) çağrılır; iptal işlevi döner */ subscribe(f: () => void): () => void;
  on(f: (e: GameEvent) => void): () => void;
  // genel
  newGame(o: { owner: string; shop: string; mode: 'career' | 'free' }): void; hasSave(): boolean; load(): boolean; save(): void; setSettings(p: Partial<Settings>): void;
  go(st: StationId): void; setSpeed(x: number): void; openShop(): void; closeShop(): void; nextDay(): void;
  // reçete ve parti
  recipe(id: string): Recipe; startBatch(recipeId: string, scale: number): Batch | null; focus(id: number): void; discard(id: number): void; batch(id: number): Batch | undefined; activeBatch(): Batch | undefined; step(b: Batch): Step | undefined;
  /** eksik malzeme: [id, eksik g] */ missing(recipeId: string, scale: number): [string, number][];
  analyze(items: [string, number][], form: FormId): Analysis; saveRecipe(r: Recipe): void; deleteRecipe(id: string): void; /** forma göre adımları kurar */ draftSteps(items: [string, number][], form: FormId): Step[];
  // tartı
  pourStart(ing: string): void; pourStop(): void; /** kaşıkla geri al */ scoopBack(ing: string, g: number): void; addExact(ing: string): void; weighAll(): void; target(ing: string): number; current(ing: string): number;
  /** elle bitirilen adımlar (tartı, karıştırma, ocak, soğutma…) */ finishStep(): void; canFinish(): boolean;
  /** el blenderi: bu adımda işe yarar mı, kullanıldı mı */ canBlend(): 'yes' | 'used' | 'no'; blend(): void; mixer(p: Partial<MixerState>): void; stove(p: Partial<StoveState>): void; fold(precision: number): void; portion(g: number): void; portionAll(): void;
  sendTo(where: RestPlace): void; takeOut(id: number): void;
  oven(p: Partial<Pick<OvenState, 'on' | 'setC' | 'fan' | 'light' | 'doorOpen' | 'timer'>>): void; ovenLoad(slot: number): void; ovenUnload(slot: number): void; /** kürdan / termometre */ probe(batch: number): { coreC: number; say: L; ready: number };
  setDecor(p: Partial<Decor>): void; addStroke(s: Stroke): void; addPlaced(p: Placed): void; undoDecor(): void; finishDecor(): void;
  // dükkân
  accept(order: number): void; decline(order: number): void; focusOrder(order: number | null): void; canServe(order: number): { ok: boolean; missing: OrderLine[] }; serve(order: number, pack: PackLook): void;
  buy(ing: string, packs: number): void; buyPack(kind: PackKind, n: number): void; buyUpgrade(k: GearId): void; upgradePrice(k: GearId): number; /** bir sonraki kademenin günlük tahmini getirisi (₺); bilinmiyorsa 0 */ upgradeGain(k: GearId): number;
  /** yoruma cevap */ reply(review: number, kind: ReplyKind): void; giftCost(review: number): number; seeReviews(): void;
  /** rakipler */ promote(k: PromoKind): void; promoPrice(k: PromoKind): number; enterContest(): void; /** yarışmaya girecek vitrin gözü */ contestSlot(): number; shopCode(): string; addFriend(code: string): 'ok' | 'bad' | 'self' | 'full'; dropFriend(id: string): void; rivalPrices(recipeId: string): { id: string; price: number; sale: boolean }[];
  setPrice(recipeId: string, price: number): void; setMenu(recipeId: string, active: boolean): void; setCosts(p: Partial<CostBook>): void; cost(recipeId: string, pack?: PackKind): CostBreakdown; advice(recipeId: string, price?: number): PriceAdvice;
  /** şu an ne yapmalı */ hint(): L; discardDisplay(slot: number): void; readLesson(id: string): void;
}
