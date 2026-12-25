// Silah tezgâhı — saf mantık (DOM ve three yok): envanter okuma, takma koşulları, birlikte düşenler, istatistik satırları.
import type { GameApi, GunState, ItemInst, T2 } from '../../core/types';
import { CALS, PARTS, PLATFORMS, SLOT_N, dependents, fits, gunStat, meleeStat, slotsOf, type PartDef, type Slot } from '../../data/weapons';
import { ITEMS, hasTag } from '../../data/items';

export type Gun = ItemInst & { gun: GunState };
export interface Owned { it: ItemInst; bag?: number /*çanta uid; yoksa elde/envanterde*/ }
export const isMelee = (g: GunState): boolean => PLATFORMS[g.plat]?.kind === 'melee';
export const cloneGun = (g: GunState): GunState => ({ ...g, parts: Object.fromEntries(Object.entries(g.parts).map(([k, v]) => [k, { ...v }])) });

/** Üstte taşınan her şey: eller, envanter ve giyilen/taşınan çantaların içi. */
export function carried(api: GameApi): Owned[] {
  const p = api.sim.player, out: Owned[] = [];
  for (const it of [p.right, p.left !== p.right ? p.left : undefined, ...p.inv]) if (it) { out.push({ it }); if (it.items) for (const x of it.items) out.push({ it: x, bag: it.uid }); }
  for (const w of Object.values(p.worn)) if (w?.items) for (const x of w.items) out.push({ it: x, bag: w.uid });
  return out;
}
export function gunsOf(own: Owned[]): Gun[] {
  const seen = new Set<number>();
  return own.filter(o => o.it.gun && PLATFORMS[o.it.gun.plat] && !seen.has(o.it.uid) && !!seen.add(o.it.uid)).map(o => o.it as Gun);
}
export const partsOf = (own: Owned[]): Owned[] => own.filter(o => PARTS[o.it.id]);

const TOOL_N: Record<string, T2> = {};
export const toolName = (tag: string): T2 => TOOL_N[tag] ??= Object.values(ITEMS).find(d => d.tags?.includes(tag))?.n ?? [tag, tag];
export const hasTool = (own: Owned[], tag: string): boolean => own.some(o => hasTag(o.it, tag) && o.it.cond > 0);
export const skillLvl = (api: GameApi): number => api.sim.player.skills.gunsmith?.lvl ?? 0;

/** Alet ve ustalık eksikleri. Sökmede yalnız alet aranır. */
export function lacks(d: PartDef, own: Owned[], skill: number, detach = false): T2[] {
  const o: T2[] = [];
  if (d.tool && !hasTool(own, d.tool)) { const n = toolName(d.tool); o.push([`Alet yok: ${n[0].toLocaleLowerCase('tr')}`, `No tool: ${n[1].toLowerCase()}`]); }
  if (!detach && d.skill && skill < d.skill) o.push([`Silah ustalığı ${d.skill} gerekir (sende ${skill})`, `Needs gunsmithing ${d.skill} (you have ${skill})`]);
  return o;
}
/** Yuvaya parça konunca (null: sökünce) oluşan silah ve birlikte düşen yuvalar. */
export function swapped(g: GunState, key: string, part: { id: string; cond: number } | null): { gun: GunState; drops: string[] } {
  const h = cloneGun(g);
  if (!part) { const drops = dependents(g, key); delete h.parts[key]; for (const k of drops) delete h.parts[k]; return { gun: h, drops }; }
  h.parts[key] = { id: part.id, cond: part.cond }; const drops: string[] = [];
  for (let again = true; again;) { again = false; const s = slotsOf(h); for (const k in h.parts) if (k !== key && !s[k]?.includes(PARTS[h.parts[k].id].mount)) { drops.push(k); delete h.parts[k]; again = true; break; } }
  return { gun: h, drops };
}

const platShort = (id: string, l: 0 | 1): string => l ? PLATFORMS[id].n[1].replace(/ (receiver|frame|action|pump receiver)$/, '') : PLATFORMS[id].n[0].replace(/ gövdesi$/, '');
const reachMemo = new Map<string, Set<string>>();
/** Platformda kurulabilecek bütün 'yuva|etiket' çiftleri (parçaların açtığı yuvalar dahil). */
export function reach(plat: string): Set<string> {
  let s = reachMemo.get(plat); if (s) return s; s = new Set(); const P = PLATFORMS[plat];
  for (const k in P.slots) for (const m of P.slots[k as Slot]!) s.add(k + '|' + m);
  for (let n = -1; n !== s.size;) { n = s.size; for (const d of Object.values(PARTS)) if (d.gives && s.has(d.slot + '|' + d.mount)) for (const q in d.gives) for (const m of d.gives[q as Slot]!) s.add(q + '|' + m); }
  reachMemo.set(plat, s); return s;
}
/** Neden takılmıyor? */
export function whyNot(g: GunState, d: PartDef): T2 {
  const me = d.slot + '|' + d.mount, r = reach(g.plat);
  if (r.has(me)) {
    const via = Object.values(PARTS).filter(x => x.gives?.[d.slot]?.includes(d.mount) && x.slot + '|' + x.mount !== me && r.has(x.slot + '|' + x.mount));
    if (via.length) { const l = (i: 0 | 1) => via.slice(0, 2).map(x => x.n[i]).join(i ? ' or ' : ' ya da '); return [`Önce şunu tak: ${l(0)}`, `First fit: ${l(1)}`]; }
  }
  const h = Object.keys(PLATFORMS).filter(p => reach(p).has(me)); if (!h.length) return ['Bağlantısı uymuyor', 'Mount does not match'];
  const l = (i: 0 | 1) => h.slice(0, 3).map(p => platShort(p, i)).join(', ');
  return [`Bağlantı uymuyor. Yeri: ${l(0)}`, `Mount mismatch. Belongs on: ${l(1)}`];
}
export const fitsKey = (g: GunState, id: string, key: string | null): string | null => key ? fits(g, id, key) : fits(g, id);
export const reqMissing = (g: GunState, key: string): boolean => !g.parts[key] && PLATFORMS[g.plat].req.includes(key as Slot);

