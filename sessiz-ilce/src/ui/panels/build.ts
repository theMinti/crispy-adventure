// İnşa: keşif cetveli. Seçince hayalet açılır, panel şeride küçülür.
import type { T2 } from '../../core/types';
import { hasTag } from '../../data/items';
import { BUILDABLES } from '../../data/props';
import { carried } from './loc';
import { req, skillN } from './craft';
import { svg } from './figure';
import { TOOL_N } from './words';
import { Sig, clamp01, defName, fill, h, head, num, text, type Ctx, type View } from './util';

type B = typeof BUILDABLES[number];
/** 32×32 krokiler (bu proje için çizildi) */
const SKETCH: Record<string, string> = {
  w_stick: 'M6 27V6M12 27V4M18 27V6M24 27V5M4 11l24 2M4 21l24-2', w_plank: 'M4 5h24v6H4zM4 11h24v6H4zM4 17h24v6H4zM8 5v22M24 5v22', w_metal: 'M4 5h24v22H4zM8 5v22M12 5v22M16 5v22M20 5v22M24 5v22', d_plank: 'M8 3h16v26H8zM8 9h16M8 23h16M20 16h1M13 3v26', f_plank: 'M4 13h24v4H4zM4 20h24v4H4zM8 10v18M24 10v18', fl_plank: 'M3 20l12-7 14 5-12 8zM7 17.700l14 5.300M11 15.500l14 5',
  crate: 'M5 11l11-5 11 5v12l-11 5-11-5zM5 11l11 5 11-5M16 16v12', rain: 'M8 9c0-3 16-3 16 0v15c0 4-16 4-16 0zM8 9c0 3 16 3 16 0M8 14c0 3 16 3 16 0M8 20c0 3 16 3 16 0', campfire: 'M6 27l20-6M6 21l20 6M16 20c-6-3-4-8 0-14 0 5 6 7 3 12-1 2-2 2-3 2z', spikes: 'M4 27L12 8l3 19M12 27l8-20 3 20M20 27l6-14 3 14', bed: 'M3 22l8-9h17l-5 9zM3 22v4h20v-4M28 13v4l-5 9M11 13l3 4h-6', workbench: 'M3 11h26v4H3zM6 15v13M26 15v13M6 22h20M20 11V7h5v4', reload: 'M5 24h22v4H5zM13 24V8h6v16M16 8V4l9-1M11 13h10', lamp: 'M16 13v9M16 22l-7 7M16 22l7 7M16 22v7M9 4h14v9H9zM12 4v9M20 4v9', generator: 'M4 10h24v15H4zM8 10V6h16v4M8 14h8v6H8zM20 14v6M24 14v6M7 25v3M25 25v3', sandbags: 'M3 21c0-4 13-4 13 0s-13 4-13 0zM16 21c0-4 13-4 13 0s-13 4-13 0zM9 14c0-4 13-4 13 0s-13 4-13 0z', planter: 'M4 18h24v9H4zM10 18c0-4-3-5-5-6M10 18c0-5 1-8 3-9M20 18c0-5-1-7-3-8M20 18c0-4 3-5 6-6', alarmcan: 'M3 8c8 5 18 5 26 0M9 11v4M7 15h5v7H7zM17 12v4M15 16h5v7h-5zM24 10v4M22 14h5v7h-5z',
};
const KIND: Record<string, T2> = { edge: ['Duvar ve kapı', 'Walls and doors'], floor: ['Zemin', 'Floors'], prop: ['Eşya ve düzenek', 'Furniture and devices'] };
export class BuildView implements View {
  els: HTMLElement[]; private hd = h('div'); private list = h('div.pn-bl-list', { tabindex: 0, role: 'listbox' }); private det = h('div.pn-det'); private panel: HTMLElement; private strip = h('section.pn-panel.pn-l.pn-strip.paper', { hidden: true }); private sel = BUILDABLES[0].id; private placing: string | null = null; private bar: HTMLElement | null = null; private stripT: HTMLElement | null = null;
  constructor(private ctx: Ctx) {
    this.panel = h('section.pn-panel.pn-l.pn-wide.paper', null, this.hd, h('div.pn-two', null, this.list, this.det)); this.els = [this.panel, this.strip]; const flat = Object.keys(KIND).flatMap(k => BUILDABLES.filter(b => b.kind === k));
    this.list.onclick = e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-id]'); if (b) { this.sel = b.dataset.id!; this.render(); } }; this.list.ondblclick = () => this.start();
    this.list.onkeydown = e => { if (e.key === 'Enter') this.start(); else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const i = flat.findIndex(b => b.id === this.sel); this.sel = flat[Math.max(0, Math.min(flat.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))].id; this.render(); this.list.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); } else return; e.preventDefault(); e.stopPropagation(); };
  }
  opened(): void { this.stop(false); if (!this.check(BUILDABLES.find(b => b.id === this.sel)!).ok) this.sel = BUILDABLES.find(b => this.check(b).ok)?.id ?? this.sel; this.list.focus({ preventScroll: true }); } closed(): void { this.stop(false); }
  sig(): number { const { api } = this.ctx, p = api.sim.player, g = new Sig(); for (const b of BUILDABLES) for (const [i] of b.need) g.n(api.count(i)); for (const { it } of carried(p)) g.s(it.id); g.n(p.skills.carpentry.lvl).n(p.skills.metalwork.lvl).n(p.skills.electrical.lvl).s(p.task?.name[0]); return g.v; }
  private check(b: B): { ok: boolean; tools: Set<string>; skill: boolean; mats: number } { const { api } = this.ctx, mine = carried(api.sim.player), tools = new Set(b.tools.filter(t => mine.some(c => hasTag(c.it, t)))), skill = api.sim.player.skills[b.skill[0]].lvl >= b.skill[1], mats = b.need.filter(([i, n]) => api.count(i) < n).length; return { ok: !mats && skill && tools.size === b.tools.length, tools, skill, mats }; }
  /** Oyun hayaleti sağ tık ya da Esc ile bırakır ve panele haber vermez; şerit aynı girdiyi izler, oyunun işi bitince kapanır. */
  private off = (e: Event): void => { if ((e as PointerEvent).button === 2 || (e as KeyboardEvent).code === 'Escape') setTimeout(() => this.placing && this.stop()); };
  private watch(on: boolean): void { for (const t of ['pointerdown', 'keydown']) on ? addEventListener(t, this.off, true) : removeEventListener(t, this.off, true); }
  private start(): void { const b = BUILDABLES.find(x => x.id === this.sel)!; if (!this.check(b).ok) return; this.placing = b.id; this.ctx.api.setBuildGhost(b.id); if (!this.placing) return; /* oyun dar ekranda paneli kapattı */ this.watch(true); this.panel.hidden = true; this.strip.hidden = false; this.ctx.tip.hide(); (document.activeElement as HTMLElement | null)?.blur(); this.render(); }
  stop(render = true): void { this.watch(false); if (this.placing) { this.placing = null; this.ctx.api.setBuildGhost(null); } this.panel.hidden = false; this.strip.hidden = true; if (render) this.render(); }
  get isPlacing() { return !!this.placing; }
  render(): void {
    const { api, L, lang: l } = this.ctx, p = api.sim.player; if (this.placing) { this.drawStrip(l); return; } const st = new Map(BUILDABLES.map(b => [b.id, this.check(b)])), n = [...st.values()].filter(s => s.ok).length;
    fill(this.hd, head(L(['İnşa', 'Build']), n ? L([`${n} yapıya malzemen yetiyor`, `Enough for ${n} structures`]) : L(['Hiçbirine malzemen yetmiyor', 'Not enough for any yet']))); const top = this.list.scrollTop;
    fill(this.list, Object.keys(KIND).map(k => [h('div.pn-sec', null, L(KIND[k])), BUILDABLES.filter(b => b.kind === k).map(b => { const s = st.get(b.id)!; return h('div.pn-r', { 'data-id': b.id, role: 'option', class: (s.ok ? '' : 'miss') + (this.sel === b.id ? ' on' : '') }, sketch(b.id), h('span', null, L(b.n)), s.ok ? h('small.ok', null, L(['hazır', 'ready'])) : h('small', null, !s.skill ? L(['beceri', 'skill']) : s.mats ? L(['malzeme', 'material']) : L(['alet', 'tool']))); })])); this.list.scrollTop = top;
    const b = BUILDABLES.find(x => x.id === this.sel)!, s = st.get(b.id)!; fill(this.det, h('div.pn-det-h', null, sketch(b.id, 'big'), h('div', null, h('h3', null, L(b.n)), h('p.typed', null, `${L(['Dayanım', 'Strength'])} ${num(b.hp * api.stat('build_hp'), 0)}, ${b.time} ${L(['sn', 's'])}`))),
      h('h4', null, L(['Malzeme', 'Materials'])), h('ul', null, b.need.map(([i, q]) => req(api.count(i) >= q, defName(i, l), `${api.count(i)} / ${q}`))), h('h4', null, L(['Koşullar', 'Conditions'])), h('ul', null, b.tools.map(t => req(s.tools.has(t), L(TOOL_N[t] ?? [t, t]), L(['alet', 'tool']))), req(s.skill, L(skillN(b.skill[0])), `${p.skills[b.skill[0]].lvl} / ${b.skill[1]}`)), h('p.pn-xp', null, `+${b.xp} ${L(['deneyim', 'XP'])}, ${L(skillN(b.skill[0]))}`),
      h('div.pn-go', null, h('button.btn.main', { disabled: !s.ok, onclick: () => this.start() }, L(['Yerini seç', 'Choose a spot']))));
  }
  private drawStrip(l: 0 | 1): void {
    const { api, L } = this.ctx, b = BUILDABLES.find(x => x.id === this.placing)!, s = this.check(b), i = h('i'); this.bar = i; this.stripT = h('small');
    fill(this.strip, h('div.pn-det-h', null, sketch(b.id), h('div', null, h('h3', null, L(b.n)), h('p.typed', null, b.need.map(([q, n]) => `${defName(q, l)} ${api.count(q)}/${n}`).join(', ')))), !s.ok && h('p.bad', null, L(['Malzemen bitti.', 'You have run out of materials.'])), h('div.pn-task', { hidden: !api.sim.player.task }, this.stripT, h('div.meter', null, i)),
      h('ul.pn-keysl', null, [['R', L(['döndür', 'rotate'])], [L(['Sol tık', 'Left click']), L(['yerleştir', 'place'])], [L(['Sağ tık', 'Right click']), L(['vazgeç', 'cancel'])]].map(([k, t]) => h('li', null, h('kbd', null, k), t))), h('button.btn', { onclick: () => this.stop() }, L(['Listeye dön', 'Back to the list']))); this.tick();
  }
  tick(): void { const t = this.ctx.api.sim.player.task, b = this.bar?.closest<HTMLElement>('.pn-task'); if (!b || !this.placing) return; b.hidden = !t; if (t) { this.bar!.style.width = clamp01(t.t / (t.dur || 1)) * 100 + '%'; text(this.stripT!, this.ctx.L(t.name)); } }
}
function sketch(id: string, cls = ''): HTMLElement { const e = svg('svg', { viewBox: '0 0 32 32', class: 'pn-sketch ' + cls }, svg('path', { d: SKETCH[id] ?? 'M5 5h22v22H5z' })); return e as unknown as HTMLElement; }
