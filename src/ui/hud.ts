// Maç içi arayüz. DOM güncellemesi 8 Hz (tick), imleç/OSD her kare (frame).
import { BUILD_ORDER, FACTION, FORT, MODES, POWER, POWER_ORDER, ROLE, SQUAD, SQUAD_ORDER, TRENCH_COST, TUNNEL_COST, VEHICLE, DRONE } from '../core/defs';
import { FOOTPRINT } from '../core/layout';
import type { DroneType, FactionId, FortType, PowerId, Role, SimEvent, SimView, Squad, SquadId, Structure, Unit, VehicleType } from '../core/types';
import { clamp, cls, css, h, html, mmss, off, press, show, txt } from './dom';
import { icon } from './icons';
import { BUILDING, ds, nm, ORDER, pick, SHORT, STATUS } from './i18n';
import { emblem } from './logo';
import { Minimap } from './minimap';
import { Osd } from './osd';
import { costHtml, key, type Ctx, type TipInfo } from './shared';

const CALM = new Set(['idle', 'moving', 'garrisoned', 'tunnel']), CARE = new Set(['healing', 'dragging', 'looting']), FIGHT = new Set(['engaging', 'assaulting', 'shelling', 'piloting']), BAD = new Set(['suppressed', 'downed', 'retreating', 'dead']);
const tone = (s: string) => CARE.has(s) ? 'care' : FIGHT.has(s) ? 'fight' : BAD.has(s) ? 'bad' : CALM.has(s) ? 'calm' : 'work';
/** manga özetinde hangi durum öne çıksın */
const PRI: Record<string, number> = { downed: 9, dragging: 8, suppressed: 7, healing: 6.500, engaging: 6, assaulting: 6, piloting: 6, shelling: 6, retreating: 5, digging: 4, building: 4, looting: 3.500, reloading: 3, toCover: 2.500, inCover: 2, garrisoned: 2, tunnel: 2, moving: 1, idle: 0, dead: -1 };
type OrderId = 'attack' | 'stop' | 'hold' | 'retreat' | 'grenade' | 'smoke' | 'fpv' | 'trench' | 'tunnel' | 'build' | 'enter';
interface FeedItem { el: HTMLElement; at: number; key: string; x: number; z: number }

export class Hud {
  readonly el: HTMLElement; readonly mini: Minimap; private osd: Osd;
  buildOpen = false; buyOpen: boolean;
  private clock = 0; private flash = 0; private feed: FeedItem[] = []; private mx = -999; private my = -999; private hoverT = 0; private hoverKey = ''; private banT = 0; private goalT = 9;
  private r!: ReturnType<Hud['build']>; private sig = ''; private upd: (() => void) | null = null; private bodies: Record<string, HTMLElement> = {};
  private mv = (e: PointerEvent) => { const b = this.el.getBoundingClientRect(); this.mx = e.clientX - b.left; this.my = e.clientY - b.top; };
  constructor(private ctx: Ctx, private sim: SimView, private openPause: () => void, narrow: boolean) {
    this.buyOpen = !narrow; if (sim.time > 5) this.goalT = 0;
    this.mini = new Minimap(ctx.game); this.osd = new Osd(ctx); this.r = this.build(); const r = this.r;
    this.el = h('div', { class: `hud f-${this.faction}` }, this.osd.el, h('div', { class: 'bar-t' }, r.topL, r.topC, r.topR), r.notes, r.bottom, r.hint);
    window.addEventListener('pointermove', this.mv, { passive: true }); this.tick();
  }
  dispose(): void { window.removeEventListener('pointermove', this.mv); this.el.remove(); }
  private get me() { return this.sim.players[this.ctx.game.me]; }
  private get faction(): FactionId { return this.me?.faction ?? 'west'; }

