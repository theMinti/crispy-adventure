// Teknik föy kalemi: çizim işlevi bir kez kaydedilir (Op listesi), sınır kutusuna sığdırılır, iki geçişte boyanır:
// 1) kalın mürekkep siluet (sağ alta hafif kaymış: değişken kontur), 2) düz tonlu dolgu + yön ışıklı gölge + ince iç çizgi.
// Yol dili SVG benzeri: M L H V C Q Z (küçük harf göreli) + `E cx cy rx ry` elips, `R x y w h r` yuvarlak dikdörtgen.
export const INK = '#1d2320';
export type Mat = [number, number, number, number, number, number];
export interface Geo { p: Path2D; inv?: Path2D; pts: number[]; min: number }
const geos = new Map<string, Geo>();
function geo(d: string): Geo {
  let g = geos.get(d); if (g) return g;
  const p = new Path2D(), pts: number[] = []; const tk = d.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? []; let i = 0, c = 'M', x = 0, y = 0, sx = 0, sy = 0;
  const n = () => +tk[i++]; const P = (a: number, b: number) => { pts.push(a, b); };
  while (i < tk.length) {
    if (/[A-Za-z]/.test(tk[i])) c = tk[i++]; const r = c >= 'a', ox = r ? x : 0, oy = r ? y : 0;
    switch (c.toUpperCase()) {
      case 'M': x = ox + n(); y = oy + n(); sx = x; sy = y; p.moveTo(x, y); P(x, y); c = r ? 'l' : 'L'; break;
      case 'L': x = ox + n(); y = oy + n(); p.lineTo(x, y); P(x, y); break;
      case 'H': x = ox + n(); p.lineTo(x, y); P(x, y); break;
      case 'V': y = oy + n(); p.lineTo(x, y); P(x, y); break;
      case 'Q': { const a = ox + n(), b = oy + n(); const x0 = x, y0 = y; x = ox + n(); y = oy + n(); p.quadraticCurveTo(a, b, x, y); P((x0 + 2 * a + x) / 4, (y0 + 2 * b + y) / 4); P(x, y); break; }
      case 'C': { const a = ox + n(), b = oy + n(), e = ox + n(), f = oy + n(); const x0 = x, y0 = y; x = ox + n(); y = oy + n(); p.bezierCurveTo(a, b, e, f, x, y); for (const t of [.25, .5, .75]) { const u = 1 - t; P(u * u * u * x0 + 3 * u * u * t * a + 3 * u * t * t * e + t * t * t * x, u * u * u * y0 + 3 * u * u * t * b + 3 * u * t * t * f + t * t * t * y); } P(x, y); break; }
      case 'Z': p.closePath(); x = sx; y = sy; break;
      case 'E': { const a = n(), b = n(), rx = n(), ry = n(); p.moveTo(a + rx, b); p.ellipse(a, b, rx, ry, 0, 0, 7); p.closePath(); for (let k = 0; k < 8; k++) P(a + Math.cos(k * .7854) * rx, b + Math.sin(k * .7854) * ry); break; }
      case 'R': { const a = n(), b = n(), w = n(), h = n(), q = n(); if (q) p.roundRect(a, b, w, h, Math.min(q, w / 2, h / 2)); else p.rect(a, b, w, h); P(a, b); P(a + w, b); P(a, b + h); P(a + w, b + h); break; }
      default: throw new Error('yol: ' + c + ' ' + d);
    }
  }
  let a = 1e9, b = 1e9, e = -1e9, f = -1e9; for (let k = 0; k < pts.length; k += 2) { a = Math.min(a, pts[k]); e = Math.max(e, pts[k]); b = Math.min(b, pts[k + 1]); f = Math.max(f, pts[k + 1]); }
  g = { p, pts, min: Math.min(e - a, f - b) }; if (geos.size > 6000) geos.clear(); geos.set(d, g); return g;
}
const inv = (g: Geo) => { if (!g.inv) { g.inv = new Path2D(); g.inv.rect(-3e3, -3e3, 6e3, 6e3); g.inv.addPath(g.p); } return g.inv; };

