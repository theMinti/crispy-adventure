// İç mekân modelleri için sıkı paketlenmiş, indeksli geometri kurucu (GeoBuilder'dan ~10× hızlı, köşe başına 32 bayt).
// Nitelikler: position f32×3 · normal i8×4 · color u8×4 (karekök kodlu) · aMat u8×4 (rough, metal, emis, paint)
//             aLoc i16×4 (parça-yerel konum /4 m, w = parça tohumu) · aTex u8×4 (yüzey türü, yarı ölçüler: 2.55·(v/255)²)
import * as THREE from 'three';

/** Yüzey türleri — surface.ts içindeki dallarla aynı sırada. */
export const S = { plain: 0, wood: 1, enamel: 2, metal: 3, cloth: 4, atlas: 5, card: 6, ceramic: 7, brick: 8, straw: 9, label: 10, tile: 11, rubber: 12 } as const;
/** Saydam ağın türleri */
export const FX = { glass: 0, flame: 1, ember: 2, screen: 3, water: 4, steam: 5 } as const;
export interface Mat { t: number; c: number; r: number; m: number; e: number; p: number; s?: number }
const mk = (t: number, c: number, r: number, m = 0, e = 0, p = 0, s?: number): Mat => ({ t, c, r, m, e, p, s });
export const wd = (c: number, r = .72) => mk(S.wood, c, r), en = (c: number, r = .38) => mk(S.enamel, c, r, .05), me = (c: number, r = .5, m = .65) => mk(S.metal, c, r, m), cl = (c: number, r = .97) => mk(S.cloth, c, r), pl = (c: number, r = .6) => mk(S.plain, c, r), cd = (c = 0x8d6f4c) => mk(S.card, c, .95), ce = (c = 0xc9c6bb, r = .22) => mk(S.ceramic, c, r), br = (c = 0x7a4a35) => mk(S.brick, c, .95), st = (c = 0x9a7f45) => mk(S.straw, c, 1), lb = (c: number, r = .7) => mk(S.label, c, r), tl = (c = 0xb8b7a8) => mk(S.tile, c, .3), ru = (c = 0x1f1f20) => mk(S.rubber, c, .92), at = (cell: number, c = 0xffffff, r = .95) => mk(S.atlas, c, r, 0, 0, 0, cell / 8 + .02);
/** örnek renginden boyansın (tint × c) */ export const P = (m: Mat): Mat => ({ ...m, p: 1 });
/** yalnız `on` iken ışır */ export const glow = (c: number, e = .8): Mat => mk(S.plain, c, .8, 0, e);
export const fx = (t: number, c: number, r = .15, e = 0): Mat => mk(t, c, r, 0, e);
export const dim = (c: number, k: number) => { const f = (s: number) => Math.min(255, Math.max(0, ((c >> s) & 255) * k)) << s; return (f(16) & 0xff0000) | (f(8) & 0xff00) | (f(0) & 0xff); };

