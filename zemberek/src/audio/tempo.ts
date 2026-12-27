// Müzikal saat: tempo eğrisi × oyuncu çarpanı, ses zamanına karşı (t, q) geçmişi. Özgün.

/** Doğrusal ara değerli [q, v] eğrisi (aynı q'da iki nokta = basamak; sağdaki geçerli). */
export class Curve {
  private i = 0;
  constructor(readonly p: [number, number][]) { }
  at(q: number): number {
    const p = this.p, n = p.length; if (!n) return 0; if (q < p[0][0]) return p[0][1]; if (q >= p[n - 1][0]) return p[n - 1][1];
    let i = this.i; if (i >= n - 1 || p[i][0] > q) i = 0; while (i < n - 2 && p[i + 1][0] <= q) i++; this.i = i;
    const a = p[i], b = p[i + 1], w = b[0] - a[0]; return w <= 0 ? b[1] : a[1] + (b[1] - a[1]) * (q - a[0]) / w;
  }
}
/** q → sn (çarpan 1 iken) birikimli tablo; at() ucuzdur, bellek ayırmaz: oyun karede çok kez sorar. */
export class TempoMap {
  private readonly s: Float64Array; private i = 0;
  constructor(readonly p: [number, number][]) { this.s = new Float64Array(p.length); for (let i = 1; i < p.length; i++) this.s[i] = this.s[i - 1] + TempoMap.seg(p[i][0] - p[i - 1][0], p[i - 1][1], p[i][1]); }
  private static seg(dq: number, va: number, vb: number) { return Math.abs(vb - va) < 1e-6 ? 60 * dq / va : 60 * dq / (vb - va) * Math.log(vb / va); }
  sec(q: number): number {
    const p = this.p, n = p.length; if (q <= p[0][0]) return (q - p[0][0]) * 60 / p[0][1]; const L = p[n - 1]; if (q >= L[0]) return this.s[n - 1] + (q - L[0]) * 60 / L[1];
    let i = this.i; if (p[i][0] > q || p[i + 1][0] <= q) { let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m][0] <= q) lo = m; else hi = m; } this.i = i = lo; }
    const a = p[i], b = p[i + 1]; return this.s[i] + TempoMap.seg(q - a[0], a[1], a[1] + (b[1] - a[1]) * (q - a[0]) / (b[0] - a[0]));
  }
}
/** Halka tampon: monoton t, azalmayan q. */
export class History {
  private readonly N = 4096; private t = new Float64Array(this.N); private q = new Float64Array(this.N); private a = 0; private b = 0;   // [a, b)
  clear() { this.a = this.b = 0; }
  push(t: number, q: number) { this.t[this.b % this.N] = t; this.q[this.b % this.N] = q; this.b++; if (this.b - this.a > this.N) this.a = this.b - this.N; }
  get empty() { return this.b === this.a; }
  get lastT() { return this.t[(this.b - 1) % this.N]; } get lastQ() { return this.q[(this.b - 1) % this.N]; }
  get firstQ() { return this.q[this.a % this.N]; } get firstT() { return this.t[this.a % this.N]; }
  qAt(t: number): number {
    const { t: T, q: Q, N } = this; if (this.empty) return 0; if (t <= this.firstT) return this.firstQ; if (t >= this.lastT) return this.lastQ;
    let lo = this.a, hi = this.b - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m % N] <= t) lo = m; else hi = m; }
    const i = lo % N, j = hi % N, w = T[j] - T[i]; return w <= 0 ? Q[j] : Q[i] + (Q[j] - Q[i]) * (t - T[i]) / w;
  }
  /** q'ya İLK varılan an */
  tAt(q: number): number {
    const { t: T, q: Q, N } = this; if (this.empty) return 0; if (q <= this.firstQ) return this.firstT; if (q > this.lastQ) return this.lastT;
    let lo = this.a, hi = this.b - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (Q[m % N] < q) lo = m; else hi = m; }
    const i = lo % N, j = hi % N, w = Q[j] - Q[i]; return w <= 0 ? T[j] : T[i] + (T[j] - T[i]) * (q - Q[i]) / w;
  }
  /** t'den sonrasını sil; son nokta tam t'de kalır */
  cut(t: number) { if (this.empty || t >= this.lastT) return; const q = this.qAt(t); while (this.b > this.a && this.t[(this.b - 1) % this.N] >= t) this.b--; this.push(t, q); }
}
