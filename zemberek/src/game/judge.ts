// Zamanlama ve hareket değerlendirmesi. Bütün anlar performance.now()/1000 saatinde.
import type { ChartEvent, Difficulty, Gesture, Grade, IOrchestra, ZoneId } from '../core/types';
import type { BeatEvent } from './chart';

export interface Verdict { e: ChartEvent; grade: Grade; dt: number; }
interface Pending { e: ChartEvent; done: boolean; best: number; cand: boolean; bestD: number; okTime: number; seen: number; heldAt: number; }
const WIN = { parlak: 0.075, iyi: 0.14, daginik: 0.22 };

export class Judge {
  readonly items: Pending[]; private head = 0; private lx = 0; private ly = 0; private lt = -1;
  radius = 0.27; scale = 1; latency = 0; /** girdinin geç gelme payı (kamera) */ delay = 0;
  /** etkin nüans şeridi / tutuş */
  swell: Pending | null = null; hold: Pending | null = null; holdSince = 0;
  constructor(chart: ChartEvent[], private orch: IOrchestra, private emit: (v: Verdict) => void, d: Difficulty, private onHold: (on: boolean) => void) {
    this.items = chart.map(e => ({ e, done: false, best: 0, cand: false, bestD: 9, okTime: 0, seen: 0, heldAt: 0 })); this.scale = [1.3, 1, 0.82][d]; this.radius = [0.33, 0.27, 0.22][d];
  }
  private grade(dt: number, k = 1): Grade | null { const a = Math.abs(dt) / (this.scale * k); return a <= WIN.parlak ? 'parlak' : a <= WIN.iyi ? 'iyi' : a <= WIN.daginik ? 'daginik' : null; }
  private finish(p: Pending, g: Grade, dt: number) { if (p.done) return; p.done = true; this.emit({ e: p.e, grade: g, dt }); }
  private at(q: number) { return this.orch.timeAt(q) + this.latency; }
  /** baget yolundan bir örnek */
  sample(t: number, x: number, y: number) {
    const dt = t - this.lt; if (this.lt < 0 || dt <= 0 || dt > 0.2) { this.lt = t; this.lx = x; this.ly = y; return; }
    const vx = (x - this.lx) / dt, vy = (y - this.ly) / dt, sp = Math.hypot(vx, vy); const wide = WIN.daginik * this.scale;
    for (let i = this.head; i < this.items.length; i++) {
      const p = this.items[i]; if (p.done || p.e.k !== 'beat') continue; const e = p.e as BeatEvent; const te = this.at(e.q); if (te > t + wide + 0.05) break;
      if (Math.abs(t - te) > wide + dt) continue;
      // parça-nokta uzaklığı
      const L2 = (x - this.lx) ** 2 + (y - this.ly) ** 2; let u = L2 > 1e-9 ? ((e.x - this.lx) * (x - this.lx) + (e.y - this.ly) * (y - this.ly)) / L2 : 1; u = Math.max(0, Math.min(1, u));
      const d = Math.hypot(this.lx + (x - this.lx) * u - e.x, this.ly + (y - this.ly) * u - e.y);
      if (d < this.radius && sp > 0.35 && (vx * e.dx + vy * e.dy > -0.25 * sp || d < this.radius * 0.45)) {
        if (d < p.bestD - 1e-4) { p.bestD = d; p.best = this.lt + dt * u - te; p.cand = true; }
      } else if (p.cand && d > this.radius) this.commit(p);
    }
    this.lt = t; this.lx = x; this.ly = y;
  }
  private commit(p: Pending) { const g = this.grade(p.best); if (g) this.finish(p, g, p.best); else { p.cand = false; p.bestD = 9; } }
  gesture(g: Gesture): 'ok' | 'none' | 'wrong' {
    if (g.k === 'cut' && this.hold) { const e = this.hold.e as Extract<ChartEvent, { k: 'hold' }>; const held = g.t - this.holdSince; if (held < e.min * 0.6) return 'none'; this.release(held >= e.min * 0.9 ? 'parlak' : 'iyi'); return 'ok'; }
    if (g.k !== 'cue' && g.k !== 'cut') return 'none'; let best: Pending | null = null, bd = 9, wrong = false;
    for (let i = this.head; i < this.items.length; i++) { const p = this.items[i]; if (p.done || p.e.k !== g.k) continue; const te = this.at(p.e.q); if (te > g.t + 0.6) break; const dt = g.t - te; if (Math.abs(dt) > 0.42) continue; if (g.k === 'cue' && (p.e as { zone: ZoneId }).zone !== g.zone) { wrong = true; continue; } if (Math.abs(dt) < Math.abs(bd)) { bd = dt; best = p; } }
    if (!best) return wrong ? 'wrong' : 'none'; const gr = this.grade(bd, 1.45); if (!gr) return 'none'; this.finish(best, gr, bd); return 'ok';
  }
  private release(g: Grade) { const h = this.hold!; this.hold = null; this.orch.release(); this.onHold(false); this.finish(h, g, 0); }
  /** her çerçeve; q = duyulan konum, lift = nüans eli */
  update(now: number, q: number, lift: number, dt: number) {
    const wide = WIN.daginik * this.scale; this.swell = null;
    for (let i = this.head; i < this.items.length; i++) {
      const p = this.items[i]; if (p.done) { if (i === this.head) this.head++; continue; } const e = p.e; const te = this.at(e.q); if (te > now + 1.5) break;
      if (e.k === 'beat') { if (p.cand && now > te + 0.09 + this.delay && now > this.lt + 0.04) this.commit(p); if (!p.done && now > te + wide + 0.03 + this.delay) { if (p.cand) this.commit(p); this.finish(p, 'kacti', 0); } }
      else if (e.k === 'cue' || e.k === 'cut') { if (now > te + wide * 1.45 + 0.03 + this.delay * 2) this.finish(p, 'kacti', 0); }
      else if (e.k === 'swell') {
        if (q >= e.q && q < e.q1) { this.swell = p; const u = (q - e.q) / (e.q1 - e.q); p.seen += dt; if (Math.abs(lift - (e.v0 + (e.v1 - e.v0) * u)) < 0.34 * Math.min(1.2, this.scale)) p.okTime += dt; }
        else if (q >= e.q1) { const r = p.seen > 0 ? p.okTime / p.seen : 0; this.finish(p, r > 0.78 ? 'parlak' : r > 0.55 ? 'iyi' : r > 0.35 ? 'daginik' : 'kacti', 0); }
      } else if (e.k === 'hold') {
        if (!p.heldAt && now > te - 0.4) { p.heldAt = te; this.orch.hold(e.q); }
        if (p.heldAt && !this.hold && now >= te) { this.hold = p; this.holdSince = now; this.onHold(true); }
        if (this.hold === p && now - this.holdSince > e.max) this.release('daginik');
      }
    }
  }
  get finished() { return this.head >= this.items.length; }
}