export interface O { no?: string /*atlanacak yüzler: r+x l-x u d f+z b-z*/; tp?: [number, number] /*üst yüz ölçeği*/; j?: number /*köşe bozulması*/; g?: 'x' | 'y' | 'z' /*damar ekseni*/; k?: number /*renk çarpanı*/; sm?: boolean }
type V3 = [number, number, number];
const FACES: [string, V3, V3, V3][] = [['r', [1, 0, 0], [0, 0, -1], [0, 1, 0]], ['l', [-1, 0, 0], [0, 0, 1], [0, 1, 0]], ['u', [0, 1, 0], [1, 0, 0], [0, 0, -1]], ['d', [0, -1, 0], [1, 0, 0], [0, 0, 1]], ['f', [0, 0, 1], [1, 0, 0], [0, 1, 0]], ['b', [0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class Kit {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private mat: number[] = []; private loc: number[] = []; private tex: number[] = []; private idx: number[] = [];
  private stack: THREE.Matrix4[] = []; private M = new THREE.Matrix4(); private N = new THREE.Matrix3(); private sd = .37; private cr = 1; private cg = 1; private cb = 1; private cm: Mat = pl(0x888888); private h: V3 = [0, 0, 0]; private gr = 0;
  get verts() { return this.pos.length / 3; } get tris() { return this.idx.length / 3; }
  private rnd() { this.sd = (this.sd * 97.31 + .1379) % 1; return this.sd; }
  push(x = 0, y = 0, z = 0, ry = 0, rz = 0, rx = 0, sx = 1, sy = sx, sz = sx): this { this.stack.push(this.M.clone()); this.M.multiply(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz))); this.N.getNormalMatrix(this.M); return this; }
  pop(): this { this.M = this.stack.pop() ?? new THREE.Matrix4(); this.N.getNormalMatrix(this.M); return this; }
  private begin(m: Mat, hx: number, hy: number, hz: number, k = 1, g?: 'x' | 'y' | 'z') {
    _c.set(m.c); this.cr = Math.sqrt(_c.r * k); this.cg = Math.sqrt(_c.g * k); this.cb = Math.sqrt(_c.b * k); this.cm = m; this.rnd();
    // ahşapta x = damar yönü olacak şekilde eksenleri döndür
    this.gr = m.t === S.wood || m.t === S.straw ? (g ? 'xyz'.indexOf(g) : hy >= hx && hy >= hz ? 1 : hz > hx ? 2 : 0) : 0; const q = (v: number) => Math.min(255, Math.round(Math.sqrt(Math.max(0, v) / 2.55) * 255)); this.h = this.gr === 1 ? [q(hy), q(hz), q(hx)] : this.gr === 2 ? [q(hz), q(hx), q(hy)] : [q(hx), q(hy), q(hz)];
  }
  /** p: parça-yerel (loc), konum = aynı + öteleme (ox,oy,oz) */
  private vert(lx: number, ly: number, lz: number, ox: number, oy: number, oz: number, nx: number, ny: number, nz: number, h = this.h): number {
    const i = this.verts; _v.set(lx + ox, ly + oy, lz + oz).applyMatrix4(this.M); _n.set(nx, ny, nz).applyMatrix3(this.N).normalize(); this.pos.push(_v.x, _v.y, _v.z); this.nor.push(_n.x * 127, _n.y * 127, _n.z * 127, 0);
    const f = .8 + .2 * Math.min(1, Math.max(0, _v.y) / .5); this.col.push(this.cr * f * 255, this.cg * f * 255, this.cb * f * 255, 255); const m = this.cm; this.mat.push(m.r * 255, m.m * 255, m.e * 255, m.p * 255);
    const g = this.gr, a = g === 1 ? ly : g === 2 ? lz : lx, b = g === 1 ? lz : g === 2 ? lx : ly, c = g === 1 ? lx : g === 2 ? ly : lz; this.loc.push(a * 8191, b * 8191, c * 8191, (m.s ?? this.sd) * 32767); this.tex.push(m.t, h[0], h[1], h[2]); return i;
  }
  private quad(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }
  /** sınırlarla kutu: x0..x1, y0..y1, z0..z1 */
  b(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: Mat, o: O = {}): this {
    const hx = (x1 - x0) / 2, hy = (y1 - y0) / 2, hz = (z1 - z0) / 2, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2; this.begin(m, hx, hy, hz, o.k, o.g); const no = (o.no ?? '') + (cy - hy < .002 && this.stack.length === 0 ? 'd' : '');
    const C: V3[] = []; for (let i = 0; i < 8; i++) { const sx = i & 1 ? 1 : -1, sy = i & 2 ? 1 : -1, sz = i & 4 ? 1 : -1, t = sy > 0 && o.tp ? o.tp : [1, 1], j = o.j ?? 0; C.push([sx * hx * t[0] + (this.rnd() - .5) * 2 * j, sy * hy + (this.rnd() - .5) * 2 * j, sz * hz * t[1] + (this.rnd() - .5) * 2 * j]); }
    const bent = !!(o.tp || o.j);
    for (const [id, n, u, v] of FACES) { if (no.includes(id)) continue; const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const s = [n[0] + u[0] * a + v[0] * b, n[1] + u[1] * a + v[1] * b, n[2] + u[2] * a + v[2] * b]; return C[(s[0] > 0 ? 1 : 0) | (s[1] > 0 ? 2 : 0) | (s[2] > 0 ? 4 : 0)]; }); let N: V3 = n;
      if (bent) { _a.set(cs[2][0] - cs[0][0], cs[2][1] - cs[0][1], cs[2][2] - cs[0][2]); _b.set(cs[3][0] - cs[1][0], cs[3][1] - cs[1][1], cs[3][2] - cs[1][2]); _a.cross(_b).normalize(); N = [_a.x, _a.y, _a.z]; }
      const i = cs.map(c => this.vert(c[0], c[1], c[2], cx, cy, cz, N[0], N[1], N[2])); this.quad(i[0], i[1], i[2], i[3]); }
    return this;
  }
  /** merkezle kutu */
  c(w: number, h: number, d: number, x: number, y: number, z: number, m: Mat, o: O = {}): this { return this.b(x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2, m, o); }
  /** Döndürülmüş kutu (merkez) */
  r(w: number, h: number, d: number, x: number, y: number, z: number, ry: number, rz: number, m: Mat, o: O = {}): this { this.push(x, y, z, ry, rz); this.b(-w / 2, w / 2, -h / 2, h / 2, -d / 2, d / 2, m, o); return this.pop(); }
  /** Y eksenli döner yüzey; pts [yarıçap, y] alttan üste. */
  lathe(pts: [number, number][], seg: number, x: number, y: number, z: number, m: Mat, o: O = {}): this {
    let y0 = 1e9, y1 = -1e9, R = 0; for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); R = Math.max(R, p[0]); } const cy = (y0 + y1) / 2; this.begin(m, 0, (y1 - y0) / 2, 0, o.k, 'y'); const hs: V3 = [...this.h], hc: V3 = [255, 255, 255]; if (this.gr === 1) { hs[1] = hs[2] = 255; } else { hs[0] = hs[2] = 255; }
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ra, ya] = pts[i], [rb, yb] = pts[i + 1], sl = Math.hypot(rb - ra, yb - ya) || 1, ny = (ra - rb) / sl, nr = (yb - ya) / sl, cap = Math.abs(ny) > .9;
      for (let s = 0; s < seg; s++) { const a0 = s / seg * Math.PI * 2, a1 = (s + 1) / seg * Math.PI * 2, am = (a0 + a1) / 2, na = o.sm ? a0 : am, nb = o.sm ? a1 : am, h = cap ? hc : hs; const V = (r: number, yy: number, a: number, n: number) => this.vert(Math.cos(a) * r, yy - cy, Math.sin(a) * r, x, y + cy, z, Math.cos(n) * nr, ny, Math.sin(n) * nr, h);
        if (ra < 1e-4) { const i0 = V(0, ya, a0, am), i1 = V(rb, yb, a0, na), i2 = V(rb, yb, a1, nb); this.idx.push(i0, i1, i2); } else if (rb < 1e-4) { const i0 = V(ra, ya, a0, na), i1 = V(0, yb, a0, am), i2 = V(ra, ya, a1, nb); this.idx.push(i0, i1, i2); } else { const i0 = V(ra, ya, a0, na), i1 = V(rb, yb, a0, na), i2 = V(rb, yb, a1, nb), i3 = V(ra, ya, a1, nb); this.quad(i0, i1, i2, i3); } }
    }
    return this;
  }
  /** Y silindiri: taban y0, üst y1; üst kapaklı */
  cyl(r: number, y0: number, y1: number, x: number, z: number, m: Mat, seg = 7, o: O & { rt?: number; open?: boolean; bot?: boolean } = {}): this { const rt = o.rt ?? r, p: [number, number][] = [[r, 0], [rt, y1 - y0]]; if (!o.open) p.push([0, y1 - y0 + .0001]); if (o.bot) p.unshift([0, 0]); return this.lathe(p, seg, x, y0, z, m, { sm: seg > 7, ...o }); }
  /** a→b boru */
  beam(a: V3, b: V3, r: number, m: Mat, seg = 5, o: O = {}): this { _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = _a.length(); _a.divideScalar(L); _q.setFromUnitVectors(_b.set(0, 1, 0), _a); this.stack.push(this.M.clone()); this.M.multiply(_m.compose(_p.set(a[0], a[1], a[2]), _q, _s.set(1, 1, 1))); this.N.getNormalMatrix(this.M); if (seg === 4) this.b(-r, r, 0, L, -r, r, m, o); else this.lathe([[0, 0], [r, .0001], [r, L], [0, L + .0001]], seg, 0, 0, 0, m, { sm: seg > 6, ...o }); return this.pop(); }
  /** Bükülmüş boru */
  pipe(p: V3[], r: number, m: Mat, seg = 5): this { for (let i = 0; i + 1 < p.length; i++) this.beam(p[i], p[i + 1], r, m, seg); return this; }
  /** Yumuşak (döşemeli) kutu: p-norm yuvarlatma; n bölme */
  soft(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: Mat, o: { p?: number; n?: number; j?: number; k?: number; no?: string } = {}): this {
    const hx = (x1 - x0) / 2, hy = (y1 - y0) / 2, hz = (z1 - z0) / 2, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, p = o.p ?? 5, n = o.n ?? 3, j = o.j ?? 0; this.begin(m, hx, hy, hz, o.k); const t0 = this.sd * 9; if (m.t !== S.atlas) this.h = [255, 255, 255];
    for (const [id, N, U, W] of FACES) { if (o.no?.includes(id)) continue; const g: number[] = [];
      for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) { const u = Math.sin((a / n - .5) * Math.PI) * .35 + (a / n * 2 - 1) * .65, v = Math.sin((b / n - .5) * Math.PI) * .35 + (b / n * 2 - 1) * .65; const c = [N[0] + U[0] * u + W[0] * v, N[1] + U[1] * u + W[1] * v, N[2] + U[2] * u + W[2] * v]; const s = Math.pow(Math.abs(c[0]) ** p + Math.abs(c[1]) ** p + Math.abs(c[2]) ** p, -1 / p) * (1 + j * Math.sin(c[0] * 5 + t0) * Math.sin(c[2] * 6 + t0 * 2) * Math.cos(c[1] * 4)); const q = c.map(e => e * s), nn = q.map(e => Math.sign(e) * Math.abs(e) ** (p - 1)); g.push(this.vert(q[0] * hx, q[1] * hy, q[2] * hz, cx, cy, cz, nn[0] / hx, nn[1] / hy, nn[2] / hz)); }
      for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const i = b * (n + 1) + a; this.quad(g[i], g[i + 1], g[i + n + 2], g[i + n + 1]); } }
    return this;
  }
  /** XY çokgenini (saat yönü tersi) Z boyunca uzat: z0..z1 */
  prof(pts: [number, number][], z0: number, z1: number, m: Mat, o: O & { cap?: boolean } = {}): this {
    let X0 = 1e9, X1 = -1e9, Y0 = 1e9, Y1 = -1e9; for (const p of pts) { X0 = Math.min(X0, p[0]); X1 = Math.max(X1, p[0]); Y0 = Math.min(Y0, p[1]); Y1 = Math.max(Y1, p[1]); } const cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2, cz = (z0 + z1) / 2, hz = (z1 - z0) / 2; this.begin(m, (X1 - X0) / 2, (Y1 - Y0) / 2, hz, o.k, o.g);
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L; const V = (p: [number, number], z: number) => this.vert(p[0] - cx, p[1] - cy, z, cx, cy, cz, nx, ny, 0); const i0 = V(a, hz), i1 = V(a, -hz), i2 = V(b, -hz), i3 = V(b, hz); this.quad(i0, i1, i2, i3); }
    if (o.cap !== false) { const T = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []); for (const s of [1, -1]) { const v = pts.map(p => this.vert(p[0] - cx, p[1] - cy, s * hz, cx, cy, cz, 0, 0, s)); for (const t of T) s > 0 ? this.idx.push(v[t[0]], v[t[1]], v[t[2]]) : this.idx.push(v[t[0]], v[t[2]], v[t[1]]); } }
    return this;
  }
  /** Tek/çift yüzlü dörtgen: merkez, yatay eksen açısı ry, w×h (dikey). Alev, cam, ekran. */
  card(w: number, h: number, x: number, y: number, z: number, ry: number, m: Mat): this { this.push(x, y, z, ry); this.begin(m, w / 2, h / 2, 0); const i = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => this.vert(a * w / 2, b * h / 2, 0, 0, 0, 0, 0, 0, 1)); this.quad(i[0], i[1], i[2], i[3]); return this.pop(); }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), A = (n: string, a: ArrayLike<number> & ArrayBufferView, s: number, nm: boolean) => g.setAttribute(n, new THREE.BufferAttribute(a as any, s, nm)); if (!this.idx.length) { this.card(.001, .001, 0, 0, 0, 0, pl(0)); }
    A('position', new Float32Array(this.pos), 3, false); A('normal', new Int8Array(this.nor), 4, true); A('color', new Uint8Array(this.col), 4, true); A('aMat', new Uint8Array(this.mat), 4, true); A('aLoc', new Int16Array(this.loc), 4, true); A('aTex', new Uint8Array(this.tex), 4, false); g.setIndex(this.idx); return g;
  }
}
/** Model işlevlerine verilen bağlam. X,Z: yarı ölçüler; r: yapı rastgelesi, g: dolgu rastgelesi; full: raf dolu mu */
export interface Ctx { r: import('../../core/rng').Rng; g: import('../../core/rng').Rng; v: number; full: boolean; w: number; d: number; h: number; X: number; Z: number }
export type ModelFn = (k: Kit, f: Kit, c: Ctx) => void;
