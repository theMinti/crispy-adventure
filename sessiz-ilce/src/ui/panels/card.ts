// Eşya kartı: ipucu içeriği ve eldekiyle/giyilenle karşılaştırma.
import type { ItemInst, T2 } from '../../core/types';
import { ITEMS, isGun, meleeOf, weight } from '../../data/items';
import { CALS, PARTS, PLATFORMS, SLOT_N, fits, gunStat, issues, type GunStat } from '../../data/weapons';
import { SKILLS } from '../../data/skills';
import { SALVAGE } from '../../data/recipes';
import { icon } from './icons';
import { carried } from './loc';
import { CAT_N, MODE_N, MTYPE_N, SLOT_NM, TOOL_N } from './words';
import { h, kg, lower, name, num, pct, meter, signed, type Ctx } from './util';

/** Satır: ad, değer, fark, artış iyi mi, farkın ondalığı */
type Row = [T2, string, number?, (1 | -1)?, number?];
const GUN_ROWS: [T2, (s: GunStat) => number, 1 | -1, number, T2][] = [
  [['Hasar', 'Damage'], s => s.dmg * s.pellets, 1, 0, ['', '']], [['Dağılım', 'Spread'], s => s.moa, -1, 1, [' MOA', ' MOA']], [['Geri tepme', 'Recoil'], s => s.recoil, -1, 2, ['', '']], [['Ergonomi', 'Ergonomics'], s => s.ergo, 1, 0, ['', '']], [['Etkili menzil', 'Effective range'], s => s.range, 1, 0, [' m', ' m']], [['Sesi duyulur', 'Heard from'], s => s.noise, -1, 0, [' m', ' m']], [['Güvenilirlik', 'Reliability'], s => s.rel * 100, 1, 1, ['', '%']], [['Atış hızı', 'Rate of fire'], s => s.rpm, 1, 0, ['/dk', '/min']], [['Doldurma', 'Reload'], s => s.reload, -1, 1, [' sn', ' s']],
];
function table(rows: Row[], l: 0 | 1): HTMLElement {
  return h('table.pn-ct', null, h('tbody', null, rows.map(([k, v, d, dir, dp]) => { const show = d !== undefined && Math.abs(d) >= .5 * 10 ** -(dp ?? 0); return h('tr', null, h('th', null, k[l]), h('td', null, v), h('td', { class: show ? (d! * (dir ?? 1) > 0 ? 'up' : 'dn') : '' }, show ? (d! > 0 ? '+' : '−') + num(Math.abs(d!), dp ?? 0, l) : '')); })));
}
type EffN = Record<string, [string, string, 1 | -1]>;
const MUL_N: EffN = { dmg: ['Hasar', 'Damage', 1], moa: ['Dağılım', 'Spread', -1], recoil: ['Geri tepme', 'Recoil', -1], rpm: ['Atış hızı', 'Fire rate', 1], range: ['Menzil', 'Range', 1], noise: ['Ses', 'Noise', -1], aimT: ['Nişan süresi', 'Aim time', -1], reload: ['Doldurma süresi', 'Reload time', -1], flash: ['Namlu alevi', 'Muzzle flash', -1], reach: ['Menzil', 'Reach', 1], swing: ['Vuruş süresi', 'Swing time', -1], end: ['Efor', 'Exertion', -1], dur: ['Ömür', 'Durability', 1], knock: ['Savurma', 'Knockback', 1], crit: ['Kritik', 'Critical', 1] };
const ADD_N: EffN = { ergo: ['Ergonomi', 'Ergonomics', 1], rel: ['Güvenilirlik', 'Reliability', 1] };
function effects(o: object | undefined, names: EffN, l: 0 | 1, val: (k: string, v: number) => [number, string]): HTMLElement[] { return Object.entries(o ?? {}).filter(([k, v]) => typeof v === 'number' && names[k]).map(([k, v]) => { const [d, s] = val(k, v as number); return h('span.pn-eff', { class: d * names[k][2] > 0 ? 'up' : 'dn' }, `${names[k][l]} ${s}`); }); }

/** Parçanın uyduğu platform adları (standart kurulum + başka parçaların açtığı yuvalar). */
const fitCache = new Map<string, T2[]>();
export function fitsWhere(part: string): T2[] {
  let r = fitCache.get(part); if (r) return r; r = []; const d = PARTS[part]; if (!d) return r;
  for (const P of Object.values(PLATFORMS)) {
    const g = { plat: P.id, parts: Object.fromEntries(Object.entries(P.std).map(([k, id]) => [k, { id: id!, cond: 1 }])), rounds: 0, chambered: false, jam: false, mode: 0, dirt: 0 };
    if (fits(g, part) || Object.values(PARTS).some(q => q.id !== part && q.gives?.[d.slot]?.includes(d.mount) && fits(g, q.id))) r.push(P.n);
  }
  fitCache.set(part, r); return r;
}
const short = (n: string) => n.replace(/ (gövdesi|receiver|frame|action|pump receiver)$/, '');
export const tone = (c: number) => c < .25 ? 'bad' : c < .5 ? 'warn' : '';

