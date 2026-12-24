import type { Batch, GameApi, PartState, Step, StationId, RestPlace } from '../../core/types';
import { tx, num, grams, mins, locale, type L } from '../../core/i18n';
import { h, setText, type UiHost } from '../kit';
import { icon } from './icons';
export { h, setText, icon, tx, num, grams, mins, locale }; export type { L };

/** Bir istasyon parçası: right/strip/float bölgelerine yerleşir; update her karede gelebilir. */
export interface View { right?: HTMLElement; strip?: HTMLElement; float?: HTMLElement; left?: HTMLElement; update(): void; /** animasyon karesi (sn) */ frame?(dt: number): void; /** Boşluk tuşu */ hold?: { start(): void; stop(): void }; dispose?(): void }
export interface Ctx { api: GameApi; host: UiHost; /** görünümleri yeniden kur */ rebuild(): void }

export const KITCHEN: StationId[] = ['bench', 'mixer', 'stove', 'oven', 'fridge', 'rack', 'decor', 'pack'];
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
type SK = 'width' | 'left' | 'transform' | 'background' | 'height' | 'bottom' | 'color';
export const setStyle = (e: HTMLElement, k: SK, v: string) => { const m = ((e as any)._s ??= {}) as Record<string, string>; if (m[k] !== v) { m[k] = v; e.style[k] = v; } };
export const setCls = (e: Element, c: string, on: boolean) => { if (e.classList.contains(c) !== on) e.classList.toggle(c, on); };
export const setDis = (e: HTMLButtonElement, v: boolean) => { if (e.disabled !== v) e.disabled = v; };
export const show = (e: HTMLElement, v: boolean) => { if (e.hidden === v) e.hidden = !v; };
export const press = (e: Element, on: boolean) => { const v = String(on); if (e.getAttribute('aria-pressed') !== v) e.setAttribute('aria-pressed', v); };

/** Kod üretimi küçük resim; hazır olunca refreshThumbs ile kendiliğinden gelir */
const thumbs = new Set<{ w: WeakRef<HTMLElement>; f: () => string }>();
const applyThumb = (w: HTMLElement, f: () => string) => { const im = w.firstElementChild as HTMLImageElement, u = f(); if (u && im.getAttribute('src') !== u) im.src = u; im.hidden = !u; };
export function thumb(get: () => string, cls = 'thumb'): HTMLElement { const w = h('span', { class: cls }, h('img', { alt: '', draggable: false })); applyThumb(w, get); thumbs.add({ w: new WeakRef(w), f: get }); return w; }
export const refreshThumbs = () => { for (const t of thumbs) { const w = t.w.deref(); if (w) applyThumb(w, t.f); else thumbs.delete(t); } };

type SfxId = Parameters<UiHost['sfx']>[0];
export function btn(c: Ctx, cls: string, label: string, onClick: () => void, ic?: string, sfx: SfxId | null = 'click'): HTMLButtonElement { return h('button', { class: 'btn ' + cls, type: 'button', on: { click: () => { if (sfx) c.host.sfx(sfx); onClick(); } } }, ic && icon(ic, 18), h('span', { class: 'bl' }, label)); }
export const setLabel = (b: HTMLElement, s: string) => setText(b.querySelector('.bl') as HTMLElement, s);
export function iconBtn(c: Ctx, ic: string, label: string, onClick: () => void, cls = ''): HTMLButtonElement { return h('button', { class: 'icb ' + cls, type: 'button', 'aria-label': label, title: label, on: { click: () => { c.host.sfx('click'); onClick(); } } }, icon(ic, 20)); }

/** Basılı tutma: fare, dokunma, odaktayken Enter; Boşluk genel dinleyiciden gelir */
export function holdable(b: HTMLButtonElement, start: () => void, stop: () => void) {
  let on = false; const go = () => { if (on || b.disabled) return; on = true; b.classList.add('held'); start(); }, end = () => { if (!on) return; on = false; b.classList.remove('held'); stop(); };
  b.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); b.focus({ preventScroll: true }); try { b.setPointerCapture(e.pointerId); } catch {} go(); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) b.addEventListener(n, end); b.addEventListener('contextmenu', e => e.preventDefault());
  b.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } }); b.addEventListener('keyup', e => { if (e.key === 'Enter') end(); }); return { start: go, stop: end };
}