  // ---------------------------------------------------------------- kurulum
  private build() {
    const { ctx } = this, { t, game, lang } = ctx, me = () => this.me;
    const res = (ic: string, tip: () => TipInfo) => { const v = h('b'), s = h('small'), e = h('div', { class: 'res', html: icon(ic) }, v, s); ctx.tips.on(e, tip); return { e, v, s }; };
    const sup = res('supply', () => ({ title: t('supply'), body: t('supplyTip') })), com = res('command', () => ({ title: t('command'), body: t('commandTip') })), pop = res('pop', () => ({ title: t('pop'), body: t('popTip') }));
    const topL = h('div', { class: 'plate top tl' }, sup.e, com.e, pop.e);
    const obj = h('div', { class: 'obj' }), pts = h('div', { class: 'pts' }), topC = h('div', { class: 'top tc' }, h('div', { class: 'plate' }, obj), pts);
    const clock = h('span', { class: 'clock' }), spd = ([0.5, 1, 2] as const).map(s => key(ctx, { cls: 'sp', html: s === .5 ? '½' : `${s}×`, label: `${t('speed')} ${s}`, tip: () => ({ title: t('speed'), key: ', .' }), act: () => { game.setSpeed(s); if (game.state === 'paused') game.setPaused(false); } }));
    const pz = key(ctx, { icon: 'pause', cls: 'sq', label: t('pause'), tip: () => ({ title: game.state === 'paused' ? t('resume') : t('pause'), key: lang === 'en' ? 'Space' : 'Boşluk' }), act: () => game.setPaused(game.state !== 'paused') }), mn = key(ctx, { icon: 'menu', cls: 'sq', label: t('menu'), tip: () => ({ title: t('menu') }), act: this.openPause });
    const topR = h('div', { class: 'plate top tr' }, clock, h('div', { class: 'spd' }, spd), pz, mn);
    const banner = h('div', { class: 'tag ban', role: 'status', hidden: true }), pausedTag = h('div', { class: 'tag pz', hidden: true }, h('b', null, t('paused')), h('span', null, t('pausedHint')), key(ctx, { cls: 'pzb', html: `<span>${t('menu')}</span>`, label: t('menu'), act: this.openPause })), goal = h('div', { class: 'tag goal', hidden: true }, h('b', null, nm(lang, MODES[this.sim.mode.id])), h('span', null, ds(lang, MODES[this.sim.mode.id]))), notes = h('div', { class: 'notes' }, pausedTag, banner, goal);
    ctx.tips.on(topC.firstElementChild as HTMLElement, () => ({ title: nm(lang, MODES[this.sim.mode.id]), body: ds(lang, MODES[this.sim.mode.id]), more: this.sim.mode.id === 'skirmish' ? t('resolveTip') : undefined }));
    // sol alt
    const ug = key(ctx, { icon: 'under', html: `<span>${t('underground')}</span>`, k: 'U', cls: 'tab', label: t('underground'), tip: () => ({ title: t('underground'), key: 'U', body: t('undergroundTip') }), act: () => game.setUnderground(!game.underground) });
    const dv = key(ctx, { icon: 'cam', html: `<span>${t('drone')}</span>`, k: 'V', cls: 'tab', label: t('drone'), tip: () => ({ title: t('drone'), key: 'V', body: t('droneTip'), warn: this.myDrone() ? undefined : t('noDrone') }), act: () => game.toggleDroneView() });
    this.mini.canvas.setAttribute('aria-label', t('minimap')); const mm = h('div', { class: 'plate mm' }, h('div', { class: 'tabs' }, ug, dv), h('div', { class: 'mmf' }, this.mini.canvas));
    // orta: seçim
    const selH = h('div', { class: 'sel-h' }), selB = h('div', { class: 'sel-b' }), ord = h('div', { class: 'ord' }), sel = h('div', { class: 'plate sel' }, selH, selB, ord), orders = this.orders(ord);
    const bm = h('div', { class: 'plate bm', hidden: true }), builds = this.buildMenu(bm), mid = h('div', { class: 'mid' }, bm, sel);
    // sağ alt
    const q = h('div', { class: 'q' }), rally = key(ctx, { icon: 'rally', cls: 'sm', label: t('rally'), tip: () => ({ title: t('rally'), body: t('rallyTip') }), act: () => game.setTool({ kind: 'rally' }) });
    const buyG = h('div', { class: 'grid' }), buys = SQUAD_ORDER.filter(s => SQUAD[s].factions.includes(this.faction)).map(s => { const d = SQUAD[s], c = d.cost[this.faction]; const b = key(ctx, { icon: s, cls: 'buy', html: `<em>${c}</em><i class="bar"></i>`, label: `${nm(lang, d)}, ${c} ${t('supply')}`, tip: () => ({ title: nm(lang, d), cost: `${costHtml('supply', c, me().supply < c)}${costHtml('pop', d.pop, this.popQ() + d.pop > me().popCap)}${costHtml('clock', d.time)}`, body: ds(lang, d), more: d.roles[this.faction]?.length ? t('crew', { n: d.roles[this.faction]!.length }) : undefined, warn: me().supply < c ? t('needSupply') : this.popQ() + d.pop > me().popCap ? t('needPop') : me().queue.length >= 6 ? t('queueFull') : undefined }), act: () => this.buy(s), alt: () => { const i = me().queue.map(x => x.squad).lastIndexOf(s); if (i >= 0) game.issue({ c: 'cancelBuy', player: game.me, index: i }); } }); buyG.append(b); return { s, b, c, d }; });
    const powG = h('div', { class: 'grid pw' }), pows = POWER_ORDER.filter(p => POWER[p].factions.includes(this.faction)).map(p => { const d = POWER[p], sec = h('strong'); const b = key(ctx, { icon: p, cls: 'pow', html: d.cost ? `<em>${d.cost}</em>` : '', label: nm(lang, d), tip: () => { const cd = me().cooldowns[p] ?? 0; return { title: nm(lang, d), cost: costHtml('command', d.cost, me().command < d.cost) + costHtml('clock', d.cd), body: ds(lang, d), warn: cd > 0 ? t('cooling', { n: Math.ceil(cd) }) : me().command < d.cost ? t('needCommand') : undefined }; }, act: () => game.startPower(p) }); b.append(h('i', { class: 'cd' }), sec); powG.append(b); return { p, b, d, sec }; });
    const buyT = key(ctx, { cls: 'ttl tgl', html: `<span>${t('reinforce')}</span>`, k: 'N', label: t('reinforce'), tip: () => ({ title: t('reinforce'), key: 'N', body: t('reinforceTip') }), act: () => this.toggleReinforce() }), powT = h('span', { class: 'ttl' }, t('powers')), buyBox = h('div', { class: 'bx' }, h('div', { class: 'rh' }, buyT, q, rally), buyG), rp = h('div', { class: 'plate rp' }, buyBox, h('div', { class: 'bx' }, powG)); powG.prepend(powT);
    const dw = key(ctx, { icon: 'supply', cls: 'dw', html: `<span>${t('reinforce')}</span>`, label: t('reinforce'), act: () => this.toggleReinforce() });
    const feed = h('div', { class: 'feed', 'aria-live': 'polite' }), right = h('div', { class: 'right' }, feed, rp, dw), bottom = h('div', { class: 'bottom' }, mm, mid, right), hint = h('div', { class: 'hint float', hidden: true }, h('div', { class: 'tag' }));
    return { topL, topC, topR, sup, com, pop, obj, pts, clock, spd, pz, notes, banner, pausedTag, ug, dv, mm, sel, selH, selB, ord, orders, bm, builds, q, buys, buyBox, pows, buyT, rp, right, feed, goal, bottom, hint };
  }
  private myDrone() { return this.sim.units.some(u => u.kind === 'drone' && u.alive && u.player === this.ctx.game.me); }
  private mine(type?: SquadId) { return this.sim.squads.some(q => q.player === this.ctx.game.me && q.members.length > 0 && (!type || q.type === type)); }
  /** Sıradakiler dahil nüfus (sim de böyle sayar). */
  private popQ() { return this.me.pop + this.me.queue.reduce((a, q) => a + SQUAD[q.squad].pop, 0); }

