import type { MarketId } from '../core/types.ts';
import { calm } from './format.ts';

/** The paint each market floats on, and the pigments for shares the bot holds. */
const GROUND: Record<MarketId, string[]> = {
  BIST: ['#1b2a86', '#2743bd', '#1b2a86', '#4f93e6', '#121a4a', '#cfe3ff', '#2743bd'],
  US: ['#0b4d3c', '#12795d', '#0b4d3c', '#35b48c', '#062b22', '#c8f3dd', '#12795d'],
};
const PIGMENT = ['#ffc21a', '#f2421f', '#ff8fb8', '#36cfe0', '#8d50dc', '#ff8a1f', '#16121c', '#ffe58a', '#b5123f', '#e3b6ff', '#a4d81f', '#7a3b12'];
const mix = (a: string, b: string, k: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');

interface Blob { p: number[]; color: string; live: boolean; box: [number, number, number, number] }
export interface Mark { sym: string; x: number; y: number; r: number; rings: number; color: string; blobs: Blob[]; sold: boolean }
interface Op { at: number; dur: number; from: number; begin?: () => void; step: (a: number, b: number) => void; end?: () => void }
export interface Rect { x: number; y: number; w: number; h: number }

/**
 * A marbling tray. Every colour is an outline whose points really move with the paint:
 * a new drop pushes everything outward by exactly its own area, a comb or stylus drags what it touches.
 */
export class Tray {
  private g: CanvasRenderingContext2D; private w = 0; private h = 0; private area: Rect = { x: 0, y: 0, w: 1, h: 1 };
  private blobs: Blob[] = []; private ops: Op[] = []; private raf = 0; private last = 0; private frame = 0; private seed: number; private poke: [number, number, number, number] | null = null;
  readonly marks = new Map<string, Mark>();
  constructor(readonly id: MarketId, private cv: HTMLCanvasElement, private moved: (t: number) => void) {
    this.g = cv.getContext('2d')!; this.seed = id === 'BIST' ? 7 : 23;
    // Anyone can stir the paint by dragging through it.
    cv.addEventListener('pointerdown', e => cv.setPointerCapture(e.pointerId));
    cv.addEventListener('pointermove', e => { if (!e.buttons) return; const p = this.poke; this.poke = [e.offsetX, e.offsetY, (p?.[2] ?? 0) + e.movementX, (p?.[3] ?? 0) + e.movementY]; if (calm.matches) { this.stir(); this.draw(0); } });
  }
  private rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }

  /** `area` is the part of the page not covered by the account plate or the comb. */
  fit(w: number, h: number, area: Rect) {
    if (!w || !h) return; const d = Math.min(devicePixelRatio, 2);
    if (w !== this.w || h !== this.h) {
      this.cv.width = w * d; this.cv.height = h * d; this.g.setTransform(d, 0, 0, d, 0, 0);
      if (this.w) { const a = w / this.w, b = h / this.h; for (const o of this.blobs) for (let i = 0; i < o.p.length; i += 2) { o.p[i] *= a; o.p[i + 1] *= b; } for (const m of this.marks.values()) { m.x *= a; m.y *= b; } }
      const first = !this.w; this.w = w; this.h = h; this.area = area; if (first) this.ground();
    }
    this.area = area; this.draw(performance.now()); this.kick();
  }
  get ready() { return this.w > 0; }
  /** Sprinkles the first paint, the way a tray is started. */
  private ground() {
    const n = 84, c = GROUND[this.id], { w, h } = this;
    for (let i = 0; i < n; i++) { const r = Math.sqrt((w * h * 1.9) / n / Math.PI) * (.55 + this.rnd() * .85); this.now(this.dropOp(w * (this.rnd() * 1.3 - .15), h * (this.rnd() * 1.3 - .15), r, c[i % c.length], null)); }
    for (let i = 0; i < 46; i++) this.now(this.dropOp(w * this.rnd(), h * this.rnd(), 3 + this.rnd() * 9, c[(i * 3 + 3) % c.length], null));
  }

  /** Brings the picture in line with what the bot holds. `gain` is the result so far, `sold` the result of a closed trade. */
  set(held: { sym: string; weight: number; gain: number }[], sold: (sym: string) => number, quick: boolean) {
    if (!this.w) return; let wait = 0; const has = new Set(held.map(h => h.sym)), go = (o: Op, gap = 0) => { o.at = performance.now() + wait; wait += gap; quick || calm.matches ? this.now(o) : this.ops.push(o); };
    for (const m of [...this.marks.values()]) if (!has.has(m.sym) && !m.sold) { m.sold = true; go(sold(m.sym) >= 0 ? this.flower(m) : this.swirl(m), 110); }
    for (const h of held) {
      let m = this.marks.get(h.sym);
      if (!m || m.sold) {
        const used = new Set([...this.marks.values()].filter(x => !x.sold).map(x => x.color)), color = PIGMENT.find(c => !used.has(c)) ?? PIGMENT[0], [x, y] = this.space();
        const r = Math.sqrt((this.area.w * this.area.h) / 10 / Math.PI) * .54 * Math.sqrt(Math.min(1.6, Math.max(.35, h.weight * 10)));
        m = { sym: h.sym, x, y, r, rings: 0, color, blobs: [], sold: false }; this.marks.set(h.sym, m);
        go(this.dropOp(x, y, r, color, m), 0);
        for (let i = 0; i < 5 && !quick; i++) { const a = this.rnd() * 6.28, d = r * (1.25 + this.rnd() * .7); go(this.dropOp(x + Math.cos(a) * d, y + Math.sin(a) * d, 2 + this.rnd() * 5, color, null), 18); }
        wait += 70;
      }
      const want = Math.min(7, Math.floor(h.gain * 10 + 1e-9));
      while (m.rings < want) { m.rings++; const k = m; go(this.dropOp(NaN, NaN, m.r * .3, m.rings % 2 ? GROUND[this.id][4] : m.color, k), 120); }
    }
    if (this.ops.length > 160) { const all = this.ops; this.ops = []; for (const o of all) this.now(o); }
    if (calm.matches) this.draw(performance.now()); this.kick();
  }
  /** The open spot furthest from every drop the bot holds. */
  private space(): [number, number] {
    const { x, y, w, h } = this.area, held = [...this.marks.values()].filter(m => !m.sold); let best: [number, number] = [x + w / 2, y + h / 2], far = -1;
    for (let i = 0; i < 90; i++) { const px = x + w * (.1 + this.rnd() * .8), py = y + h * (.17 + this.rnd() * .66), d = Math.min(...held.map(m => Math.hypot((m.x - px) * .8, (m.y - py) * 1.15)), Math.min(px - x, x + w - px) * 1.7, Math.min(py - y, y + h - py) * 1.7); if (d > far) { far = d; best = [px, py]; } }
    return best;
  }

  private now(o: Op) { o.begin?.(); const n = o.dur === 620 ? 3 : 20; for (let i = 0; i < n; i++) { const a = o.from + (1 - o.from) * i / n; o.step(a, o.from + (1 - o.from) * (i + 1) / n); } o.end?.(); this.tidy(); }
  private each(f: (p: number[], i: number) => void, near?: Rect) {
    for (const b of this.blobs) { if (near && (b.box[2] < near.x || b.box[0] > near.x + near.w || b.box[3] < near.y || b.box[1] > near.y + near.h)) continue; const p = b.p; for (let i = 0; i < p.length; i += 2) f(p, i); }
    for (const m of this.marks.values()) { const p = [m.x, m.y]; f(p, 0); if (Number.isFinite(p[0] + p[1])) { m.x = p[0]; m.y = p[1]; } }
  }
  private dropOp(x: number, y: number, r: number, color: string, m: Mark | null): Op {
    let b: Blob; const ease = (k: number) => 1 - (1 - k) ** 3, own = m && !Number.isNaN(x);
    return { at: 0, dur: 620, from: 0,
      begin: () => { const cx = m ? m.x : x, cy = m ? m.y : y; b = { p: [], color, live: !!m, box: [cx, cy, cx, cy] }; const n = Math.max(14, Math.min(110, Math.round(r * 1.3))); for (let i = 0; i < n; i++) b.p.push(cx + Math.cos(i * Math.PI * 2 / n) * .6, cy + Math.sin(i * Math.PI * 2 / n) * .6); this.blobs.push(b); m?.blobs.push(b); },
      step: (k0, k1) => {
        const da = r * r * (ease(k1) - ease(k0)), cx = m ? m.x : x, cy = m ? m.y : y, T = this.w * this.h * 1.7 / Math.PI, s = Math.sqrt(T / (T + da)), ox = this.area.x + this.area.w / 2, oy = this.area.y + this.area.h / 2;
        // Outward by the area added, then a hair inward everywhere so the tray never overflows.
        this.each((p, i) => { const dx = p[i] - cx, dy = p[i + 1] - cy, d2 = dx * dx + dy * dy, f = d2 > 1e-6 ? Math.sqrt(1 + da / d2) : 1; p[i] = ox + (cx + dx * f - ox) * s; p[i + 1] = oy + (cy + dy * f - oy) * s; });
        if (!m) { x = ox + (x - ox) * s; y = oy + (y - oy) * s; }
      }, end: () => { if (own && this.blobs.length > 170) this.trim(); } };
  }
  /** Sold at a profit: a stylus draws the drop out into petals and in between them. */
  private flower(m: Mark): Op {
    const n = 5, t0 = this.rnd() * 6;
    return { at: 0, dur: 1000, from: 0, begin: () => this.fade(m), step: (a, b) => {
      const R = m.r * 1.15, s = R * .2, near = { x: m.x - R * 2.4, y: m.y - R * 2.4, w: R * 4.8, h: R * 4.8 }, k = (a + b) / 2, cx = m.x, cy = m.y;
      const nibs = Array.from({ length: n * 2 }, (_, i) => { const t = t0 + i * Math.PI / n, out = i % 2 === 0, d = out ? R * (.25 + k * 1.15) : R * (1.35 - k * 1.05), v = (out ? 1 : -1) * R * (b - a) * (out ? 1.05 : .95); return [cx + Math.cos(t) * d, cy + Math.sin(t) * d, Math.cos(t) * v, Math.sin(t) * v]; });
      this.each((p, i) => { const x = p[i], y = p[i + 1]; for (const [nx, ny, vx, vy] of nibs) { const q = ((x - nx) ** 2 + (y - ny) ** 2) / (2 * s * s); if (q < 7) { const e = Math.exp(-q); p[i] += vx * e; p[i + 1] += vy * e; } } }, near);
    }, end: () => this.forget(m) };
  }
  /** Sold at a loss: the drop is swirled away. */
  private swirl(m: Mark): Op {
    const way = this.rnd() < .5 ? -1 : 1;
    return { at: 0, dur: 1100, from: 0, begin: () => this.fade(m), step: (a, b) => {
      const R = m.r * .8, cx = m.x + m.r * .3, cy = m.y, w = way * 6.5 * (b - a), near = { x: cx - R * 3.5, y: cy - R * 3.5, w: R * 7, h: R * 7 };
      this.each((p, i) => { const dx = p[i] - cx, dy = p[i + 1] - cy, t = w * Math.exp(-(dx * dx + dy * dy) / (2 * R * R)), c = Math.cos(t), s = Math.sin(t); p[i] = cx + dx * c - dy * s; p[i + 1] = cy + dx * s + dy * c; }, near);
    }, end: () => this.forget(m) };
  }
  private fade(m: Mark) { for (const b of m.blobs) b.color = mix(b.color, GROUND[this.id][1], .3); }
  private forget(m: Mark) { for (const b of m.blobs) b.live = false; if (this.marks.get(m.sym) === m) this.marks.delete(m.sym); }

  /** The monthly check: the comb goes up through the paint and back. `lift` moves the comb itself. */
  rake(teeth: number[], lift: (y: number) => void) {
    if (!this.w || calm.matches || !teeth.length || this.ops.some(o => o.dur === 1900)) return;
    const top = this.area.y + 46, low = this.area.y + this.area.h + 70, at = (k: number) => low + (top - low) * Math.sin(Math.PI * k) ** 1.2, gap = teeth.length > 1 ? Math.abs(teeth[1] - teeth[0]) : 30, s = gap * .2;
    this.ops.push({ at: performance.now(), dur: 1900, from: 0, step: (a, b) => {
      const half = b > .5 ? gap / 2 : 0;
      for (let q = 0; q < 2; q++) {
        const y0 = at(a + (b - a) * q / 2), y1 = at(a + (b - a) * (q + 1) / 2), v = (y1 - y0) * .27, cy = (y0 + y1) / 2;
        this.each((p, i) => { const e = (p[i + 1] - cy) / 30; if (e > 2.6 || e < -2.6) return; const x = p[i] - teeth[0] - half, d = (x - Math.round(x / gap) * gap) / s; p[i + 1] += v * Math.exp(-e * e - d * d); }, { x: -1e4, y: cy - 80, w: 2e4, h: 160 });
      }
      lift(at(b) - low);
    }, end: () => lift(0) }); this.kick();
  }
  private stir() { const [x, y, dx, dy] = this.poke!; this.poke = null; const s = 24, k = Math.min(1, 26 / (Math.hypot(dx, dy) || 1)); this.each((p, i) => { const q = ((p[i] - x) ** 2 + (p[i + 1] - y) ** 2) / (2 * s * s); if (q < 7) { const e = Math.exp(-q) * k * .8; p[i] += dx * e; p[i + 1] += dy * e; } }, { x: x - 95, y: y - 95, w: 190, h: 190 }); this.tidy(); }

  /** Keeps outlines smooth where paint stretches, light where it bunches up, and drops what left the tray. */
  private tidy() {
    const { w, h } = this; let total = 0; for (const b of this.blobs) total += b.p.length;
    // Past about 14,000 points the outlines get a little coarser instead of slower.
    const load = Math.max(1, total / 28000), max = 7 * load, min = 1.1 * load * load;
    for (const b of this.blobs) {
      const p = b.p, n = p.length, out: number[] = []; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, area = 0, rim = 0;
      for (let i = 0; i < n; i += 2) {
        const x = p[i], y = p[i + 1], j = (i + 2) % n, X = p[j], Y = p[j + 1], d = Math.abs(X - x) + Math.abs(Y - y);
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; area += x * Y - X * y; rim += d;
        const l = out.length; if (n > 40 && l && Math.abs(out[l - 2] - x) + Math.abs(out[l - 1] - y) < min) continue;
        out.push(x, y); if (d > max && x > -60 && x < w + 60 && y > -60 && y < h + 60) { const k = Math.min(6, Math.ceil(d / max)); for (let q = 1; q < k; q++) out.push(x + (X - x) * q / k, y + (Y - y) * q / k); }
      }
      b.p = out; b.box = [x0, y0, x1, y1]; if (!b.live && (Math.abs(area) < 26 || Math.abs(area) < rim * .7 || x1 < -40 || y1 < -40 || x0 > w + 40 || y0 > h + 40)) b.p = [];
    }
    if (this.blobs.some(b => !b.p.length)) this.blobs = this.blobs.filter(b => b.p.length);
  }
  /** On a long run the smallest old spots go first. */
  private trim() { const size = (b: Blob) => (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]), old = this.blobs.filter(b => !b.live).sort((a, b) => size(a) - size(b)).slice(0, 40), gone = new Set(old); this.blobs = this.blobs.filter(b => !gone.has(b)); }

  private kick() { if (!this.raf && !calm.matches) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); } }
  private tick = (t: number) => {
    this.raf = requestAnimationFrame(this.tick); if (!this.cv.offsetWidth) { const all = this.ops; this.ops = []; for (const o of all) this.now(o); return; }
    this.frame++; const busy = this.ops.length > 0 || !!this.poke;
    if (busy) {
      if (this.poke) this.stir();
      const done: Op[] = [];
      for (const o of [...this.ops]) { if (t < o.at) continue; if (!o.from && o.begin) { o.begin(); o.begin = undefined; } const k = Math.min(1, Math.max(o.from + .004, (t - o.at) / o.dur), o.from + .07); o.step(o.from, k); o.from = k; if (k >= 1) { o.end?.(); done.push(o); } }
      if (done.length) this.ops = this.ops.filter(o => !done.includes(o));
      if (this.frame % 2 || done.length) this.tidy();
    } else if (this.frame % 2) return;
    this.draw(t);
  };
  private draw(ms: number) {
    const { g, w, h } = this, t = ms / 1000; if (!w) return; g.fillStyle = GROUND[this.id][0]; g.fillRect(0, 0, w, h);
    g.lineWidth = .9; g.strokeStyle = 'rgb(255 255 255 / .3)'; g.lineJoin = 'round';
    for (const b of this.blobs) {
      const p = b.p, n = p.length; if (n < 6) continue; g.beginPath();
      for (let i = 0; i < n; i += 2) { const x = p[i] + 2.6 * Math.sin(p[i + 1] * .013 + t * .8), y = p[i + 1] + 2.6 * Math.sin(p[i] * .012 + t * .65); i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.closePath(); g.fillStyle = b.color; g.fill(); g.stroke();
    }
    this.moved(t);
  }
  /** The picture as it stands, for the year-end print. */
  print() { const c = document.createElement('canvas'), k = Math.min(1, 700 / this.w); c.width = this.w * k; c.height = this.h * k; c.getContext('2d')!.drawImage(this.cv, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .88); }
  /** A lifted print takes all the paint with it, so the next year starts on new ground. */
  clear() { this.blobs = []; this.ops = []; this.marks.clear(); if (this.w) this.ground(); }
}
