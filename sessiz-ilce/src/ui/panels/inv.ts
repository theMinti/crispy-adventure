// Envanter: solda üstündekiler (figür yuvaları + liste), sağda çevre (kaplar + yer).
import type { BodyPart, Container, Interact, ItemInst, WearSlot } from '../../core/types';
import { ITEMS } from '../../data/items';
import { touch } from '../../core/touch';
import { card, tone } from './card';
import { setIcon } from './icons';
import { itemMenu } from './actions';
import { ItemList, state, type Tab } from './list';
import { bagCap, contName, groundItems, room, sum, transfer, wornBags } from './loc';
import { figure } from './figure';
import { SLOT_NM, WHERE_N } from './words';
import { Sig, clamp01, fill, h, itemSig, kg, name, text, type Ctx, type View } from './util';

const LEFT: WearSlot[] = ['head', 'jacket', 'torso', 'hands', 'legs'], RIGHT: WearSlot[] = ['face', 'vest', 'back', 'belt', 'feet'];
const TINT: Record<BodyPart, WearSlot[]> = { head: [], torso: ['vest', 'jacket', 'torso'], lArm: ['jacket', 'torso'], rArm: ['jacket', 'torso'], lHand: ['hands'], rHand: ['hands'], lLeg: ['legs'], rLeg: ['legs'], lFoot: ['feet'], rFoot: ['feet'] };
interface Slot { el: HTMLElement; img: HTMLImageElement; lbl: HTMLElement; bar: HTMLElement; key: string; it?: ItemInst }

export class InvView implements View {
  els: HTMLElement[]; private me: ItemList; private near: ItemList; private slots: Slot[] = []; private hands: Slot[] = []; private hb: Slot[] = []; private fig = figure('pn-fig'); private loadT = h('span'); private loadM = h('div.meter', null, h('i')); private nearHead = h('div.pn-nh'); private takeAll: HTMLButtonElement; private titleL = h('h2'); private titleR = h('h2'); private task = h('div.pn-task', { hidden: true }, h('span'), h('div.meter', null, h('i')));
  constructor(private ctx: Ctx) {
    const other = (l: ItemList) => l === this.me ? this.near : this.me; const ev = (get: () => ItemList) => ({ menu: (it: ItemInst, at: string, x: number, y: number, kb: boolean) => { const o = other(get()); itemMenu(ctx, it, at, { key: o.at, n: this.label(o.at) }, x, y, kb); }, move: (it: ItemInst, at: string, how: 'one' | 'same' | 'half') => this.quick(it, at, other(get()).at, how), side: (d: -1 | 1) => (d > 0 ? this.near : this.me).grab() });
    this.me = new ItemList(ctx, 'inv', ev(() => this.me)); this.near = new ItemList(ctx, 'ground', ev(() => this.near)); this.me.onTab = this.near.onTab = () => this.render(); this.me.emptyNote = () => touch.on ? ctx.L(['Boş. Yanındaki oka dokununca eşya buraya geçer.', 'Empty. Tap the arrow beside an item to bring it here.']) : ctx.L(['Boş. Yandan bir şey sürükle ya da çift tıkla.', 'Empty. Drag something over, or double-click it.']); this.near.emptyNote = () => this.nearEmpty();
    for (const s of [...LEFT, ...RIGHT]) this.slots.push(this.slot('w:' + s, 'pn-slot')); this.hands = [this.slot('h:right', 'pn-hand'), this.slot('h:left', 'pn-hand')]; for (let i = 0; i < 8; i++) this.hb.push(this.slot('hb:' + i, 'pn-q'));
    this.takeAll = h('button.btn', { onclick: () => this.all() }) as HTMLButtonElement;
    const doll = h('div.pn-doll', null, h('div.pn-hands', null, this.hands.map(s => s.el)), h('div.pn-body', null, h('div', null, this.slots.slice(0, 5).map(s => s.el)), this.fig.el as unknown as HTMLElement, h('div', null, this.slots.slice(5).map(s => s.el))));
    this.els = [h('section.pn-panel.pn-l.pn-inv.paper', null, h('header.pn-head', null, this.titleL, h('div.pn-load', null, this.loadT, this.loadM)), h('div.pn-inv-b', null, doll, h('div.pn-col', null, this.me.tabsEl, this.me.el)), h('footer.pn-qbar', null, this.hb.map(s => s.el))),
    h('section.pn-panel.pn-rt.pn-near.paper', null, h('header.pn-head', null, this.titleR, h('span.pn-sp'), this.takeAll), h('div.pn-col', null, this.near.tabsEl, this.nearHead, this.task, this.near.el))];
  }
  relabel(): void { this.me.relabel(); this.near.relabel(); }
  /** Oyun bir kabı açtırınca o sekmeye geç */
  focusCont(id: number): void { this.near.at = 'c:' + id; }
  private label(key: string): string { const { api, L } = this.ctx; if (key.startsWith('c:')) { const c = api.sim.world.containers[+key.slice(2)]; return c ? L(contName(api, c)) : ''; } if (key.startsWith('bag:')) { const b = wornBags(api.sim.player).find(x => x.uid === +key.slice(4)); return b ? name(b, this.ctx.lang) : ''; } return L(WHERE_N[key] ?? [key, key]); }