// ---------- istatistik satırları ----------
export interface Row { k: string; n: T2; v: number; better: 1 | -1; max: number; dp: number; unit: T2 }
export const num = (v: number, dp: number, l: 0 | 1): string => v.toLocaleString(l ? 'en-GB' : 'tr-TR', { minimumFractionDigits: dp, maximumFractionDigits: dp });
const row = (k: string, tr: string, en: string, v: number, better: 1 | -1, max: number, dp: number, unit: string | T2 = ''): Row => ({ k, n: [tr, en], v, better, max, dp, unit: typeof unit === 'string' ? [unit, unit] : unit });
export function rows(g: GunState): Row[] {
  if (isMelee(g)) {
    const m = meleeStat(g);
    return [row('dmg', 'Hasar', 'Damage', (m.dmg[0] + m.dmg[1]) / 2, 1, 110, 0), row('reach', 'Menzil', 'Reach', m.reach, 1, 2.2, 2, 'm'), row('swing', 'Savurma süresi', 'Swing time', m.swing, -1, 1.6, 2, ['sn', 's']), row('end', 'Yorgunluk', 'Stamina cost', m.end, -1, 16, 1), row('dur', 'Ömür', 'Durability', m.dur, 1, 900, 0, ['vuruş', 'hits']), row('knock', 'Savurma gücü', 'Knockback', m.knock, 1, 3, 2), row('crit', 'Kritik', 'Critical', m.crit * 100, 1, 40, 0, '%'), row('w', 'Ağırlık', 'Weight', m.w, -1, 5, 2, 'kg')];
  }
  const s = gunStat(g), pel = s.pellets > 1;
  return [
    row('dmg', pel ? `Hasar (×${s.pellets} saçma)` : 'Hasar', pel ? `Damage (×${s.pellets} pellets)` : 'Damage', s.dmg, 1, 110, 0), row('moa', 'Dağılım', 'Spread', s.moa, -1, pel ? 180 : 50, 1, 'MOA'), row('recoil', 'Geri tepme', 'Recoil', s.recoil, -1, 3, 2), row('ergo', 'Ergonomi', 'Ergonomics', s.ergo, 1, 100, 0),
    row('rpm', 'Atım hızı', 'Rate of fire', s.rpm, 1, 950, 0, ['/dk', 'rpm']), row('range', 'Menzil', 'Range', s.range, 1, 160, 0, 'm'), row('rel', 'Güvenilirlik', 'Reliability', s.rel * 100, 1, 100, 1, '%'), row('aimT', 'Nişan alma', 'Aim time', s.aimT, -1, .8, 2, ['sn', 's']), row('w', 'Ağırlık', 'Weight', s.w, -1, 7, 2, 'kg'), row('cap', 'Şarjör', 'Magazine', s.cap, 1, 60, 0, ['fişek', 'rounds'])];
}
export const MODE_N: Record<string, T2> = { semi: ['tek tek', 'semi'], auto: ['seri', 'auto'], burst: ['üçlü', 'burst'], pump: ['pompalı', 'pump'], bolt: ['sürgülü', 'bolt'] };
export const TYPE_N: Record<string, T2> = { blade: ['kesici', 'blade'], blunt: ['ezici', 'blunt'], axe: ['yarıcı', 'chopping'], spear: ['delici', 'piercing'] };
export const calName = (c: string): T2 => CALS[c]?.n ?? [c, c];
const ORDER = ['muzzle', 'barrel', 'handguard', 'under', 'side', 'optic2', 'optic', 'cover', 'slide', 'bolt', 'cylinder', 'mag', 'trigger', 'grip', 'stock', 'head', 'bind', 'weight', 'wrap'];
export const orderedSlots = (g: GunState): string[] => Object.keys(slotsOf(g)).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
export const keyName = (k: string): T2 => { const n = SLOT_N[k.replace('2', '') as Slot] ?? [k, k]; return k.endsWith('2') ? [n[0] + ' (ray üstü)', n[1] + ' (on rail)'] : n; };
