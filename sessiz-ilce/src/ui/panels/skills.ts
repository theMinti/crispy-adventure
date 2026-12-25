// Beceriler: sicil kartı. Sol: gruplar; sağ: seçili beceri, yetenek seçimi; altta meslek, özellik, toplam çarpanlar.
import type { SkillId, T2 } from '../../core/types';
import { OCCS, PERK_LVLS, SKILLS, TRAITS, xpNeed, type Mods, type Perk, type SkillDef, type StatKey } from '../../data/skills';
import { STAT_N } from './words';
import { Sig, clamp01, fill, h, head, num, signed, type Ctx, type View } from './util';

const GROUP: Record<SkillDef['group'], T2> = { body: ['Beden', 'Body'], melee: ['Yakın dövüş', 'Melee'], gun: ['Ateşli silah', 'Firearms'], agility: ['Hareket', 'Movement'], craft: ['Zanaat', 'Trades'], survival: ['Hayatta kalma', 'Survival'] };
const MAX = 10;
export class SkillsView implements View {
  els: HTMLElement[]; private hd = h('div'); private list = h('div.pn-skl', { tabindex: 0, role: 'listbox' }); private det = h('div.pn-det'); private sel: SkillId | 'me' = 'strength'; private ask: { s: SkillId; p: Perk } | null = null; private first = true;
  constructor(private ctx: Ctx) {
    this.els = [h('section.pn-panel.pn-l.pn-wide.pn-skills.paper', null, this.hd, h('div.pn-two', null, this.list, this.det))]; const ids: (SkillId | 'me')[] = ['me', ...Object.keys(GROUP).flatMap(g => SKILLS.filter(s => s.group === g).map(s => s.id))];
    this.list.onclick = e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-id]'); if (b) { this.sel = b.dataset.id as SkillId; this.ask = null; this.render(); } };
    this.list.onkeydown = e => { if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; const i = ids.indexOf(this.sel); this.sel = ids[Math.max(0, Math.min(ids.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]; this.ask = null; this.render(); this.list.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); e.preventDefault(); e.stopPropagation(); };
  }
  opened(): void { if (this.first) { this.first = false; const s = SKILLS.find(s => this.open(s).length); if (s) this.sel = s.id; } this.ask = null; this.list.focus({ preventScroll: true }); }
  sig(): number { const p = this.ctx.api.sim.player, g = new Sig(); for (const s of SKILLS) { const k = p.skills[s.id]; g.n(k.lvl).n(Math.floor(k.xp)).n(k.mul).n(k.pts); for (const q of k.perks) g.s(q); } return g.v; }
  /** Seçilebilir perk kademeleri */
  private open(s: SkillDef): number[] { const k = this.ctx.api.sim.player.skills[s.id]; if (k.pts <= 0) return []; return PERK_LVLS.filter(l => k.lvl >= l && !s.perks.some(p => p.lvl === l && k.perks.includes(p.id))).slice(0, k.pts); }

