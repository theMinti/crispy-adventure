// El noktalarından şef hareketine: sağ/sol atama, kişiye uyum, baget ucu, nüans, giriş ve kesiş. Tarayıcısız sınanabilir. Özgün.
import { ZONES, ZONE_IDS } from '../core/layout';
import type { ZoneId } from '../core/types';
import { OneEuro2 } from './filter';
import { STRIDE } from './protocol';
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
/** kişinin rahat hareket aralığı: dışarı hızlı, içeri yavaş uyar */
class Range {
  constructor(public lo: number, public hi: number, private min: number, private max: number) {}
  feed(v: number, dt: number, shrink: number): void {
    const out = Math.min(1, dt * 6); if (v < this.lo) this.lo += (v - this.lo) * out; else this.lo += (v - this.lo) * Math.min(1, dt * shrink);
    if (v > this.hi) this.hi += (v - this.hi) * out; else this.hi += (v - this.hi) * Math.min(1, dt * shrink);
    const c = (this.lo + this.hi) / 2, h = clamp(this.hi - this.lo, this.min, this.max) / 2; this.lo = c - h; this.hi = c + h;
  }
  get c() { return (this.lo + this.hi) / 2; } get h() { return (this.hi - this.lo) / 2; }
}
class Slot { seen = -9; cap = -9; x = 0; y = 0; vx = 0; vy = 0; d = -1; }
const ZANG: Record<ZoneId, number> = { tiz: 0, tahta: 0, bakir: 0, pes: 0 };
export interface HandsOut { right(t: number, x: number, y: number): void; cue(t: number, z: ZoneId): void; cut(t: number): void }
export class Hands {
  mirror = true; aspect = 4 / 3;
  /** süzülmüş baget ucu (oyun birimi) ve son ölçümün yakalanma anı */
  readonly tip = new OneEuro2(1.4, 3, 6); lift = 0; fist = false; leftX = -0.9; pointing: ZoneId | null = null;
  /** 0..1: kişiye uyumun ilk öğrenme evresi */
  calibration = 0; readonly R = new Slot(); readonly L = new Slot();
  private rx = new Range(0.54, 0.80, 0.14, 0.5); private ry = new Range(0.34, 0.66, 0.18, 0.6); private ly = new Range(0.30, 0.74, 0.3, 0.6);
  private learnR = 0; private learnL = 0; private ext = 1; private lf = new OneEuro2(1.2, 2.5, 5); private rawX = 0; private rawY = 0; private rawT = -9; private skipped = 0;
  private openT = -9; private openFor = 0; private closeN = 0; private closeT = 0; private lastCut = -9;
  private poseT = -9; private poseZ: ZoneId | null = null; private poseN = 0; private offT = -9; private fired: ZoneId | null = null; private lastCue = -9;
  constructor(private readonly out: HandsOut) {}
  /** uyumu sıfırla (oyuncu değişti ya da yer değiştirdi) */
  recalibrate(): void { this.rx = new Range(0.54, 0.80, 0.14, 0.5); this.ry = new Range(0.34, 0.66, 0.18, 0.6); this.ly = new Range(0.30, 0.74, 0.3, 0.6); this.learnR = this.learnL = this.calibration = 0; }
  private cost(s: Slot, right: boolean, d: Float32Array, o: number, x: number, y: number, now: number): number {
    const label = (d[o] > 0.5) === this.mirror;   // etiket kişinin elidir; ters çevrilmiş görüntüde yer değiştirir
    let c = label === right ? 0 : 0.8 * d[o + 1]; c += 1.2 * Math.max(0, right ? 0.5 - x : x - 0.5);
    if (now - s.seen < 0.5) { const dt = Math.min(0.1, now - s.seen); c += Math.min(2, Math.hypot((x - s.x - s.vx * dt) * this.aspect, y - s.y - s.vy * dt) / 0.2); }
    return c;
  }
  /** t: görüntü anı; now: işlendiği an; n el; d: protocol.ts dizilimi */
  process(t: number, now: number, n: number, d: Float32Array): void {
    const px = (h: number) => { let s = 0; for (const i of PALM) s += d[h * STRIDE + 2 + i * 2]; s /= PALM.length; return this.mirror ? 1 - s : s; }, py = (h: number) => { let s = 0; for (const i of PALM) s += d[h * STRIDE + 3 + i * 2]; return s / PALM.length; };
    const { R, L } = this; let r = -1, l = -1; const x0 = n > 0 ? px(0) : 0, y0 = n > 0 ? py(0) : 0, x1 = n > 1 ? px(1) : 0, y1 = n > 1 ? py(1) : 0;
    if (n > 1 && Math.hypot((x0 - x1) * this.aspect, y0 - y1) < 0.05) n = 1;   // aynı el iki kez bulunmuş
    if (n > 0) {
      const r0 = this.cost(R, true, d, 0, x0, y0, now), l0 = this.cost(L, false, d, 0, x0, y0, now);
      if (n > 1) { const r1 = this.cost(R, true, d, STRIDE, x1, y1, now), l1 = this.cost(L, false, d, STRIDE, x1, y1, now); if (r0 + l1 <= r1 + l0) { r = 0; l = 1; } else { r = 1; l = 0; } } else if (r0 <= l0) r = 0; else l = 0;
    }
    if (r >= 0) this.take(R, r ? x1 : x0, r ? y1 : y0, now, t); if (l >= 0) this.take(L, l ? x1 : x0, l ? y1 : y0, now, t);
    if (r >= 0) this.right(t, d, r * STRIDE); if (l >= 0) this.left(t, d, l * STRIDE); this.calibration = Math.min(1, this.learnR / 4);
  }
  private take(s: Slot, x: number, y: number, now: number, t: number): void { const dt = t - s.cap; if (dt > 0 && dt < 0.3) { s.vx += ((x - s.x) / dt - s.vx) * 0.5; s.vy += ((y - s.y) / dt - s.vy) * 0.5; } else s.vx = s.vy = 0; s.d = dt > 0 && dt < 0.3 ? dt : 0; s.x = x; s.y = y; s.seen = now; s.cap = t; }
  private right(t: number, d: Float32Array, o: number): void {
    // uzanmış işaret parmağında uç, kalem/baget tutan kapalı elde boğum esas alınır; geçiş yavaş ki sıçramasın
    const e = clamp((extension(d, o, 1) - 0.65) / 0.25, 0, 1); this.ext += (e - this.ext) * 0.06; const X = (i: number) => { const v = d[o + 2 + i * 2]; return this.mirror ? 1 - v : v; }, Y = (i: number) => d[o + 3 + i * 2];
    const x = X(5) + (X(8) - X(5)) * this.ext, y = Y(5) + (Y(8) - Y(5)) * this.ext, s = this.R, dt = s.d, sp = Math.hypot(s.vx * this.aspect, s.vy);
    if (sp > 0.15 && dt > 0) { const k = this.learnR < 4 ? 0.3 : 0.012; this.rx.feed(x, dt, k); this.ry.feed(y, dt, k); this.learnR += dt; }
    let sx = 0.62 / this.rx.h, sy = 0.48 / this.ry.h; const ratio = sx / this.aspect / sy; if (ratio > 1.6) sx *= 1.6 / ratio; else if (ratio < 0.625) sy *= ratio / 0.625;   // en-boy bozulmasın
    const gx = clamp(0.05 + (x - this.rx.c) * sx, -1.9, 1.9), gy = clamp(-0.08 - (y - this.ry.c) * sy, -1.25, 1.25);
    if (t - this.rawT < 0.12 && this.skipped < 2 && Math.hypot(gx - this.rawX, gy - this.rawY) > 0.35 + 22 * (t - this.rawT)) { this.skipped++; return; }   // tek karelik sıçrama
    this.skipped = 0; if (t <= this.rawT) return; this.rawX = gx; this.rawY = gy; this.rawT = t; this.tip.push(t, gx, gy); this.out.right(t, gx, gy);
  }
  private left(t: number, d: Float32Array, o: number): void {
    const s = this.L, dt = s.d; if (dt > 0 && Math.abs(s.vy) > 0.12) { this.ly.feed(s.y, dt, this.learnL < 4 ? 0.08 : 0.006); this.learnL += dt; }
    this.lf.push(t, (s.x - 0.5) * 3, clamp((this.ly.hi - s.y) / (this.ly.hi - this.ly.lo), 0, 1)); this.lift = clamp(this.lf.y, 0, 1); this.leftX = clamp(this.lf.x, -1.6, 1.2);
    const e1 = extension(d, o, 1), e2 = (extension(d, o, 2) + extension(d, o, 3) + extension(d, o, 4)) / 3, all = (e1 + e2 * 3) / 4;
    // kesiş: açık el → yumruk (0.80 / 0.66 histerezis), iki kare onay
    if (all > 0.8) { this.openFor = t - this.openT < 0.15 ? this.openFor + dt : 0; this.openT = t; this.closeN = 0; this.fist = false; }
    else if (all < 0.66 && e1 < 0.74) { if (!this.closeN++) this.closeT = t; if (this.closeN === 2) { this.fist = true; if (this.closeT - this.openT < 0.6 && this.openFor > 0.1 && t - this.lastCut > 0.5) { this.lastCut = t; this.openFor = 0; this.out.cut(this.closeT); } } }
    else this.closeN = 0;
    // giriş: yalnız işaret parmağı uzanmış; parmağın gösterdiği yön, elin yerinden salondaki bölgeye olan yönle eşlenir
    if (e1 > 0.84 && e2 < 0.74) {
      const dx = (d[o + 2 + 16] - d[o + 2 + 10]) * (this.mirror ? -1 : 1) * this.aspect, dy = -(d[o + 3 + 16] - d[o + 3 + 10]), ang = Math.atan2(dx, dy), hx = clamp(this.leftX, -1.2, 0.2);
      let z: ZoneId = 'tiz', bd = 9; for (const id of ZONE_IDS) { ZANG[id] = Math.atan2(ZONES[id].x - hx, ZONES[id].y + 0.55); const a = Math.abs(ang - ZANG[id]) - (id === this.poseZ ? 0.08 : 0); if (a < bd) { bd = a; z = id; } }
      if (z !== this.poseZ) { this.poseZ = z; this.poseT = t; this.poseN = 0; } this.poseN++; this.offT = t; if (bd > 0.9) { this.pointing = null; return; } this.pointing = z;
      const need = this.fired ? 0.14 : 0.05; if (this.fired !== z && this.poseN >= 2 && t - this.poseT >= need && t - this.lastCue > 0.3) { this.fired = z; this.lastCue = t; this.out.cue(this.poseT, z); }
    } else if (t - this.offT > 0.12) { this.fired = null; this.poseZ = null; this.pointing = null; }
  }
}
const PALM = [0, 5, 9, 13, 17];
/** parmağın (1 işaret .. 4 serçe) düzlüğü: uç-boğum kirişi / kemik toplamı; düz ≈ 1, kapalı ≈ 0.4. 3B dünya noktalarıyla, elin yönünden bağımsız */
export function extension(d: Float32Array, o: number, f: number): number {
  const w = o + 44, j = 1 + f * 4; const D = (a: number, b: number) => Math.hypot(d[w + a * 3] - d[w + b * 3], d[w + a * 3 + 1] - d[w + b * 3 + 1], d[w + a * 3 + 2] - d[w + b * 3 + 2]);
  return D(j, j + 3) / (D(j, j + 1) + D(j + 1, j + 2) + D(j + 2, j + 3) + 1e-6);
}