const mixC = new Map<string, string>(); const h2 = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
export function mix(a: string, b: string, t: number): string { const k = a + b + t; let r = mixC.get(k); if (!r) { const A = h2(a), B = h2(b); r = '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); mixC.set(k, r); } return r; }
export const dark = (c: string, t = .34) => mix(c, '#1b2226', t); export const light = (c: string, t = .3) => mix(c, '#f3efdf', t);
export const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

export interface Opt { sh?: number /*gölge payı 0..1, 0 yok*/; hi?: boolean; ln?: number /*iç çizgi çarpanı*/; out?: boolean /*dış kontura katıl*/; a?: number; cap?: CanvasLineCap }
export interface Op { k: 'f' | 't' | 'l' | '(' | ')'; g?: Geo; m: Mat; s: number; c: string; w: number; sh: number; hi: boolean; ln: number; out: boolean; a: number; cap: CanvasLineCap }
export interface State { fill: number; cond: number; full: boolean }
/** p.f dolgu, p.t boru (kalın çizgi), p.l ince çizgi, p.d çıkartma (çizgisiz leke/etiket) */
export class Pen {
  ops: Op[] = []; m: Mat = [1, 0, 0, 1, 0, 0]; k = 1; rot = 0; st: State = { fill: 1, cond: 1, full: true }; loose = false; private inClip = 0;
  private add(k: Op['k'], d: string, c: string, w: number, o: Opt, sh: number, ln: number) { const m = this.m; this.ops.push({ k, g: geo(d), m, s: Math.hypot(m[0], m[1]), c, w, sh: o.sh ?? sh, hi: o.hi ?? true, ln: o.ln ?? ln, out: !this.inClip && (o.out ?? true), a: o.a ?? 1, cap: o.cap ?? 'round' }); return this; }
  f(d: string, c: string, o: Opt = {}) { return this.add('f', d, c, 0, o, .3, 1); }
  t(d: string, w: number, c: string, o: Opt = {}) { return this.add('t', d, c, w, o, .3, 1); }
  l(d: string, w = 1, c = INK, a = 1, cap: CanvasLineCap = 'round') { return this.add('l', d, c, w, { a, cap, out: false }, 0, 0); }
  d(d: string, c: string, a = 1) { return this.add('f', d, c, 0, { a, out: false }, 0, 0); }
  at(x: number, y: number, fn: (p: this) => void, rot = 0, sx = 1, sy = sx) { const o = this.m, r = rot * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); this.m = mul(o, [c * sx, s * sx, -s * sy, c * sy, x, y]); fn(this); this.m = o; return this; }
  clip(d: string, fn: (p: this) => void) { this.add('(', d, '', 0, { out: false }, 0, 0); this.inClip++; fn(this); this.inClip--; this.ops.push({ ...this.ops[this.ops.length - 1], k: ')', g: undefined }); return this; }
}
export const mul = (A: Mat, B: Mat): Mat => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];