  render(): void {
    const { api, L, lang: l } = this.ctx, p = api.sim.player; const pts = SKILLS.reduce((n, s) => n + this.open(s).length, 0); fill(this.hd, head(L(['Beceriler', 'Skills']), p.name, pts > 0 && h('span.tape.red', null, L([`${pts} yetenek seçilebilir`, pts > 1 ? `${pts} perks to choose` : '1 perk to choose'])))); const top = this.list.scrollTop, focus = document.activeElement === this.list;
    fill(this.list, h('div.pn-sk.me', { 'data-id': 'me', class: this.sel === 'me' ? 'on' : '', role: 'option' }, h('span', null, L(['Kişi dosyan', 'Your file'])), h('small', null, L(OCCS.find(o => o.id === p.occ)?.n ?? ['', '']))), Object.entries(GROUP).map(([g, n]) => [h('div.pn-sec', null, L(n)), SKILLS.filter(s => s.group === g).map(s => { const k = p.skills[s.id], o = this.open(s).length; return h('div.pn-sk', { 'data-id': s.id, class: this.sel === s.id ? 'on' : '', role: 'option' }, h('span', null, L(s.n), k.mul > 1 && h('em', { title: L(['Kitap çarpanı', 'Book multiplier']) }, '×' + num(k.mul, 2, l))), !!o && h('u', null, L(['seç', 'pick'])), dots(k.lvl, k.xp / xpNeed(k.lvl)), h('b', null, String(k.lvl))); })])); this.list.scrollTop = top; if (focus) this.list.focus({ preventScroll: true });
    if (this.sel === 'me') this.file(); else this.skill(SKILLS.find(s => s.id === this.sel)!);
  }
  private skill(s: SkillDef): void {
    const { api, L, lang: l } = this.ctx, k = api.sim.player.skills[s.id], need = xpNeed(k.lvl), open = this.open(s);
    const per = Object.entries(s.per).map(([m, v]) => modEl(m as StatKey, v!, k.lvl, l)); const tier = (lv: number) => { const two = s.perks.filter(q => q.lvl === lv), got = two.find(q => k.perks.includes(q.id)), can = open.includes(lv), locked = k.lvl < lv;
      return h('div.pn-tier', { class: got ? 'done' : can ? 'can' : 'lock' }, h('div.pn-tl', null, h('b', null, String(lv)), h('small', null, got ? L(['seçildi', 'chosen']) : can ? L(['birini seç', 'pick one']) : locked ? L([`${lv}. seviyede`, `at level ${lv}`]) : L(['puan yok', 'no point']))), two.map(q => { const mine = got === q, asking = this.ask?.p === q; return h('div.pn-perk', { class: mine ? 'mine' : got ? 'lost' : asking ? 'ask' : '' }, h('button', { disabled: !can, 'aria-pressed': String(mine), onclick: () => { this.ask = asking ? null : { s: s.id, p: q }; this.render(); } }, h('b', null, L(q.n)), h('span', null, L(q.d))), asking && h('div.pn-ask', null, h('p', null, L(['Geri alınamaz; diğeri kapanır.', 'This is permanent; the other one closes.'])), h('button.btn.main', { onclick: () => { api.cmd({ t: 'perk', skill: s.id, id: q.id }); this.ask = null; this.ctx.soon(); this.render(); } }, L([`${q.n[0]} yeteneğini al`, `Take ${q.n[1]}`])))); })); };
    fill(this.det, h('div.pn-skh', null, h('h3', null, L(s.n)), h('b', null, L([`Seviye ${k.lvl}`, `Level ${k.lvl}`]))), h('p.pn-desc', null, L(s.d)), k.lvl >= MAX ? h('p.pn-xp', null, L(['En üst seviye.', 'Highest level.'])) : h('div.pn-xpb', null, h('div.meter', null, h('i', { style: `width:${clamp01(k.xp / need) * 100}%` })), h('span', null, `${num(Math.floor(k.xp), 0)} / ${num(need, 0)}`), k.mul > 1 && h('em', null, L([`Okuduğun kitap: deneyim ×${num(k.mul, 2, l)}`, `Book you read: XP ×${num(k.mul, 2, l)}`]))),
      h('h4', null, L(['Her seviyede', 'Every level'])), h('ul.pn-per', null, per), h('h4', null, L(['Yetenekler', 'Perks'])), PERK_LVLS.map(tier));
  }
  private file(): void {
    const { api, L, lang: l } = this.ctx, p = api.sim.player, occ = OCCS.find(o => o.id === p.occ), tr = p.traits.map(t => TRAITS.find(x => x.id === t)).filter(Boolean) as typeof TRAITS; const keys = new Set<StatKey>(); const add = (m: Mods) => { for (const k in m) keys.add(k as StatKey); }; if (occ) add(occ.mods); tr.forEach(t => add(t.mods)); for (const s of SKILLS) { if (p.skills[s.id].lvl) add(s.per); for (const q of s.perks) if (p.skills[s.id].perks.includes(q.id)) add(q.mods); }
    const rows = [...keys].map(k => ({ k, v: api.stat(k) - 1 })).filter(r => STAT_N[r.k] && Math.abs(r.v) >= .005).sort((a, b) => b.v * STAT_N[b.k][2] - a.v * STAT_N[a.k][2]); const skl = (o?: Partial<Record<SkillId, number>>) => Object.entries(o ?? {}).map(([i, n]) => `+${n} ${L(SKILLS.find(s => s.id === i)!.n)}`).join(', ');
    fill(this.det, h('div.pn-skh', null, h('h3', null, p.name), h('b', null, L([`${p.days}. gün, ${p.kills} ölü`, `Day ${p.days}, ${p.kills} put down`]))), occ && h('div.pn-occ', null, h('b', null, L(occ.n)), h('p', null, L(occ.d)), h('small', null, [skl(occ.skills), ...Object.entries(occ.mods).map(([m, v]) => `${STAT_N[m as StatKey][l]} ${signed(v!, l)}`)].filter(Boolean).join(', '))),
      h('h4', null, L(['Özellikler', 'Traits'])), tr.length ? h('ul.pn-traits', null, tr.map(t => h('li', { class: t.pts < 0 ? 'up' : 'dn' }, h('b', null, L(t.n)), h('span', null, L(t.d))))) : h('p.pn-none', null, L(['Belirgin bir özelliğin yok.', 'Nothing remarkable.'])),
      h('h4', null, L(['Toplam etki (beceri, yetenek, meslek, özellik)', 'Total effect (skills, perks, trade, traits)'])), rows.length ? h('ul.pn-sum', null, rows.map(r => h('li', { class: r.v * STAT_N[r.k][2] > 0 ? 'up' : 'dn' }, h('span', null, STAT_N[r.k][l]), h('b', null, signed(r.v, l))))) : h('p.pn-none', null, L(['Henüz bir fark yok.', 'No effect yet.'])));
  }
}
function dots(lvl: number, f: number): HTMLElement { const o = h('div.pn-dots', { 'aria-hidden': 'true' }); for (let i = 0; i < MAX; i++) o.append(h('i', { class: PERK_LVLS.includes(i + 1) ? 'p' : '' }, i < lvl ? h('s', { style: 'width:100%' }) : i === lvl ? h('s.n', { style: `width:${clamp01(f) * 100}%` }) : null)); return o; }
function modEl(k: StatKey, v: number, lvl: number, l: 0 | 1): HTMLElement { const s = STAT_N[k]; return h('li', null, h('span', null, s[l]), h('b', null, signed(v, l)), h('small', null, lvl ? (l ? `now ${signed(v * lvl, l)}` : `şimdi ${signed(v * lvl, l)}`) : '')); }
