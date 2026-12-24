// Sokaktaki yarış: rakiplerin günü, haftalık lig, yarışma, arkadaş kodu. Saf işlevler; durum game.ts'te.
import type { L } from '../core/i18n'; import type { Contest, ContestRow, Decor, League, LeagueRow, News, Recipe, Rival } from '../core/types'; import { clamp, hash, type Rng } from '../core/rng'; import { RIVAL } from '../data/rivals'; import { rivalPrice } from './cost';
const T = (tr: string, en: string): L => ({ tr, en }); export const SEASON = 5, PRIZES = [3000, 1200, 400, 0, 0, 0, 0], CONTEST_PRIZE = [1500, 500, 0, 0, 0, 0, 0];
export const nameOf = (r: Rival): L => (r.friend ? T(r.friend.shop, r.friend.shop) : RIVAL[r.id].name);
const five = (x: number) => Math.max(5, Math.round(x / 5) * 5);
export const priceAt = (v: Rival, r: Recipe) => five(rivalPrice(r) * v.price * (v.sale?.recipeId === r.id ? 1 - v.sale.off : 1));
/** Müşterinin aklındaki "normal" fiyat: rakiplerin itibarla ağırlıklı ortalaması; indirim ortalamayı aşağı çeker */
export const streetPrice = (vs: Rival[], r: Recipe) => { const o = vs.filter(v => !v.shut && !v.friend); if (!o.length) return rivalPrice(r); let a = 0, w = 0; for (const v of o) { const k = v.rep * (v.sale?.recipeId === r.id ? 1.6 : 1); a += priceAt(v, r) * k; w += k; } return five(a / w); };
const pull = (q: number, price: number, rep: number, service: number, hype: number) => Math.exp((q - 0.65) * 1.7 - (price - 1) * 1.1 + (rep - 3.8) * 0.3 + (service - 0.7) * 0.4 + hype * 0.35);
/** Rakiplere göre çekim gücün: 1 = sokak ortalaması. Kapıdan giren müşteri sayısını çarpar */
export const myPull = (vs: Rival[], me: { q: number; price: number; rep: number }) => { const o = vs.filter(v => !v.friend), t = o.reduce((a, v) => a + (v.shut ? 0 : pull(v.quality, v.price, v.rep, v.service, v.hype)), 0) / Math.max(1, o.length); return clamp(Math.pow(pull(me.q, me.price, me.rep, 0.7, 0) / Math.max(0.3, t), 0.45), 0.72, 1.35); };
export const scoreOf = (customers: number, rating: number) => Math.round(customers * 1.2 + rating * 10);
/** Günün sonunda herkesin tablosu. Rakip satışları senin aldığın müşteri kadar azalır */
export function dayRows(vs: Rival[], me: { customers: number; rating: number; price: number }, wet: number, r: Rng): LeagueRow[] {
  const w = vs.map(v => (v.shut ? 0 : pull(v.quality, v.price, v.rep, v.service, v.hype))), sum = w.reduce((a, x) => a + x, 0) || 1, pool = Math.max(30, 29 * vs.length * wet - me.customers * 0.7);
  const rows = vs.map((v, i): LeagueRow => { const customers = Math.round((pool * w[i]) / sum * (0.88 + r() * 0.24)), rating = v.shut ? 0 : Math.round(clamp(v.rep + (r() - 0.5) * 0.7, 1, 5) * 10) / 10; v.today = customers; return { id: v.id, customers, rating, price: v.price, score: v.shut ? 0 : scoreOf(customers, rating) }; });
  return [...rows, { id: 'me', ...me, score: me.customers ? scoreOf(me.customers, me.rating) : 0 }].sort((a, b) => b.score - a.score);
}
export const freshLeague = (day: number, cups = 0): League => ({ from: day, total: {}, last: null, cups });
/** Tabloyu lige işler; sezon bittiyse kupayı verir ve yenisini açar */
export function addDay(lg: League, day: number, rows: LeagueRow[], vs: Rival[]): { rank: number; prize: number; winner: string } | null {
  for (const x of rows) lg.total[x.id] = (lg.total[x.id] ?? 0) + x.score; lg.last = { day, rows }; if (day - lg.from + 1 < SEASON) return null;
  const T0 = standing(lg, vs), rank = T0.findIndex(x => x.id === 'me') + 1, winner = T0[0].id, prize = PRIZES[rank - 1] ?? 0; if (winner === 'me') lg.cups++; else { const v = vs.find(x => x.id === winner); if (v) v.cups++; } lg.done = { rank, prize, winner, day }; lg.from = day + 1; lg.total = {}; return { rank, prize, winner };
}
export const standing = (lg: League, vs: Rival[]) => ['me', ...vs.map(v => v.id)].map(id => ({ id, score: lg.total[id] ?? 0 })).sort((a, b) => b.score - a.score || (a.id === 'me' ? -1 : 1));
/** Sabah: rakiplerin hamlesi. En çok bir haber */
export function morning(vs: Rival[], day: number, recipes: Recipe[], best: string | undefined, r: Rng): News[] {
  for (const v of vs) { v.sale = undefined; v.shut = false; v.hype *= 0.6; } const o = vs.filter(v => !v.friend), v = o[Math.floor(r() * o.length)], x = r(), n = nameOf(v), out = (tr: string, en: string, tone: News['tone'] = 'info'): News[] => [{ day, text: T(tr, en), tone, who: v.id }], rc = recipes[Math.floor(r() * recipes.length)];
  if (day < 2) return []; if (x < 0.34) { const off = [0.15, 0.2, 0.25][Math.floor(r() * 3)], k = best && r() < 0.5 ? recipes.find(q => q.id === best) ?? rc : rc; v.sale = { recipeId: k.id, off }; const p = Math.round(off * 100); return out(`${n.tr}, bugün indirimde: ${k.name.tr}, %${p} ucuz.`, `${n.en} has a sale today: ${k.name.en}, ${p}% off.`, 'warn'); }
  if (x < 0.46) { v.shut = true; return out(`${n.tr} bugün kapalı, fırını bozulmuş. Müşterisi sana gelebilir.`, `${n.en} is closed today, the oven broke. Their customers may come to you.`, 'good'); }
  if (x < 0.6) { v.hype = 1; return out(`${n.tr} bir yemek sayfasında çıktı. Önünde kuyruk var.`, `${n.en} was featured on a food page. There is a queue outside.`, 'warn'); }
  if (x < 0.74) { v.quality = clamp(v.quality + 0.03, 0, 0.92); return out(`${n.tr} yeni bir usta aldı. Lezzeti yükseliyor.`, `${n.en} hired a new baker. Their taste is improving.`, 'warn'); }
  if (x < 0.84 && best) { const k = recipes.find(q => q.id === best); if (k) { v.hype = 0.5; return out(`${n.tr} senin çok satanını kopyaladı: ${k.name.tr}.`, `${n.en} copied your best seller: ${k.name.en}.`, 'warn'); } } if (x < 0.92) { v.price = clamp(v.price * 1.04, 0.7, 1.45); return out(`${n.tr} fiyatlarını artırdı.`, `${n.en} raised its prices.`, 'good'); } return [];
}
export const lookOf = (d: Decor): number => clamp(0.34 + (d.coat ? 0.14 : 0) + (d.drip ? 0.1 : 0) + (d.piping ? 0.12 : 0) + (d.toppings?.length ? 0.1 : 0) + (d.dust ? 0.06 : 0) + (d.text?.value ? 0.06 : 0) + Math.min(0.24, (d.strokes?.length ?? 0) * 0.05 + (d.placed?.length ?? 0) * 0.025) - ((d.placed?.length ?? 0) > 40 ? 0.12 : 0));
const row = (id: string, q: number, look: number, ratio: number): ContestRow => { const taste = Math.round(clamp(q) * 50), l = Math.round(clamp(look) * 30), value = Math.round(clamp(1.3 - 0.6 * ratio) * 20); return { id, taste, look: l, value, score: taste + l + value }; };
/** Jüri: lezzet 50, görünüm 30, fiyatına değer 20 */
export const judgeContest = (c: Contest, vs: Rival[], street: number, r: Rng): ContestRow[] => [...vs.filter(v => !v.shut).map(v => row(v.id, v.quality + (r() - 0.45) * 0.16, v.look + (r() - 0.5) * 0.16, v.price)), ...(c.entry ? [row('me', c.entry.quality, c.entry.look, c.entry.price / Math.max(1, street))] : [])].sort((a, b) => b.score - a.score || (a.id === 'me' ? -1 : 1));
// ── arkadaş kodu: dükkânın küçük bir özeti. Sunucu yok; kod elden ele geçer ──
const PRE = 'VS1-'; const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), un = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
export const encode = (o: { shop: string; owner: string; level: number; price: number; quality: number; look: number; rep: number }) => { const j = JSON.stringify([o.shop.slice(0, 26), o.owner.slice(0, 24), o.level, ...[o.price, o.quality, o.look, o.rep].map(x => Math.round(x * 100))]); return `${PRE}${b64(j)}-${(hash(j) % 46656).toString(36).padStart(3, '0')}`; };
export function decode(code: string): Rival | null {
  try { const m = code.trim().match(/^VS1-([\w-]+)-([0-9a-z]{3})$/); if (!m || m[1].length > 400) return null; const j = un(m[1]); if ((hash(j) % 46656).toString(36).padStart(3, '0') !== m[2]) return null; const a = JSON.parse(j); if (!Array.isArray(a) || typeof a[0] !== 'string' || typeof a[1] !== 'string' || a.slice(2, 7).some(x => !Number.isFinite(x))) return null; const shop = a[0].trim().slice(0, 26), owner = a[1].trim().slice(0, 24); if (!shop) return null;
    return { id: 'f' + hash(shop + '|' + owner).toString(36), price: clamp(a[3] / 100, 0.5, 2), quality: clamp(a[4] / 100, 0.2, 1), look: clamp(a[5] / 100, 0.2, 1), service: 0.75, rep: clamp(a[6] / 100, 1, 5), hype: 0, cups: 0, today: 0, friend: { shop, owner, level: clamp(Math.round(a[2]), 1, 20) } }; } catch { return null; }
}
