// Bina geometrisi kurucusu: dörtgen tabanlı, indeksli, parça (chunk) bilgili. BatchedMesh'e verilir.
import * as THREE from 'three';
import { Rng } from '../../core/rng';

/** Yüzey türleri (shader.ts içindeki dallarla aynı numaralar). */
export const K = {
  PLAIN: 0, PLASTER: 1, PANEL: 2, CORR: 3, PLANK: 4, TILE: 5, GLASS: 6, BRICK: 7, CLOTH: 8, ADOBE: 9,
  WOODF: 10, REBAR: 11, RUBBLE: 12, CONC: 13, BOARD: 14, TILEF: 15, RAFTER: 16, METAL: 17, ROD: 18,
} as const;
/** Palet yuvaları: renk instance dokusundan gelir. */
export const S = { NONE: 0, WALL: 1, TRIM: 2, ROOF: 3, ACC: 4, WALL2: 5 } as const;

export interface Style { c?: number; slot?: number; kind?: number; rough?: number; metal?: number; emis?: number; smin?: number; smax?: number }
export interface BoxOpts extends Style { rx?: number; ry?: number; rz?: number; faces?: number; taper?: [number, number]; jitter?: number }
/** yüz maskesi: +x 1, -x 2, +y 4, -y 8, +z 16, -z 32 */
export const F = { PX: 1, NX: 2, PY: 4, NY: 8, PZ: 16, NZ: 32, ALL: 63, SIDES: 51, NOBOT: 55 } as const;