/** Ölçü çubuğu: hedefe son %10 kala büyüteç gibi açılır, böylece ±%3 bandı gözle tutturulur */
export const zoomX = (r: number) => clamp(r < 0.9 ? (r / 0.9) * 0.56 : 0.56 + ((r - 0.9) / 0.2) * 0.44);
export function approach(): { el: HTMLElement; set(r: number): void } {
  const fill = h('i'), slow = h('span', { class: 'ap-slow' }, tx('yavaşlar', 'slows down')), ok = h('u', {}, tx('±%3', '±3%')), el = h('div', { class: 'ap' }, slow, ok, fill), p = (x: number) => `${(x * 100).toFixed(1)}%`;
  slow.style.left = '0'; slow.style.width = p(zoomX(0.97)); ok.style.left = p(zoomX(0.97)); ok.style.width = p(zoomX(1.03) - zoomX(0.97));
  return { el, set(r) { setStyle(fill, 'width', p(zoomX(r))); setCls(el, 'good', r >= 0.97 && r <= 1.03); setCls(el, 'over', r > 1.03); } };
}
/** Likit kristal gösterge */
export function lcd(ghost: string, unit: string, cls = ''): { el: HTMLElement; set(v: string): void; unit: HTMLElement } { const v = h('span', { class: 'seg lcd-v' }), u = h('span', { class: 'lcd-u' }, unit); return { el: h('div', { class: 'lcd ' + cls }, h('span', { class: 'lcd-w' }, h('span', { class: 'seg lcd-g', 'aria-hidden': 'true' }, ghost), v), u), set: x => setText(v, x), unit: u }; }
export const segNum = (g: number, d = g < 100 ? 1 : 0) => Math.max(0, g).toFixed(d);
export const segTime = (m: number) => { const t = Math.max(0, Math.floor(m * 60 + 0.001)), H = Math.floor(t / 3600), p = (x: number) => String(x).padStart(2, '0'); return H ? `${H}:${p(Math.floor((t % 3600) / 60))}` : `${p(Math.floor(t / 60))}:${p(t % 60)}`; };

/** Ölçer: etiket, durum sözü, çubuk ve hedef bandı */
export function gauge(label: string): { el: HTMLElement; set(v: number, lo: number, hi: number, word?: string): void } {
  const i = h('i'), u = h('u'), m = h('div', { class: 'meter' }, u, i), w = h('span', { class: 'g-word' }), el = h('div', { class: 'gauge' }, h('div', { class: 'g-top' }, h('span', {}, label), w), m);
  return { el, set(v, lo, hi, word = '') { const has = hi > lo; setStyle(i, 'width', (clamp(v) * 100).toFixed(1) + '%'); setStyle(u, 'left', lo * 100 + '%'); setStyle(u, 'width', (has ? (Math.min(1, hi) - lo) * 100 : 0) + '%'); setCls(m, 'good', has && v >= lo && v <= hi); setCls(m, 'bad', has && v > hi); setText(w, word); } };
}

