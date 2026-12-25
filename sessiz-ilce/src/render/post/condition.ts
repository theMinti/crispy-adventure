// Oyuncu durumu → ekran efektleri (0..1). Eşikli ve yumuşatılmış; sağlıklı oyuncuda hepsi tam 0. (Bu proje için yazıldı.)
import type { SimEvent } from '../../core/types';
import type { FrameCtx } from '../shared/env';
import { clamp, smooth } from '../../core/math';
const mood = (l?: number) => [0, .18, .42, .7, 1][clamp(Math.round(l ?? 0), 0, 4)];
export class Condition {
  hurt = 0; beat = 0; bleed = 0; panic = 0; tired = 0; lid = 0; woozy = 0; infect = 0; pain = 0; dead = 0; crit = 0; pale = 0; flash = 0;
  private ph = 0; private t = 0; private blinkAt = 4; private blinkT = 9; private blinkDur = .3; private critCd = 0; private mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  /** Hareket azaltma: true/false zorla, null → sistem tercihi */ reduced: boolean | null = null;
  get calm(): boolean { return this.reduced ?? this.mq?.matches ?? false; }
  update(ctx: FrameCtx, snap = false): void {
    const p = ctx.sim.player, dt = ctx.dt, live = ctx.simDt > 0 || snap, calm = this.calm, to = (a: number, b: number, tau: number) => snap ? b : a + (b - a) * (1 - Math.exp(-dt / tau)); this.t += dt; this.critCd -= dt;
    const alive = !p.dead;
    this.hurt = to(this.hurt, alive ? smooth(58, 8, p.hp) : .35, .6); this.pale = to(this.pale, smooth(70, 25, p.blood), 1.2);
    const bl = p.wounds.reduce((s, w) => s + w.bleed * (w.bandage > 0 ? .15 : 1), 0); this.bleed = to(this.bleed, alive ? smooth(.35, 1.6, bl) : 0, .8);
    this.panic = to(this.panic, alive ? smooth(35, 100, p.panic) : 0, .7); this.tired = to(this.tired, alive ? Math.max(smooth(62, 100, p.fatigue), .28 * smooth(22, 0, p.endurance)) : 0, 1.5);
    this.woozy = to(this.woozy, alive ? Math.max(smooth(12, 90, p.drunk), mood(p.moods.drunk), .75 * smooth(30, 100, p.sick)) * (calm ? .25 : 1) : 0, 1.5);
    this.infect = to(this.infect, p.infected || p.infection > .02 ? smooth(.12, 1, p.infection) : 0, 2); this.dead = to(this.dead, alive ? 0 : 1, 1.7);
    this.pain = Math.max(0, this.pain - dt * 2.6) ; if (snap) this.pain = 0; this.crit = Math.max(0, this.crit - dt * 2.2); this.flash = this.flash < .004 ? 0 : this.flash * Math.exp(-dt * 6.5);
    // kalp: çift vuruş; can azaldıkça ve panikte hızlanır
    const need = Math.max(this.hurt, this.panic, this.bleed * .6); if (live) this.ph = (this.ph + dt * (58 + 52 * this.hurt + 46 * this.panic) / 60) % 1; const g = (x: number, w: number) => Math.exp(-(x * x) / (w * w)), q = this.ph; this.beat = need < .01 || !alive ? 0 : (g(q - .12, .055) + .62 * g(q - .38, .07)) * (calm ? .3 : 1);
    // göz kapağı: sabit düşüklük + arada dalma
    const drowsy = smooth(74, 100, p.fatigue); let lid = drowsy * .25; if (!calm && live && drowsy > .05 && alive) { this.blinkT += dt; if (this.t > this.blinkAt) { this.blinkT = 0; this.blinkDur = .28 + .9 * drowsy; this.blinkAt = this.t + this.blinkDur + 2.4 + 5.5 * (1 - drowsy) + 2 * Math.abs(Math.sin(this.t * 7.3)); } if (this.blinkT < this.blinkDur) lid += (.95 - lid) * Math.pow(Math.sin(Math.PI * this.blinkT / this.blinkDur), 1.5) * (.55 + .45 * drowsy); }
    this.lid = snap ? lid : lid + (this.lid - lid) * Math.exp(-dt * 22);
  }
  onEvent(e: SimEvent): void {
    if (e.t === 'hurt') this.pain = Math.max(this.pain, clamp(.3 + e.dmg / 28, .3, 1) * (this.calm ? .5 : 1));
    else if (e.t === 'zhit' && e.kill && e.part === 1 && this.critCd <= 0) { this.crit = 1; this.critCd = 7; }
    else if (e.t === 'thunder') this.flash = Math.max(this.flash, clamp(.28 - e.dist / 5000, .04, .28) * (this.calm ? .3 : 1));
  }
  /** Ana döngü isterse sim hızını bununla çarpar: ölümde ve arada bir kafa vuruşunda kısa ağır çekim. */
  get timeScale(): number { return this.dead > .02 ? 1 - .7 * Math.min(1, this.dead * 1.6) : this.crit > .55 ? .4 : this.crit > 0 ? .4 + .6 * (1 - this.crit / .55) : 1; }
}