const _c = new THREE.Color(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _m = new THREE.Matrix4();
const lin = new Map<number, [number, number, number]>();
function linear(c: number): [number, number, number] { let v = lin.get(c); if (!v) { _c.set(c); lin.set(c, v = [_c.r, _c.g, _c.b]); } return v; }

class Buf<T extends Float32Array | Uint8Array | Int8Array | Uint32Array> {
  n = 0; constructor(public a: T) { }
  room(k: number): void { if (this.n + k > this.a.length) { const b = new (this.a.constructor as any)(this.a.length * 2) as T; b.set(this.a as any); this.a = b; } }
}

const mkSet = () => ({ P: new Buf(new Float32Array(48000)), N: new Buf(new Int8Array(64000)), C: new Buf(new Float32Array(48000)), M: new Buf(new Uint8Array(64000)), V: new Buf(new Float32Array(48000)), X: new Buf(new Uint8Array(64000)), I: new Buf(new Uint32Array(48000)), nv: 0 });

export class BB {
  /** 0: dış kabuk (hep çizilir), 1: iç/hasar parçaları (yalnız kesit ya da hasarda çizilir) */
  private sets = [mkSet(), mkSet()]; private cs = this.sets[0];
  sect(i: 0 | 1): this { this.cs = this.sets[i]; return this; }
  private stack: number[][] = [];
  /** 3x4 dönüşüm (satır öncelikli) */
  private t = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  private st = { c: 0xffffff, slot: 0, kind: 0, rough: 0.9, metal: 0, emis: 0, smin: 0, smax: 1 };
  private piv: [number, number, number] | null = null; private prnd = 0.5; private cur: [number, number, number] = [0, 0, 0];
  rng: Rng;
  constructor(seed: number) { this.rng = new Rng(seed); }

  s(o: Style): this { Object.assign(this.st, { c: 0xffffff, slot: 0, kind: 0, rough: 0.9, metal: 0, emis: 0, smin: this.st.smin, smax: this.st.smax }, o); return this; }
  show(min = 0, max = 1): this { this.st.smin = min; this.st.smax = max; return this; }
  /** sonraki parçalar tek katı parça olarak düşsün (pivot yerel koordinatta) */
  chunk(x: number, y: number, z: number, rnd = this.rng.next()): this { const t = this.t; this.piv = [t[0] * x + t[1] * y + t[2] * z + t[3], t[4] * x + t[5] * y + t[6] * z + t[7], t[8] * x + t[9] * y + t[10] * z + t[11]]; this.prnd = rnd; return this; }
  auto(): this { this.piv = null; return this; }

  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sc = 1): this {
    this.stack.push(this.t.slice()); _s.setScalar(sc); _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s); _s.setScalar(1);
    const e = _m.elements, a = this.t, r: number[] = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) r.push(a[i * 4] * e[j * 4] + a[i * 4 + 1] * e[j * 4 + 1] + a[i * 4 + 2] * e[j * 4 + 2] + (j === 3 ? a[i * 4 + 3] : 0));
    this.t = r; return this;
  }
  pop(): this { this.t = this.stack.pop()!; return this; }

  /** CCW dörtgen (yerel koordinat). */
  quad(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, dx: number, dy: number, dz: number, shA = 1, shB = 1): void {
    const q = this.cs, { P, N, C, M, V, X, I } = q, { t, st } = this; P.room(12); N.room(16); C.room(12); M.room(16); V.room(12); X.room(16); I.room(6);
    const put = (x: number, y: number, z: number, o: number) => { P.a[P.n + o] = t[0] * x + t[1] * y + t[2] * z + t[3]; P.a[P.n + o + 1] = t[4] * x + t[5] * y + t[6] * z + t[7]; P.a[P.n + o + 2] = t[8] * x + t[9] * y + t[10] * z + t[11]; };
    put(ax, ay, az, 0); put(bx, by, bz, 3); put(cx, cy, cz, 6); put(dx, dy, dz, 9);
    const a = P.a, o = P.n; const ux = a[o + 6] - a[o], uy = a[o + 7] - a[o + 1], uz = a[o + 8] - a[o + 2], vx = a[o + 9] - a[o + 3], vy = a[o + 10] - a[o + 4], vz = a[o + 11] - a[o + 5];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx = nx / l * 127; ny = ny / l * 127; nz = nz / l * 127;
    const c = linear(st.c), pv = this.piv ?? this.cur;
    const m0 = st.rough * 255, m1 = st.metal * 255, m2 = st.emis * 255, m3 = st.slot * 32, x0 = st.smin * 255, x1 = st.smax * 255, x2 = this.prnd * 255;
    for (let i = 0; i < 4; i++) {
      const sh = i < 2 ? shA : shB;
      N.a[N.n++] = Math.round(nx); N.a[N.n++] = Math.round(ny); N.a[N.n++] = Math.round(nz); N.n++;
      C.a[C.n++] = c[0] * sh; C.a[C.n++] = c[1] * sh; C.a[C.n++] = c[2] * sh;
      M.a[M.n++] = m0; M.a[M.n++] = m1; M.a[M.n++] = m2; M.a[M.n++] = m3;
      V.a[V.n++] = pv[0]; V.a[V.n++] = pv[1]; V.a[V.n++] = pv[2];
      X.a[X.n++] = x0; X.a[X.n++] = x1; X.a[X.n++] = x2; X.a[X.n++] = st.kind;
    }
    P.n += 12; const v = q.nv; const J = I.a, k = I.n; J[k] = v; J[k + 1] = v + 1; J[k + 2] = v + 2; J[k + 3] = v; J[k + 4] = v + 2; J[k + 5] = v + 3; I.n += 6; q.nv += 4;
  }
  private autoPivot(x: number, y: number, z: number): void { if (!this.piv) { const t = this.t; this.cur[0] = t[0] * x + t[1] * y + t[2] * z + t[3]; this.cur[1] = t[4] * x + t[5] * y + t[6] * z + t[7]; this.cur[2] = t[8] * x + t[9] * y + t[10] * z + t[11]; this.prnd = this.rng.next(); } }

  /** Kutu: x,z merkez, y TABAN. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, o?: BoxOpts): this {
    const keep = this.st; if (o) this.st = { ...keep, ...pick(o) };
    this.autoPivot(x, y + h / 2, z);
    const rot = o && (o.rx || o.ry || o.rz); if (rot) this.push(x, y + h / 2, z, o!.ry ?? 0, o!.rx ?? 0, o!.rz ?? 0);
    const cx = rot ? 0 : x, cy = rot ? 0 : y + h / 2, cz = rot ? 0 : z, hw = w / 2, hh = h / 2, hd = d / 2, f = o?.faces ?? 63, tx = o?.taper?.[0] ?? 1, tz = o?.taper?.[1] ?? 1, j = o?.jitter ?? 0, r = this.rng;
    const g = (sx: number, sy: number, sz: number): [number, number, number] => [cx + sx * hw * (sy > 0 ? tx : 1) + (j ? r.range(-j, j) : 0), cy + sy * hh + (j ? r.range(-j, j) : 0), cz + sz * hd * (sy > 0 ? tz : 1) + (j ? r.range(-j, j) : 0)];
    const a = g(-1, -1, 1), b = g(1, -1, 1), c = g(1, 1, 1), e = g(-1, 1, 1), a2 = g(-1, -1, -1), b2 = g(1, -1, -1), c2 = g(1, 1, -1), e2 = g(-1, 1, -1);
    if (f & 16) this.quad(...a, ...b, ...c, ...e); if (f & 32) this.quad(...b2, ...a2, ...e2, ...c2);
    if (f & 1) this.quad(...b, ...b2, ...c2, ...c); if (f & 2) this.quad(...a2, ...a, ...e, ...e2);
    if (f & 4) this.quad(...e, ...c, ...c2, ...e2); if (f & 8) this.quad(...a2, ...b2, ...b, ...a);
    if (rot) this.pop(); this.st = keep; return this;
  }
  /** iki nokta arası kare kesitli çubuk */
  rod(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, o?: BoxOpts): this {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz); if (L < 1e-4) return this;
    const ry = Math.atan2(dx, dz), rx = Math.acos(Math.max(-1, Math.min(1, dy / L)));
    this.push((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, ry, rx, 0); this.box(r * 2, L, r * 2, 0, -L / 2, 0, o); return this.pop();
  }
  /** Y ekseni çokgen prizma; y TABAN. rz/rx ile yatırılabilir. */
  cyl(r0: number, r1: number, h: number, seg: number, x: number, y: number, z: number, o?: BoxOpts): this {
    const keep = this.st; if (o) this.st = { ...keep, ...pick(o) };
    this.autoPivot(x, y + h / 2, z); this.push(x, y + h / 2, z, o?.ry ?? 0, o?.rx ?? 0, o?.rz ?? 0);
    for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2, b = (i + 1) / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      this.quad(cb * r0, -h / 2, sb * r0, ca * r0, -h / 2, sa * r0, ca * r1, h / 2, sa * r1, cb * r1, h / 2, sb * r1);
      if (r1 > 0.001) this.quad(0, h / 2, 0, 0, h / 2, 0, cb * r1, h / 2, sb * r1, ca * r1, h / 2, sa * r1);
    }
    this.pop(); this.st = keep; return this;
  }
  /** yarım küre kubbe, y TABAN */
  dome(r: number, x: number, y: number, z: number, seg = 12, rows = 5, sy = 1): this {
    this.autoPivot(x, y + r * 0.5, z); const pt = (i: number, j: number): [number, number, number] => { const a = i / seg * Math.PI * 2, b = j / rows * Math.PI / 2; return [x + Math.cos(a) * Math.cos(b) * r, y + Math.sin(b) * r * sy, z + Math.sin(a) * Math.cos(b) * r]; };
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) this.quad(...pt(i + 1, j), ...pt(i, j), ...pt(i, j + 1), ...pt(i + 1, j + 1)); return this;
  }
  /**
   * Eğimli çatı yaması: A→B saçak, D→C mahya (dışarıdan CCW). nu×nv hücre, her hücre ayrı parça; kalınlık th.
   */
  slope(A: number[], B: number[], C: number[], D: number[], nu: number, nv: number, th: number): this {
    const at = (u: number, v: number): [number, number, number] => [0, 1, 2].map(i => (A[i] * (1 - u) + B[i] * u) * (1 - v) + (D[i] * (1 - u) + C[i] * u) * v) as [number, number, number];
    const e1 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], e2 = [D[0] - B[0], D[1] - B[1], D[2] - B[2]]; let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(n[0], n[1], n[2]); n = n.map(v => v / l * th);
    const dn = (p: [number, number, number]): [number, number, number] => [p[0] - n[0], p[1] - n[1], p[2] - n[2]];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = at(i / nu, j / nv), b = at((i + 1) / nu, j / nv), c = at((i + 1) / nu, (j + 1) / nv), d = at(i / nu, (j + 1) / nv), a2 = dn(a), b2 = dn(b), c2 = dn(c), d2 = dn(d);
      this.autoPivot((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2);
      this.quad(...a, ...b, ...c, ...d); this.quad(...b2, ...a2, ...d2, ...c2);
      if (j === 0) this.quad(...a2, ...b2, ...b, ...a); if (i === 0) this.quad(...d2, ...a2, ...a, ...d); if (i === nu - 1) this.quad(...b2, ...c2, ...c, ...b); if (j === nv - 1) this.quad(...c2, ...d2, ...d, ...c);
    }
    return this;
  }
  get vertexCount(): number { return this.sets[0].nv + this.sets[1].nv; }
  build(sect: 0 | 1 = 0): THREE.BufferGeometry {
    const o = this.sets[sect], g = new THREE.BufferGeometry(), n = o.nv, A = (b: { a: any }, k: number, norm = false) => new THREE.BufferAttribute(b.a.slice(0, n * k), k, norm);
    g.setAttribute('position', A(o.P, 3)); g.setAttribute('normal', A(o.N, 4, true)); g.setAttribute('color', A(o.C, 3)); g.setAttribute('aMat', A(o.M, 4, true)); g.setAttribute('aPiv', A(o.V, 3)); g.setAttribute('aFx', A(o.X, 4, true));
    g.setIndex(new THREE.BufferAttribute(o.I.a.slice(0, o.I.n), 1)); g.computeBoundingSphere(); return g;
  }
}
function pick(o: BoxOpts): Partial<{ c: number; slot: number; kind: number; rough: number; metal: number; emis: number; smin: number; smax: number }> {
  const r: any = {}; if (o.c !== undefined) { r.c = o.c; if (o.slot === undefined) r.slot = 0; } if (o.slot !== undefined) r.slot = o.slot; if (o.kind !== undefined) r.kind = o.kind; if (o.rough !== undefined) r.rough = o.rough; if (o.metal !== undefined) r.metal = o.metal; if (o.emis !== undefined) r.emis = o.emis; if (o.smin !== undefined) r.smin = o.smin; if (o.smax !== undefined) r.smax = o.smax; return r;
}
