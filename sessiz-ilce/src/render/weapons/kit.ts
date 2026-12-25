// Silah modeli kurucusu. Ölçüler MİLİMETRE (yalnız görsel oran), çıktı metre. +X namlu, +Y yukarı, +Z silahın sağ yanı.
// hi=true: tezgâh (pah, yuvarlatma, küçük ayrıntı); hi=false: oyun içi (az çokgen). İkisi de aynı kodla kurulur.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type V3 = [number, number, number];
/** Tezgâh shader'ının yüzey türleri (aKind.x). */
export const K = { blued: 0, park: 1, alu: 2, poly: 3, wood: 4, bake: 5, rubber: 6, bright: 7, brass: 8, lens: 9, cloth: 10, rope: 11, leather: 12, raw: 13, glow: 14, paint: 15 } as const;
interface MatDef { c: number; r: number; m: number; k: number; e?: number; g?: number /*damar ekseni 0:x 1:y*/ }
/** Renk, oyun mesafesinde de okunsun diye gerçeğinden biraz açık tutulur. */
export const MATS = {
  blued: { c: 0x3a4048, r: .34, m: .85, k: K.blued }, park: { c: 0x454846, r: .62, m: .6, k: K.park }, parkG: { c: 0x474a42, r: .62, m: .55, k: K.park }, alu: { c: 0x35373a, r: .5, m: .55, k: K.alu }, aluG: { c: 0x55585a, r: .45, m: .7, k: K.alu }, fde: { c: 0x7b6a4e, r: .6, m: .2, k: K.alu },
  poly: { c: 0x26272a, r: .68, m: 0, k: K.poly }, polyG: { c: 0x3c4236, r: .68, m: 0, k: K.poly }, polyT: { c: 0x74664d, r: .7, m: 0, k: K.poly }, polyD: { c: 0x1b1c1e, r: .72, m: 0, k: K.poly },
  walnut: { c: 0x4f3423, r: .48, m: 0, k: K.wood }, walnutV: { c: 0x4f3423, r: .48, m: 0, k: K.wood, g: 1 }, birch: { c: 0x6e4629, r: .42, m: 0, k: K.wood }, ash: { c: 0x877055, r: .7, m: 0, k: K.wood }, ashOld: { c: 0x776049, r: .8, m: 0, k: K.wood }, pine: { c: 0x9c7d53, r: .85, m: 0, k: K.wood }, bark: { c: 0x54443a, r: .95, m: 0, k: K.wood },
  bake: { c: 0x4a2a1c, r: .32, m: 0, k: K.bake }, rubber: { c: 0x212224, r: .86, m: 0, k: K.rubber }, checker: { c: 0x4d2f1b, r: .7, m: 0, k: K.rubber },
  bright: { c: 0x9a9c9c, r: .3, m: .95, k: K.bright }, stainless: { c: 0xa3a5a4, r: .27, m: .95, k: K.bright }, steelD: { c: 0x6a6d6e, r: .42, m: .9, k: K.bright }, brass: { c: 0xb08a45, r: .32, m: .95, k: K.brass }, copper: { c: 0x9a5a38, r: .35, m: .95, k: K.brass },
  lens: { c: 0x1a1330, r: .05, m: .3, k: K.lens }, lensG: { c: 0x10281f, r: .05, m: .3, k: K.lens }, lamp: { c: 0xe9e4d2, r: .1, m: .2, k: K.lens }, void: { c: 0x08080a, r: .95, m: 0, k: K.poly },
  tape: { c: 0x85888a, r: .5, m: .1, k: K.cloth }, cloth: { c: 0x8c7e66, r: .95, m: 0, k: K.cloth }, clothD: { c: 0x4c4a40, r: .95, m: 0, k: K.cloth }, rope: { c: 0x9b8258, r: .95, m: 0, k: K.rope }, leather: { c: 0x563521, r: .62, m: 0, k: K.leather }, rawhide: { c: 0x9a7a4c, r: .6, m: 0, k: K.leather },
  raw: { c: 0x6b6562, r: .55, m: .8, k: K.raw }, rust: { c: 0x754a30, r: .85, m: .3, k: K.raw }, cast: { c: 0x37383a, r: .72, m: .6, k: K.raw }, glow: { c: 0xff3a1c, r: .5, m: 0, k: K.glow, e: 1 }, glowW: { c: 0xffe9b8, r: .5, m: 0, k: K.glow, e: .35 },
  red: { c: 0x8a2a20, r: .5, m: 0, k: K.paint }, hullR: { c: 0x8e2b22, r: .5, m: 0, k: K.poly }, yellow: { c: 0xb08a2c, r: .55, m: 0, k: K.paint }, green: { c: 0x42553c, r: .55, m: 0, k: K.paint }, blue: { c: 0x36506a, r: .55, m: 0, k: K.paint }, white: { c: 0xc9c3b4, r: .6, m: 0, k: K.paint }, paper: { c: 0xb5a98c, r: .95, m: 0, k: K.cloth }, black: { c: 0x1f1f21, r: .6, m: 0, k: K.paint }, glassG: { c: 0x3f5a42, r: .1, m: .1, k: K.lens }, glassW: { c: 0x8fa3a0, r: .12, m: .1, k: K.lens }, water: { c: 0x7896a0, r: .15, m: 0, k: K.lens }, flame: { c: 0xffa040, r: .5, m: 0, k: K.glow, e: 1 },
} satisfies Record<string, MatDef>;
export type MatName = keyof typeof MATS;