  // ---------------------------------------------------------------- emirler
  private orders(root: HTMLElement) {
    const { ctx } = this, { t, game } = ctx, ids = () => this.units().map(u => u.id), say = (c: Parameters<typeof game.issue>[0]) => { game.issue(c); game.uiSound('order'); };
    const defs: { id: OrderId; ic: string; k: string; tt: Parameters<typeof t>[0]; d: Parameters<typeof t>[0]; n?: number; act: () => void; gap?: boolean }[] = [
      { id: 'attack', ic: 'attackMove', k: 'A', tt: 'a_attack', d: 'a_attack_d', act: () => game.setTool({ kind: 'attackMove' }) }, { id: 'stop', ic: 'stop', k: 'S', tt: 'a_stop', d: 'a_stop_d', act: () => say({ c: 'stop', units: ids() }) },
      { id: 'hold', ic: 'hold', k: 'H', tt: 'a_hold', d: 'a_hold_d', act: () => say({ c: 'hold', units: ids(), on: !this.holding() }) }, { id: 'retreat', ic: 'retreat', k: 'R', tt: 'a_retreat', d: 'a_retreat_d', act: () => say({ c: 'retreat', units: ids() }) },
      { id: 'grenade', ic: 'grenade', k: 'G', tt: 'a_grenade', d: 'a_grenade_d', gap: true, act: () => game.setTool({ kind: 'grenade' }) }, { id: 'smoke', ic: 'smokegren', k: 'C', tt: 'a_smoke', d: 'a_smoke_d', act: () => game.setTool({ kind: 'smokegren' }) }, { id: 'fpv', ic: 'fpv', k: 'F', tt: 'a_fpv', d: 'a_fpv_d', act: () => game.setTool({ kind: 'fpv' }) },
      { id: 'trench', ic: 'trench', k: 'T', tt: 'a_trench', d: 'a_trench_d', n: TRENCH_COST, gap: true, act: () => game.startTrench(false) }, { id: 'tunnel', ic: 'digtunnel', k: 'Y', tt: 'a_tunnel', d: 'a_tunnel_d', n: TUNNEL_COST, act: () => game.startTrench(true) }, { id: 'build', ic: 'build', k: 'B', tt: 'a_build', d: 'a_build_d', act: () => this.toggleBuild() },
      { id: 'enter', ic: 'enter', k: 'E', tt: 'a_enter', d: 'a_enter_d', act: () => { const u = this.units(), inn = u.filter(x => x.garrison >= 0 || x.layer === 1); if (inn.length) say({ c: 'exit', units: inn.map(x => x.id) }); else { const s = this.nearEnter(u); if (s) say({ c: 'garrison', units: u.filter(x => x.kind === 'soldier').map(x => x.id), structure: s.id }); } } },
    ];
    const out = {} as Record<OrderId, { b: HTMLButtonElement; warn: string }>;
    for (const d of defs) { if (d.id === 'tunnel' && this.faction !== 'rebel') continue; const o = { b: null as unknown as HTMLButtonElement, warn: '' }; o.b = key(ctx, { icon: d.ic, k: d.k, cls: `or${d.gap ? ' gap' : ''}`, label: t(d.tt), act: d.act, tip: () => { const ex = d.id === 'enter' && o.b.classList.contains('ex'); return { title: t(ex ? 'a_exit' : d.tt), key: d.id === 'enter' && !ex ? undefined : d.k, body: t(ex ? 'a_exit_d' : d.d, d.n ? { n: d.n } : undefined), warn: o.warn || undefined }; } }); out[d.id] = o; root.append(o.b); }
    return out;
  }
  private units(): Unit[] { const o: Unit[] = []; for (const id of this.ctx.game.selection) { const u = this.sim.unit(id); if (u && u.alive && u.player === this.ctx.game.me && u.kind !== 'drone') o.push(u); } return o; }
  private squadsOf(us: Unit[]): Squad[] { const s = new Set(us.map(u => u.squad)); return this.sim.squads.filter(q => s.has(q.id)); }
  private holding() { const s = this.squadsOf(this.units()); return s.length > 0 && s.every(q => q.order === 'hold'); }
  private nearEnter(us: Unit[]): Structure | null {
    const u = us.find(x => x.kind === 'soldier'); if (!u) return null; let best: Structure | null = null, bd = 32; const me = this.ctx.game.me;
    for (const s of this.sim.structures) { const f = FOOTPRINT[s.type]; if (!s.alive || s.built < 1 || !f?.slots.length || (s.player >= 0 && s.player !== me) || s.garrison.length >= f.slots.length || !this.sim.structureVisible(me, s)) continue; const d = Math.hypot(s.x - u.x, s.z - u.z); if (d < bd) { bd = d; best = s; } } return best;
  }
  private syncOrders(us: Unit[]) {
    const o = this.r.orders, { t, game } = this.ctx, inf = us.filter(u => u.kind === 'soldier'), eng = this.mine('engineer'), dig = inf.length > 0 || eng, tk = game.tool.kind, set = (id: OrderId, ok: boolean, warn: string, on = false) => { const x = o[id]; if (!x) return; off(x.b, !ok); x.warn = ok ? '' : warn; press(x.b, on); };
    cls(this.r.ord, 'few', !us.length); set('attack', true, '', tk === 'attackMove'); set('stop', true, ''); set('hold', true, '', this.holding()); set('retreat', true, '');
    const g = inf.some(u => u.grenades > 0); set('grenade', g, t(inf.length ? 'needGrenade' : 'needInfantry'), tk === 'grenade'); set('smoke', inf.length > 0, t('needInfantry'), tk === 'smokegren');
    set('fpv', inf.some(u => u.type === 'droneop' && u.rockets > 0), t('needDrone'), tk === 'fpv'); set('trench', dig, t('needEngineer'), tk === 'trench'); set('tunnel', eng, t('needEngineer'), tk === 'digtunnel'); set('build', eng, t('needEngineer'), this.buildOpen || tk === 'fort');
    const inn = us.some(u => u.garrison >= 0 || u.layer === 1), ex = o.enter.b.classList.contains('ex'); if (inn !== ex) { cls(o.enter.b, 'ex', inn); o.enter.b.querySelector('svg')!.outerHTML = icon(inn ? 'exit' : 'enter'); } set('enter', inn || !!this.nearEnter(us), t(inf.length ? 'needBuilding' : 'needInfantry'));
    if (this.buildOpen && !eng) this.toggleBuild(false);
  }

