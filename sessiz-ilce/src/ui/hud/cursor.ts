// Nişan imleci, isabet işareti, hasar yönü.
import type { GameApi, SimEvent } from '../../core/types';
import { isGun, meleeOf } from '../../data/items';
import { gunStat } from '../../data/weapons';
import { clamp } from '../../core/math';
import { cls, h, show, sty, svg, txt } from './dom';
export class Cursor {
  readonly el: HTMLElement; private note = h('span'); private hitT = 0; private x = -99; private y = -99; private gap = 20; private hurtEl: HTMLElement; private hurts: { el: HTMLElement; t: number }[] = []; private stat = { uid: -1, key: '', range: 40, zoom: 1 };
  /** Kamera azimutu (rad) ve ekranda 1 metrenin piksel karşılığı; Hud.setView ile gelir. */
  yaw = Math.PI / 4; ppm = 0; anchor: [number, number] | null = null;
  constructor(root: HTMLElement, private api: GameApi) {
    this.el = h('div', { class: 'hud-cur', hidden: true }, h('i'), h('i'), h('i'), h('i'), h('u'), svg('<path d="M5 5l5 5M19 5l-5 5M5 19l5-5M19 19l-5-5"/>', '0 0 24 24', 'hud-hit'), this.note); this.hurtEl = h('div', { class: 'hud-hurts' }); root.append(this.hurtEl, this.el);
  }
  set(x: number, y: number): void { this.x = x; this.y = y; this.el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; }
  update(dt: number): void {
    const { sim, lang } = this.api, p = sim.player; show(this.el, p.aiming && !p.dead && this.x > -90); this.hitT -= dt; cls(this.el, 'hit', this.hitT > 0);
    for (let i = this.hurts.length - 1; i >= 0; i--) if ((this.hurts[i].t -= dt) < 0) { this.hurts[i].el.remove(); this.hurts.splice(i, 1); }
    if (!p.aiming) return; const it = p.right, gun = isGun(it); if (gun) { const key = it.uid + Object.values(it.gun.parts).map(q => q.id).join(); if (key !== this.stat.key) { const s = gunStat(it.gun); this.stat = { uid: it.uid, key, range: s.range, zoom: s.zoom }; } }
    const d = Math.hypot(p.aimX - p.x, p.aimZ - p.z), range = gun ? this.stat.range : meleeOf(it)?.reach ?? .9; let best = 1.1, hot = false; for (const z of sim.zombies) { if (z.state === 'dead' || z.seen < .3) continue; const q = Math.hypot(z.x - p.aimX, z.z - p.aimZ); if (q < best) { best = q; hot = true; } }
    const ppm = this.ppm || innerHeight / 17.5, want = gun ? clamp(p.spread * Math.max(d, 2) * ppm, 3, innerHeight * .22) : 7; this.gap += (want - this.gap) * Math.min(1, dt * 18); const far = d > range * (gun ? 1 : 1.25), blocked = gun && (it.gun.jam || (!it.gun.chambered && !it.gun.rounds));
    sty(this.el, '--g', this.gap.toFixed(1) + 'px'); cls(this.el, 'hot', hot && !far && !blocked); cls(this.el, 'far', far); cls(this.el, 'no', blocked); cls(this.el, 'mel', !gun);
    txt(this.note, blocked ? it.gun.jam ? lang ? 'Jammed' : 'Tutukluk' : lang ? 'Empty' : 'Boş' : gun && far ? lang ? 'Out of range' : 'Menzil dışı' : gun && hot ? `${Math.round(d)} m` : '');
  }
  onEvent(e: SimEvent): void {
    if (e.t === 'zhit') { this.hitT = e.kill ? .32 : .16; cls(this.el, 'kill', e.kill); }
    if (e.t === 'hurt') { // olayda yön yok: en yakın saldıran zombiye bak
      const p = this.api.sim.player; let bd = 4, a = NaN; for (const z of this.api.sim.zombies) { if (z.state === 'dead') continue; const d = Math.hypot(z.x - p.x, z.z - p.z) - (z.state === 'attack' ? 1.5 : 0); if (d < bd) { bd = d; a = Math.atan2(z.z - p.z, z.x - p.x); } }
      const el = h('div', { class: 'hud-hurt' + (Number.isNaN(a) ? ' all' : '') }, svg(Number.isNaN(a) ? '<circle r="100" stroke-width="7"/>' : '<path d="M-42 -100A108 108 0 0 1 42 -100L35 -84A91 91 0 0 0 -35 -84z" fill="currentColor" stroke="none"/>', '-120 -120 240 240', 'hud-hurt-s')); if (!Number.isNaN(a)) el.style.setProperty('--a', `${((a + Math.PI / 2 - this.yaw + Math.PI / 2) * 180 / Math.PI).toFixed(0)}deg`);
      if (this.anchor) { el.style.left = this.anchor[0] + 'px'; el.style.top = this.anchor[1] + 'px'; } if (this.hurts.length > 3) this.hurts.shift()!.el.remove(); this.hurtEl.append(el); this.hurts.push({ el, t: 1.1 });
    }
  }
}