const V = (a: V3) => new THREE.Vector3(...a);
const _n = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();
class Buf { p: number[] = []; n: number[] = []; c: number[] = []; m: number[] = []; k: number[] = []; }
export interface ExtO { z?: number; bev?: number; holes?: [number, number][][]; crease?: number }
export interface CylO { y?: number; z?: number; r2?: number; seg?: number; ch?: number; open?: boolean }
export interface Sec { x: number; y: number; z?: number; w: number /*z genişliği*/; h: number; n?: number /*süper elips üssü, 2 elips, 4+ köşeli*/; t?: number /*halka eğimi, rad; 0: +X'e dik*/ }

export class WB {
  private S = new Buf(); private G = new Buf(); private M = new THREE.Matrix4(); private st: THREE.Matrix4[] = []; private cur: MatDef = MATS.park; private tint: number | null = null;
  constructor(public hi: boolean, public v = 0) { }
  mat(n: MatName, color?: number): this { this.cur = MATS[n]; this.tint = color ?? null; return this; }
  at(x: number, y: number, z: number, r: { rx?: number; ry?: number; rz?: number; s?: number; sx?: number; sy?: number; sz?: number }, f: (b: this) => void): this {
    this.st.push(this.M.clone()); const s = r.s ?? 1; this.M.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(r.rx ?? 0, r.ry ?? 0, r.rz ?? 0, 'YXZ')), new THREE.Vector3(s * (r.sx ?? 1), s * (r.sy ?? 1), s * (r.sz ?? 1)))); f(this); this.M = this.st.pop()!; return this;
  }
  /** Geometri ekle. edge: üçgen başına kenar (aşınma) işareti; sayı ya da normalden karar veren işlev. */
  geo(g: THREE.BufferGeometry, edge: number | ((n: THREE.Vector3) => number) | Float32Array = 0, glass = false): this {
    const s = g.index ? g.toNonIndexed() : g, P = s.attributes.position, N = s.attributes.normal, B = glass ? this.G : this.S, d = this.cur; const nm = new THREE.Matrix3().getNormalMatrix(this.M); _c.set(this.tint ?? d.c);
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(this.M).multiplyScalar(.001); _n.fromBufferAttribute(N, i); const e = typeof edge === 'number' ? edge : typeof edge === 'function' ? edge(_n) : edge[i]; _n.applyMatrix3(nm).normalize();
      B.p.push(_v.x, _v.y, _v.z); B.n.push(_n.x, _n.y, _n.z); B.c.push(_c.r, _c.g, _c.b); B.m.push(d.r, d.m, d.e ?? 0, 0); B.k.push(d.k, e, d.g ?? 0);
    } return this;
  }
  /** XY profilini Z boyunca uzat (yan siluet). */
  ext(pts: [number, number][], depth: number, o: ExtO = {}): this {
    const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))); if (o.holes && this.hi) for (const h of o.holes) sh.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1])))); else if (o.holes) for (const h of o.holes) if (h.length > 3) sh.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1]))));
    const b = this.hi ? Math.min(o.bev ?? 1, depth * .45) : 0; let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(sh, { depth: depth - b * 2, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 1, steps: 1, curveSegments: 1 }); g.translate(0, 0, (o.z ?? 0) - (depth - b * 2) / 2);
    g = toCreasedNormals(g, o.crease ?? .6); const F = g.attributes.position, e = new Float32Array(F.count); const A = new THREE.Vector3(), Bv = new THREE.Vector3(), C = new THREE.Vector3(); if (b) for (let i = 0; i < F.count; i += 3) { A.fromBufferAttribute(F, i); Bv.fromBufferAttribute(F, i + 1).sub(A); C.fromBufferAttribute(F, i + 2).sub(A); const z = Math.abs(Bv.cross(C).normalize().z); e[i] = e[i + 1] = e[i + 2] = z > .1 && z < .97 ? 1 : 0; }
    return this.geo(g, e);
  }
  /** [z, y] kesitini X boyunca uzat. */
  xs(pts: [number, number][], x0: number, x1: number, o: { bev?: number; crease?: number; holes?: [number, number][][] } = {}): this { return this.at(0, 0, 0, { ry: Math.PI / 2 }, () => this.ext(pts.map(p => [-p[0], p[1]] as [number, number]), Math.abs(x1 - x0), { z: (x0 + x1) / 2, bev: o.bev, crease: o.crease, holes: o.holes?.map(h => h.map(p => [-p[0], p[1]] as [number, number])) })); }
  /** en küçük / en büyük köşelerle pahlı kutu */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, bev = .8): this { const w = x1 - x0, h = y1 - y0, d = z1 - z0; if (!this.hi || Math.min(w, h, d) < 1.2) return this.geo(new THREE.BoxGeometry(w, h, d).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); return this.ext([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], d, { z: (z0 + z1) / 2, bev: Math.min(bev, w * .3, h * .3, d * .3) }); }
  /** X ekseni çevresinde döndürülmüş profil [x, r][] ; keskin köşeler ayrı normal alır, kısa eğimli halkalar kenar sayılır. */
  lathe(pr: [number, number][], o: { y?: number; z?: number; seg?: number } = {}): this {
    const seg = this.hi ? o.seg ?? 28 : Math.min(o.seg ?? 8, 8), y = o.y ?? 0, z = o.z ?? 0, P: number[] = [], N: number[] = [], E: number[] = []; const nr: [number, number][] = [], ln: number[] = [];
    for (let i = 0; i < pr.length - 1; i++) { const dx = pr[i + 1][0] - pr[i][0], dr = pr[i + 1][1] - pr[i][1], l = Math.hypot(dx, dr) || 1; nr.push([-dr / l, dx / l]); ln.push(l); }
    for (let i = 0; i < pr.length - 1; i++) {
      if (ln[i] < .01) continue; const [xa, ra] = pr[i], [xb, rb] = pr[i + 1]; const sm = (j: number, k: number) => { if (j < 0 || j >= nr.length || k < 0 || k >= nr.length) return nr[i]; const d = nr[j][0] * nr[k][0] + nr[j][1] * nr[k][1]; if (d < .82) return nr[i]; const a = nr[j][0] + nr[k][0], b = nr[j][1] + nr[k][1], l = Math.hypot(a, b); return [a / l, b / l] as [number, number]; };
      const na = sm(i - 1, i), nb = sm(i, i + 1), e = ln[i] < 2.2 && Math.abs(nr[i][0]) > .3 && Math.abs(nr[i][0]) < .95 ? 1 : 0;
      for (let s = 0; s < seg; s++) { const a0 = s / seg * 6.2831853, a1 = (s + 1) / seg * 6.2831853, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1); const q = (x: number, r: number, c: number, sn: number, n: [number, number]) => { P.push(x, y + r * c, z + r * sn); N.push(n[0], n[1] * c, n[1] * sn); E.push(e); }; if (rb > .01) { q(xa, ra, c0, s0, na); q(xb, rb, c0, s0, nb); q(xb, rb, c1, s1, nb); } if (ra > .01) { q(xa, ra, c0, s0, na); q(xb, rb, c1, s1, nb); q(xa, ra, c1, s1, na); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); for (let i = 0; i < P.length; i += 9) { const w = (k: number) => { [P[k], P[k + 3]] = [P[k + 3], P[k]];[P[k + 1], P[k + 4]] = [P[k + 4], P[k + 1]];[P[k + 2], P[k + 5]] = [P[k + 5], P[k + 2]]; }; const ux = P[i + 3] - P[i], uy = P[i + 4] - P[i + 1], uz = P[i + 5] - P[i + 2], vx = P[i + 6] - P[i], vy = P[i + 7] - P[i + 1], vz = P[i + 8] - P[i + 2]; const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * (N[i] + N[i + 3] + N[i + 6]) + ny * (N[i + 1] + N[i + 4] + N[i + 7]) + nz * (N[i + 2] + N[i + 5] + N[i + 8]) < 0) { w(i); for (let k = 0; k < 3; k++) [N[i + k], N[i + 3 + k]] = [N[i + 3 + k], N[i + k]]; } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return this.geo(g, new Float32Array(E));
  }
  /** X boyunca silindir, iki ucu pahlı. */
  cyl(x0: number, x1: number, r: number, o: CylO = {}): this { const r2 = o.r2 ?? r, c = this.hi ? Math.min(o.ch ?? .8, Math.abs(x1 - x0) * .4, r * .4, r2 * .4) : 0; const e: [number, number][] = o.open ? [] : [[x0, 0]]; e.push([x0, r - c]); if (c) e.push([x0 + c, r], [x1 - c, r2]); e.push([x1, r2 - c]); if (!o.open) e.push([x1, 0]); return this.lathe(e, o); }
  /** Uç deliği olan boru: namlu ağzı içi koyu görünsün. */
  pipe(x0: number, x1: number, r: number, bore: number, o: CylO & { depth?: number } = {}): this { const c = this.hi ? Math.min(o.ch ?? .8, (r - bore) * .4) : 0, d = Math.min(o.depth ?? bore * 3, x1 - x0 - .5), cr = this.cur, t = this.tint; this.lathe([[x0, 0], [x0, r - c], [x0 + c, r], [x1 - c, r], [x1, r - c], [x1, bore]], o); if (this.hi) { this.mat('void').lathe([[x1, bore], [x1 - d, bore * .98], [x1 - d, 0]], { ...o, seg: Math.min(o.seg ?? 28, 18) }); this.cur = cr; this.tint = t; } else { this.mat('void').lathe([[x1 + .1, bore], [x1 + .1, 0]], o); this.cur = cr; this.tint = t; } return this; }
  /** Z boyunca pim/vida */
  pin(x: number, y: number, z0: number, z1: number, r: number, seg = 14, ch = .5): this { return this.at(x, y, 0, { ry: -Math.PI / 2 }, () => this.cyl(z0, z1, r, { seg, ch })); }
  /** Y boyunca silindir */
  post(x: number, y0: number, y1: number, r: number, z = 0, o: CylO = {}): this { return this.at(x, 0, z, { rz: Math.PI / 2 }, () => this.cyl(y0, y1, r, o)); }
  /** Yarıklı vida başı (yalnız ayrıntılı) */
  screw(x: number, y: number, z: number, r: number): this { if (!this.hi) return this; const s = Math.sign(z) || 1, c = this.cur, t = this.tint; this.pin(x, y, Math.min(z, z - s * 2), Math.max(z, z - s * 2) + (s > 0 ? .5 : 0), r, 16, .4); this.mat('void').at(x, y, z + s * (s > 0 ? .55 : .05), { rz: .6 + x }, () => this.geo(new THREE.BoxGeometry(r * 1.6, r * .32, .25))); this.cur = c; this.tint = t; return this; }
  rod(a: V3, b: V3, r: number, seg = 10): this { const A = V(a), B = V(b), L = A.distanceTo(B); const g = new THREE.CylinderGeometry(r, r, L, this.hi ? seg : 5); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); const m = A.add(B).multiplyScalar(.5); g.translate(m.x, m.y, m.z); return this.geo(g); }
  /** Bükülmüş tel/çubuk */
  wire(pts: V3[], r: number, o: { seg?: number; n?: number; closed?: boolean; tension?: number } = {}): this { const c = new THREE.CatmullRomCurve3(pts.map(V), o.closed ?? false, 'catmullrom', o.tension ?? .35); return this.geo(new THREE.TubeGeometry(c, this.hi ? o.n ?? pts.length * 6 : Math.max(3, Math.min(o.n ?? 99, pts.length * 2)), r, this.hi ? o.seg ?? 9 : 4, o.closed ?? false)); }
  /** X ekseni çevresinde sarmal */
  helix(x0: number, x1: number, r: number, turns: number, w: number, o: { y?: number; z?: number; ph?: number } = {}): this { const n = Math.ceil(turns * (this.hi ? 14 : 6)), p: V3[] = []; for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * 6.2831853 + (o.ph ?? 0); p.push([x0 + (x1 - x0) * t, (o.y ?? 0) + Math.cos(a) * r, (o.z ?? 0) + Math.sin(a) * r]); } return this.wire(p, w, { n: n, seg: 6 }); }
  ball(x: number, y: number, z: number, r: number, sx = 1, sy = 1, sz = 1): this { const g = this.hi ? new THREE.SphereGeometry(r, 18, 12) : new THREE.IcosahedronGeometry(r, 1); g.scale(sx, sy, sz); g.computeVertexNormals(); g.translate(x, y, z); return this.geo(g); }
  /** Organik gövde: süper elips kesitler arası yüzey (dipçik, kabza, sap). */
  loft(secs: Sec[], o: { seg?: number; cap?: boolean; sub?: number } = {}): this {
    const seg = this.hi ? o.seg ?? 28 : 8; let S = secs; const sub = this.hi ? o.sub ?? 4 : 1;
    if (sub > 1 && secs.length > 2) { const C = (f: (s: Sec) => number) => (i: number, t: number) => { const a = f(secs[Math.max(0, i - 1)]), b = f(secs[i]), c = f(secs[i + 1]), d = f(secs[Math.min(secs.length - 1, i + 2)]); const m0 = (c - a) * .5, m1 = (d - b) * .5, t2 = t * t, t3 = t2 * t; const v = (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * c + (t3 - t2) * m1; return Math.min(Math.max(v, Math.min(b, c) - Math.abs(c - b) * .25), Math.max(b, c) + Math.abs(c - b) * .25); }; const fx = C(s => s.x), fy = C(s => s.y), fz = C(s => s.z ?? 0), fw = C(s => s.w), fh = C(s => s.h), fn = C(s => s.n ?? 2.4), ft = C(s => s.t ?? 0); S = []; for (let i = 0; i < secs.length - 1; i++) for (let k = 0; k < sub; k++) { const t = k / sub; S.push({ x: fx(i, t), y: fy(i, t), z: fz(i, t), w: fw(i, t), h: fh(i, t), n: fn(i, t), t: ft(i, t) }); } S.push(secs[secs.length - 1]); }
    const P: number[] = [], I: number[] = []; for (const s of S) { const e = 2 / (s.n ?? 2.4), ct = Math.cos(s.t ?? 0), st = Math.sin(s.t ?? 0); for (let j = 0; j < seg; j++) { const a = j / seg * 6.2831853, c = Math.cos(a), q = Math.sin(a); const u = Math.sign(c) * Math.abs(c) ** e * s.h / 2, w = Math.sign(q) * Math.abs(q) ** e * s.w / 2; P.push(s.x - st * u, s.y + ct * u, (s.z ?? 0) + w); } }
    for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg, c = a + seg, d = b + seg; I.push(a, b, c, b, d, c); }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    { const p = g.attributes.position, n = g.attributes.normal; let s = 0; for (let i = 0; i < p.count; i += 3) { const k = Math.floor(i / seg); s += (p.getX(i) - S[k].x) * n.getX(i) + (p.getY(i) - S[k].y) * n.getY(i) + (p.getZ(i) - (S[k].z ?? 0)) * n.getZ(i); } if (s < 0) { for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; g.setIndex(I); g.computeVertexNormals(); } } if (!this.hi) g = toCreasedNormals(g, .9); this.geo(g);
    if (o.cap !== false) for (const [si, sg] of [[0, -1], [S.length - 1, 1]] as const) { const s = S[si], pts: THREE.Vector3[] = []; for (let j = 0; j < seg; j++) pts.push(new THREE.Vector3(P[(si * seg + j) * 3], P[(si * seg + j) * 3 + 1], P[(si * seg + j) * 3 + 2])); const nx = Math.cos(s.t ?? 0), ny = Math.sin(s.t ?? 0), q: number[] = [], nn: number[] = [], dirx = Math.sign((S[si === 0 ? 1 : si].x - S[si === 0 ? 0 : si - 1].x) * nx + (S[si === 0 ? 1 : si].y - S[si === 0 ? 0 : si - 1].y) * ny) || 1, f = sg * dirx; for (let j = 0; j < seg; j++) { const a = pts[j], b = pts[(j + 1) % seg]; const A = [s.x, s.y, s.z ?? 0], tri = [A, a.toArray(), b.toArray()]; const cr = new THREE.Vector3().subVectors(a, new THREE.Vector3(...A as V3)).cross(new THREE.Vector3().subVectors(b, new THREE.Vector3(...A as V3))); if ((cr.x * nx + cr.y * ny) * f < 0) tri.reverse(); for (const t of tri) { q.push(...t); nn.push(nx * f, ny * f, 0); } } const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); h.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); this.geo(h); }
    return this;
  }
  /** Picatinny ray: y = taban, üst yüz y+9.  dir: 't' üst, 'b' alt, 'r' sağ (+Z), 'l' sol. off = eksenden uzaklık */
  rail(x0: number, x1: number, off: number, dir: 't' | 'b' | 'r' | 'l' = 't'): this {
    const rx = { t: 0, r: Math.PI / 2, b: Math.PI, l: -Math.PI / 2 }[dir]; return this.at(0, 0, 0, { rx }, () => {
      const y = off; if (!this.hi) { this.box(x0, x1, y, y + 4, -7.5, 7.5); const n = Math.min(14, Math.floor((x1 - x0) / 20)); for (let i = 0; i < n; i++) { const c = x0 + (i + .5) * (x1 - x0) / n; this.box(c - 5, c + 5, y + 4, y + 8.5, -10, 10); } return; }
      this.xs([[-7.8, y], [7.8, y], [7.8, y + 4], [-7.8, y + 4]], x0, x1, { bev: .4 }); const n = Math.floor((x1 - x0 + 5) / 10), p0 = (x0 + x1) / 2 - (n - 1) * 5; for (let i = 0; i < n; i++) { const c = p0 + i * 10; this.xs([[-7.8, y + 3], [7.8, y + 3], [10.6, y + 5.6], [10.6, y + 6.6], [8, y + 9], [-8, y + 9], [-10.6, y + 6.6], [-10.6, y + 5.6]], c - 2.6, c + 2.6, { bev: .35 }); }
    });
  }
  /** Saydam cam pencere: YZ düzleminde (x sabit) yuvarlak köşeli plaka. Yalnız ayrıntılı modelde ayrı ağ olur. */
  pane(x: number, y: number, z: number, w: number, h: number, round = 0, tilt = 0): this { if (!this.hi) return this; const g = round >= 1 ? new THREE.CircleGeometry(h / 2, 24) : new THREE.PlaneGeometry(w, h); return this.at(x, y, z, { ry: Math.PI / 2, rx: tilt }, () => this.geo(g, 0, true)); }
  get empty(): boolean { return !this.S.p.length; }
  build(): { solid: THREE.BufferGeometry; glass: THREE.BufferGeometry | null } { const mk = (B: Buf) => { const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(B.p, 3)); g.setAttribute('normal', f(B.n, 3)); g.setAttribute('color', f(B.c, 3)); g.setAttribute('aMat', f(B.m, 4)); g.setAttribute('aKind', f(B.k, 3)); g.computeBoundingBox(); g.computeBoundingSphere(); return g; }; return { solid: mk(this.S), glass: this.G.p.length ? mk(this.G) : null }; }
}