  // ---------------------------------------------------------------- inşa / takviye / destek
  private buildMenu(root: HTMLElement) {
    const { ctx } = this, { t, lang, game } = ctx, g = h('div', { class: 'bgrid' }), list = BUILD_ORDER.filter(f => FORT[f].buildable && FORT[f].factions.includes(this.faction));
    root.append(h('div', { class: 'rh' }, h('span', { class: 'ttl', html: `${t('a_build')} <kbd>B</kbd>` }), key(ctx, { icon: 'close', cls: 'sm', label: t('close'), act: () => this.toggleBuild(false) })), g);
    return list.map(f => { const d = FORT[f], b = key(ctx, { icon: f, cls: 'fort', html: `<span>${nm(lang, d)}</span><em>${d.cost}</em>`, label: `${nm(lang, d)}, ${d.cost} ${t('supply')}`, tip: () => ({ title: nm(lang, d), cost: costHtml('supply', d.cost, this.me.supply < d.cost) + costHtml('health', d.hp), body: ds(lang, d), warn: this.me.supply < d.cost ? t('needSupply') : undefined }), act: () => { game.startFort(f); } }); g.append(b); return { f, b, d }; });
  }
  toggleBuild(on = !this.buildOpen): void { if (on === this.buildOpen) return; if (on && !this.mine('engineer')) { this.ctx.game.uiSound('error'); return; } this.buildOpen = on; show(this.r.bm, on); this.ctx.game.uiSound(on ? 'open' : 'close'); this.tick(); }
  toggleReinforce(): void { this.buyOpen = !this.buyOpen; this.ctx.game.uiSound(this.buyOpen ? 'open' : 'close'); this.tick(); }
  private buy(s: SquadId) { const { game } = this.ctx; game.issue({ c: 'buy', player: game.me, squad: s }); game.uiSound('buy'); this.tick(); }

  // ---------------------------------------------------------------- 8 Hz
  tick(): void {
    const { game, t, lang } = this.ctx, { r, sim } = this, me = this.me; if (!me) return; const paused = game.state === 'paused';
    txt(r.sup.v, Math.floor(me.supply)); txt(r.sup.s, `+${me.supplyRate.toFixed(me.supplyRate < 10 ? 1 : 0).replace('.', lang === 'tr' ? ',' : '.')}${t('perSec')}`); txt(r.com.v, Math.floor(me.command)); txt(r.com.s, `+${me.commandRate.toFixed(1).replace('.', lang === 'tr' ? ',' : '.')}${t('perSec')}`); txt(r.pop.v, `${me.pop}/${me.popCap}`); cls(r.pop.e, 'full', me.pop >= me.popCap);
    txt(r.clock, mmss(sim.time)); r.spd.forEach((b, i) => press(b, !paused && game.speed === [.5, 1, 2][i])); press(r.pz, paused); show(r.pausedTag, paused); press(r.ug, game.underground); press(r.dv, game.droneView >= 0); off(r.dv, game.droneView < 0 && !this.myDrone());
    html(r.obj, this.objective()); this.points();
    // takviye
    const noBuy = !me.alive || me.queue.length >= 6, pq = this.popQ(); show(r.buyBox, sim.mode.id !== 'squads'); cls(this.el, 'nobuy', sim.mode.id === 'squads'); cls(this.el, 'shut', !this.buyOpen);
    for (const b of r.buys) { off(b.b, noBuy || me.supply < b.c || pq + b.d.pop > me.popCap); const q = me.queue.find(x => x.squad === b.s); css(b.b, '--p', q ? (1 - q.left / Math.max(.01, q.total)).toFixed(2) : '0'); cls(b.b, 'qd', !!q); }
    const qs = me.queue.map(q => q.squad).join(); if (r.q.dataset.s !== qs) { r.q.dataset.s = qs; r.q.replaceChildren(...me.queue.slice(0, 6).map((q, i) => key(this.ctx, { icon: q.squad, cls: 'qi', label: nm(lang, SQUAD[q.squad]), tip: () => ({ title: nm(lang, SQUAD[q.squad]), body: t('cancelQueue') }), act: () => game.issue({ c: 'cancelBuy', player: game.me, index: i }) }))); }
    me.queue.slice(0, 6).forEach((q, i) => { const e = r.q.children[i] as HTMLElement | undefined; if (e) css(e, '--p', (1 - q.left / Math.max(.01, q.total)).toFixed(2)); });
    for (const p of r.pows) { const cd = me.cooldowns[p.p] ?? 0; off(p.b, cd > 0 || me.command < p.d.cost); css(p.b, '--cd', (cd / p.d.cd).toFixed(3)); txt(p.sec, cd > 0 ? Math.ceil(cd) : ''); cls(p.b, 'cool', cd > 0); press(p.b, game.tool.kind === 'power' && game.tool.power === p.p); }
    for (const b of r.builds) { off(b.b, me.supply < b.d.cost); press(b.b, game.tool.kind === 'fort' && game.tool.type === b.f); }
    this.selection(); this.ctx.tips.refresh();
    if (this.el) cls(this.el, 'fpv', game.droneView >= 0);
  }
  private objective(): string {
    const { sim } = this, { t, lang } = this.ctx, m = sim.mode, me = this.me, hp = (id: number) => { const s = sim.structure(id); return s ? clamp(s.hp / s.maxHp, 0, 1) : 0; };
    const pct = (v: number) => lang === 'en' ? `${Math.round(v * 100)}%` : `%${Math.round(v * 100)}`, bar = (p: typeof me, end?: string) => `<div class="hqb f-${p.faction}${p.alive ? '' : ' dead'}">${emblem(p.faction)}<div><i style="--v:${hp(p.hq).toFixed(2)}"></i></div>${end ?? `<b>${pct(hp(p.hq))}</b>`}</div>`;
    const time = m.timeLeft >= 0 ? `<b class="big${m.timeLeft < 30 ? ' hot' : ''}">${mmss(m.timeLeft)}</b>` : '';
    if (m.id === 'skirmish') return sim.players.map(p => bar(p, p.tickets >= 0 ? `<b class="rsv${p.tickets < 60 ? ' hot' : ''}">${Math.ceil(p.tickets)}</b>` : undefined)).join('');
    if (m.id === 'frontlines') { const s = sim.points.filter(p => p.sector >= 0).sort((a, b) => a.sector - b.sector); return `<div class="strip">${s.map(p => { const o = sim.players[p.owner], c = sim.players[p.capturing]; return `<div class="sec ${o ? `f-${o.faction}` : ''}${p.locked ? ' lock' : ''}${p.contested ? ' con' : ''}" style="--v:${c ? clamp(p.progress, 0, 1).toFixed(2) : 0};--c:${c?.color ?? 'transparent'}"></div>`; }).join('')}</div>${time}`; }
    if (m.id === 'squads') return `<span class="ol">${t('round')} ${m.round}/${m.rounds}</span>${sim.players.map(p => `<div class="sco f-${p.faction}">${emblem(p.faction)}<div class="pips">${Array.from({ length: Math.ceil(m.rounds / 2) }, (_, i) => `<i class="${i < (m.score[p.team] ?? 0) ? 'on' : ''}"></i>`).join('')}</div></div>`).join('')}${time}`;
    if (m.id === 'snd') return `${time}<div class="ob"><span class="ol">${t(sim.cfg.attacker ? 'destroyCaches' : 'guardCaches')}</span>${m.objectives.map(o => `<span class="o${o.done ? ' done' : ''}">${icon(o.done ? 'check' : 'cache')}<span class="onm">${lang === 'en' ? o.en : o.text}</span></span>`).join('')}</div>`;
    return `<div class="wv"><span class="ol">${t('wave')}</span><b class="big">${m.wave}/${m.waves}</b></div><div class="ob">${m.wave >= m.waves ? `<b class="mid">${t('lastWave')}</b>` : `<span class="ol">${t('nextWave')}</span><b class="mid${m.nextWave < 10 ? ' hot' : ''}">${mmss(m.nextWave)}</b>`}</div>${me.hq >= 0 ? bar(me) : ''}`;
  }
  private points() {
    const { sim } = this, { t, game, lang } = this.ctx, root = this.r.pts, front = sim.mode.id === 'frontlines', ps = sim.points.filter(p => !p.locked && (!front || p.sector >= 0)).sort((a, b) => front ? a.sector - b.sector : 0), ids = ps.map(p => p.id).join(); show(root, ps.length > 0);
    if (root.dataset.s !== ids && (root.dataset.s = ids, true)) root.replaceChildren(...ps.map(p => key(this.ctx, { cls: 'pt', html: `<i></i><span>${p.name}</span>`, label: p.name, tip: () => { const o = sim.players[p.owner]; return { title: p.name, body: `${o ? nm(lang, FACTION[o.faction]) : t('neutral')}${p.contested ? `, ${t('contested')}` : ''}` }; }, act: () => game.lookAt(p.x, p.z) })));
    ps.forEach((p, i) => { const e = root.children[i] as HTMLElement, o = sim.players[p.owner], c = `key pt${o ? ` f-${o.faction}` : ''}${p.contested ? ' con' : ''}`; if (e.className !== c) e.className = c; css(e, '--v', p.owner < 0 && p.capturing < 0 ? '0' : clamp(p.progress, 0, 1).toFixed(2)); css(e, '--c', sim.players[p.capturing]?.color ?? 'var(--f)'); });
  }

