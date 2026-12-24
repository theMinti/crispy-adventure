import type { CostBreakdown, GameApi, Recipe, Service, StationId } from '../../core/types';
import { getLang, tx, num, ukForm, type L } from '../../core/i18n'; import { h, money, setText, type PanelId, type UiHost } from '../kit'; import { ING, type Allergen } from '../../data/ingredients'; import { RECIPES } from '../../data/recipes'; import { icon } from './icons';
export interface Biz { api: GameApi; host: UiHost; root: HTMLElement; /** hemen yenile */ refresh(): void }
export interface View { update?(): void; dispose?(): void }
export interface PanelDef { icon: string; narrow?: boolean; mount(b: Biz, body: HTMLElement, head: HTMLElement, arg?: string): View | void }

// ── resimler: hazır olunca kendiliğinden dolar ──
const src = new WeakMap<HTMLImageElement, () => string>();
const load = (im: HTMLImageElement) => { const s = src.get(im)?.() ?? ''; im.hidden = !s; if (s && im.src !== s) im.src = s; };
export function pic(get: () => string, size: number, cls = ''): HTMLElement { const im = h('img', { class: 'bz-im', alt: '', width: size, height: size, draggable: false }); src.set(im, get); load(im); return h('span', { class: 'bz-pic ' + cls, style: `--s:${size}px` }, im); }
export const reloadPics = (root: HTMLElement) => root.querySelectorAll<HTMLImageElement>('img.bz-im').forEach(load);
export const productPic = (b: Biz, r: Recipe, size: number, cls = '') => pic(() => b.host.product(r), size, cls);
export const ingPic = (b: Biz, id: string, size: number) => pic(() => b.host.ing(id), size);

// ── yalnız anahtar değişince yeniden kurar ──
type Kid = Node | string | null | undefined | false;
const keys = new WeakMap<Element, string>();
export function fill(e: Element, key: string, build: () => Kid[]): boolean { if (keys.get(e) === key) return false; keys.set(e, key); e.replaceChildren(...build().filter((x): x is Node | string => x != null && x !== false)); return true; }
export const cls = (e: Element, c: string, on: boolean) => { if (e.classList.contains(c) !== on) e.classList.toggle(c, on); };
export const css = (e: HTMLElement | SVGElement, p: string, v: string) => { if (e.style.getPropertyValue(p) !== v) e.style.setProperty(p, v); };
export { setText, money };