const PART: Record<string, L> = { dough: { tr: 'hamur', en: 'dough' }, batter: { tr: 'harç', en: 'batter' }, filling: { tr: 'iç', en: 'filling' }, wash: { tr: 'üst sürme', en: 'egg wash' }, icing: { tr: 'glazür', en: 'icing' }, curd: { tr: 'limon kreması', en: 'curd' }, sponge: { tr: 'pandispanya', en: 'sponge' }, cream: { tr: 'krema', en: 'cream' }, custard: { tr: 'pasta kreması', en: 'custard' }, choux: { tr: 'şu hamuru', en: 'choux' }, glaze: { tr: 'kaplama', en: 'glaze' }, syrup: { tr: 'şerbet', en: 'syrup' }, meringue: { tr: 'beze', en: 'meringue' }, shell: { tr: 'kabuk', en: 'shells' }, ganache: { tr: 'ganaj', en: 'ganache' }, layers: { tr: 'katlar', en: 'layers' }, lamination: { tr: 'kat yağı', en: 'butter block' }, buttercream: { tr: 'tereyağlı krema', en: 'buttercream' } };
export const partName = (p: string) => (PART[p] ? tx(PART[p]) : p);
export const cap = (s: string) => s.charAt(0).toLocaleUpperCase(locale()) + s.slice(1);
export const PLACE: Record<RestPlace, { name: L; temp: number; icon: string; to: L }> = { room: { name: { tr: 'Oda', en: 'Room' }, temp: 22, icon: 'room', to: { tr: 'Tezgâhta beklet', en: 'Leave on the counter' } }, fridge: { name: { tr: 'Buzdolabı', en: 'Fridge' }, temp: 4, icon: 'fridge', to: { tr: 'Dolaba koy', en: 'Put in the fridge' } }, freezer: { name: { tr: 'Dondurucu', en: 'Freezer' }, temp: -18, icon: 'snow', to: { tr: 'Dondurucuya koy', en: 'Put in the freezer' } }, proof: { name: { tr: 'Mayalama', en: 'Proofer' }, temp: 27, icon: 'proof', to: { tr: 'Mayalamaya koy', en: 'Put in the proofer' } } };
const PN: Partial<Record<Batch['place'], L>> = { bench: { tr: 'Tezgâhta', en: 'On the bench' }, mixer: { tr: 'Mikserde', en: 'In the mixer' }, stove: { tr: 'Ocakta', en: 'On the stove' }, oven: { tr: 'Fırında', en: 'In the oven' }, room: { tr: 'Oda sıcaklığında', en: 'At room temperature' }, fridge: { tr: 'Dolapta', en: 'In the fridge' }, freezer: { tr: 'Dondurucuda', en: 'In the freezer' }, proof: { tr: 'Mayalamada', en: 'Proofing' }, rack: { tr: 'Soğutma rafında', en: 'On the rack' }, decor: { tr: 'Süslemede', en: 'Being decorated' }, done: { tr: 'Bitti', en: 'Done' } };
export const placeName = (p: Batch['place']): string => tx(PN[p] ?? { tr: '', en: '' });
/** Bekleyen partinin durduğu istasyon */
export const placeAt = (b: Batch): StationId => ({ bench: 'bench', mixer: 'mixer', stove: 'stove', oven: 'oven', room: 'rack', proof: 'rack', rack: 'rack', fridge: 'fridge', freezer: 'fridge', decor: 'decor', done: 'display' } as const)[b.place];

