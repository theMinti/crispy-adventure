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
/** q0→q1 arası kaç saniye (çarpan 1 iken): parça parça kapalı çözüm. */
export function secondsBetween(tempos: [number, number][], q0: number, q1: number): number {
  if (q1 < q0) return -secondsBetween(tempos, q1, q0);
  const seg = (a: number, b: number, va: number, vb: number) => Math.abs(vb - va) < 1e-6 ? 60 * (b - a) / va : 60 * (b - a) / (vb - va) * Math.log(vb / va);
  const n = tempos.length; let s = 0; if (q0 < tempos[0][0]) { const e = Math.min(q1, tempos[0][0]); s += seg(q0, e, tempos[0][1], tempos[0][1]); }
  for (let i = 0; i < n - 1; i++) { const [a, va] = tempos[i], [b, vb] = tempos[i + 1]; const x = Math.max(q0, a), y = Math.min(q1, b); if (y <= x) continue; const f = (q: number) => va + (vb - va) * (q - a) / (b - a); s += seg(x, y, f(x), f(y)); }
  const L = tempos[n - 1]; if (q1 > L[0]) s += seg(Math.max(q0, L[0]), q1, L[1], L[1]); return s;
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