/** Kaydı W×H kutuya (kenar payıyla) sığdıran dönüşüm. rotDeg: tuvalde çevirme (uzun eşya çapraz) */
export function fit(p: Pen, W: number, H: number, pad: number, rotDeg: number): Mat {
  const r = rotDeg * Math.PI / 180, R: Mat = [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]; let a = 1e9, b = 1e9, c = -1e9, d = -1e9, cl = 0;
  for (const o of p.ops) { if (o.k === '(') cl++; if (o.k === ')') cl--; if (cl || !o.g || (!o.out && o.k !== 'l')) continue; const m = mul(R, o.m), e = o.w * o.s / 2, q = o.g.pts; for (let i = 0; i < q.length; i += 2) { const x = m[0] * q[i] + m[2] * q[i + 1] + m[4], y = m[1] * q[i] + m[3] * q[i + 1] + m[5]; if (x - e < a) a = x - e; if (x + e > c) c = x + e; if (y - e < b) b = y - e; if (y + e > d) d = y + e; } }
  const s = Math.min((W - 2 * pad) / Math.max(1, c - a), (H - 2 * pad) / Math.max(1, d - b)) * p.k;
  return mul([s, 0, 0, s, W / 2 - s * (a + c) / 2, H / 2 - s * (b + d) / 2], R);
}
let hatch: Path2D | null = null;
export function paint(ctx: CanvasRenderingContext2D, p: Pen, B: Mat, px: number) {
  const outer = Math.max(1, px * .017 + .35), inner = Math.max(.55, px * .0085 + .25), bs = Math.hypot(B[0], B[1]), detail = px >= 80;
  const T = (m: Mat, dx = 0, dy = 0) => ctx.setTransform(B[0] * m[0] + B[2] * m[1], B[1] * m[0] + B[3] * m[1], B[0] * m[2] + B[2] * m[3], B[1] * m[2] + B[3] * m[3], B[0] * m[4] + B[2] * m[5] + B[4] + dx, B[1] * m[4] + B[3] * m[5] + B[5] + dy);
  ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.lineCap = 'round';
  for (const o of p.ops) { if (!o.out || !o.g || o.k === 'l') continue; const s = o.s * bs; T(o.m, outer * .28, outer * .5); ctx.lineCap = o.cap; ctx.lineWidth = o.w + 2 * outer / s; ctx.stroke(o.g.p); }
  for (const o of p.ops) {
    if (o.k === ')') { ctx.restore(); continue; } const g = o.g!, s = o.s * bs; T(o.m);
    if (o.k === '(') { ctx.save(); ctx.clip(g.p); continue; }
    if (o.a !== 1) ctx.globalAlpha = o.a;
    if (o.k === 'l') { ctx.lineCap = o.cap; ctx.strokeStyle = o.c; ctx.lineWidth = o.w * inner / s; ctx.stroke(g.p); }
    else if (o.k === 't') {
      ctx.lineCap = o.cap; if (o.ln) { ctx.strokeStyle = INK; ctx.lineWidth = o.w + 2 * inner * .8 * o.ln / s; ctx.stroke(g.p); }
      ctx.strokeStyle = o.sh ? dark(o.c) : o.c; ctx.lineWidth = o.w; ctx.stroke(g.p); if (o.sh && o.w * s > 1.6) { const k = o.w * s * .16; T(o.m, -k * .7, -k); ctx.strokeStyle = o.c; ctx.lineWidth = o.w * .62; ctx.stroke(g.p); if (o.hi && o.w * s > 3.4) { T(o.m, -k * 1.5, -k * 1.9); ctx.strokeStyle = light(o.c); ctx.lineWidth = o.w * .16; ctx.stroke(g.p); } }
    } else {
      ctx.fillStyle = o.c; ctx.fill(g.p); const mn = g.min * s;
      if (o.sh && mn > (detail ? 2.2 : 3.6)) {
        const d = Math.min(mn * o.sh, px * .085); ctx.save(); ctx.clip(g.p); T(o.m, -d * .62, -d * .86); ctx.fillStyle = dark(o.c); ctx.fill(inv(g), 'evenodd');
        if (detail && mn > px * .16) { ctx.save(); T(o.m, -d * 1.5, -d * 2); ctx.clip(inv(g), 'evenodd'); ctx.setTransform(1, 0, 0, 1, 0, 0); hatch ??= mkHatch(); ctx.strokeStyle = dark(o.c, .62); ctx.lineWidth = .55; ctx.globalAlpha = .55; ctx.stroke(hatch); ctx.restore(); }
        if (o.hi && mn > (detail ? 5 : 11)) { const h = Math.max(.8, d * .3); T(o.m, h * .7, h); ctx.fillStyle = light(o.c); ctx.fill(inv(g), 'evenodd'); } ctx.restore(); T(o.m);
      }
      if (o.ln) { ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = inner * o.ln / s; ctx.stroke(g.p); }
    }
    if (o.a !== 1) ctx.globalAlpha = 1;
  }
}
function mkHatch() { const h = new Path2D(); for (let i = -600; i < 600; i += 3.4) { h.moveTo(i, 600); h.lineTo(i + 600, 0); } return h; }
