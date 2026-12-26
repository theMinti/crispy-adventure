// Derili (skinned) ağ kurucu: halkalı gövdeler, ızgara yüzeyler, sert parçalar. Çıktı indeksli, eşik açılı yumuşak normalli.
// Nitelikler: position (bağlama pozu), normal, color, aMat(rough, metal, emis, sınıf), aSkin(kemik0, kemik1, ağırlık1, maske).
import * as THREE from 'three';

/** Boya sınıfı: shader rengi kişi dokusundan alır (0: köşe rengi olduğu gibi). */
export const CL = { raw: 0, skin: 1, hair: 2, top: 3, pant: 4, jacket: 5, vest: 6, hat: 7, shoe: 8, glove: 9, pack: 10, face: 11 } as const;
/** Maske grubu·16 + k. 1: saç, 2: şapka, 3: üst giysi, 4: alt giysi, 5: bit açıksa görünür, 6: bit açıksa gizli */
export const MK = { hair: (k: number) => 16 + k, hat: (k: number) => 32 + k, coat: (k: number) => 48 + k, leg: (k: number) => 64 + k, on: (bit: number) => 80 + bit, off: (bit: number) => 96 + bit };
export type P3 = [number, number, number];
export type W = readonly [b0: number, b1: number, w1: number];
export interface MatO { cls?: number; c?: number /*sRGB çarpan ya da ham renk*/; k?: number /*parlaklık*/; rough?: number; metal?: number; emis?: number; crease?: number; mask?: number; w?: W | ((x: number, y: number, z: number) => W); col?: (x: number, y: number, z: number) => number }
/** Halka: merkez, iki yarıçap, ağırlık. Eksen y ise r = (x, z); eksen x ise r = (y, z). */
export interface Ring { p: P3; r: [number, number]; w?: W; sq?: number }

