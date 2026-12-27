import { calm } from './format.ts';

interface P { x: number; y: number; vx: number; vy: number; g: number; life: number; age: number; size: number; color: string; to?: { x: number; y: number }; fx: number; fy: number }
interface Ring { x: number; y: number; age: number; color: string }
interface Label { x: number; y: number; age: number; text: string; color: string }

/** One full-page canvas for trade effects. It only runs while something is on screen. */
export class Sparks {
  private g: CanvasRenderingContext2D;
  private ps: P[] = []; private rings: Ring[] = []; private labels: Label[] = [];
  private waves: { r: DOMRect; age: number; color: string }[] = [];
  private raf = 0; private last = 0;
  constructor(private c: HTMLCanvasElement) {
    this.g = c.getContext('2d')!;
    const fit = () => { const d = Math.min(devicePixelRatio, 2); c.width = innerWidth * d; c.height = innerHeight * d; this.g.setTransform(d, 0, 0, d, 0, 0); };
    fit(); addEventListener('resize', fit);
  }
  /** Buys gather in from the balance to the line; sells burst and stream back to the balance. */
  trade(kind: 'buy' | 'sell', x: number, y: number, home: { x: number; y: number }, color: string, text: string, lost: boolean) {
    if (calm.matches || document.hidden || y < -50 || y > innerHeight + 50) return;
    this.rings.push({ x, y, age: 0, color }, { x, y, age: -0.12, color });
    this.labels.push({ x, y: y - 14, age: 0, text, color });
    const buy = kind === 'buy';
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * 7, s = 60 + Math.random() * 260;
      this.ps.push({ x, y, fx: x, fy: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (lost ? 0 : 120), g: lost ? 620 : 260, life: .7 + Math.random() * .6, age: 0, size: 1 + Math.random() * 2.4, color });
    }
    const from = buy ? home : { x, y }, to = buy ? { x, y } : home;
    if (!lost) for (let i = 0; i < 34; i++)
      this.ps.push({ x: from.x, y: from.y, fx: from.x + (Math.random() - .5) * 40, fy: from.y + (Math.random() - .5) * 24, vx: (Math.random() - .5) * 260, vy: 0, g: 0, life: .75 + Math.random() * .5, age: -i * .012, size: 1.2 + Math.random() * 2, color, to });
    if (this.ps.length > 900) this.ps.splice(0, this.ps.length - 900);
    this.wake();
  }
  /** Rings of light spreading over one market when its mood or safety light changes. */
  wave(r: DOMRect, color: string) {
    if (calm.matches || document.hidden || r.bottom < 0 || r.top > innerHeight) return;
    this.waves.push({ r, age: 0, color }); this.wake();
  }
  private wake() { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.draw); } }
  private draw = (t: number) => {
    const g = this.g, dt = Math.min(.05, (t - this.last) / 1000); this.last = t;
    g.clearRect(0, 0, innerWidth, innerHeight);
    g.globalCompositeOperation = 'lighter';
    this.waves = this.waves.filter(w => (w.age += dt) < 1.6);
    for (const { r, age, color } of this.waves) {
      g.save(); g.beginPath(); g.rect(r.x - 16, r.y, r.width + 32, r.height); g.clip();
      for (let i = 0; i < 4; i++) {
        const k = (age - i * .13) / 1.2; if (k <= 0 || k >= 1) continue;
        g.globalAlpha = (1 - k) ** 1.5 * .7; g.strokeStyle = color; g.lineWidth = 14 * (1 - k) + 1;
        g.beginPath(); g.arc(r.x + 8, r.y + 110, r.width * 1.25 * (1 - (1 - k) ** 2), 0, 7); g.stroke();
      }
      g.restore();
    }
    this.ps = this.ps.filter(p => (p.age += dt) < p.life);
    for (const p of this.ps) {
      if (p.age < 0) continue;
      const k = p.age / p.life, ox = p.x, oy = p.y;
      if (p.to) {
        const e = k * k * (3 - 2 * k);
        p.x = p.fx + (p.to.x - p.fx) * e + Math.sin(k * Math.PI) * p.vx * .5;
        p.y = p.fy + (p.to.y - p.fy) * e - Math.sin(k * Math.PI) * 60;
        if (!k) continue;
      } else { p.vy += p.g * dt; p.vx *= 1 - 1.6 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
      g.globalAlpha = p.to ? Math.sin(k * Math.PI) : 1 - k;
      g.strokeStyle = p.color; g.lineWidth = p.size; g.lineCap = 'round';
      g.beginPath(); g.moveTo(p.to && k < .05 ? p.x : ox, p.to && k < .05 ? p.y : oy); g.lineTo(p.x, p.y); g.stroke();
    }
    this.rings = this.rings.filter(r => (r.age += dt) < .9);
    for (const r of this.rings) if (r.age > 0) {
      const k = r.age / .9; g.globalAlpha = (1 - k) ** 2; g.strokeStyle = r.color; g.lineWidth = 3 * (1 - k) + .5;
      g.beginPath(); g.arc(r.x, r.y, 6 + 70 * (1 - (1 - k) ** 3), 0, 7); g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    this.labels = this.labels.filter(l => (l.age += dt) < 1.7);
    for (const l of this.labels) {
      const k = l.age / 1.7; g.globalAlpha = Math.min(1, l.age * 8, (1 - k) * 3);
      g.font = '750 16px "Archivo Variable", sans-serif';
      const w = g.measureText(l.text).width + 20, x = Math.max(8, Math.min(innerWidth - w - 8, l.x - w)), y = Math.max(34, l.y - 26 * (1 - (1 - k) ** 3));
      g.fillStyle = l.color; g.beginPath(); g.roundRect(x, y - 26, w, 28, 6); g.fill();
      g.fillStyle = '#0b1f68'; g.fillText(l.text, x + 10, y - 7);
    }
    g.globalAlpha = 1;
    this.raf = this.ps.length || this.rings.length || this.labels.length || this.waves.length ? requestAnimationFrame(this.draw) : 0;
    if (!this.raf) g.clearRect(0, 0, innerWidth, innerHeight);
  };
}
