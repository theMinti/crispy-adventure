import type { MarketId } from '../core/types.ts';
import type { MarketView, SymbolView } from '../core/snapshot.ts';
import { calm, css, day, esc, money, nameOf, pct } from './format.ts';

const LABEL = 130;

/** Overlapping price lines, one per share, flowing left as sessions pass. */
export class Ridge {
  private g: CanvasRenderingContext2D;
  private view: MarketView | null = null;
  private old = new Map<string, { line: number[]; lo: number; hi: number }>();
  private scale = new Map<string, { lo: number; hi: number }>();
  private t0 = 0; private dur = 1; private shift = 0; private raf = 0;
  private flash = new Map<string, number>();
  private hover: { x: number; row: number } | null = null;
  private w = 0; private h = 0; private visible = true;
  private ink = { slip: css('--slip'), mist: css('--mist'), deep: css('--deep'), cobalt: css('--cobalt'), loss: css('--loss'), hue: '' };

  constructor(private c: HTMLCanvasElement, private tip: HTMLElement, private id: MarketId) {
    this.g = c.getContext('2d')!; this.ink.hue = css(`--${id}`);
    new ResizeObserver(() => {
      const d = Math.min(devicePixelRatio, 2); this.w = c.clientWidth; this.h = c.clientHeight;
      c.width = this.w * d; c.height = this.h * d; this.g.setTransform(d, 0, 0, d, 0, 0); this.kick();
    }).observe(c);
    new IntersectionObserver(e => { this.visible = e[e.length - 1].isIntersecting; this.kick(); }).observe(c);
    c.addEventListener('pointermove', e => {
      const r = c.getBoundingClientRect(), n = this.view?.symbols.length ?? 0; if (!n) return;
      this.hover = { x: e.clientX - r.left, row: Math.max(0, Math.min(n - 1, Math.round((e.clientY - r.top - this.base(0) + this.gap() * .5) / this.gap()))) };
      this.kick();
    });
    c.addEventListener('pointerleave', () => { this.hover = null; this.kick(); });
    c.addEventListener('keydown', e => {
      const n = this.view?.symbols.length ?? 0, step = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!step || !n) return;
      e.preventDefault();
      const h = this.hover ?? { x: this.plot(), row: 0 };
      this.hover = { x: Math.max(0, Math.min(this.plot(), h.x + step[0])), row: Math.max(0, Math.min(n - 1, h.row + step[1])) };
      this.kick();
    });
    c.addEventListener('blur', () => { this.hover = null; this.kick(); });
  }
  private plot() { return this.w - LABEL; }
  private gap() { const n = Math.max(1, this.view?.symbols.length ?? 1); return (this.h - 56) / n; }
  private base(i: number) { return 50 + this.gap() * (i + 1) - 6; }

  set(v: MarketView, stepMs: number) {
    const was = this.view;
    const newDay = !!was && was.symbols[0]?.days.at(-1) !== v.symbols[0]?.days.at(-1);
    this.old.clear();
    for (const s of was?.symbols ?? []) this.old.set(s.sym, { line: s.line, ...this.scale.get(s.sym)! });
    for (const s of v.symbols) this.scale.set(s.sym, { lo: Math.min(...s.line), hi: Math.max(...s.line) });
    this.view = v; this.shift = newDay ? 1 : 0;
    this.t0 = performance.now(); this.dur = calm.matches ? 1 : Math.min(stepMs * .95, 1500);
    this.kick();
  }
  /** Page position of a share's newest price, where trade effects start. */
  head(sym: string) {
    const i = this.view?.symbols.findIndex(s => s.sym === sym) ?? -1, r = this.c.getBoundingClientRect();
    if (i < 0) return null;
    this.flash.set(sym, performance.now()); this.kick();
    return { x: r.left + this.plot(), y: r.top + this.y(this.view!.symbols[i], i, this.view!.symbols[i].last, 1) };
  }
  private y(s: SymbolView, i: number, v: number, k: number) {
    const n = this.scale.get(s.sym)!, o = this.old.get(s.sym);
    const lo = o ? o.lo + (n.lo - o.lo) * k : n.lo, hi = o ? o.hi + (n.hi - o.hi) * k : n.hi;
    return this.base(i) - ((v - lo) / (hi - lo || 1)) * this.gap() * 1.75;
  }
  private kick() { if (!this.raf && this.visible) this.raf = requestAnimationFrame(this.draw); }

  private draw = (now: number) => {
    this.raf = 0;
    const { g, w, h, ink, view } = this; g.clearRect(0, 0, w, h);
    if (!view?.symbols.length || w < LABEL) return;
    const k = Math.min(1, (now - this.t0) / this.dur), W = this.plot();
    let busy = k < 1;
    view.symbols.forEach((s, i) => {
      const n = s.line.length, dx = W / (n - 1), off = this.shift * (1 - k) * dx;
      const o = this.old.get(s.sym), held = s.state === 'held', fl = this.flash.get(s.sym), f = fl ? Math.max(0, 1 - (now - fl) / 1400) : 0;
      if (f) busy = true;
      const prev = this.shift ? s.line[n - 2] : o?.line.at(-1) ?? s.last;
      const headV = prev + (s.last - prev) * k, hy = this.y(s, i, headV, k), b = this.base(i);
      const pts: [number, number][] = [];
      if (this.shift && o) pts.push([-dx + off, this.y(s, i, o.line[0], k)]);
      for (let j = 0; j < n - 1; j++) pts.push([j * dx + off, this.y(s, i, s.line[j], k)]);
      pts.push([W, hy]);
      g.save(); g.beginPath(); g.rect(0, 0, W, h); g.clip();
      const path = () => { g.beginPath(); pts.forEach(([x, y], j) => (j ? g.lineTo(Math.min(x, W), y) : g.moveTo(x, y))); };
      // Solid backing first, so nearer lines sit in front of those behind.
      path(); g.lineTo(W, b + 4); g.lineTo(-dx, b + 4); g.closePath(); g.fillStyle = ink.cobalt; g.fill();
      if (held || f) {
        const fill = g.createLinearGradient(0, 0, W, 0); fill.addColorStop(0, 'transparent'); fill.addColorStop(1, ink.hue);
        g.globalAlpha = .34 + f * .5; g.fillStyle = fill; g.fill(); g.globalAlpha = 1;
      }
      const st = g.createLinearGradient(0, 0, W, 0), c = held || f ? ink.hue : s.state === 'resting' ? '#8fa3ea' : '#dbe3ff';
      st.addColorStop(0, c + '30'); st.addColorStop(.55, c + 'b0'); st.addColorStop(1, c);
      path(); g.strokeStyle = st; g.lineWidth = 2; g.lineJoin = 'round';
      if (held || f) { g.shadowColor = ink.hue; g.shadowBlur = 10 + f * 22; }
      g.stroke();
      if (held && !calm.matches) { this.comet(pts, (now / 2600 + i * .37) % 1); busy = true; }
      g.restore();
      // Leader from the line's end to its label.
      g.beginPath(); g.moveTo(W, hy); g.bezierCurveTo(W + 12, hy, W + 8, b - 6, W + 20, b - 6); g.strokeStyle = c; g.globalAlpha = .6; g.lineWidth = 1; g.stroke(); g.globalAlpha = 1;

      g.beginPath(); g.arc(W, hy, held ? 5 : 4, 0, 7); g.fillStyle = held ? ink.slip : c; g.fill();
      if (held) { g.strokeStyle = ink.hue; g.lineWidth = 2; g.stroke(); }
      const on = this.hover?.row === i;
      g.font = `${held || on ? 750 : 600} 15px "Archivo Variable", sans-serif`; g.fillStyle = held || on ? ink.slip : ink.mist;
      g.fillText(s.sym, W + 26, b - 1);
      g.textAlign = 'right'; g.font = '600 13px "Archivo Variable", sans-serif'; g.fillStyle = s.chg < 0 ? ink.loss : ink.slip;
      g.fillText(pct(s.chg), w, b - 1); g.textAlign = 'left';
    });
    this.cross(view);
    if (busy) this.kick();
  };

  /** A streak of light running along a held line towards the newest price. */
  private comet(pts: [number, number][], k: number) {
    const g = this.g, n = pts.length, end = k * (n + 14), tail = 14;
    g.shadowColor = this.ink.slip; g.shadowBlur = 12; g.strokeStyle = this.ink.slip; g.lineCap = 'round';
    for (let j = Math.max(1, Math.ceil(end - tail)); j <= Math.min(n - 1, end); j++) {
      const f = 1 - (end - j) / tail; g.globalAlpha = f * f; g.lineWidth = 1 + 2.5 * f;
      g.beginPath(); g.moveTo(...pts[j - 1]); g.lineTo(...pts[j]); g.stroke();
    }
    g.globalAlpha = 1; g.shadowBlur = 0;
  }

  private cross(view: MarketView) {
    const { hover: hv, g, ink } = this;
    if (!hv) { this.tip.hidden = true; return; }
    const s = view.symbols[hv.row], n = s.line.length, W = this.plot(), j = Math.max(0, Math.min(n - 1, Math.round((hv.x / W) * (n - 1))));
    const x = (j * W) / (n - 1), y = this.y(s, hv.row, s.line[j], 1);
    g.strokeStyle = ink.mist; g.lineWidth = 1; g.beginPath(); g.moveTo(x, 20); g.lineTo(x, this.h); g.stroke();
    g.beginPath(); g.arc(x, y, 5, 0, 7); g.fillStyle = ink.slip; g.fill();
    this.tip.innerHTML = `<b>${money(this.id, s.line[j], 2)}</b><br>${esc(nameOf(this.id, s.sym))}, ${day(s.days[j], true)}`;
    this.tip.hidden = false;
    this.tip.style.transform = `translate(${Math.max(0, Math.min(this.w - this.tip.offsetWidth, x + (x > this.w / 2 ? -this.tip.offsetWidth - 12 : 12)))}px, ${Math.max(0, y - 58)}px)`;
  }
}