  // ---------------------------------------------------------------- seçim paneli
  private selection() {
    const { sim, r } = this, { game } = this.ctx, us = this.units(), sq = this.squadsOf(us), st = !us.length && game.selectedStructure >= 0 ? sim.structure(game.selectedStructure) : undefined;
    const mode = us.length ? (sq.length === 1 ? 'one' : 'many') : st ? 'st' : 'none', mine = mode === 'none' ? sim.squads.filter(q => q.player === game.me && q.members.some(i => sim.unit(i)?.alive)) : [];
    const sig = mode === 'one' ? `1:${sq[0].id}:${sq[0].members.join()}` : mode === 'many' ? `m:${sq.map(s => s.id).join()}` : st ? `s:${st.id}:${st.garrison.join()}:${st.built >= 1}:${st.alive}` : `n:${mine.map(s => s.id).join()}`;
    if (sig !== this.sig) { this.sig = sig; r.sel.className = `plate sel is-${mode}`; this.upd = mode === 'one' ? this.oneSquad(sq[0]) : mode === 'many' ? this.manySquads(sq, us) : st ? this.structure(st) : this.roster(mine); }
    this.upd?.(); show(r.ord, us.length > 0 || mode === 'none' && this.sim.mode.id !== 'squads'); this.syncOrders(us);
  }
  private chev(n: number) { return n > 0 ? `<span class="vet" aria-label="${this.ctx.t('vet')} ${n}">${icon('vet').repeat(Math.min(3, n))}</span>` : ''; }
  private uname(u: Unit) { const l = this.ctx.lang; return u.kind === 'soldier' ? nm(l, ROLE[u.type as Role]) : u.kind === 'vehicle' ? nm(l, VEHICLE[u.type as VehicleType]) : nm(l, DRONE[u.type as DroneType]); }
  private oneSquad(q: Squad): () => void {
    const { sim, r, ctx } = this, { t, lang, game } = ctx, full = SQUAD[q.type].roles[this.faction]?.length ?? 1, sub = h('span', { class: 'sub' }), stc = h('span', { class: 'stc' }), cnt = h('span', { class: 'cnt' }), vt = h('span'); r.selH.replaceChildren(h('span', { class: 'num', html: q.number > 0 ? String(q.number) : icon(q.type) }), h('b', null, nm(lang, SQUAD[q.type])), vt, sub, stc, cnt);
    const tiles = q.members.map(id => { const u = sim.unit(id); if (!u) return null; const sta = h('span', { class: 'sta' }), v = h('span', { class: 'v' }), b = key(ctx, { cls: `sol${u.kind === 'vehicle' ? ' veh' : ''}`, html: icon(u.type), label: this.uname(u), tip: () => ({ title: this.uname(u), cost: `${costHtml('health', Math.ceil(u.hp), u.hp < u.maxHp * .35)}${costHtml('ammo', Math.ceil(u.ammo), u.ammo < u.maxAmmo * .15)}${u.rockets > 0 ? costHtml(u.type === 'droneop' ? 'drone' : 'at', u.rockets) : ''}${u.grenades > 0 ? costHtml('grenade', u.grenades) : ''}`, body: pick(lang, STATUS[u.status]), more: `${t('kills')}: ${u.kills}. ${t('suppression')}: ${lang === 'tr' ? '%' : ''}${Math.round(u.suppression * 100)}${lang === 'en' ? '%' : ''}` }), act: () => game.lookAt(u.x, u.z) }); b.append(v, sta, h('i', { class: 'hp' }), h('i', { class: 'am' })); return { u, b, sta, v }; }).filter(x => !!x);
    r.selB.className = `sel-b tiles${tiles.length === 1 ? ' solo' : ''}`; r.selB.replaceChildren(...tiles.map(x => x!.b));
    return () => {
      txt(sub, pick(lang, ORDER[q.order])); html(vt, this.chev(q.veterancy)); const al = tiles.filter(x => x!.u.alive && !x!.u.downed).length; txt(cnt, full > 1 ? `${al}/${Math.max(full, tiles.length)}` : ''); const st = game.selectedStructure >= 0 ? sim.structure(game.selectedStructure) : undefined; html(stc, st ? `${icon(st.type)}${this.sname(st)} <b>${lang === 'tr' ? '%' : ''}${Math.round(st.hp / st.maxHp * 100)}${lang === 'en' ? '%' : ''}</b>` : '');
      for (const x of tiles) { const { u, b, sta, v } = x!, s = !u.alive ? 'dead' : u.downed && u.status !== 'healing' ? 'downed' : u.status; txt(sta, pick(lang, STATUS[s])); b.dataset.tone = tone(s); css(b, '--hp', clamp(u.hp / u.maxHp, 0, 1).toFixed(2)); css(b, '--am', u.maxAmmo ? clamp(u.ammo / u.maxAmmo, 0, 1).toFixed(2) : '0'); css(b, '--sup', clamp(u.suppression, 0, 1).toFixed(2)); cls(b, 'low', u.hp < u.maxHp * .35); cls(b, 'dry', u.ammo < u.maxAmmo * .12); html(v, this.chev(u.veterancy)); }
    };
  }
  private squadState(q: Squad) { const l: Unit[] = []; for (const i of q.members) { const u = this.sim.unit(i); if (u) l.push(u); } let best = 'idle', bp = -2, hp = 0, mh = 0, am = 0, ma = 0; const alive = l.filter(u => u.alive); for (const u of alive) { const s = u.downed ? 'downed' : u.status, p = PRI[s] ?? 0; if (p > bp) { bp = p; best = s; } hp += u.hp; mh += u.maxHp; am += u.ammo; ma += u.maxAmmo; } return { best: best as keyof typeof STATUS, hp: mh ? hp / (mh / Math.max(1, alive.length) * l.length) : 0, am: ma ? am / ma : 0, l, alive: alive.length }; }
  private card(q: Squad, act: (e: MouseEvent) => void) {
    const { lang } = this.ctx, sta = h('span', { class: 'sta' }), pips = h('span', { class: 'pp' }), b = key(this.ctx, { cls: 'card', html: `${icon(q.type)}${q.number > 0 ? `<u>${q.number}</u>` : ''}<span class="nm">${pick(lang, SHORT[q.type])}</span>`, label: nm(lang, SQUAD[q.type]), act: () => { }, tip: () => ({ title: nm(lang, SQUAD[q.type]), body: pick(lang, ORDER[q.order]) }) }); b.addEventListener('click', act); b.append(sta, pips);
    return { b, up: () => { const s = this.squadState(q); txt(sta, pick(lang, STATUS[s.best])); b.dataset.tone = tone(s.best); html(pips, s.l.length > 1 ? s.l.map(u => `<i style="--hp:${u.alive ? clamp(u.hp / u.maxHp, .08, 1).toFixed(1) : 0}"${u.downed ? ' class="d"' : ''}></i>`).join('') : `<i class="w" style="--hp:${s.hp.toFixed(2)}"></i>`); } };
  }
  private manySquads(sq: Squad[], us: Unit[]): () => void {
    const { r, ctx } = this, { t, game } = ctx, cs = sq.slice(0, 8).map(q => this.card(q, e => { game.uiSound('select'); if (e.shiftKey) game.select(us.filter(u => u.squad !== q.id).map(u => u.id)); else game.selectSquad(q.id); })), sub = h('span', { class: 'sub' });
    r.selH.replaceChildren(h('b', null, `${sq.length} ${t('squads').toLocaleLowerCase(ctx.lang)}`.replace(/mangalar$/, 'manga')), sub, h('span', { class: 'cnt' }, sq.length > 8 ? t('more', { n: sq.length - 8 }) : '')); r.selB.className = 'sel-b cards'; r.selB.replaceChildren(...cs.map(c => c.b));
    return () => { cs.forEach(c => c.up()); txt(sub, `${this.units().length} ${t('members')}`); };
  }
  private roster(sq: Squad[]): () => void {
    const { r, ctx } = this, { game, t } = ctx, cs = sq.slice(0, 8).map(q => this.card(q, () => { game.uiSound('select'); game.selectSquad(q.id); })); r.selH.replaceChildren(); r.selB.className = 'sel-b roster'; r.selB.replaceChildren(...(cs.length ? cs.map(c => c.b) : [h('p', { class: 'mt' }, t(this.sim.mode.id === 'squads' ? 'noBuy' : 'noSquads'))]));
    return () => cs.forEach(c => c.up());
  }
  private sname(s: Structure) { const l = this.ctx.lang; return s.type in FORT ? nm(l, FORT[s.type as FortType]) : pick(l, BUILDING[s.type] ?? ['Yapı', 'Structure']); }
  private structure(s: Structure): () => void {
    const { r, ctx, sim } = this, { t, lang, game } = ctx, own = s.player === game.me, sub = h('span', { class: 'sub' }), slots = FOOTPRINT[s.type]?.slots.length ?? 0, o = sim.players[s.player];
    r.selH.replaceChildren(h('span', { class: `num${o ? ` f-${o.faction}` : ''}`, html: icon(s.type) }), h('b', null, this.sname(s)), sub);
    const hp = h('b'), hpI = h('i', { class: 'meter' }), xs: Node[] = [h('div', { class: 'st' }, h('span', null, t('health')), hpI, hp)]; let ch: HTMLElement | null = null, bi: HTMLElement | null = null, bp: HTMLElement | null = null;
    if (s.built < 1) { bi = h('i', { class: 'meter bld' }); bp = h('b'); xs.push(h('div', { class: 'st' }, h('span', null, t('building')), bi, bp)); }
    if (own && (s.type === 'dronehub' || s.type === 'ammo')) { ch = h('b'); xs.push(h('div', { class: 'st' }, h('span', null, t(s.type === 'ammo' ? 'ammoStock' : 'droneStock')), ch)); }
    if (slots && own) xs.push(h('div', { class: 'st gar' }, h('span', null, t('garrison')), h('div', { class: 'gs' }, ...(s.garrison.length ? s.garrison.slice(0, 12).map(id => { const u = sim.unit(id); return u ? h('span', { class: 'g', title: this.uname(u), html: icon(u.type) }) : null; }) : [h('em', null, t('empty'))])), h('b', null, `${s.garrison.length}/${slots}`)));
    const acts: Node[] = []; if (own && s.garrison.length) acts.push(key(ctx, { icon: 'exit', html: `<span>${t('evacuate')}</span>`, k: 'E', cls: 'tab', label: t('evacuate'), act: () => { game.issue({ c: 'exit', units: [...s.garrison] }); game.uiSound('order'); } }));
    if (own && s.type === 'ied' && s.built >= 1) acts.push(key(ctx, { icon: 'detonate', html: `<span>${t('detonate')}</span>`, cls: 'tab hot', label: t('detonate'), act: () => { game.issue({ c: 'detonate', structure: s.id }); game.uiSound('order'); } })); if (own && s.type === 'hq') acts.push(key(ctx, { icon: 'rally', html: `<span>${t('rally')}</span>`, cls: 'tab', label: t('rally'), act: () => game.setTool({ kind: 'rally' }) }));
    r.selB.className = 'sel-b stru'; r.selB.replaceChildren(h('div', { class: 'sts' }, xs), acts.length ? h('div', { class: 'acts' }, acts) : h('p', { class: 'mt' }, s.type in FORT ? ds(lang, FORT[s.type as FortType]) : ''));
    return () => { txt(sub, !s.alive ? t('ruined') : o ? nm(lang, FACTION[o.faction]) : t('neutral')); const v = clamp(s.hp / s.maxHp, 0, 1); css(hpI, '--v', v.toFixed(2)); cls(hpI, 'low', v < .35); txt(hp, `${Math.ceil(s.hp)}`); if (bi && bp) { css(bi, '--v', s.built.toFixed(2)); txt(bp, lang === 'tr' ? `%${Math.round(s.built * 100)}` : `${Math.round(s.built * 100)}%`); } if (ch) txt(ch, Math.floor(s.charge)); };
  }

