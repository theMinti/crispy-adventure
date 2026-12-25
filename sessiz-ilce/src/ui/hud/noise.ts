// Gürültü göstergesi: çevrenin krokisi üstünde, çıkardığın sesin nereye kadar duyulduğu. Ölçek sese göre açılıp kapanır.
import type { GameApi } from '../../core/types';
import { h, num, txt } from './dom';
import { NIGHT_INK, drawMap } from './mapdraw';
const SCALES = [14, 30, 60, 125]; // m, kroki yarıçapı
export class NoiseGauge {
  readonly el: HTMLElement; private cv = h('canvas', { 'aria-hidden': 'true' }); private out = h('b'); private lab = h('span'); private map = document.createElement('canvas'); private mx = -1; private mz = -1; private rev = -1; private ms = 0;
  private r = 0; private hold = 0; private scale = SCALES[0]; private quiet = 0; private acc = 0; private far: { x: number; z: number; r: number; a: number }[] = []; private dirty = true; yaw = Math.PI / 4;
  constructor(private api: GameApi) { this.el = h('div', { class: 'hud-noise' }, this.cv, h('div', { class: 'hud-noise-t' }, this.out, this.lab)); }
  /** Şu an duyulan yarıçap, m */ get radius(): number { return this.r; }
  update(dt: number): void {
    const { sim, lang } = this.api, p = sim.player, now = sim.time.t; let peak = 0; this.far.length = 0;
    for (const n of sim.noise) { const age = now - n.t; if (age < 0 || age > 2) continue; if (Math.hypot(n.x - p.x, n.z - p.z) < 3) peak = Math.max(peak, n.r * (age < .35 ? 1 : 0)); else this.far.push({ x: n.x - p.x, z: n.z - p.z, r: n.r, a: 1 - age / 2 }); }
    if (peak >= this.r) { this.r = peak; this.hold = .45; } else if ((this.hold -= dt) < 0) this.r = Math.max(peak, this.r - dt * (6 + this.r * 1.6)); if (this.r < .3) this.r = 0;
    const want = SCALES.find(s => s * .92 >= this.r) ?? SCALES[3]; if (want > this.scale) { this.scale = want; this.quiet = 0; } else if (want < this.scale && (this.quiet += dt) > 1.6) { this.scale = want; this.quiet = 0; } else if (want === this.scale) this.quiet = 0;
    if ((this.acc += dt) < .066) return; this.acc = 0; // ~15 Hz
    const m = Math.round(this.r); txt(this.out, m ? `${num(m, lang, 0)} m` : lang ? 'Silent' : 'Sessiz'); txt(this.lab, m ? lang ? 'heard within' : 'duyulur' : ''); this.el.dataset.lv !== this.level(m) && (this.el.dataset.lv = this.level(m));
    this.draw(p.x, p.z);
  }
  private level(m: number): string { return m < 6 ? '0' : m < 18 ? '1' : m < 45 ? '2' : '3'; }
  private last = '';
  private draw(px: number, pz: number): void {
    const { sim } = this.api, S = this.cv.clientWidth || 84, k = Math.min(2, devicePixelRatio || 1), W = Math.round(S * k), sc = this.scale, tile = Math.max(1, Math.ceil(W / (sc * 2) * 1.0)), n = Math.ceil(sc * 1.45) * 2 + 2, x0 = Math.floor(px) - n / 2, z0 = Math.floor(pz) - n / 2, rv = sim.rev.edges + sim.rev.trees;
    const sig = `${W}|${px.toFixed(1)}|${pz.toFixed(1)}|${this.r.toFixed(1)}|${sc}|${this.yaw.toFixed(2)}|${rv}|${this.far.map(f => f.a.toFixed(1)).join()}`; if (sig === this.last) return; this.last = sig;
    if (this.mx !== x0 || this.mz !== z0 || this.ms !== sc || this.rev !== rv) { drawMap(sim.world, NIGHT_INK, Math.min(6, tile), x0, z0, n, this.map); this.mx = x0; this.mz = z0; this.ms = sc; this.rev = rv; }
    if (this.cv.width !== W) this.cv.width = this.cv.height = W; const g = this.cv.getContext('2d')!, u = W / 2 / sc, cs = getComputedStyle(this.el), red = cs.getPropertyValue('--nz').trim() || '#d5d8c8'; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, W); g.translate(W / 2, W / 2); g.rotate(Math.PI / 2 - this.yaw); g.scale(u, u);
    g.imageSmoothingEnabled = true; g.drawImage(this.map, x0 - px, z0 - pz, n, n);
    g.strokeStyle = 'rgba(147,155,139,.35)'; g.lineWidth = k / u * .8; for (const q of [.5, 1]) { g.beginPath(); g.arc(0, 0, sc * q * .98, 0, 7); g.stroke(); }
    for (const f of this.far) { g.globalAlpha = f.a * .8; g.strokeStyle = '#d5d8c8'; g.setLineDash([3 * k / u, 3 * k / u]); g.beginPath(); g.arc(f.x, f.z, Math.min(f.r, sc * .5), 0, 7); g.stroke(); } g.setLineDash([]); g.globalAlpha = 1;
    if (this.r > 0) { g.fillStyle = g.strokeStyle = red; g.globalAlpha = .2; g.beginPath(); g.arc(0, 0, this.r, 0, 7); g.fill(); g.globalAlpha = 1; g.lineWidth = 2 * k / u; g.stroke(); }
    g.fillStyle = '#f1efe6'; g.beginPath(); g.arc(0, 0, 2.4 * k / u, 0, 7); g.fill();
  }
}