export function card(ctx: Ctx, it: ItemInst): HTMLElement {
  const l = ctx.lang, L = ctx.L, d = ITEMS[it.id], p = ctx.api.sim.player; if (!d) return h('div.pn-card.paper', null, it.id);
  const rows: Row[] = [], notes: HTMLElement[] = []; const note = (t: T2 | string, cls = '') => notes.push(h('p', { class: cls }, typeof t === 'string' ? t : t[l])); let cmp: ItemInst | undefined;
  if (isGun(it)) gunRows(); else if (d.cat !== 'throw' && (d.melee || it.gun)) meleeRows();
  if (d.wear) wearRows(); if (d.food) foodRows();
  if (d.med) { const m = d.med; if (m.bleed) rows.push([['Kanama durdurma', 'Stops bleeding'], pct(m.bleed, l)]); if (m.disinfect) rows.push([['Dezenfekte', 'Disinfects'], pct(m.disinfect, l)]); if (m.pain) rows.push([['Ağrı', 'Pain'], '−' + m.pain]); if (m.panic) rows.push([['Panik', 'Panic'], '−' + m.panic]); if (m.antibiotic) note(['Yara enfeksiyonuyla savaşır.', 'Fights wound infection.']); }
  if (d.book) { const b = d.book, s = SKILLS.find(x => x.id === b.skill), lv = p.skills[b.skill]?.lvl ?? 0, from = Math.max(0, b.max - 4); rows.push([['Beceri', 'Skill'], s ? L(s.n) : b.skill], [['Geçerli seviyeler', 'For levels'], `${from}–${b.max}`], [['Deneyim çarpanı', 'XP multiplier'], '×' + num(b.mul, 2, l)]); if (lv > b.max) note([`Seviyen ${lv}. Bu kitap sana bir şey katmaz.`, `You are level ${lv}. This book has nothing for you.`], 'warn'); else if (lv < from) note([`Seviyen ${lv}. Henüz ağır gelir.`, `You are level ${lv}. Too advanced for now.`], 'warn'); else note([`Seviyen ${lv}. Tam sana göre.`, `You are level ${lv}. Just right.`], 'ok'); }
  if (d.id.startsWith('mag_') && d.tags?.includes('recipe')) note(p.recipes.includes(d.id) ? ['Okudun; tarifleri biliyorsun.', 'Read; you know its recipes.'] : ['Okuyunca yeni tarifler açar.', 'Reading it unlocks recipes.']);
  if (d.ammo) { const c = CALS[d.ammo.cal]; rows.push([['Kalibre', 'Calibre'], c.n[l]], [['Hasar', 'Damage'], c.pellets > 1 ? `${c.dmg}×${c.pellets}` : String(c.dmg)], [['Sesi duyulur', 'Heard from'], c.noise + ' m']); }
  if (d.mag) rows.push([['Kalibre', 'Calibre'], CALS[d.mag.cal].n[l]], [['İçinde', 'Holds'], `${Math.round(it.fill ?? 0)} / ${d.mag.cap}`]);
  if (PARTS[it.id]) partRows();
  if (d.throwable) rows.push([['Etki yarıçapı', 'Radius'], d.throwable.radius + ' m']);
  if (d.light) { rows.push([['Işık', 'Light'], num(d.light.r, 1, l) + ' m']); if (d.light.battery) rows.push([['Kalan', 'Remaining'], `${num((it.fill ?? 0) * d.light.battery, 1, l)} ${l ? 'h' : 'saat'}`]); }
  if (d.tags?.some(t => t === 'vessel' || t === 'fuelcan')) rows.push([['Doluluk', 'Filled'], pct(it.fill ?? 0, l)]);
  if (d.tags?.includes('haft')) note(it.gun?.parts.head ? ['Tezgâhta başlık, bağ ve sargı değiştirilebilir.', 'Swap head, binding and wrap at the bench.'] : ['Çıplak sap. Tezgâhta başlık tak.', 'Bare haft. Fit a head at the bench.']);
  const tools = (d.tags ?? []).filter(t => TOOL_N[t]).map(t => L(TOOL_N[t])); if (tools.length && d.cat !== 'gun') note(L(['Alet olarak: ', 'Works as: ']) + lower(tools.join(', '), l));
  const sv = SALVAGE[it.id]; if (sv) note(L(['Sökünce: ', 'Salvages into: ']) + sv.map(([i, n]) => `${n} ${lower(ITEMS[i].n[l], l)}`).join(', '));

  return h('div.pn-card.paper', null,
    h('div.pn-card-h', null, icon(it, 52, 'pn-ico big'), h('div', null, h('h3', null, name(it, l)), h('p.typed', null, `${L(CAT_N[d.cat])}, ${kg(weight(it), l)} kg${it.n > 1 ? `, ${it.n} ${l ? 'pcs' : 'adet'}` : ''}`))),
    !!(it.gun || d.melee || d.wear || PARTS[it.id]) && h('div.pn-cond', null, h('span', null, L(['Durum', 'Condition'])), meter(it.cond, tone(it.cond)), h('b', null, pct(it.cond, l))),
    d.d && h('p.pn-desc', null, L(d.d)), rows.length > 0 && table(rows, l), cmp && h('p.pn-cmp', null, L(['Fark şuna göre: ', 'Compared with: ']) + name(cmp, l)), notes.length > 0 && h('div.pn-notes', null, notes));

  function gunRows(): void {
    const g = it.gun!, s = gunStat(g), o = isGun(p.right) && p.right.uid !== it.uid ? gunStat(p.right.gun) : null; if (o) cmp = p.right;
    rows.push([['Kalibre', 'Calibre'], CALS[s.cal].n[l]], [['Dolu', 'Loaded'], `${g.rounds}${g.chambered ? '+1' : ''} / ${s.cap}`], [['Atış', 'Fire'], s.modes.map(m => L(MODE_N[m] ?? [m, m])).join(', ')]);
    for (const [n, f, dir, dp, u] of GUN_ROWS) { const v = f(s); rows.push([n, (n[1] === 'Damage' && s.pellets > 1 ? `${num(s.dmg, 0, l)}×${s.pellets}` : (n[1] === 'Reliability' && !l ? '%' : '') + num(v, dp, l)) + u[l], o ? v - f(o) : undefined, dir, dp]); }
    if (s.bay) rows.push([['Süngü', 'Bayonet'], num(s.bay, 0, l)]); for (const b of issues(g)) note(b, 'bad'); if (g.jam) note(['Tutukluk yapmış. Doldurunca gider.', 'Jammed. Reloading clears it.'], 'bad'); if (g.dirt > .35) note(['Kirli; daha sık tutukluk yapar.', 'Dirty. It will jam more often.'], 'warn');
  }
  function meleeRows(): void {
    const m = meleeOf(it)!, o = p.right && p.right.uid !== it.uid ? meleeOf(p.right) : null; if (o) cmp = p.right; const av = (x: { dmg: [number, number] }) => (x.dmg[0] + x.dmg[1]) / 2;
    rows.push([['Tür', 'Type'], L(MTYPE_N[m.type]) + (m.two ? L([', çift el', ', two-handed']) : '')], [['Hasar', 'Damage'], `${num(m.dmg[0], 0)}–${num(m.dmg[1], 0)}`, o ? av(m) - av(o) : undefined, 1, 0], [['Menzil', 'Reach'], num(m.reach, 2, l) + ' m', o ? m.reach - o.reach : undefined, 1, 2], [['Vuruş süresi', 'Swing time'], num(m.swing, 2, l) + L([' sn', ' s']), o ? m.swing - o.swing : undefined, -1, 2], [['Efor', 'Exertion'], num(m.end, 1, l), o ? m.end - o.end : undefined, -1, 1], [['Kritik', 'Critical'], pct(m.crit ?? 0, l), o ? ((m.crit ?? 0) - (o.crit ?? 0)) * 100 : undefined, 1, 0], [['Savurma', 'Knockback'], num(m.knock, 1, l), o ? m.knock - o.knock : undefined, 1, 1], [['Kalan ömür', 'Hits left'], num(m.dur * it.cond, 0) + L([' vuruş', '']), o ? m.dur * it.cond - o.dur * p.right!.cond : undefined, 1, 0]);
    if (it.gun?.parts.head && !it.gun.parts.bind) note(['Başlık bağsız: yarı ömür.', 'Head not bound: half the lifespan.'], 'warn');
  }
  function wearRows(): void {
    const q = d.wear!, wear = p.worn[q.slot], o = wear && wear.uid !== it.uid ? ITEMS[wear.id]?.wear : undefined; if (o) cmp = wear; const c = .5 + .5 * it.cond, oc = wear ? .5 + .5 * wear.cond : 1; rows.push([['Yer', 'Slot'], L(SLOT_NM[q.slot])]);
    const R = (n: T2, a: number | undefined, b: number | undefined, dir: 1 | -1, f: (x: number) => string, k = 1) => { if (a || b) rows.push([n, f(a ?? 0), o ? ((a ?? 0) - (b ?? 0)) * k : undefined, dir, 0]); }; const P100 = (x: number) => pct(x / 100, l), P1 = (x: number) => pct(x, l);
    R(['Isırık koruması', 'Bite protection'], q.bite * c, o && o.bite * oc, 1, P100); R(['Çizik koruması', 'Scratch protection'], q.scratch * c, o && o.scratch * oc, 1, P100); R(['Kurşun koruması', 'Bullet protection'], q.bullet, o?.bullet, 1, P100); R(['Isı', 'Warmth'], q.warm, o?.warm, 1, x => num(x, 0)); R(['Yağmur', 'Rain'], q.rain, o?.rain, 1, P1, 100); R(['Yavaşlatma', 'Slows you'], q.slow, o?.slow, -1, P1, 100); R(['İçine alır', 'Holds'], q.cap, o?.cap, 1, x => num(x, 0) + ' kg'); R(['Yük hafifletme', 'Eases load'], q.carry, o?.carry, 1, P1, 100);
    if ((it.blood ?? 0) > .3) note(['Kan bulaşmış.', 'Blood-stained.'], 'warn');
  }
  function foodRows(): void {
    const f = d.food!, days = f.days, a = it.age ?? 0, k = days && a > days ? .35 : days && a > days * .6 ? .75 : 1; if (f.hunger) rows.push([['Açlık', 'Hunger'], '−' + num(f.hunger * k, 0)]); if (f.thirst) rows.push([['Susuzluk', 'Thirst'], (f.thirst > 0 ? '−' : '+') + num(Math.abs(f.thirst), 0)]); if (f.mood) rows.push([['Moral', 'Mood'], (f.mood > 0 ? '+' : '−') + num(Math.abs(f.mood), 0)]);
    if (days) { const left = days - a, n = num(Math.max(left, .1), left < 1 ? 1 : 0, l); if (left < 0) note(['Bozulmuş. Hasta eder.', 'Rotten. It will make you sick.'], 'bad'); else if (left < days * .4) note([`Bayat. ${n} gün sonra bozulur.`, `Stale. Rots in ${n} days.`], 'warn'); else note([`Taze. ${n} gün dayanır.`, `Fresh. Keeps ${n} days.`], 'ok'); } else if (f.can) note(['Konserve; bozulmaz. Açacak ya da bıçak ister.', 'Canned; never spoils. Needs an opener or a knife.']);
    if (f.raw) note(['Çiğ. Pişirmeden yeme.', 'Raw. Cook it first.'], 'warn'); if (f.poison) note([`Zehirleme olasılığı ${pct(f.poison, l)}.`, `${pct(f.poison, l)} chance of poisoning.`], 'bad');
  }
  function partRows(): void {
    const P = PARTS[it.id]; rows.push([['Yuva', 'Slot'], L(SLOT_N[P.slot])]); if (P.cal && !d.mag) rows.push([['Kalibre', 'Calibre'], CALS[P.cal].n[l]]); if (P.len) rows.push([['Namlu boyu', 'Barrel length'], P.len + ' mm']); if (P.zoom) rows.push([['Büyütme', 'Zoom'], num(P.zoom, 2, l) + '×']); if (P.modes) rows.push([['Atış', 'Fire'], P.modes.map(m => L(MODE_N[m] ?? [m, m])).join(', ')]);
    if (P.skill || P.tool) rows.push([['Takmak için', 'To fit'], [P.tool ? L(TOOL_N[P.tool] ?? [P.tool, P.tool]) : '', P.skill ? L(['Silah ustalığı ', 'Gunsmithing ']) + P.skill : ''].filter(Boolean).join(', ')]);
    const mul = (_: string, v: number): [number, string] => [v - 1, signed(v - 1, l)]; const ef = [...effects(P.mul, MUL_N, l, mul), ...effects(P.add, ADD_N, l, (k, v) => { const x = k === 'rel' ? v * 100 : v; return [x, (x > 0 ? '+' : '−') + num(Math.abs(x), 1, l)]; }), ...effects(P.m, MUL_N, l, (k, v) => k === 'crit' ? [v, signed(v, l)] : mul(k, v))]; if (ef.length) notes.push(h('div.pn-effs', null, ef));
    const where = fitsWhere(it.id); note(L(['Uyar: ', 'Fits: ']) + (where.length ? where.map(n => short(n[l])).join(', ') : L(['yalnız özel ara parçayla', 'only with a special adapter'])));
    const mine = carried(p).filter(c => c.it.gun && fits(c.it.gun, it.id)); if (mine.length) note(L(['Sendekilere uyuyor: ', 'Fits yours: ']) + mine.map(m => name(m.it, l)).join('; '), 'ok');
  }
}