  // ---------------------------------------------------------------- olay akışı
  private push(ic: string, text: string, x: number, z: number, tn = '', keep = 9): void {
    const k = ic + text, near = this.feed.find(f => f.key === k && Math.hypot(f.x - x, f.z - z) < 45); if (near && this.clock - near.at < 7) return; const { game, t } = this.ctx;
    const el = key(this.ctx, { icon: ic, cls: `fi ${tn}`, html: `<span>${text}</span>`, label: `${text}. ${t('e_look')}`, act: () => { if (x || z) game.lookAt(x, z); } }); this.r.feed.append(el); this.feed.push({ el, at: this.clock + keep - 9, key: k, x, z }); while (this.feed.length > 5) this.feed.shift()!.el.remove();
  }
  private ban(text: string) { html(this.r.banner, `${icon('alert')}<b></b>`); this.r.banner.querySelector('b')!.textContent = text; this.r.banner.hidden = false; this.banT = 4.500; }
  onEvent(e: SimEvent): void {
    this.mini.onEvent(e); const { t, game, lang } = this.ctx, me = game.me, { sim } = this;
    if (e.t === 'alert') { if (e.player !== me) return; const bad = e.kind !== 'reinforce'; const at = e.x !== 0 || e.z !== 0; if (bad && at) this.mini.ring(e.x, e.z, e.kind === 'point' ? '#e9c25a' : undefined); if (e.kind === 'point') return; /* metni 'captured' olayı yazar */ if (e.kind === 'ballistic' || e.kind === 'wave' || e.kind === 'hq') this.ban(t(`e_${e.kind}`)); this.push({ attack: 'alert', hq: 'hq', point: 'flag', incoming: 'artillery', squadlost: 'dead', reinforce: 'rifle', lowtickets: 'flag', wave: 'assaulting', ballistic: 'ballistic' }[e.kind], t(`e_${e.kind}`), e.x, e.z, bad ? 'bad' : 'good'); }
    else if (e.t === 'captured') { const p = sim.points.find(q => q.id === e.point); if (!p) return; if (e.player === me) this.push('flag', t('e_took', { p: p.name }), p.x, p.z, 'good'); else if (e.prev === me) this.push('flag', t('e_lost', { p: p.name }), p.x, p.z, 'bad'); else if (e.player >= 0) this.push('flag', t('e_other', { p: p.name, f: nm(lang, FACTION[sim.players[e.player].faction]) }), p.x, p.z); }
    else if (e.t === 'built') { if (e.player !== me) return; const s = sim.structure(e.structure); if (s && !['wire', 'sandbag', 'mine'].includes(s.type)) this.push(s.type, t('e_built', { s: this.sname(s) }), s.x, s.z, 'good', 6); }
    else if (e.t === 'structCaptured') { const s = sim.structure(e.structure); if (s && e.player === me) this.push(s.type, t('e_bldg', { s: this.sname(s) }), s.x, s.z, 'good', 6); }
    else if (e.t === 'wreck') { const u = sim.unit(e.unit); if (!u || u.kind !== 'vehicle') return; if (u.player === me) { this.push(u.type, t('e_wreck', { u: this.uname(u) }), e.x, e.z, 'bad'); this.mini.ring(e.x, e.z); } else if (sim.visible(me, u)) this.push(u.type, t('e_wreckEnemy', { u: this.uname(u) }), e.x, e.z, 'good'); }
    else if (e.t === 'collapse') { const s = sim.structure(e.structure); if (s && s.player === me && !['wire', 'sandbag', 'mine', 'ied'].includes(s.type)) this.push(s.type, t('e_collapse', { s: this.sname(s) }), e.x, e.z, 'bad'); }
    else if (e.t === 'voice') { const u = sim.unit(e.unit); if (!u || u.player !== me) return; const m = ({ dragging: ['dragging', 'e_drag'], noammo: ['ammo', 'e_noammo'], mines: ['mine', 'e_mines'], tank: ['tank', 'e_tank'] } as const)[e.line as 'dragging']; if (m) this.push(m[0], t(m[1]), e.x, e.z, '', 6); }
    else if (e.t === 'revived') { const u = sim.unit(e.unit); if (u && u.player === me) this.push('healing', t('e_revived'), u.x, u.z, 'good', 6); }
    else if (e.t === 'gameover') this.toggleBuild(false);
  }

