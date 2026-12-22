// FPV dron kamerası üst katmanı: şerit cetvel yön göstergesi, artı işaret yerine açık çerçeve, pil hücreleri, sinyal, hedef mesafesi.
import { FORT, JAM_RADIUS, ROLE, VEHICLE } from '../core/defs';
import type { Role, Unit, VehicleType } from '../core/types';
import { clamp, cls, css, h, txt } from './dom';
import { nm } from './i18n';
import { icon } from './icons';
import { key, type Ctx } from './shared';

export class Osd {
  readonly el: HTMLElement; private tape = h('canvas', { width: 840, height: 88, class: 'tape' }); private f: Record<string, HTMLElement> = {}; private hor = h('div', { class: 'hor' }); private born = new Map<number, number>(); private bat = h('div', { class: 'bat' }); private jam: HTMLElement; private roll = 0; private last = 0;
  constructor(private ctx: Ctx) {
    const { t } = ctx, row = (id: string, l: string) => { const v = h('b'); this.f[id] = v; return h('div', null, h('span', null, l), v); };
    for (let i = 0; i < 6; i++) this.bat.append(h('i')); this.jam = h('div', { class: 'jam', hidden: true, html: icon('jammer') + `<span>${t('o_jam')}</span>` });
    this.el = h('div', { class: 'osd', hidden: true, 'aria-hidden': 'true' }, h('div', { class: 'scan' }), this.tape, h('div', { class: 'ret' }, h('i'), h('i'), h('i'), h('i'), h('u')), this.hor,
      h('div', { class: 'ol l' }, row('speed', t('o_speed')), row('alt', t('o_alt')), row('time', t('o_flight'))), h('div', { class: 'ol r' }, row('tgt', t('o_target')), row('dist', t('o_dist')), h('div', null, h('span', null, t('o_battery')), this.bat), row('sig', t('o_signal'))), this.jam,
      key(ctx, { icon: 'close', html: `<span>${t('o_exit')}</span>`, k: 'V', cls: 'tab ex', label: t('o_exit'), act: () => ctx.game.toggleDroneView() }));
  }
  private drone(): Unit | undefined { const { game } = this.ctx; return game.droneView >= 0 ? game.sim?.unit(game.droneView) : undefined; }
  tick(): void {
    const u = this.drone(), sim = this.ctx.game.sim; this.el.hidden = !u; if (!u || !sim) return; const { t, lang } = this.ctx, F = this.f; if (!this.born.has(u.id)) this.born.set(u.id, sim.time);
    const dec = (v: number) => v.toFixed(1).replace('.', lang === 'tr' ? ',' : '.'); txt(F.speed, `${Math.round(u.speed * 3.6)} km/${lang === 'tr' ? 'sa' : 'h'}`); txt(F.alt, `${dec(Math.max(0, u.y - sim.terrain.baseHeightAt(u.x, u.z)))} m`); txt(F.time, `${Math.floor(sim.time - this.born.get(u.id)!)} ${lang === 'tr' ? 'sn' : 's'}`);
    const g = u.target >= 0 ? sim.unit(u.target) : undefined; txt(F.tgt, g ? (g.kind === 'soldier' ? nm(lang, ROLE[g.type as Role]) : g.kind === 'vehicle' ? nm(lang, VEHICLE[g.type as VehicleType]) : t('drone')) : t('o_none')); txt(F.dist, g ? `${Math.round(Math.hypot(g.x - u.x, g.z - u.z))} m` : '–');
    const n = Math.ceil(clamp(u.battery, 0, 1) * 6); [...this.bat.children].forEach((e, i) => cls(e, 'on', i < n)); cls(this.bat, 'low', n <= 1);
    let jam = 1; for (const s of sim.structures) if (s.type === 'jammer' && s.alive && s.player !== u.player && s.built >= 1 && FORT.jammer) jam = Math.min(jam, clamp(Math.hypot(s.x - u.x, s.z - u.z) / (JAM_RADIUS * 1.6), 0, 1)); const sig = Math.round(clamp(jam * (.72 + .28 * u.battery), 0, 1) * 100); txt(F.sig, lang === 'tr' ? `%${sig}` : `${sig}%`); this.jam.hidden = jam > .8; css(this.el, '--noise', (1 - jam).toFixed(2));
  }
  frame(dt: number): void {
    const u = this.drone(); if (!u || this.el.hidden) return; const d = clamp(Math.atan2(Math.sin(u.yaw - this.last), Math.cos(u.yaw - this.last)) / Math.max(dt, .001), -2, 2); this.last = u.yaw; this.roll += (d * 14 - this.roll) * Math.min(1, dt * 4); this.hor.style.transform = `translate(-50%,-50%) rotate(${this.roll.toFixed(1)}deg)`;
    const c = this.tape, g = c.getContext('2d')!, W = c.width, H = c.height, deg = ((u.yaw * 180 / Math.PI + 90) % 360 + 360) % 360, k = W / 90, N = this.ctx.lang === 'tr' ? ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'] : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']; g.clearRect(0, 0, W, H); g.fillStyle = '#eceadb'; g.textAlign = 'center'; g.font = '700 30px "Sofia Sans Semi Condensed","Arial Narrow",sans-serif'; g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 5;
    for (let a = Math.ceil((deg - 45) / 5) * 5; a <= deg + 45; a += 5) { const x = W / 2 + (a - deg) * k, m = ((a % 360) + 360) % 360, big = m % 45 === 0; g.globalAlpha = 1 - Math.pow(Math.abs(a - deg) / 45, 3); g.fillRect(x - 1.5, 0, 3, big ? 26 : m % 15 === 0 ? 18 : 10); if (big) g.fillText(N[m / 45], x, 58); else if (m % 15 === 0) { g.globalAlpha *= .75; g.fillText(String(m), x, 52); } }
    g.globalAlpha = 1; g.beginPath(); g.moveTo(W / 2 - 11, H); g.lineTo(W / 2 + 11, H); g.lineTo(W / 2, H - 16); g.fill();
  }
}
