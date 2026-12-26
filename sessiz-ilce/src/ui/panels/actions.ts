// Eşya sağ tık menüsü: neyin yapılabildiği ve hangi komuta çevrildiği.
import type { ItemInst } from '../../core/types';
import { ITEMS, hasTag, isGun, meleeOf } from '../../data/items';
import { PARTS } from '../../data/weapons';
import { SALVAGE } from '../../data/recipes';
import { touch } from '../../core/touch';
import { card } from './card';
import type { MenuItem } from './menu';
import { bring, carried, drinkable, holdable, transfer, twoHanded, wearable } from './loc';
import { h, name, type Ctx } from './util';
import { TOOL_N } from './words';

export function itemMenu(ctx: Ctx, it: ItemInst, at: string, other: { key: string; n: string } | null, x: number, y: number, kb: boolean): void {
  const { api, L } = ctx, d = ITEMS[it.id], p = api.sim.player, m: MenuItem[] = []; if (!d) return; const mine = carried(p), hand = at.startsWith('h:'), worn = at.startsWith('w:');
  const use = (part?: number) => () => { bring(api, it, at); api.cmd({ t: 'use', uid: it.uid, part }); ctx.soon(); }; const go = (to: string, n?: number) => () => { transfer(api, it, at, to, n); ctx.soon(); }; const cmd = (c: Parameters<typeof api.cmd>[0]) => () => { bring(api, it, at); api.cmd(c); ctx.soon(); }; const has = (t: string) => mine.some(c => hasTag(c.it, t));
  const add = (label: [string, string], run: () => void, o: Partial<MenuItem> = {}) => m.push({ label: L(label), run, ...o });

  if (d.food && d.cat === 'food') add(['Ye', 'Eat'], use());
  else if (d.cat === 'drink') { if (drinkable(it)) add(['İç', 'Drink'], use()); else if (it.fill === 0) add(['İç', 'Drink'], () => { }, { dis: L(['Boş. Musluk ya da çeşmeden doldur', 'Empty. Fill it at a tap or fountain']) }); }
  if (d.book) { const lv = p.skills[d.book.skill].lvl; add(['Oku', 'Read'], use(), lv > d.book.max ? { dis: L(['Bunları biliyorsun', 'You know all this']) } : lv < d.book.max - 4 ? { dis: L(['Sana fazla ileri', 'Too advanced']) } : {}); } else if (d.cat === 'book') add(['Oku', 'Read'], use());
  if (d.cat === 'medical') { if (d.med?.pain || d.med?.antibiotic || d.med?.panic || d.med?.heals?.some(k => k === 'fatigue' || k === 'infection')) add(['Kullan', 'Take'], use()); else add(['Yaraya uygula…', 'Treat a wound…'], () => ctx.open('health')); }
  if (!worn && wearable(it)) { const cur = p.worn[wearable(it)!]; add(['Giy', 'Wear'], go('w:' + wearable(it)), cur ? { hint: L(['Yerine: ', 'Replaces: ']) + name(cur, ctx.lang) } : {}); }
  if (worn) add(['Çıkar', 'Take off'], go('inv'));
  if (hand) add(['Elinden bırak', 'Put away'], go('inv')); else if (!worn && holdable(it)) { add(isGun(it) || meleeOf(it) ? ['Kuşan', 'Equip'] : ['Eline al', 'Hold'], go('h:right'), twoHanded(it) ? { hint: L(['Çift el', 'Both hands']) } : {}); if (!twoHanded(it)) add(['Sol eline al', 'Hold in left hand'], go('h:left')); }

  // silah ve parça
  const g0 = m.length; if (it.gun || PARTS[it.id]) add(['Tezgâha götür', 'Take to the bench'], () => { bring(api, it, at); ctx.bench(it.uid); });
  if (d.mag) { const am = mine.some(c => ITEMS[c.it.id]?.ammo?.cal === d.mag!.cal), full = (it.fill ?? 0) >= d.mag.cap; add(['Şarjörü doldur', 'Load magazine'], cmd({ t: 'loadmag', mag: it.uid }), full ? { dis: L(['Dolu', 'Full']) } : !am ? { dis: L(['Uygun fişek yok', 'No matching rounds']) } : { hint: `${Math.round(it.fill ?? 0)} / ${d.mag.cap}` }); if ((it.fill ?? 0) > 0) add(['Şarjörü boşalt', 'Unload magazine'], cmd({ t: 'unloadmag', mag: it.uid })); }
  if (isGun(it) && it.gun.dirt > .02) add(['Temizle', 'Clean'], cmd({ t: 'clean', gun: it.uid }), has('clean') ? {} : { dis: L(['Gerekir: ', 'Needs: ']) + L(TOOL_N.clean) });
  if (it.cond < .985 && (it.gun || d.melee || d.wear)) add(['Onar', 'Repair'], cmd({ t: 'repair', uid: it.uid }));
  if (it.gun) m.push({ label: L(['Ad ver…', 'Name it…']), custom: rename(ctx, it, () => bring(api, it, at)) }); if (m.length > g0 && g0) m[g0].sep = true;

  // taşıma
  const g1 = m.length; if (other && other.key !== at && !(other.key === 'ground')) add([`Aktar: ${other.n}`, `Move to: ${other.n}`], go(other.key));
  if (it.n > 1 && !hand && !worn) m.push({ label: '', custom: splitter(ctx, it, at, other) }); if (at !== 'ground') add(['Yere bırak', 'Drop'], go('ground')); else if (other?.key === 'ground') add(['Al', 'Take'], go('inv'));
  if (SALVAGE[it.id] && !worn) add(['Sök', 'Salvage'], use(0), { hint: SALVAGE[it.id].map(([i, n]) => `${n} ${ITEMS[i].n[ctx.lang].toLocaleLowerCase(ctx.lang ? 'en' : 'tr')}`).join(', ') });
  if (m.length > g1 && g1) m[g1].sep = true; if (holdable(it) || d.food || d.med) m.push({ label: '', custom: hotbar(ctx, it, at), sep: true });
  ctx.menu.show(x, y, name(it, ctx.lang), m, kb, touch.on ? card(ctx, it) : undefined);
}
function hotbar(ctx: Ctx, it: ItemInst, at: string): HTMLElement {
  const hb = ctx.api.sim.player.hotbar; return h('div.pn-hbpick', null, h('small', null, ctx.L(['Hızlı erişim', 'Quick slot'])), h('div', null, [0, 1, 2, 3, 4, 5, 6, 7].map(i => h('button', { class: hb[i] === it.uid ? 'on' : hb[i] ? 'used' : '', title: hb[i] === it.uid ? ctx.L(['Çıkar', 'Clear']) : '', onclick: () => { ctx.menu.hide(); if (hb[i] === it.uid) ctx.api.cmd({ t: 'hotbar', slot: i, uid: 0 }); else transfer(ctx.api, it, at, 'hb:' + i); ctx.soon(); } }, String(i + 1)))));
}
function splitter(ctx: Ctx, it: ItemInst, at: string, other: { key: string; n: string } | null): HTMLElement {
  let n = Math.max(1, it.n >> 1); const out = h('b', null, String(n)), r = h('input', { type: 'range', min: 1, max: it.n - 1, value: n, 'aria-label': ctx.L(['Adet', 'Amount']) }) as HTMLInputElement; r.oninput = () => { n = +r.value; out.textContent = String(n); }; const go = (to: string) => () => { ctx.menu.hide(); transfer(ctx.api, it, at, to, n); ctx.soon(); };
  return h('div.pn-split', null, h('div', null, h('small', null, ctx.L(['Böl', 'Split'])), r, out), h('div', null, other && other.key !== at && h('button', { onclick: go(other.key) }, ctx.L(['Aktar', 'Move'])), at !== 'ground' && other?.key !== 'ground' && h('button', { onclick: go('ground') }, ctx.L(['Bırak', 'Drop']))));
}
function rename(ctx: Ctx, it: ItemInst, pre: () => void): HTMLElement {
  const i = h('input', { type: 'text', maxlength: 32, placeholder: ctx.L(['Silaha ad ver', 'Name this weapon']), value: it.name ?? '' }) as HTMLInputElement; const ok = () => { pre(); ctx.api.cmd({ t: 'rename', uid: it.uid, name: i.value.trim() }); ctx.menu.hide(); ctx.soon(); };
  i.addEventListener('keydown', e => { if (e.key === 'Enter') { ok(); e.preventDefault(); } }); return h('div.pn-ren', null, i, h('button', { onclick: ok }, ctx.L(['Yaz', 'Save'])));
}