  private slot(key: string, cls: string): Slot {
    const img = document.createElement('img'); img.className = 'pn-ico'; img.alt = ''; img.draggable = false; const lbl = h('span.pn-sl'), bar = h('div.meter', null, h('i')), el = h('button.' + cls, { 'data-drop': key }, img, lbl, bar), s: Slot = { el, img, lbl, bar, key }, c = this.ctx;
    el.onpointerdown = e => { if (s.it && !key.startsWith('hb:')) c.drag.start(e, s.it, key); }; el.onpointerenter = () => { if (s.it && !c.drag.active && !c.menu.isOpen) c.tip.show(s.it.uid, el, () => card(c, s.it!)); }; el.onpointerleave = () => c.tip.hide();
    el.ondblclick = () => { if (s.it && !touch.on && !key.startsWith('hb:')) { transfer(c.api, s.it, key, 'inv'); c.soon(); } }; el.oncontextmenu = e => { e.preventDefault(); if (!s.it || touch.on) return; c.tip.hide(); if (key.startsWith('hb:')) { c.api.cmd({ t: 'hotbar', slot: +key.slice(3), uid: 0 }); c.soon(); } else itemMenu(c, s.it, key, { key: this.near.at, n: this.label(this.near.at) }, e.clientX, e.clientY, false); };
    el.onclick = e => { if (c.drag.justEnded || !s.it) return; if (key.startsWith('hb:')) { transfer(c.api, s.it, 'inv', 'h:right'); c.soon(); } else if (touch.on) itemMenu(c, s.it, key, { key: this.near.at, n: this.label(this.near.at) }, e.clientX, e.clientY, false); else if (e.detail === 0) { const r = el.getBoundingClientRect(); itemMenu(c, s.it, key, null, r.left + 20, r.bottom, true); } }; return s;
  }
  private paint(s: Slot, it: ItemInst | undefined, label: string, full = false): void { s.it = it; s.el.classList.toggle('has', !!it); s.img.style.visibility = it ? '' : 'hidden'; if (it) setIcon(s.img, it, 72); text(s.lbl, label); if (full) s.el.setAttribute('aria-label', label); const c = it ? state(it) : 2; s.bar.hidden = c > 1; if (c <= 1) { s.bar.className = 'meter ' + tone(c); (s.bar.firstChild as HTMLElement).style.width = c * 100 + '%'; } }
  private quick(it: ItemInst, at: string, to: string, how: 'one' | 'same' | 'half'): void { const { api } = this.ctx; if (how === 'half') transfer(api, it, at, to, it.n > 1 ? it.n >> 1 : undefined); else if (how === 'same') { const L = (at === 'inv' || at.startsWith('bag:') ? this.me : this.near).visible.filter(x => x.id === it.id); for (const x of L) transfer(api, x, at, to); } else transfer(api, it, at, to); this.ctx.tip.hide(); this.ctx.soon(); }
  private all(): void { const { api } = this.ctx; for (const it of [...this.near.visible]) transfer(api, it, this.near.at, this.me.at); this.ctx.soon(); }

