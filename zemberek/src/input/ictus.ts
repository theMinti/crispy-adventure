// Vuruş (ictus) algılayıcı. Özgün.
// Düşünce: her örnek anının iki yanındaki kısa pencerelere birer doğru oturtulur. İki doğrunun hız farkı (dv) köşede tepe yapar;
// doğruların zamanda en çok yaklaştığı an dönüş anıdır (örnekler arasına düşse de). Yumuşak üst dönüşler vuruş sayılmaz; dipler sayılır.
import { Trail } from './path';
export interface Ictus { t: number; x: number; y: number; dx: number; dy: number; force: number }
const DEAD = 0.18, SPEED = 0.45;     // sn ; birim/sn: gelişte en az hız
interface Fit { x: number; y: number; vx: number; vy: number; n: number }
const N = 160;   // ±75 ms, 1 kHz
const fit = (): Fit => ({ x: 0, y: 0, vx: 0, vy: 0, n: 0 });
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
export class IctusDetector {
  private s = new Trail(256); private a = fit(); private b = fit(); private T = new Float64Array(N); private X = new Float64Array(N); private Y = new Float64Array(N); private K = new Float64Array(6);
  private last = -9; private rms = 1.5; private done = 0; private peak = 0; private mem = 0; private best = 0; private bT = 0; private force = 0; private w: number;
  private readonly out: Ictus = { t: 0, x: 0, y: 0, dx: 0, dy: 0, force: 0 };
  /** win: en kısa pencere sn (fare ~0.045, kamera ~0.07); yavaş harekette `stretch` katına dek uzar */
  constructor(private readonly cb: (i: Ictus) => void, public win = 0.045, public stretch = 1.25) { this.w = win * 1.2; }
  reset(): void { this.s.clear(); this.best = this.peak = this.mem = 0; this.rms = 1.5; this.done = 0; }
  push(t: number, x: number, y: number): void {
    const s = this.s, c = s.cap; if (s.n && t - s.t[s.last] > 0.4) this.reset();
    if (!s.push(t, x, y)) return;
    // t - w'ye dek olan, henüz bakılmamış örnekleri merkez alıp sına
    let k = 0; while (k < s.n && s.t[(s.last - k + c) % c] > t - this.w) k++;
    let m = k; while (m < s.n && s.t[(s.last - m + c) % c] > this.done) m++;
    for (let j = m - 1; j >= k; j--) { const tc = s.t[(s.last - j + c) % c]; const dt = Math.min(0.1, tc - this.done); this.done = tc; this.test(tc, dt); }
  }
  /** [t0,t1] örneklerine en küçük karelerle doğru; tc'deki konum ve hız */
  private line(t0: number, t1: number, tc: number, o: Fit): void {
    const s = this.s, c = s.cap; let n = 0, lo = 0, hi = 0, st = 0, stt = 0, sx = 0, sy = 0, sxt = 0, syt = 0;
    for (let k = 0; k < s.n; k++) {
      const i = (s.last - k + c) % c, t = s.t[i]; if (t > t1 + 1e-6) continue; if (t < t0 - 1e-6 && (n >= 3 || t < t0 - 0.03)) break;
      const u = t - tc, px = s.x[i], py = s.y[i]; if (!n) hi = u; lo = u; n++; st += u; stt += u * u; sx += px; sy += py; sxt += px * u; syt += py * u;
    }
    const d = n * stt - st * st; o.n = 0; if (n < 2 || hi - lo < (t1 - t0) * 0.45) return;
    o.n = n; o.vx = (n * sxt - st * sx) / d; o.vy = (n * syt - st * sy) / d; o.x = (sx - o.vx * st) / n; o.y = (sy - o.vy * st) / n;
  }
  private test(tc: number, dt: number): void {
    const { a, b, w } = this; this.line(tc - w, tc, tc, a); this.line(tc, tc + w, tc, b); 
    if (this.best > 0 && tc - this.bT > w * 0.8) { if (tc - this.bT < 0.4) this.locate(); this.best = 0; }   // seyrek karede de bekletme
    if (!a.n || !b.n) return;
    const sa = Math.hypot(a.vx, a.vy), sb = Math.hypot(b.vx, b.vy);
    this.rms += (sa - this.rms) * Math.min(1, dt * 1.5); this.mem = Math.max(sa, this.mem * Math.exp(-dt / 0.12)); this.peak *= Math.exp(-dt / 2.5);
    const dvx = b.vx - a.vx, dvy = b.vy - a.vy, dv = Math.hypot(dvx, dvy);
    // dip: aşağı gelip yukarı dönen (ya da dibe vurup duran) hareket. Diğer yönlerde gerçek köşe gerekir; tepeden aşağı dönüş zayıf sayılır.
    const dip = a.vy < -0.5 * sa && b.vy > -0.25 * sa, cos = (a.vx * b.vx + a.vy * b.vy) / (sa * sb + 1e-6);
    const apex = dvy < -0.8 * Math.abs(dvx) ? clamp(0.3 + 0.9 * b.vy / (sb + 1e-6), 0.3, 1) : 1;
    const score = this.mem < SPEED || sa < 0.12 ? 0 : dip ? dv * 1.15 : sb > 0.22 * sa && cos < 0.92 ? dv * apex : 0;
    if (score > this.best && score > Math.max(0.38, 0.25 * this.rms, 0.42 * this.peak)) { this.best = score; this.bT = tc; this.force = 1 - Math.exp(-this.mem / 2.6); }
    else if (this.best > 0 && score < this.best * 0.7) { this.locate(); this.best = 0; }
    if (!this.best) this.w = this.win * clamp(2.4 / this.rms, 1, this.stretch);
  }
  /**
   * Dönüş anını incelt. Aynı pencereye iki model oturtulur: kırık doğru (köşe; kırılma anı taranır) ve parabol (yumuşak dönüş).
   * Hangisi veriyi daha iyi açıklıyorsa anı o belirler; arada yumuşak geçiş.
   */
  private locate(): void {
    const { s, w, bT, X, Y, T, out: o } = this, c = s.cap, r = w * 1.15; let n = 0;
    for (let k = 0; k < s.n && n < N; k++) { const i = (s.last - k + c) % c, t = s.t[i] - bT; if (t > r) continue; if (t < -r) break; T[n] = t; X[n] = s.x[i]; Y[n] = s.y[i]; n++; }
    let hB = Infinity, hT = 0; const m = w * 0.6;
    for (let j = -8; j <= 8; j++) { const e = this.solve(n, j / 8 * m, false); if (e < hB) { hB = e; hT = j / 8 * m; } }
    for (let st = m / 16; st > 0.0008; st /= 2) { const e0 = this.solve(n, hT - st, false), e1 = this.solve(n, hT + st, false); if (e0 < hB) { hB = e0; hT -= st; } else if (e1 < hB) { hB = e1; hT += st; } }
    const pE = this.solve(n, 0, true), K = this.K, dip = K[2 + 3] > 0 && K[1 + 3] - K[2 + 3] * r < 0;   // p = k0 + k1 t + k2 t²/2
    const pT = dip ? clamp(-K[4] / K[5], -w, w) : 0;
    if (K[5] < 0 && Math.abs(K[5]) > Math.abs(K[2]) && pE < hB * 0.8) return;   // yuvarlak üst dönüş
    const sharp = dip ? pE * pE / (pE * pE + hB * hB + 1e-18) : 1, u = pT + (hT - pT) * sharp;
    this.line(bT + u - w, bT + u, bT + u, this.a); const a = this.a, sa = Math.hypot(a.vx, a.vy) + 1e-6; o.t = bT + u; o.dx = a.vx / sa; o.dy = a.vy / sa;
    this.solve(n, hT, false); const hx = this.K[0], hy = this.K[3]; this.solve(n, 0, true); const px = this.K[0] + this.K[1] * u + this.K[2] * u * u / 2, py = this.K[3] + this.K[4] * u + this.K[5] * u * u / 2; o.x = px + (hx - px) * sharp; o.y = py + (hy - py) * sharp;
    if (o.t - this.last < DEAD) return; this.last = o.t; this.peak = Math.max(this.peak, this.best); o.force = this.force; this.cb(o);
  }
  /** iki eksende 3 bilinmeyenli en küçük kareler; dönen: kare artık toplamı, katsayılar K'da. par: [1,t,t²/2], değilse [1,(t-h)₋,(t-h)₊] */
  private solve(n: number, h: number, par: boolean): number {
    const { T, X, Y, K } = this; let a11 = 0, a12 = 0, a13 = 0, a22 = 0, a23 = 0, a33 = 0, x1 = 0, x2 = 0, x3 = 0, y1 = 0, y2 = 0, y3 = 0;
    for (let i = 0; i < n; i++) { const t = T[i], p = par ? t : Math.min(0, t - h), q = par ? t * t / 2 : Math.max(0, t - h); a11++; a12 += p; a13 += q; a22 += p * p; a23 += p * q; a33 += q * q; x1 += X[i]; x2 += X[i] * p; x3 += X[i] * q; y1 += Y[i]; y2 += Y[i] * p; y3 += Y[i] * q; }
    const c11 = a22 * a33 - a23 * a23, c12 = a13 * a23 - a12 * a33, c13 = a12 * a23 - a13 * a22, det = a11 * c11 + a12 * c12 + a13 * c13; if (Math.abs(det) < 1e-14) return Infinity;
    const c22 = a11 * a33 - a13 * a13, c23 = a12 * a13 - a11 * a23, c33 = a11 * a22 - a12 * a12;
    K[0] = (c11 * x1 + c12 * x2 + c13 * x3) / det; K[1] = (c12 * x1 + c22 * x2 + c23 * x3) / det; K[2] = (c13 * x1 + c23 * x2 + c33 * x3) / det;
    K[3] = (c11 * y1 + c12 * y2 + c13 * y3) / det; K[4] = (c12 * y1 + c22 * y2 + c23 * y3) / det; K[5] = (c13 * y1 + c23 * y2 + c33 * y3) / det;
    let e = 0; for (let i = 0; i < n; i++) { const t = T[i], p = par ? t : Math.min(0, t - h), q = par ? t * t / 2 : Math.max(0, t - h); const ex = X[i] - K[0] - K[1] * p - K[2] * q, ey = Y[i] - K[3] - K[4] * p - K[5] * q; e += ex * ex + ey * ey; }
    return e;
  }
}
