// Üretim: solda tarif listesi (yapılabilenler önce), sağda iş emri kartı.
import type { T2 } from '../../core/types';
import { ITEMS } from '../../data/items';
import { RECIPES, type Recipe } from '../../data/recipes';
import { SKILLS } from '../../data/skills';
import { icon } from './icons';
import { NEAR_N, RCAT_N, TOOL_N } from './words';
import { carried } from './loc';
import { Sig, clamp01, defName, fill, fold, h, head, num, text, type Ctx, type View } from './util';

type Can = ReturnType<Ctx['api']['canCraft']>;
export const skillN = (id: string): T2 => SKILLS.find(s => s.id === id)?.n ?? [id, id];
const rname = (r: Recipe, l: 0 | 1) => r.n?.[l] ?? defName(r.out[0][0], l);
/** Koşul satırı: ✓/✗ damgası yerine dolu/boş kutu */
export const req = (ok: boolean, label: string, val = '') => h('li.pn-req', { class: ok ? 'ok' : 'no' }, h('i', { 'aria-hidden': 'true' }), h('span', null, label), !!val && h('b', null, val));

export class CraftView implements View {
  els: HTMLElement[]; private hd = h('div'); private cats = h('div.pn-cats'); private list = h('div.pn-rl', { tabindex: 0, role: 'listbox' }); private det = h('div.pn-det'); private cat = 'all'; private sel = ''; private n = 1; private q = ''; private onlyOk = false; private search: HTMLInputElement; private can = new Map<string, Can>(); private order: Recipe[] = []; private bar: HTMLElement | null = null; private barT: HTMLElement | null = null; private okBox: HTMLInputElement; private okL = h('span');
  constructor(private ctx: Ctx) {
    this.search = h('input.pn-search', { type: 'text', spellcheck: 'false', oninput: () => { this.q = fold(this.search.value.trim()); this.render(); } }) as HTMLInputElement; this.okBox = h('input', { type: 'checkbox', onchange: () => { this.onlyOk = this.okBox.checked; this.render(); } }) as HTMLInputElement;
    this.els = [h('section.pn-panel.pn-l.pn-wide.paper', null, this.hd, this.cats, h('div.pn-two', null, h('div.pn-col', null, h('div.pn-tools', null, this.search, h('label.pn-chk', null, this.okBox, this.okL)), this.list), this.det))];
    this.list.onclick = e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-id]'); if (b) { this.sel = b.dataset.id!; this.n = 1; this.render(); } }; this.list.ondblclick = () => this.make();
    this.list.onkeydown = e => { const i = this.order.findIndex(r => r.id === this.sel); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const r = this.order[Math.max(0, Math.min(this.order.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]; if (r) { this.sel = r.id; this.n = 1; this.render(); this.list.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); } } else if (e.key === 'Enter') this.make(); else return; e.preventDefault(); e.stopPropagation(); };
  }
  relabel(): void { this.search.placeholder = this.ctx.L(['Tarif ya da malzeme ara', 'Search recipe or material']); this.okL.textContent = this.ctx.L(['Yalnız hazır olanlar', 'Ready only']); }
  opened(): void { this.list.focus({ preventScroll: true }); }
  sig(): number { const g = new Sig(), { api } = this.ctx; for (const r of RECIPES) { const c = api.canCraft(r.id); this.can.set(r.id, c); g.n(c.ok ? 1 : 0).n(c.known ? 1 : 0).s(c.near).s(c.skill?.id); for (const m of c.missing) g.n(m.have); for (const t of c.tool ?? []) g.s(t); } for (const { it } of carried(api.sim.player)) g.s(it.id).n(it.n); g.s(api.sim.player.task?.name[0]); return g.v; }
  private have(r: Recipe): number { let m = 99; for (const [id, n] of r.need) m = Math.min(m, Math.floor(this.ctx.api.count(id) / n)); for (const [ids, n] of r.any ?? []) m = Math.min(m, Math.floor(ids.reduce((s, i) => s + this.ctx.api.count(i), 0) / n)); return m === 99 ? 1 : m; }
  private anyOk(r: Recipe): boolean { return (r.any ?? []).every(([ids, n]) => ids.reduce((s, i) => s + this.ctx.api.count(i), 0) >= n); }
  private lacks(r: Recipe): number { return r.need.filter(([i, n]) => this.ctx.api.count(i) < n).length + (this.anyOk(r) ? 0 : 1); }
  private ok(r: Recipe): boolean { return !!this.can.get(r.id)?.ok && this.anyOk(r); }
  private make(): void { const r = RECIPES.find(x => x.id === this.sel); if (!r || !this.ok(r)) return; this.ctx.api.cmd({ t: 'craft', id: r.id, n: this.n }); this.ctx.soon(); }

  render(): void {
    const { L, lang: l } = this.ctx; if (!this.can.size) this.sig(); const score = (r: Recipe) => { const c = this.can.get(r.id)!; return this.ok(r) ? 0 : !c.known ? 1000 : 10 + this.lacks(r) * 4 + (c.skill ? 20 : 0) + (c.tool?.length ?? 0) * 3 + (c.near ? 2 : 0); };
    const cnt: Record<string, number> = { all: 0 }; for (const r of RECIPES) if (this.ok(r)) { cnt.all++; cnt[r.cat] = (cnt[r.cat] ?? 0) + 1; }
    fill(this.hd, head(L(['Üretim', 'Crafting']), cnt.all ? L([`${cnt.all} iş yapılabilir`, `${cnt.all} ready to make`]) : L(['Şu an eksiksiz tarif yok', 'Nothing is ready right now'])));
    const cb = (k: string, n: T2) => h('button', { class: this.cat === k ? 'on' : '', onclick: () => { this.cat = k; this.render(); } }, L(n), !!cnt[k] && h('small', null, String(cnt[k]))); fill(this.cats, cb('all', ['Hepsi', 'All']), Object.keys(RCAT_N).map(k => cb(k, RCAT_N[k])));
    let a = RECIPES.filter(r => this.cat === 'all' || r.cat === this.cat); if (this.onlyOk) a = a.filter(r => this.ok(r)); if (this.q) a = a.filter(r => { const c = this.can.get(r.id)!; return c.known && (fold(rname(r, l)).includes(this.q) || r.need.some(([i]) => fold(defName(i, l)).includes(this.q)) || (r.any ?? []).some(([ids]) => ids.some(i => fold(defName(i, l)).includes(this.q)))); });
    a = a.map(r => [r, score(r)] as const).sort((x, y) => x[1] - y[1] || rname(x[0], l).localeCompare(rname(y[0], l), l ? 'en' : 'tr')).map(x => x[0]); this.order = a; if (!a.some(r => r.id === this.sel)) { this.sel = a[0]?.id ?? ''; this.n = 1; }
    const top = this.list.scrollTop; let sec = -1; const kids: HTMLElement[] = []; for (const r of a) { const c = this.can.get(r.id)!, s = this.ok(r) ? 0 : c.known ? 1 : 2; if (s !== sec) { sec = s; kids.push(h('div.pn-sec', null, L(s === 0 ? ['Hazır', 'Ready'] : s === 1 ? ['Eksiği var', 'Something missing'] : ['Tarifi bilinmiyor', 'Recipe unknown']))); } kids.push(this.row(r, c, s, l)); }
    fill(this.list, kids.length ? kids : h('div.pn-empty', null, L(['Bu aramada tarif yok.', 'No recipe matches.']))); this.list.scrollTop = top; this.detail(l);
  }
  private row(r: Recipe, c: Can, s: number, l: 0 | 1): HTMLElement {
    const { L } = this.ctx; if (s === 2) return h('div.pn-r', { 'data-id': r.id, class: 'unk' + (r.id === this.sel ? ' on' : ''), role: 'option' }, h('span.pn-ico.pn-q0', null, '?'), h('span.pn-redact', { 'aria-label': L(['Bilinmeyen tarif', 'Unknown recipe']), style: `width:${50 + rname(r, 0).length * 5 % 70}%` }), h('small', null, L(RCAT_N[r.cat])));
    const lack = this.lacks(r) + (c.tool?.length ?? 0) + (c.near ? 1 : 0) + (c.skill ? 1 : 0); return h('div.pn-r', { 'data-id': r.id, class: (s ? 'miss' : '') + (r.id === this.sel ? ' on' : ''), role: 'option' }, icon(r.out[0][0], 26), h('span', null, rname(r, l) + (r.out[0][1] > 1 ? ` ×${r.out[0][1]}` : '')), s ? h('small', null, c.skill && lack === 1 ? L(['beceri', 'skill']) : L([`${lack} eksik`, `${lack} missing`])) : h('small.ok', null, `×${this.have(r)}`));
  }
  private detail(l: 0 | 1): void {
    const { api, L } = this.ctx, r = RECIPES.find(x => x.id === this.sel); this.bar = null; if (!r) { fill(this.det); return; } const c = this.can.get(r.id)!, p = api.sim.player;
    if (!c.known) { fill(this.det, h('div.pn-det-h', null, h('span.pn-ico.big.pn-q0', null, '?'), h('div', null, h('h3', null, L(['Bilinmeyen tarif', 'Unknown recipe'])), h('p.typed', null, L(RCAT_N[r.cat])))), h('p', null, L(['Bu işin nasıl yapıldığını bir yerde okuman gerek.', 'You need to read how this is done somewhere.'])), r.learn && h('div.pn-learn', null, icon(r.learn, 34), h('div', null, h('b', null, defName(r.learn, l)), h('small', null, api.count(r.learn) ? L(['Yanında var. Envanterden oku.', 'You have it. Read it from the inventory.']) : L(['Kitaplık, posta kutusu ve ofislerde aranır.', 'Try bookshelves, postboxes and offices.']))))); this.task(); return; }
    const max = Math.max(1, Math.min(20, this.have(r))); this.n = Math.min(this.n, max); const ok = this.ok(r), k = this.n, step = (d: number) => () => { this.n = Math.max(1, Math.min(max, this.n + d)); this.render(); };
    const out = r.out.filter(([i]) => !r.need.some(([q, n]) => q === i && n <= (r.out.find(o => o[0] === i)?.[1] ?? 0)));
    fill(this.det, h('div.pn-det-h', null, icon(r.out[0][0], 52, 'pn-ico big'), h('div', null, h('h3', null, rname(r, l)), h('p.typed', null, `${L(RCAT_N[r.cat])}, ${num(r.time * k, 0)} ${L(['sn', 's'])}`))), ITEMS[r.out[0][0]]?.d && h('p.pn-desc', null, L(ITEMS[r.out[0][0]].d!)),
      h('h4', null, L(['Harcanacak', 'Uses up'])), h('ul', null, r.need.map(([i, n]) => { const have = api.count(i), keep = r.out.some(o => o[0] === i && o[1] >= n); return keep ? req(have >= n, defName(i, l), L(['geri kalır', 'not used up'])) : req(have >= n * k, defName(i, l), `${have} / ${n * k}`); }), (r.any ?? []).map(([ids, n]) => { const have = ids.reduce((s, i) => s + api.count(i), 0); return req(have >= n * k, ids.map(i => defName(i, l)).join(L([' ya da ', ' or '])), `${have} / ${n * k}`); })),
      !!(r.tools?.length || r.near || r.skill) && h('h4', null, L(['Koşullar', 'Conditions'])), h('ul', null, (r.tools ?? []).map(t => req(!c.tool?.includes(t), L(TOOL_N[t] ?? [t, t]), L(['alet', 'tool']))), r.near && req(!c.near, L(NEAR_N[r.near]), L(['yakında', 'nearby'])), r.skill && req(!c.skill, L(skillN(r.skill[0])), `${p.skills[r.skill[0]].lvl} / ${r.skill[1]}`)),
      h('h4', null, L(['Çıkan', 'Makes'])), h('ul.pn-out', null, (out.length ? out : r.out.slice(0, 1)).map(([i, n]) => h('li', null, icon(i, 24), h('span', null, defName(i, l)), h('b', null, `×${n * k}`)))), h('p.pn-xp', null, `+${num(r.xp[1] * k, 0)} ${L(['deneyim', 'XP'])}, ${L(skillN(r.xp[0]))}`),
      h('div.pn-go', null, h('div.pn-step', null, h('button', { onclick: step(-1), disabled: k <= 1, 'aria-label': L(['Azalt', 'Fewer']) }, '−'), h('b', null, String(k)), h('button', { onclick: step(1), disabled: k >= max || !ok, 'aria-label': L(['Artır', 'More']) }, '+'), h('button.t', { onclick: step(99), disabled: k >= max || !ok }, L(['En çok', 'Max']))), h('button.btn.main', { onclick: () => this.make(), disabled: !ok || !!p.task }, k > 1 ? L([`${k} kez üret`, `Make ${k} times`]) : L(['Üret', 'Make']))));
    this.task();
  }
  private task(): void { const t = this.ctx.api.sim.player.task; if (!t) return; const i = h('i'); this.barT = h('span', null, this.ctx.L(t.name)); this.det.append(h('div.pn-task', null, this.barT, h('div.meter', null, i), h('button.btn', { onclick: () => { this.ctx.api.cmd({ t: 'cancel' }); this.ctx.soon(); } }, this.ctx.L(['Vazgeç', 'Cancel'])))); this.bar = i; this.tick(); }
  tick(): void { const t = this.ctx.api.sim.player.task; if (this.bar && t) { this.bar.style.width = clamp01(t.t / (t.dur || 1)) * 100 + '%'; if (this.barT) text(this.barT, `${this.ctx.L(t.name)}, ${num(Math.max(0, t.dur - t.t), 0)} ${this.ctx.L(['sn', 's'])}`); } }
}