  private conts: Container[] = [];
  sig(): number {
    const { api } = this.ctx, p = api.sim.player, g = new Sig(); this.conts = api.nearContainers(); g.n(p.load).n(p.cap).n(p.task ? 1 : 0); for (const i of p.inv) itemSig(i, g); for (const k in p.worn) { g.s(k); const w = p.worn[k as WearSlot]; if (w) itemSig(w, g); } if (p.right) itemSig(p.right, g.s('R')); if (p.left) itemSig(p.left, g.s('L')); for (const u of p.hotbar) g.n(u);
    for (const c of this.conts) { g.n(c.id).n(c.filled ? 1 : 0).n(c.locked ? 1 : 0).n(c.items.length); if (this.near.at === 'c:' + c.id) for (const i of c.items) itemSig(i, g); } for (const i of groundItems(api)) itemSig(i, g); return g.v;
  }
  tick(): void { const t = this.ctx.api.sim.player.task; if (this.task.hidden === !!t) this.task.hidden = !t; if (t) { text(this.task.firstChild as HTMLElement, this.ctx.L(t.name)); (this.task.lastChild!.firstChild as HTMLElement).style.width = clamp01(t.t / (t.dur || 1)) * 100 + '%'; } }
  opened(): void { this.sig(); if (!this.conts.some(c => 'c:' + c.id === this.near.at)) this.near.at = this.conts.find(c => !c.locked)?.id !== undefined ? 'c:' + this.conts.find(c => !c.locked)!.id : 'ground'; }
  render(): void {
    const { api, L, lang: l } = this.ctx, p = api.sim.player; text(this.titleL, L(['Üstündekiler', 'Carried'])); text(this.titleR, L(['Çevrende', 'Around you']));
    text(this.loadT, `${kg(p.load, l)} / ${kg(p.cap, l)} kg`); const f = p.load / (p.cap || 1); this.loadM.className = 'meter ' + (f > 1 ? 'bad' : f > .85 ? 'warn' : ''); (this.loadM.firstChild as HTMLElement).style.width = clamp01(f) * 100 + '%'; this.loadT.parentElement!.title = f > 1 ? L(['Fazla yük: yavaşlarsın', 'Overloaded: you slow down']) : L(['Toplam yük', 'Total load']);
    const bags = wornBags(p); const mt: Tab[] = [{ key: 'inv', n: L(WHERE_N.inv), sub: String(p.inv.length) }]; for (const b of bags) { const s = sum(b.items!), c = bagCap(b); mt.push({ key: 'bag:' + b.uid, n: name(b, l), sub: `${kg(s, l)}/${c}`, tone: s > c ? 'full' : '' }); } this.me.tabs(mt); this.me.render();
    const nt: Tab[] = this.conts.map(c => ({ key: 'c:' + c.id, n: L(contName(api, c)), sub: c.locked ? L(['kilitli', 'locked']) : c.filled ? String(c.items.length) : '?' })); nt.push({ key: 'ground', n: L(WHERE_N.ground), sub: String(groundItems(api).length) }); this.near.tabs(nt); this.near.render(); this.nearInfo();
    this.takeAll.textContent = L(['Hepsini al', 'Take all']); this.takeAll.disabled = !this.near.visible.length; for (const s of this.slots) { const k = s.key.slice(2) as WearSlot; this.paint(s, p.worn[k], L(SLOT_NM[k])); }
    const both = !!p.right && p.left?.uid === p.right.uid; this.paint(this.hands[0], p.right, p.right ? name(p.right, l) : L(['Sağ el boş', 'Right hand empty'])); this.paint(this.hands[1], both ? undefined : p.left, both ? L(['İki elle tutuyorsun', 'Held with both hands']) : p.left ? name(p.left, l) : L(['Sol el boş', 'Left hand empty']));
    const all = new Map<number, ItemInst>(); const put = (i?: ItemInst) => { if (i) all.set(i.uid, i); }; put(p.right); put(p.left); p.inv.forEach(put); bags.forEach(b => b.items!.forEach(put)); for (const k in p.worn) put(p.worn[k as WearSlot]); this.hb.forEach((s, i) => this.paint(s, all.get(p.hotbar[i] as number), String(i + 1)));
    for (const k in TINT) { const w = TINT[k as BodyPart].map(s => p.worn[s]).find(Boolean), c = w && ITEMS[w.id]?.wear?.color; this.fig.part[k as BodyPart].style.fill = c !== undefined ? '#' + c.toString(16).padStart(6, '0') : ''; } this.tick();
  }
  private nearInfo(): void {
    const { api, L, lang: l } = this.ctx; if (this.near.at === 'ground') { fill(this.nearHead, h('span', null, L(['Kolunun yettiği yerdekiler', 'Within arm’s reach']))); return; }
    const r = room(api, this.near.at), f = r.used / (r.cap || 1); fill(this.nearHead, h('span', null, `${kg(r.used, l)} / ${kg(r.cap, l)} kg`), h('div.meter', { class: f > 1 ? 'bad' : f > .85 ? 'warn' : '' }, h('i', { style: `width:${clamp01(f) * 100}%` })));
  }
  private nearEmpty(): Node | string {
    const { api, L } = this.ctx; if (this.near.at === 'ground') return touch.on ? L(['Yerde bir şey yok.', 'Nothing on the ground.']) : L(['Yerde bir şey yok. Buraya sürüklediğin yere düşer.', 'Nothing on the ground. Drag here to drop.']); const c = this.conts.find(x => 'c:' + x.id === this.near.at); if (!c) return ''; if (c.locked) return L(['Kilitli. Levyeyle zorlanabilir.', 'Locked. A crowbar could force it.']);
    if (!c.filled) { const it: Interact = { id: 'c:' + c.id, label: ['Ara', 'Search'], x: c.x, z: c.z, y: 1, cmd: { t: 'cancel' } }; return h('div', null, h('p', null, L(['İçine henüz bakmadın.', 'You have not looked inside yet.'])), h('button.btn.main', { onclick: () => { api.cmd({ t: 'interact', it }); this.ctx.soon(); } }, L(it.label))); } return L(['Boş.', 'Empty.']);
  }
}