type P2 = [number, number];
/** Köşe yarıçaplı çokgen: [x, y, r?][]; r>0 köşeler yayla yuvarlanır. */
export function P(b: WB, ...pts: (P2 | [number, number, number])[]): P2[] {
  const out: P2[] = [], n = pts.length; for (let i = 0; i < n; i++) {
    const p = pts[i], r = p[2] ?? 0; if (!r) { out.push([p[0], p[1]]); continue; } const a = pts[(i + n - 1) % n], c = pts[(i + 1) % n]; let ax = a[0] - p[0], ay = a[1] - p[1], cx = c[0] - p[0], cy = c[1] - p[1]; const la = Math.hypot(ax, ay), lc = Math.hypot(cx, cy); ax /= la; ay /= la; cx /= lc; cy /= lc; const d = Math.min(r, la * .49, lc * .49), k = b.hi ? Math.max(2, Math.min(8, Math.round(d / 2) + 2)) : 1;
    for (let j = 0; j <= k; j++) { const t = j / k, u = 1 - t; out.push([p[0] + ax * d * u * u + cx * d * t * t, p[1] + ay * d * u * u + cy * d * t * t]); }
  } return out;
}
export const circ = (x: number, y: number, r: number, n = 18, sy = 1): P2[] => Array.from({ length: n }, (_, i) => { const a = -i / n * 6.2831853; return [x + Math.cos(a) * r, y + Math.sin(a) * r * sy] as P2; });
export const slot = (x0: number, x1: number, y: number, r: number, n = 8): P2[] => { const o: P2[] = []; for (let i = 0; i <= n; i++) { const a = Math.PI / 2 - i / n * Math.PI; o.push([x1 - r + Math.cos(a) * r, y + Math.sin(a) * r]); } for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 - i / n * Math.PI; o.push([x0 + r + Math.cos(a) * r, y + Math.sin(a) * r]); } return o; };
export const rect = (x0: number, x1: number, y0: number, y1: number): P2[] => [[x0, y0], [x0, y1], [x1, y1], [x1, y0]];
/** Kavisli şerit (şarjör gövdesi): baş (x0,y0), başlangıç açısı a0 (0 = düz aşağı, + = öne), len boyunca toplam bend rad. w = ön-arka genişlik. from/to: 0..1 aralığı, in: kenarlardan pay */
export function strip(b: WB, x0: number, y0: number, a0: number, bend: number, len: number, w: number, from = 0, to = 1, ins = 0, shift = 0): P2[] {
  const n = b.hi ? 12 : 4, F: P2[] = [], B: P2[] = []; let x = x0, y = y0; const steps = 60, pts: [number, number, number][] = []; for (let i = 0; i <= steps; i++) { const a = a0 + bend * i / steps; pts.push([x, y, a]); x += Math.sin(a) * len / steps; y -= Math.cos(a) * len / steps; }
  for (let i = 0; i <= n; i++) { const q = pts[Math.round((from + (to - from) * i / n) * steps)], c = Math.cos(q[2]), s = Math.sin(q[2]); F.push([q[0] + c * (w / 2 - ins + shift), q[1] + s * (w / 2 - ins + shift)]); B.push([q[0] - c * (w / 2 - ins - shift), q[1] - s * (w / 2 - ins - shift)]); } return [...F, ...B.reverse()];
}
export function stripEnd(x0: number, y0: number, a0: number, bend: number, len: number, t = 1): [number, number, number] { let x = x0, y = y0; const n = 60; let a = a0; for (let i = 0; i < n * t; i++) { a = a0 + bend * i / n; x += Math.sin(a) * len / n; y -= Math.cos(a) * len / n; } return [x, y, a]; }
export const rr = (b: WB, x0: number, x1: number, y0: number, y1: number, r: number): P2[] => P(b, [x0, y0, r], [x1, y0, r], [x1, y1, r], [x0, y1, r]);