  // ---------------------------------------------------------------- her kare
  frame(dt: number): void {
    this.clock += dt; this.flash += dt; this.mini.update(dt); if (this.banT > 0 && (this.banT -= dt) <= 0) this.r.banner.hidden = true; if (this.goalT > 0) this.goalT -= dt; show(this.r.goal, this.goalT > 0 && this.ctx.game.state !== 'paused');
    while (this.feed.length && this.clock - this.feed[0].at > 9) this.feed.shift()!.el.remove();
    if (this.flash > .125) { this.flash = 0; this.tick(); this.osd.tick(); } this.osd.frame(dt); this.hint(dt);
  }
  private hint(dt: number) {
    const { game, t, lang } = this.ctx, w = this.r.hint, tl = game.tool, tag = w.firstElementChild as HTMLElement; let s = '', bad = false; const x = ` <small>${t('t_cancel')}</small>`;
    if (tl.kind === 'fort') { bad = !tl.valid; s = `<b>${nm(lang, FORT[tl.type])}</b><span>${t(bad ? 't_bad' : 't_place')}</span>${x}`; }
    else if (tl.kind === 'trench' || tl.kind === 'digtunnel') { let m = 0; for (let i = 1; i < tl.path.length; i++) m += Math.hypot(tl.path[i].x - tl.path[i - 1].x, tl.path[i].z - tl.path[i - 1].z); bad = !tl.valid && m > 0; const over = tl.cost > this.me.supply; s = `<b>${t(tl.kind === 'trench' ? 'a_trench' : 'a_tunnel')}</b><span>${m > 0 ? `${t('t_lineLen', { m: Math.round(m), c: Math.round(tl.cost) })}${over ? `. ${t('needSupply')}` : bad ? `. ${t('t_lineBad')}` : ''}` : t('t_line')}</span>${x}`; bad ||= over; }
    else if (tl.kind === 'power') s = `<b>${nm(lang, POWER[tl.power])}</b><span>${t(tl.aiming ? 't_aiming' : POWER[tl.power].aim ? 't_aim' : 't_power')}</span>${x}`;
    else if (tl.kind !== 'none') s = `<b>${t(({ attackMove: 'a_attack', grenade: 'a_grenade', smokegren: 'a_smoke', fpv: 'a_fpv', rally: 'rally' } as const)[tl.kind])}</b><span>${t(({ attackMove: 't_attack', grenade: 't_grenade', smokegren: 't_smoke', fpv: 't_fpv', rally: 't_rally' } as const)[tl.kind])}</span>${x}`;
    else { const hv = game.hover, k = hv ? `${hv.unit}:${hv.structure}` : ''; if (k !== this.hoverKey) { this.hoverKey = k; this.hoverT = 0; } this.hoverT += dt; if (hv && this.hoverT > .3 && game.state === 'playing') { const u = hv.unit >= 0 ? this.sim.unit(hv.unit) : undefined, st = !u && hv.structure >= 0 ? this.sim.structure(hv.structure) : undefined; const p = this.sim.players[(u ?? st)?.player ?? -1]; if (u?.alive) s = `<b class="f-${u.faction}"><i></i>${this.uname(u)}</b>`; else if (st?.alive) s = `<b class="${p ? `f-${p.faction}` : ''}"><i></i>${this.sname(st)}</b>`; } }
    show(w, !!s && this.mx > -900); if (!s) return; html(tag, s); cls(tag, 'badt', bad); cls(tag, 'mini', tl.kind === 'none'); const W = this.el.clientWidth, H = this.el.clientHeight, bw = w.offsetWidth, bh = w.offsetHeight; let px = this.mx + 20, py = this.my + 18; if (px + bw > W - 6) px = this.mx - bw - 14; if (py + bh > H - 6) py = this.my - bh - 12; w.style.transform = `translate(${Math.round(px)}px,${Math.round(py)}px)`;
  }
  /** Tezgâh ve sahte imleç için. */
  setPointer(x: number, y: number): void { this.mx = x; this.my = y; }
}