export function stepInfo(s: Step): { name: string; icon: string; at: StationId } {
  switch (s.k) {
    case 'weigh': return { name: tx(`${cap(partName(s.part))}: tart`, `${cap(partName(s.part))}: weigh`), icon: 'scale', at: 'bench' };
    case 'mix': return { name: tx({ cream: { tr: 'Çırp, kabart', en: 'Cream until fluffy' }, combine: { tr: 'Birleştir', en: 'Combine' }, knead: { tr: 'Yoğur', en: 'Knead' }, foam: { tr: 'Köpürt', en: 'Whip to a foam' }, fold: { tr: 'Alttan üste karıştır', en: 'Fold gently' }, whip: { tr: 'Kremayı çırp', en: 'Whip the cream' } }[s.goal]), icon: 'mix', at: 'mixer' };
    case 'cook': return { name: tx({ melt: { tr: 'Erit', en: 'Melt' }, thicken: { tr: 'Koyulaştır', en: 'Thicken' }, panade: { tr: 'Hamuru pişir', en: 'Cook the paste' }, syrup: { tr: 'Şerbeti kaynat', en: 'Boil the syrup' }, caramel: { tr: 'Karamelize et', en: 'Caramelise' } }[s.goal]) + `, ${s.toC}°`, icon: 'flame', at: 'stove' };
    case 'rest': return { name: tx({ room: { tr: 'Oda sıcaklığında beklet', en: 'Rest at room temperature' }, fridge: { tr: 'Dolapta dinlendir', en: 'Chill in the fridge' }, freezer: { tr: 'Dondur', en: 'Freeze' }, proof: { tr: 'Mayalandır', en: 'Proof' } }[s.where]), icon: s.where === 'proof' ? 'proof' : s.where === 'room' ? 'clock' : 'fridge', at: s.where === 'fridge' || s.where === 'freezer' ? 'fridge' : 'rack' };
    case 'laminate': return { name: tx(`${s.folds} kat ver`, `${s.folds} folds`), icon: 'fold', at: 'bench' };
    case 'shape': return { name: tx(`Pay et, ${grams(s.gEach)}`, `Portion, ${grams(s.gEach)}`), icon: 'dough', at: 'bench' };
    case 'bake': return { name: tx(`Pişir, ${s.tempC}°`, `Bake, ${s.tempC}°`), icon: 'oven', at: 'oven' };
    case 'cool': return { name: tx('Soğut', 'Cool'), icon: 'cool', at: 'rack' };
    case 'decorate': return { name: tx('Süsle', 'Decorate'), icon: 'pipe', at: 'decor' };
  }
}
export const GO: Partial<Record<StationId, L>> = { bench: { tr: 'Tezgâha geç', en: 'Go to the bench' }, mixer: { tr: 'Miksere geç', en: 'Go to the mixer' }, stove: { tr: 'Ocağa geç', en: 'Go to the stove' }, oven: { tr: 'Fırına geç', en: 'Go to the oven' }, fridge: { tr: 'Dolaba geç', en: 'Go to the fridge' }, rack: { tr: 'Soğutma rafına geç', en: 'Go to the rack' }, decor: { tr: 'Süslemeye geç', en: 'Go to decorating' }, pack: { tr: 'Paketlemeye geç', en: 'Go to packing' }, shop: { tr: 'Dükkâna geç', en: 'Go to the shop' } };
export const curPart = (b: Batch, st: Step): PartState | undefined => 'part' in st ? b.parts.find(p => p.part === st.part && !p.done) ?? b.parts.find(p => p.part === st.part) : b.parts[b.parts.length - 1];
export const stepMin = (st?: Step) => (st && 'min' in st ? st.min : 0);
export function stars(q: number, size = 18): HTMLElement { const n = clamp(q) * 5, w = h('span', { class: 'stars', role: 'img', 'aria-label': tx(`5 üzerinden ${num(n, 1)}`, `${num(n, 1)} out of 5`) }); for (let i = 0; i < 5; i++) { const f = h('span', { class: 'kst-f' }, icon('star', size)); f.style.width = clamp(n - i) * 100 + '%'; w.append(h('span', { class: 'kst' }, icon('star', size), f)); } return w; }
/** 3B kameranın boş alanı (px): yan sütunlar düşülmüş. Ana oturum kadrajı buna göre kaydırabilir. */
export function kitchenInsets(w = innerWidth) { const narrow = w <= 760, side = narrow ? 0 : clamp(w * 0.2, 224, 312) + 24; return { left: side, right: side, top: 64, bottom: 76 }; }

/** El blenderi düğmesi: yalnız alet varsa ve bu adımda işe yarıyorsa görünür */
export function blendBtn(c: Ctx): { el: HTMLElement; upd(): void } { const el = h('button', { type: 'button', class: 'btn', title: tx('Topakları alır, kesilen kremayı toparlar', 'Clears lumps and rescues a split cream'), on: { click: () => { c.api.blend(); } } }, icon('blender', 18), h('span', { class: 'bl' })); return { el, upd() { const k = c.api.canBlend(); show(el, k !== 'no'); setDis(el, k !== 'yes'); setLabel(el, k === 'used' ? tx('Blenderdan geçti', 'Blended') : tx('Blenderla', 'Blend smooth')); } }; }
