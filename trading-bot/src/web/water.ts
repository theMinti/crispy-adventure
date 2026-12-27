import { calm } from './format.ts';

/** Slow swell behind the accounts. Trades drop rings into it. */
export class Water {
  private g: CanvasRenderingContext2D; private on = false; private raf = 0; private last = 0; private drops: { x: number; y: number; t: number; color: string }[] = [];
  constructor(private c: HTMLCanvasElement) {
    this.g = c.getContext('2d')!;
    new ResizeObserver(() => { const d = Math.min(devicePixelRatio, 2); c.width = c.clientWidth * d; c.height = c.clientHeight * d; this.g.setTransform(d, 0, 0, d, 0, 0); this.paint(performance.now()); }).observe(c);
    new IntersectionObserver(e => { this.on = e[e.length - 1].isIntersecting; if (this.on && !calm.matches) this.raf ||= requestAnimationFrame(this.tick); }).observe(c);
  }
  drop(x: number, y: number, color: string) { const r = this.c.getBoundingClientRect(); this.drops.push({ x: x - r.left, y: y - r.top, t: performance.now(), color }); if (this.drops.length > 8) this.drops.shift(); }
  private tick = (t: number) => { this.raf = this.on && !calm.matches ? requestAnimationFrame(this.tick) : 0; if (t - this.last > 30) { this.last = t; this.paint(t); } };
  private paint(t: number) {
    const g = this.g, w = this.c.clientWidth, h = this.c.clientHeight, s = t / 1000; g.clearRect(0, 0, w, h);
    g.lineWidth = 2; g.strokeStyle = '#fff';
    for (let y = 10, k = 0; y < h + 20; y += 22, k++) {
      g.globalAlpha = .035 + .03 * (1 + Math.sin(k * 1.7 + s * .4)); g.beginPath();
      for (let x = 0; x <= w + 16; x += 16) { const v = y + Math.sin(x / 90 + s * .7 + k * .9) * 6 + Math.sin(x / 37 - s * .5 + k) * 2.5; x ? g.lineTo(x, v) : g.moveTo(x, v); }
      g.stroke();
    }
    this.drops = this.drops.filter(d => t - d.t < 2200);
    for (const d of this.drops) for (let i = 0; i < 3; i++) {
      const k = (t - d.t - i * 220) / 1700; if (k <= 0 || k >= 1) continue;
      g.globalAlpha = (1 - k) ** 2 * .8; g.strokeStyle = d.color; g.lineWidth = 5 * (1 - k) + 1; g.beginPath(); g.ellipse(d.x, d.y, 30 + 340 * k, 14 + 150 * k, 0, 0, 7); g.stroke();
    }
    g.globalAlpha = 1;
  }
}
