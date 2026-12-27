import { day, ink } from './format.ts';

export interface Line { name: string; color: string; dash?: boolean; y: number[] }
export interface PlotData { days: string[]; lines: Line[]; /** Horizontal marks, such as a stop price. */ marks?: { y: number; name: string }[]; show: (v: number) => string; end?: (v: number) => string; /** Equal steps mean equal percentage changes. */ log?: boolean }

/** A small line chart with labels at the line ends and a crosshair for mouse, touch and arrow keys. */
export class Plot {
  private g: CanvasRenderingContext2D; private d: PlotData | null = null; private at: number | null = null;
  private pad = 0; private raf = 0;
  constructor(private c: HTMLCanvasElement, private tip: HTMLElement, name: string) {
    this.g = c.getContext('2d')!; c.tabIndex = 0; c.setAttribute('role', 'img'); c.setAttribute('aria-label', name);
    new ResizeObserver(() => this.kick()).observe(c);
    const n = () => this.d?.days.length ?? 0;
    c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(); this.at = Math.max(0, Math.min(n() - 1, Math.round(((e.clientX - r.left) / (r.width - this.pad)) * (n() - 1)))); this.kick(); });
    c.addEventListener('pointerleave', () => { this.at = null; this.kick(); }); c.addEventListener('blur', () => { this.at = null; this.kick(); });
    c.addEventListener('keydown', e => { const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!s || !n()) return; e.preventDefault(); this.at = Math.max(0, Math.min(n() - 1, (this.at ?? n() - 1) + s * Math.max(1, Math.round(n() / 60)))); this.kick(); });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => this.kick());
  }
  set(d: PlotData) { this.d = d; this.kick(); }
  private kick() { this.raf ||= requestAnimationFrame(() => { this.raf = 0; this.draw(); }); }
  private draw() {
    const { c, g, d } = this, w = c.clientWidth, h = c.clientHeight, r = Math.min(devicePixelRatio, 2); if (!w || !d) return;
    c.width = w * r; c.height = h * r; g.setTransform(r, 0, 0, r, 0, 0);
    const soft = ink(c.parentElement!, '--soft'), full = ink(c.parentElement!, '--ink'), rule = ink(c.parentElement!, '--rule'), n = d.days.length;
    const font = (b: number) => `${b} 15px "Sofia Sans Semi Condensed Variable", sans-serif`; g.font = font(500);
    if (n < 2) { g.fillStyle = soft; g.fillText('The chart starts after two sessions.', 0, h / 2); this.tip.hidden = true; return; }
    const end = d.end ?? d.show, label = (l: Line) => `${l.name} ${end(l.y[n - 1])}`.trim(); g.font = font(700);
    this.pad = Math.ceil(Math.max(...d.lines.map(l => g.measureText(label(l)).width))) + 14;
    const all = [...d.lines.flatMap(l => l.y), ...(d.marks ?? []).map(m => m.y)]; let lo = Math.min(...all), hi = Math.max(...all); if (hi === lo) { hi *= 1.01; lo *= .99; }
    const W = w - this.pad, X = (i: number) => (i / (n - 1)) * W, f = d.log ? Math.log : (v: number) => v, Y = (v: number) => 12 + (1 - (f(v) - f(lo)) / (f(hi) - f(lo))) * (h - 44);
    g.font = font(500); g.fillStyle = soft; const first = day(d.days[0], true), last = day(d.days[n - 1], true), both = g.measureText(first).width + g.measureText(last).width + 12;
    // On a narrow chart the end date may run under the labels, and the first date goes if there is still no room.
    const right = both > W ? Math.min(w, both) : W; if (both <= w) g.fillText(first, 0, h - 6); g.textAlign = 'right'; g.fillText(last, right, h - 6); g.textAlign = 'left';
    g.lineWidth = 1; g.strokeStyle = rule; g.beginPath(); g.moveTo(0, h - 25.5); g.lineTo(W, h - 25.5); g.stroke();
    for (const m of d.marks ?? []) { g.strokeStyle = soft; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(0, Y(m.y)); g.lineTo(W, Y(m.y)); g.stroke(); g.setLineDash([]); g.fillText(m.name, 0, Y(m.y) + (Y(m.y) > h - 50 ? -6 : 16)); }
    for (const l of d.lines) {
      const col = ink(c.parentElement!, l.color), path = () => { g.beginPath(); l.y.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v)))); };
      if (!l.dash) { path(); g.lineTo(W, h - 26); g.lineTo(0, h - 26); g.closePath(); const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, col); f.addColorStop(1, 'transparent'); g.globalAlpha = .3; g.fillStyle = f; g.fill(); g.globalAlpha = 1; }
      path(); g.strokeStyle = col; g.lineWidth = l.dash ? 2 : 2.5; g.lineJoin = 'round'; g.setLineDash(l.dash ? [5, 4] : []);
      g.stroke(); g.setLineDash([]);
      if (!l.dash) { g.beginPath(); g.arc(W, Y(l.y[n - 1]), 5, 0, 7); g.fillStyle = col; g.fill(); }
    }
    // End labels, pushed apart when the lines finish close together.
    const ys = d.lines.map(l => Y(l.y[n - 1]) + 5);
    if (ys.length === 2 && Math.abs(ys[0] - ys[1]) < 18) { const m = Math.max(23, Math.min(h - 42, (ys[0] + ys[1]) / 2)), s = ys[0] <= ys[1] ? -9 : 9; ys[0] = m + s; ys[1] = m - s; }
    d.lines.forEach((l, i) => { g.font = font(l.dash ? 500 : 700); g.fillStyle = l.dash ? soft : full; g.fillText(label(l), W + 11, Math.max(14, ys[i])); });
    if (this.at == null || this.at >= n) { this.tip.hidden = true; return; }
    const i = this.at, x = X(i); g.strokeStyle = full; g.lineWidth = 1; g.beginPath(); g.moveTo(x, 4); g.lineTo(x, h - 26); g.stroke();
    for (const l of d.lines) { g.beginPath(); g.arc(x, Y(l.y[i]), 4.5, 0, 7); g.fillStyle = full; g.fill(); }
    this.tip.replaceChildren(...[day(d.days[i], true), ...d.lines.map(l => `${l.name} ${d.show(l.y[i])}`.trim())].flatMap((t, k) => (k ? [document.createElement('br'), t] : [t])));
    this.tip.hidden = false; const tw = this.tip.offsetWidth;
    this.tip.style.transform = `translate(${Math.max(0, Math.min(w - tw, x > W / 2 ? x - tw - 12 : x + 12))}px, 6px)`;
  }
}
