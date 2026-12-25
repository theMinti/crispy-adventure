// Eşya yerleri ve komutlara çevirme. Yer anahtarı (metin) sürükle-bırak hedeflerinde ve sekmelerde kullanılır:
// 'inv' | 'ground' | 'c:12' | 'bag:33' | 'w:head' | 'h:right' | 'hb:3'
import type { Container, GameApi, ItemInst, Loc, Player, T2, WearSlot } from '../../core/types';
import { ITEMS, meleeOf, weight } from '../../data/items';
import { PLATFORMS } from '../../data/weapons';
import { PROPS } from '../../data/props';
import { CONT_N } from './words';

export const REACH = 2.2; // m, yerdeki eşyaya uzanma
export const wornBags = (p: Player): ItemInst[] => { const o: ItemInst[] = []; for (const k in p.worn) { const w = p.worn[k as WearSlot]; if (w?.items) o.push(w); } for (const i of p.inv) if (i.items) o.push(i); return o; };
export const groundItems = (api: GameApi): ItemInst[] => { const p = api.sim.player, o: ItemInst[] = []; for (const g of api.sim.ground) if ((g.x - p.x) ** 2 + (g.z - p.z) ** 2 < REACH * REACH) o.push(g.item); return o; };
export function itemsAt(api: GameApi, key: string): ItemInst[] {
  const p = api.sim.player; if (key === 'inv') return p.inv; if (key === 'ground') return groundItems(api); const [k, v] = key.split(':');
  if (k === 'c') return api.sim.world.containers[+v]?.items ?? []; if (k === 'bag') return wornBags(p).find(b => b.uid === +v)?.items ?? []; return [];
}
export const sum = (a: ItemInst[]) => { let s = 0; for (const i of a) s += weight(i); return s; };
/** Üstündeki her şey (el, ana, çanta, giysi) */
export function carried(p: Player): { it: ItemInst; at: string }[] {
  const o: { it: ItemInst; at: string }[] = []; if (p.right) o.push({ it: p.right, at: 'h:right' }); if (p.left && p.left.uid !== p.right?.uid) o.push({ it: p.left, at: 'h:left' });
  for (const i of p.inv) o.push({ it: i, at: 'inv' }); for (const b of wornBags(p)) for (const i of b.items!) o.push({ it: i, at: 'bag:' + b.uid }); for (const k in p.worn) if (p.worn[k as WearSlot]) o.push({ it: p.worn[k as WearSlot]!, at: 'w:' + k }); return o;
}
export const toLoc = (key: string): Loc => { const [k, v] = key.split(':'); return k === 'c' ? { c: +v } : k === 'bag' ? { bag: +v } : k === 'w' ? { worn: v as WearSlot } : key as Loc; };

let nameRev = -1, nameW: unknown = null, contProp = new Map<number, T2>();
export function contName(api: GameApi, c: Container): T2 {
  const w = api.sim.world, r = api.sim.rev.props; if (r !== nameRev || w !== nameW) { nameRev = r; nameW = w; contProp = new Map(); for (const p of w.props) if (p.cont !== undefined) { const d = PROPS[p.kind]; if (d) contProp.set(p.cont, d.n); } }
  const n = contProp.get(c.id) ?? CONT_N[c.kind]; if (n) return n; for (const k in PROPS) if (PROPS[k].cont === c.kind) return PROPS[k].n; return api.sim.zombies.some(z => z.cont === c.id) ? CONT_N.corpse : ['Kap', 'Container'];
}
export const bagCap = (b: ItemInst) => ITEMS[b.id]?.wear?.cap ?? 0;
/** Hedefin doluluğu ve kapasitesi (kg); yer: sınırsız */
export function room(api: GameApi, key: string): { used: number; cap: number } {
  const p = api.sim.player; if (key === 'inv') return { used: p.load, cap: p.cap }; if (key.startsWith('c:')) { const c = api.sim.world.containers[+key.slice(2)]; return { used: sum(c?.items ?? []), cap: c?.cap ?? 0 }; }
  if (key.startsWith('bag:')) { const b = wornBags(p).find(x => x.uid === +key.slice(4)); return { used: sum(b?.items ?? []), cap: b ? bagCap(b) : 0 }; } return { used: 0, cap: Infinity };
}
export const wearable = (it: ItemInst): WearSlot | null => ITEMS[it.id]?.wear?.slot ?? null;
export const holdable = (it: ItemInst) => { const d = ITEMS[it.id]; return !!d && !!(it.gun || d.melee || d.light || d.throwable || d.cat === 'tool' || d.tags?.some(t => t === 'fuelcan' || t === 'vessel')); };
export const twoHanded = (it: ItemInst) => it.gun ? PLATFORMS[it.gun.plat].two : !!meleeOf(it)?.two;
export const drinkable = (it: ItemInst) => ITEMS[it.id]?.cat === 'drink' && (!!ITEMS[it.id].food || (it.fill ?? 0) > 0);

/** Kullanım komutlarından önce eşya üstte olmalı: kaptan/yerden ise önce envantere alınır. Sim, uid'yi ana envanter + çanta + ellerde arar. */
export function bring(api: GameApi, it: ItemInst, at: string): void { if (at === 'ground' || at.startsWith('c:')) api.cmd({ t: 'move', uid: it.uid, from: toLoc(at), to: 'inv' }); }
export function transfer(api: GameApi, it: ItemInst, from: string, to: string, n?: number): boolean {
  if (from === to && !n) return false; if (n !== undefined && (n < 1 || n >= it.n)) n = undefined; if (to === 'bag:' + it.uid) return false;
  if (to.startsWith('w:')) { if (!wearable(it)) return false; bring(api, it, from); api.cmd({ t: 'wear', uid: it.uid }); return true; }
  if (to.startsWith('h:')) { bring(api, it, from); api.cmd({ t: 'equip', uid: it.uid, hand: twoHanded(it) ? 'both' : to.slice(2) as 'right' | 'left' }); return true; }
  if (to.startsWith('hb:')) { bring(api, it, from); api.cmd({ t: 'hotbar', slot: +to.slice(3), uid: it.uid }); return true; }
  if (from.startsWith('h:')) { api.cmd({ t: 'unequip', hand: from.slice(2) as 'right' | 'left' }); if (to === 'inv') return true; from = 'inv'; }
  if (from.startsWith('w:') && to === 'inv') { api.cmd({ t: 'unwear', slot: from.slice(2) as WearSlot }); return true; }
  if (to === 'ground' && from === 'inv') { api.cmd({ t: 'drop', uid: it.uid, n }); return true; }
  api.cmd({ t: 'move', uid: it.uid, from: toLoc(from), to: toLoc(to), n }); return true;
}
