// Elin/bagetin son yolunu tutan tahsissiz halka tampon. Özgün.
/** Oyunun okuduğu biçim: `head` SONRAKİ yazılacak dizin; `n` geçerli örnek sayısı (≤ t.length). k. eski örnek (k = 0 en yeni): i = (head - 1 - k + t.length) % t.length. */
export interface PathBuf { n: number; t: Float64Array; x: Float32Array; y: Float32Array; head: number }
const MIN_DT = 0.0015;   // 8 kHz fareler 250 ms'yi taşırmasın: bundan sık örnekler son örneğe katılır
export class Trail implements PathBuf {
  n = 0; head = 0; /** en yeni örneğin dizini */ last = 0; readonly t: Float64Array; readonly x: Float32Array; readonly y: Float32Array;
  constructor(readonly cap = 512) { this.t = new Float64Array(cap); this.x = new Float32Array(cap); this.y = new Float32Array(cap); }
  clear(): void { this.n = 0; }
  /** zaman geri gitmez; gecikmiş örnek son ana kıstırılır. Yeni yuva açıldıysa true. */
  push(t: number, x: number, y: number): boolean {
    const c = this.cap; let fresh = true;
    if (this.n > 0) { const lt = this.t[this.last]; if (t < lt) t = lt; if (this.n > 1 && t - this.t[(this.last + c - 1) % c] < MIN_DT) fresh = false; }
    if (fresh) { this.last = this.head; this.head = (this.head + 1) % c; if (this.n < c) this.n++; }
    const i = this.last; this.t[i] = t; this.x[i] = x; this.y[i] = y; return fresh;
  }
}
/** t anındaki konum (doğrusal ara değer; uçlarda kıstırır). Yol boşsa false. */
export function pathAt(p: PathBuf, t: number, out: { x: number; y: number }): boolean {
  if (!p.n) return false; const c = p.t.length; const e = (p.head - 1 + c) % c; let j = e;
  if (t >= p.t[j]) { out.x = p.x[j]; out.y = p.y[j]; return true; }
  for (let k = 1; k < p.n; k++) {
    const i = (e - k + c) % c;
    if (p.t[i] <= t) { const d = p.t[j] - p.t[i], f = d > 0 ? (t - p.t[i]) / d : 0; out.x = p.x[i] + (p.x[j] - p.x[i]) * f; out.y = p.y[i] + (p.y[j] - p.y[i]) * f; return true; }
    j = i;
  }
  out.x = p.x[j]; out.y = p.y[j]; return true;
}
export interface Near { d: number; t: number; vx: number; vy: number }
/** [t0,t1] arasında yolun (x,y) hedefine en yakın geçişi: uzaklık, an ve o parçanın hızı. Parça üstünde sürekli sınar; hızlı geçişte örnek arasına düşen hedef kaçmaz. */
export function nearestOnPath(p: PathBuf, t0: number, t1: number, x: number, y: number, out: Near): boolean {
  out.d = Infinity; out.t = t1; out.vx = out.vy = 0; const c = p.t.length; const e = (p.head - 1 + c) % c; let j = e;
  if (p.n && p.t[j] >= t0 && p.t[j] <= t1) { out.d = Math.hypot(p.x[j] - x, p.y[j] - y); out.t = p.t[j]; }
  for (let k = 1; k < p.n; k++) {
    const i = (e - k + c) % c, ta = p.t[i], tb = p.t[j]; if (tb < t0) break;
    if (ta <= t1 && tb > ta) {
      const dx = p.x[j] - p.x[i], dy = p.y[j] - p.y[i], dt = tb - ta, l2 = dx * dx + dy * dy;
      let f = l2 > 1e-12 ? ((x - p.x[i]) * dx + (y - p.y[i]) * dy) / l2 : 1;
      f = Math.min(Math.min(1, (t1 - ta) / dt), Math.max(Math.max(0, (t0 - ta) / dt), f));
      const d = Math.hypot(p.x[i] + dx * f - x, p.y[i] + dy * f - y);
      if (d < out.d) { out.d = d; out.t = ta + dt * f; out.vx = dx / dt; out.vy = dy / dt; }
    }
    j = i;
  }
  return out.d < Infinity;
}