export const STATION: Record<StationId, L> = { title: { tr: 'Cadde', en: 'Street' }, shop: { tr: 'Dükkân', en: 'Shop' }, bench: { tr: 'Tezgâh', en: 'Bench' }, mixer: { tr: 'Mikser', en: 'Mixer' }, stove: { tr: 'Ocak', en: 'Stove' }, oven: { tr: 'Fırın', en: 'Oven' }, fridge: { tr: 'Dolap', en: 'Fridge' }, rack: { tr: 'Soğutma', en: 'Cooling' }, decor: { tr: 'Süsleme', en: 'Decorate' }, pack: { tr: 'Paketleme', en: 'Packing' }, display: { tr: 'Vitrin', en: 'Counter' }, office: { tr: 'Ofis', en: 'Office' }, overview: { tr: 'Mutfak', en: 'Kitchen' } };
export const PANEL: Record<PanelId, L> = { recipes: { tr: 'Reçeteler', en: 'Recipes' }, lab: { tr: 'Atölye', en: 'Workshop' }, market: { tr: 'Market', en: 'Market' }, pricing: { tr: 'Fiyat defteri', en: 'Price book' }, lessons: { tr: 'Dersler', en: 'Lessons' }, settings: { tr: 'Ayarlar', en: 'Settings' }, report: { tr: 'Gün sonu', en: 'End of day' }, credits: { tr: 'Künye', en: 'Credits' }, display: { tr: 'Vitrinde ne var', en: 'On the counter' }, reviews: { tr: 'Yorumlar', en: 'Reviews' }, rivals: { tr: 'Rakipler', en: 'Rivals' } };
export const SERVICE: Record<Service, L> = { dinein: { tr: 'Burada', en: 'Eat in' }, takeaway: { tr: 'Paket', en: 'Takeaway' }, pickup: { tr: 'Gel-al', en: 'Pick-up' }, delivery: { tr: 'Kurye', en: 'Courier' }, gift: { tr: 'Hediye', en: 'Gift' } };
export const ALLERGEN: Record<Allergen, L> = { gluten: { tr: 'gluten', en: 'gluten' }, egg: { tr: 'yumurta', en: 'egg' }, milk: { tr: 'süt', en: 'milk' }, nut: { tr: 'kuruyemiş', en: 'nuts' }, sesame: { tr: 'susam', en: 'sesame' } };
export const PART: Record<string, L> = { dough: { tr: 'Hamur', en: 'Dough' }, batter: { tr: 'Karışım', en: 'Batter' }, buttercream: { tr: 'Tereyağlı krema', en: 'Buttercream' }, choux: { tr: 'Şu hamuru', en: 'Choux paste' }, cream: { tr: 'Krema', en: 'Cream' }, curd: { tr: 'Limon kreması', en: 'Lemon curd' }, custard: { tr: 'Pastacı kreması', en: 'Pastry cream' }, filling: { tr: 'İç harç', en: 'Filling' }, ganache: { tr: 'Ganaj', en: 'Ganache' }, glaze: { tr: 'Sır', en: 'Glaze' }, icing: { tr: 'Üst krema', en: 'Icing' }, lamination: { tr: 'Kat yağı', en: 'Butter block' }, layers: { tr: 'Katlar', en: 'Layers' }, meringue: { tr: 'Beze', en: 'Meringue' }, shell: { tr: 'Kabuk', en: 'Shells' }, sponge: { tr: 'Pandispanya', en: 'Sponge' }, syrup: { tr: 'Şerbet', en: 'Syrup' }, wash: { tr: 'Üstüne sürülecek', en: 'Egg wash' } };
export const partName = (p: string) => (PART[p] ? tx(PART[p]) : p);
export const FORM: Record<string, L> = { cookie: { tr: 'Kurabiye', en: 'Cookie' }, cupcake: { tr: 'Cupcake', en: 'Cupcake' }, cheesecake: { tr: 'Cheesecake', en: 'Cheesecake' }, brownie: { tr: 'Brownie', en: 'Brownie' }, loaf: { tr: 'Baton kek', en: 'Loaf cake' }, tart: { tr: 'Tart', en: 'Tart' }, 'round-cake': { tr: 'Yaş pasta', en: 'Layer cake' }, revani: { tr: 'Revani', en: 'Semolina cake' }, lava: { tr: 'Sufle', en: 'Lava cake' }, tiramisu: { tr: 'Kup tatlı', en: 'Cup dessert' }, macaron: { tr: 'Makaron', en: 'Macaron' }, croissant: { tr: 'Kruvasan', en: 'Croissant' }, eclair: { tr: 'Ekler', en: 'Éclair' }, 'cinnamon-roll': { tr: 'Rulo', en: 'Roll' }, pogaca: { tr: 'Poğaça', en: 'Pogaca' }, meringue: { tr: 'Beze', en: 'Meringue' } };
export const CAT: Record<string, L> = { dry: { tr: 'Un ve kuru', en: 'Flour and dry' }, sugar: { tr: 'Şeker', en: 'Sugar' }, dairy: { tr: 'Süt ürünü', en: 'Dairy' }, egg: { tr: 'Yumurta', en: 'Eggs' }, fat: { tr: 'Yağ', en: 'Fats' }, leaven: { tr: 'Kabartıcı', en: 'Leavening' }, flavor: { tr: 'Lezzet', en: 'Flavour' }, choc: { tr: 'Çikolata', en: 'Chocolate' }, nut: { tr: 'Kuruyemiş', en: 'Nuts' }, fruit: { tr: 'Meyve', en: 'Fruit' }, other: { tr: 'Diğer', en: 'Other' } };
export const CATS = Object.keys(CAT);

// ── reçete hesapları ──
export type Items = [string, number][];
export const items = (r: Recipe): Items => { const m = new Map<string, number>(); for (const s of r.steps) if (s.k === 'weigh') for (const [i, g] of s.items) m.set(i, (m.get(i) ?? 0) + g); return [...m]; };
export const flourOf = (its: Items) => its.reduce((a, [i, g]) => a + ((ING[i]?.comp.gluten ?? 0) > 0 ? g : 0), 0);
export const kcalOf = (its: Items) => its.reduce((a, [i, g]) => a + ((ING[i]?.kcal ?? 0) * g) / 100, 0);
export const allergensOf = (its: Items) => [...new Set(its.flatMap(([i]) => ING[i]?.allergens ?? []))];
export const ingPrice = (b: Biz, id: string) => b.api.s.costs.ing[id] ?? ING[id]?.price ?? 0;
export const packPrice = (b: Biz, id: string) => (ingPrice(b, id) * (ING[id]?.pack ?? 0)) / 1000;
export const ingName = (id: string) => (ING[id] ? tx(ING[id].name) : id);
export const locked = (b: Biz, r: Recipe) => b.api.s.mode === 'career' && !r.custom && r.level > b.api.s.level;
export const template = (form: string) => RECIPES.find(r => r.form === form) ?? RECIPES[0];
export const menuOf = (b: Biz, id: string) => b.api.s.menu.find(m => m.recipeId === id);
export const priceOf = (b: Biz, r: Recipe) => menuOf(b, r.id)?.price ?? r.price;
/** "12 adet" / "12 pieces" */ export const qty = (n: number, r: Recipe) => `${num(n)} ${getLang() === 'tr' ? r.unit.tr : getLang() === 'uk' ? ukForm(n, ...(UNIT[r.unit.en] ?? UNIT.each)) : r.unit.en === 'each' ? (n === 1 ? 'piece' : 'pieces') : r.unit.en + (n === 1 ? '' : 's')}`;
const UNIT: Record<string, [string, string, string]> = { each: ['штука', 'штуки', 'штук'], slice: ['шматок', 'шматки', 'шматків'], square: ['квадрат', 'квадрати', 'квадратів'], cup: ['стаканчик', 'стаканчики', 'стаканчиків'] };
export const pct = (x: number, d = 0) => (getLang() === 'tr' ? `${x < 0 ? '-' : ''}%${num(Math.abs(x), d)}` : `${num(x, d)}%`);