/** Çukurda kalan kumaş koyulur, tepe hafif açılır */
export const shadeOf = (d: number): number => 1 + Math.max(-.42, Math.min(.12, d * (d < 0 ? 62 : 16)));
const _c = new THREE.Color(), RIGID: W = [0, 0, 0];
export class Mb {
  private pos: number[] = []; private col: number[] = []; private mat: number[] = []; private sk: number[] = []; private grp: number[] = []; private crs: number[] = [];
  private g = 0; private seed = 9; def: MatO = {}; bone: W | ((x: number, y: number, z: number) => W) = RIGID;
  rnd(): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  set(o: MatO): this { this.def = { mask: this.def.mask, ...o }; return this; }
  on(w: number | W | ((x: number, y: number, z: number) => W)): this { this.bone = typeof w === 'number' ? [w, 0, 0] : w; return this; }
  mask(m = 0): this { this.def.mask = m; return this; }
  get tris(): number { return this.grp.length; }
  private corner(p: P3, o: MatO, w: W, kv = 1): void {
    const k = kv * (o.k ?? 1) * (o.col ? o.col(p[0], p[1], p[2]) : 1); _c.set(o.c ?? 0xffffff); this.pos.push(p[0], p[1], p[2]); this.col.push(_c.r * k, _c.g * k, _c.b * k);
    this.mat.push(o.rough ?? 0.9, o.metal ?? 0, o.emis ?? 0, (o.cls ?? 0) * 20 / 255); this.sk.push(w[0], w[1], w[2], o.mask ?? 0);
  }
  private wOf(p: P3, o: MatO, w?: W): W { if (w) return w; const f = o.w ?? this.bone; return typeof f === 'function' ? f(p[0], p[1], p[2]) : f; }
  tri(a: P3, b: P3, c: P3, o: MatO, wa?: W, wb?: W, wc?: W, ka = 1, kb = 1, kc = 1): void { this.corner(a, o, this.wOf(a, o, wa), ka); this.corner(b, o, this.wOf(b, o, wb), kb); this.corner(c, o, this.wOf(c, o, wc), kc); this.grp.push(this.g); this.crs.push(Math.cos((o.crease ?? 62) * Math.PI / 180)); }
  /** nu×nv ızgara. fn(i,j) köşe verir. wrap: u kapalı. out: dışa bakan yönü belirleyen iç nokta. */
  grid(nu: number, nv: number, fn: (i: number, j: number) => P3, o: MatO & { wrap?: boolean; inner?: (p: P3) => P3; flip?: boolean; wf?: (i: number, j: number, p: P3) => W; kf?: (i: number, j: number) => number /*köşe parlaklığı: kıvrım içi gölgesi*/ } = {}): this {
    const m = { ...this.def, ...o }, K = (i: number, j: number) => o.kf ? o.kf(o.wrap && i === nu ? 0 : i, j) : 1; this.g++; const pts: P3[][] = [], ws: (W | undefined)[][] = [];
    for (let j = 0; j <= nv; j++) { pts.push([]); ws.push([]); for (let i = 0; i <= nu; i++) { const p = o.wrap && i === nu ? pts[j][0] : fn(i, j); pts[j].push(p); ws[j].push(o.wf ? o.wf(o.wrap && i === nu ? 0 : i, j, p) : undefined); } }
    const T = (a: P3, b: P3, c: P3, wa: W | undefined, wb: W | undefined, wc: W | undefined, ka: number, kb: number, kc: number) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * nx + ny * ny + nz * nz < 1e-14) return;
      let f = !!o.flip; if (o.inner) { const q: P3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3], r = o.inner(q); f = f !== (nx * (q[0] - r[0]) + ny * (q[1] - r[1]) + nz * (q[2] - r[2]) < 0); }
      if (f) this.tri(a, c, b, m, wa, wc, wb, ka, kc, kb); else this.tri(a, b, c, m, wa, wb, wc, ka, kb, kc);
    };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = pts[j][i], b = pts[j][i + 1], c = pts[j + 1][i + 1], d = pts[j + 1][i], A = ws[j][i], Bq = ws[j][i + 1], C = ws[j + 1][i + 1], Dq = ws[j + 1][i], k0 = K(i, j), k1 = K(i + 1, j), k2 = K(i + 1, j + 1), k3 = K(i, j + 1); if ((i + j) & 1) { T(a, b, c, A, Bq, C, k0, k1, k2); T(a, c, d, A, C, Dq, k0, k2, k3); } else { T(a, b, d, A, Bq, Dq, k0, k1, k3); T(b, c, d, Bq, C, Dq, k1, k2, k3); } }
    return this;
  }
  /** Süper elips kesitli halkalar. axis 'y': gövde/uzuv; 'x': ayakkabı gibi. */
  loft(R: Ring[], seg: number, o: MatO & { axis?: 'x' | 'y'; sq?: number; capA?: boolean; capB?: boolean; jit?: number; tw?: number; fold?: number; disp?: (a: number, y: number) => number /*yüzey kayması (m): kumaş kıvrımı*/ } = {}): this {
    const ax = o.axis ?? 'y', dk: number[][] = [], row = (r: Ring, first: boolean): P3[] => { const e = 2 / (r.sq ?? o.sq ?? 2.2), a: P3[] = [], dr: number[] = []; dk.push(dr); for (let k = 0; k < seg; k++) { const t = (k + (o.tw ?? 0)) / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), f = 1 + (o.jit ? (this.rnd() - 0.5) * 2 * o.jit : 0), d = o.disp ? o.disp(t, r.p[1]) : 0, u = Math.sign(c) * Math.abs(c) ** e * r.r[0] * f + c * d, v = Math.sign(s) * Math.abs(s) ** e * r.r[1] * f + s * d; dr.push(shadeOf(d)); a.push(ax === 'y' ? [r.p[0] + u, r.p[1] + (o.fold && !first ? (this.rnd() - 0.5) * o.fold : 0), r.p[2] + v] : [r.p[0], r.p[1] + u, r.p[2] + v]); } return a; };
    const pts = R.map((r, i) => row(r, i === 0 || i === R.length - 1)), cen = (q: P3): P3 => { const k = ax === 'y' ? 1 : 0; let bi = 0, bd = 1e9; for (let i = 0; i < R.length - 1; i++) { const a = R[i].p[k], b = R[i + 1].p[k], lo = Math.min(a, b), hi = Math.max(a, b), d = q[k] < lo ? lo - q[k] : q[k] > hi ? q[k] - hi : 0; if (d < bd) { bd = d; bi = i; } } const a = R[bi].p, b = R[bi + 1].p, t = Math.abs(b[k] - a[k]) < 1e-6 ? 0 : Math.min(1, Math.max(0, (q[k] - a[k]) / (b[k] - a[k]))); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
    const has = R.some(r => r.w); this.grid(seg, R.length - 1, (i, j) => pts[j][i % seg], { ...o, wrap: true, inner: cen, kf: o.disp ? (i, j) => dk[j][i % seg] : undefined, wf: has ? (_i, j, p) => R[j].w ?? this.wOf(p, { ...this.def, ...o }) : undefined });
    const m = { ...this.def, ...o }, cap = (j: number, k: number) => { const n = R[k].p, r = R[j], c: P3 = [r.p[0], r.p[1], r.p[2]]; this.g++; for (let i = 0; i < seg; i++) { const a = pts[j][i], b = pts[j][(i + 1) % seg], d = ax === 'y' ? 1 : 0; const nx = [(a[1] - c[1]) * (b[2] - c[2]) - (a[2] - c[2]) * (b[1] - c[1]), (a[2] - c[2]) * (b[0] - c[0]) - (a[0] - c[0]) * (b[2] - c[2])][d]; if (nx * (c[d] - n[d]) > 0) this.tri(c, a, b, m, r.w, r.w, r.w); else this.tri(c, b, a, m, r.w, r.w, r.w); } };
    if (o.capA) cap(0, 1); if (o.capB) cap(R.length - 1, R.length - 2); return this;
  }
  /** Hazır geometri (sert parça). m: yerel dönüşüm */
  geo(src: THREE.BufferGeometry, m: THREE.Matrix4, o: MatO = {}): this {
    const g = src.index ? src.toNonIndexed() : src, A = g.attributes.position, v = new THREE.Vector3(), mo = { crease: 35, ...this.def, ...o }; this.g++;
    const q = (i: number): P3 => { v.fromBufferAttribute(A, i).applyMatrix4(m); return [v.x, v.y, v.z]; }; const flip = m.determinant() < 0; for (let i = 0; i < A.count; i += 3) flip ? this.tri(q(i), q(i + 2), q(i + 1), mo) : this.tri(q(i), q(i + 1), q(i + 2), mo); return this;
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, o: MatO & { rx?: number; ry?: number; rz?: number; tx?: number; tz?: number } = {}): this {
    const g = new THREE.BoxGeometry(w, h, d); if (o.tx !== undefined || o.tz !== undefined) { const A = g.attributes.position; for (let i = 0; i < A.count; i++) if (A.getY(i) > 0) { A.setX(i, A.getX(i) * (o.tx ?? 1)); A.setZ(i, A.getZ(i) * (o.tz ?? 1)); } }
    return this.geo(g, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), new THREE.Vector3(1, 1, 1)), { crease: 20, ...o });
  }
  ball(r: number, x: number, y: number, z: number, o: MatO & { sx?: number; sy?: number; sz?: number; det?: number; jit?: number } = {}): this {
    const g = new THREE.IcosahedronGeometry(r, o.det ?? 1); if (o.jit) { const A = g.attributes.position, m = new Map<string, number>(); for (let i = 0; i < A.count; i++) { const k = `${A.getX(i).toFixed(4)},${A.getY(i).toFixed(4)},${A.getZ(i).toFixed(4)}`; let f = m.get(k); if (f === undefined) m.set(k, f = 1 + (this.rnd() - 0.5) * 2 * o.jit); A.setXYZ(i, A.getX(i) * f, A.getY(i) * f, A.getZ(i) * f); } }
    return this.geo(g, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1)), { crease: 70, ...o });
  }
  /** iki nokta arası konik boru */
  beam(a: P3, b: P3, ra: number, rb = ra, seg = 6, o: MatO & { wa?: W; wb?: W; caps?: boolean } = {}): this {
    const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length() || 1e-4, q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize());
    const g = new THREE.CylinderGeometry(rb, ra, L, seg, 1, o.caps === false); g.translate(0, L / 2, 0); return this.geo(g, new THREE.Matrix4().compose(A, q, new THREE.Vector3(1, 1, 1)), { crease: 50, ...o });
  }
  /** Yüzeye oturan şerit (kayış, bant). pts: nokta + dış normal */
  ribbon(pts: { p: P3; n: P3 }[], w: number, th: number, o: MatO = {}): this {
    const n = pts.length, X: P3[][] = pts.map((q, i) => { const a = pts[Math.max(0, i - 1)].p, b = pts[Math.min(n - 1, i + 1)].p, t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], N = q.n; let sx = N[1] * t[2] - N[2] * t[1], sy = N[2] * t[0] - N[0] * t[2], sz = N[0] * t[1] - N[1] * t[0]; const l = Math.hypot(sx, sy, sz) || 1; sx *= w / 2 / l; sy *= w / 2 / l; sz *= w / 2 / l; const f = (s: number, h: number): P3 => [q.p[0] + sx * s + N[0] * h, q.p[1] + sy * s + N[1] * h, q.p[2] + sz * s + N[2] * h]; return [f(-1, -th), f(-1, th), f(1, th), f(1, -th)]; });
    return this.grid(4, n - 1, (i, j) => X[j][i % 4], { crease: 30, ...o, wrap: true, inner: q => { let bi = 0, bd = 1e9; for (let i = 0; i < n; i++) { const d = Math.hypot(q[0] - pts[i].p[0], q[1] - pts[i].p[1], q[2] - pts[i].p[2]); if (d < bd) { bd = d; bi = i; } } const a = pts[bi].p, m = pts[bi].n, h = (q[0] - a[0]) * m[0] + (q[1] - a[1]) * m[1] + (q[2] - a[2]) * m[2], ins = Math.max(-th, Math.min(th, h)) * 0.2; void ins; const i0 = Math.max(0, bi - 1), i1 = Math.min(n - 1, bi + 1), t = [pts[i1].p[0] - pts[i0].p[0], pts[i1].p[1] - pts[i0].p[1], pts[i1].p[2] - pts[i0].p[2]], tl = t[0] ** 2 + t[1] ** 2 + t[2] ** 2 || 1, k = ((q[0] - a[0]) * t[0] + (q[1] - a[1]) * t[1] + (q[2] - a[2]) * t[2]) / tl; return [a[0] + t[0] * k, a[1] + t[1] * k, a[2] + t[2] * k]; } });
  }
  build(): THREE.BufferGeometry {
    const P = this.pos, nT = this.grp.length, fn = new Float32Array(nT * 3);
    for (let t = 0; t < nT; t++) { const i = t * 9, ux = P[i + 3] - P[i], uy = P[i + 4] - P[i + 1], uz = P[i + 5] - P[i + 2], vx = P[i + 6] - P[i], vy = P[i + 7] - P[i + 1], vz = P[i + 8] - P[i + 2]; fn[t * 3] = uy * vz - uz * vy; fn[t * 3 + 1] = uz * vx - ux * vz; fn[t * 3 + 2] = ux * vy - uy * vx; }
    const at = new Map<string, number[]>(), key = (v: number) => `${this.grp[(v / 3) | 0]}|${Math.round(P[v * 3] * 8192)},${Math.round(P[v * 3 + 1] * 8192)},${Math.round(P[v * 3 + 2] * 8192)}`, ks: string[] = [];
    for (let v = 0; v < nT * 3; v++) { const k = key(v); ks.push(k); const a = at.get(k); if (a) a.push((v / 3) | 0); else at.set(k, [(v / 3) | 0]); }
    const map = new Map<string, number>(), idx: number[] = [], op: number[] = [], on: number[] = [], oc: number[] = [], om: number[] = [], os: number[] = [];
    for (let v = 0; v < nT * 3; v++) {
      const t = (v / 3) | 0, ax = fn[t * 3], ay = fn[t * 3 + 1], az = fn[t * 3 + 2], al = Math.hypot(ax, ay, az) || 1; let nx = 0, ny = 0, nz = 0;
      for (const f of at.get(ks[v])!) { const bx = fn[f * 3], by = fn[f * 3 + 1], bz = fn[f * 3 + 2], bl = Math.hypot(bx, by, bz) || 1; if ((ax * bx + ay * by + az * bz) / al / bl >= this.crs[t] - 1e-4) { nx += bx; ny += by; nz += bz; } }
      const l = Math.hypot(nx, ny, nz) || 1; nx = Math.round(nx / l * 127); ny = Math.round(ny / l * 127); nz = Math.round(nz / l * 127);
      const k = `${ks[v]}|${nx},${ny},${nz}|${Math.round(this.col[v * 3] * 255)},${Math.round(this.col[v * 3 + 1] * 255)}|${this.mat[v * 4]},${this.mat[v * 4 + 3]}|${this.sk[v * 4]},${this.sk[v * 4 + 1]},${this.sk[v * 4 + 2]},${this.sk[v * 4 + 3]}`;
      let j = map.get(k); if (j === undefined) { map.set(k, j = op.length / 3); op.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); on.push(nx, ny, nz, 0); oc.push(this.col[v * 3], this.col[v * 3 + 1], this.col[v * 3 + 2]); for (let q = 0; q < 4; q++) { om.push(Math.round(Math.min(1, this.mat[v * 4 + q]) * 255)); os.push(this.sk[v * 4 + q]); } } idx.push(j);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(op, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(on), 4, true)); g.setAttribute('color', new THREE.Float32BufferAttribute(oc, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(om), 4, true)); g.setAttribute('aSkin', new THREE.Float32BufferAttribute(os, 4)); g.setIndex(idx); return g;
  }
}
