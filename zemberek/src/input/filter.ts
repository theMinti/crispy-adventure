// 1€ (One Euro) filtresi. Yöntem: G. Casiez, N. Roussel, D. Vogel, "1€ Filter: A Simple Speed-based Low-pass Filter for Noisy Input in Interactive Systems", CHI 2012. Kod makaledeki formüllerden özgün yazıldı.
const alpha = (cut: number, dt: number) => { const r = 2 * Math.PI * cut * dt; return r / (r + 1); };
export class OneEuro2 {
  x = 0; y = 0; vx = 0; vy = 0; private t = -1;
  /** minCut: durgunken kesim Hz (titreme); beta: hızla açılma (gecikme); dCut: türev kesimi */
  constructor(public minCut = 1.4, public beta = 3, public dCut = 5) {}
  reset(): void { this.t = -1; this.vx = this.vy = 0; }
  push(t: number, x: number, y: number): void {
    if (this.t < 0 || t - this.t > 0.4) { this.t = t; this.x = x; this.y = y; this.vx = this.vy = 0; return; }
    const dt = t - this.t; if (dt < 1e-4) return; this.t = t;
    // türev süzülmüş konuma göre alınır: konumla hız aynı evrede kalır, öngörü taşmaz
    const ad = alpha(this.dCut, dt); this.vx += ((x - this.x) / dt - this.vx) * ad; this.vy += ((y - this.y) / dt - this.vy) * ad;
    const a = alpha(this.minCut + this.beta * Math.hypot(this.vx, this.vy), dt); this.x += (x - this.x) * a; this.y += (y - this.y) * a;
  }
}