export type CostKey = 'food' | 'packaging' | 'labor' | 'energy' | 'overhead' | 'waste';
// Sıra sabit; dataviz denetleyicisinden geçti (komşu renk körlüğü farkı 16,5, normal görüş 22,7)
export const COST: { k: CostKey; name: L; color: string; what: L }[] = [
  { k: 'food', name: { tr: 'Malzeme', en: 'Ingredients' }, color: '#1a8763', what: { tr: 'reçetedeki gramlar', en: 'grams in the recipe' } }, { k: 'packaging', name: { tr: 'Ambalaj', en: 'Packaging' }, color: '#e0a100', what: { tr: 'kutu, kese, kurdele', en: 'box, bag, ribbon' } },
  { k: 'labor', name: { tr: 'İşçilik', en: 'Labour' }, color: '#d6233f', what: { tr: 'senin emeğin de bir gider', en: 'your own hours count too' } }, { k: 'energy', name: { tr: 'Enerji', en: 'Energy' }, color: '#4c5fb0', what: { tr: 'fırın, mikser, dolap', en: 'oven, mixer, fridge' } },
  { k: 'overhead', name: { tr: 'Kira payı', en: 'Share of rent' }, color: '#c96f22', what: { tr: 'günlük kiradan düşen', en: 'a slice of the day’s' } }, { k: 'waste', name: { tr: 'Fire', en: 'Waste' }, color: '#8a5aa8', what: { tr: 'satılmadan atılanlar', en: 'the ones that never sell' } } ];
/** Kırılım parti ya da porsiyon toplamı gelebilir: porsiyona indir */
export function perUnit(c: CostBreakdown): Record<CostKey, number> & { total: number } { const sum = c.food + c.packaging + c.labor + c.energy + c.overhead + c.waste, div = c.foodPerUnit > 0 && c.food > 0 ? c.food / c.foodPerUnit : c.units || 1; const o = {} as Record<CostKey, number>; for (const { k } of COST) o[k] = c[k] / div; return { ...o, total: sum / div }; }

// ── küçük bileşenler ──
export const btn = (label: string, on: () => void, o: { c?: string; i?: string; title?: string; disabled?: boolean } = {}) => h('button', { class: 'btn ' + (o.c ?? ''), type: 'button', title: o.title ?? '', disabled: !!o.disabled, on: { click: on } }, o.i ? icon(o.i, 18) : null, label);
export const iconBtn = (i: string, label: string, on: () => void, c = '') => h('button', { class: 'bz-ib ' + c, type: 'button', title: label, 'aria-label': label, on: { click: on } }, icon(i, 20));
export function seg<T extends string>(opts: [T, string][], cur: T, on: (v: T) => void, label = ''): HTMLElement { const bs = opts.map(([v, t]) => h('button', { type: 'button', 'aria-pressed': String(v === cur), on: { click: () => { bs.forEach((b, i) => b.setAttribute('aria-pressed', String(opts[i][0] === v))); on(v); } } }, t)); return h('div', { class: 'bz-seg', role: 'group', 'aria-label': label }, ...bs); }
export function stepper(get: () => number, set: (n: number) => void, min = 0, max = 99, label = ''): HTMLElement { const o = h('output', {}, String(get())); const go = (d: number) => { set(Math.min(max, Math.max(min, get() + d))); o.textContent = String(get()); }; return h('span', { class: 'bz-step' }, h('button', { type: 'button', 'aria-label': `${label}: ${tx('azalt', 'less')}`, on: { click: () => go(-1) } }, icon('minus', 16)), o, h('button', { type: 'button', 'aria-label': `${label}: ${tx('artır', 'more')}`, on: { click: () => go(1) } }, icon('plus', 16))); }
export const field = (label: string, control: HTMLElement, hint?: string) => h('label', { class: 'bz-field' }, h('span', {}, label), control, hint ? h('small', {}, hint) : null);
export const difficulty = (n: number) => { const t = tx(`Zorluk ${n}/5`, `Difficulty ${n}/5`), e = h('span', { class: 'bz-diff', role: 'img', 'aria-label': t, title: t }); for (let i = 0; i < 5; i++) e.append(h('i', { class: i < n ? 'on' : '' })); return e; };
export const parseNum = (s: string) => { const v = parseFloat(s.replace(/\s/g, '').replace(',', '.')); return Number.isFinite(v) ? v : NaN; };
