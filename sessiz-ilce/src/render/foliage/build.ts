// Bitki geometrisi kurucu: konik boru (dal) + alfa kesim kartı. Tek indeks tamponunda iki bölüm: [ayrıntılı][sade]; sade bölüm uzak LOD ve gölge için.
import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { cellUv } from './atlas';
export type V3 = THREE.Vector3; export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Kabuk türleri (aLeaf.x < 0) */
export const BARK = { pine: -1, oak: -2, poplar: -3, olive: -4, fruit: -5, dead: -6, stem: -7, stake: -8, produce: -9, soil: -10, cut: -11 } as const;
/** Yaprak paletleri (aLeaf.x > 0), material.ts PALETTE sırası */
export const LEAF = { pine: 1, oak: 2, poplar: 3, olive: 4, fruit: 5, bush: 6, dead: 7, corn: 8, sunflower: 9, tomato: 10, potato: 11, pepper: 12, cabbage: 13, onion: 14, juniper: 15 } as const;
export interface Path { p: V3[]; d: V3[]; r: number[]; len: number; /** kökün salınım ağırlığı, ucunki */ w0: number; w1: number; ph: number }
export interface Sway { w: number; ph: number }
export type Lods = 0 | 1 | 2; // 0 yalnız ayrıntılı, 1 yalnız sade, 2 ikisi de
const GOLD = Math.PI * (3 - Math.sqrt(5)), UP = v3(0, 1, 0);

/** Dal yolu: rastgele kıvrım + yukarı/aşağı çekim. */
export function path(r: Rng, base: V3, dir: V3, len: number, r0: number, r1: number, o: { n?: number; gnarl?: number; pull?: number /*+ yukarı, - aşağı*/; w0?: number; w1?: number; ph?: number; flare?: number; taper?: number } = {}): Path {
  const n = o.n ?? 4, p = [base.clone()], d = [dir.clone().normalize()], rr = [r0 * (1 + (o.flare ?? 0))], t = d[0].clone(), q = base.clone(), st = len / n, g = o.gnarl ?? .15;
  for (let i = 1; i <= n; i++) { t.x += r.r(-g, g); t.y += r.r(-g, g) + (o.pull ?? 0) * st; t.z += r.r(-g, g); t.normalize(); q.addScaledVector(t, st); p.push(q.clone()); d.push(t.clone()); const k = i / n; rr.push(r1 + (r0 - r1) * Math.pow(1 - k, o.taper ?? .8) + (o.flare ? r0 * o.flare * Math.pow(Math.max(0, 1 - k * 5), 2) : 0)); }
  return { p, d, r: rr, len, w0: o.w0 ?? 0, w1: o.w1 ?? 0, ph: o.ph ?? 0 };
}
export function at(a: Path, t: number): { p: V3; d: V3; r: number; w: number } { const f = Math.max(0, Math.min(.9999, t)) * (a.p.length - 1), i = Math.floor(f), k = f - i; return { p: a.p[i].clone().lerp(a.p[i + 1], k), d: a.d[i].clone().lerp(a.d[i + 1], k).normalize(), r: a.r[i] + (a.r[i + 1] - a.r[i]) * k, w: a.w0 + (a.w1 - a.w0) * t }; }
/**
 * Çocuk dal yönü: ana eksenden `tilt` kadar aç, altın açıyla (137.5°) döndür, ışığa çek.
 * Uyarlandı: three.js `examples/jsm/generators/TreeGenerator.js` growBranch — three.js yazarları — MIT — https://github.com/mrdoob/three.js
 */
export function childDir(axis: V3, i: number, tilt: number, upPull: number, roll0 = 0): V3 {
  const a = Math.abs(axis.x) < .9 ? v3(1, 0, 0) : v3(0, 1, 0), side = v3().crossVectors(axis, a).normalize(); const d = axis.clone().applyAxisAngle(side, tilt).applyAxisAngle(axis, roll0 + i * GOLD); if (upPull) d.lerp(UP, upPull).normalize(); return d;
}
export class PlantBuilder {
  pos: number[] = []; nor: number[] = []; col: number[] = []; uv: number[] = []; leaf: number[] = []; sway: number[] = []; hi: number[] = []; lo: number[] = [];
  private kinds: number[] | null = null; kind = -1; /** gövde esnekliği: sapma = flex*h² (m, tam rüzgârda) */ flex = .004; key = 0; /** hepsine taşı */ off = v3();
  constructor(public r: Rng) { }
  private vert(p: V3, n: V3, c: THREE.Color, u: number, v: number, id: number, rnd: number, ao: number, key: number, w: number, ph: number, fl: number): number {
    const o = this.off; this.pos.push(p.x + o.x, p.y + o.y, p.z + o.z); this.nor.push(n.x, n.y, n.z); this.col.push(c.r, c.g, c.b); this.uv.push(u, v); this.leaf.push(id, rnd, ao, key); this.sway.push(w, ph, fl, this.flex); if (this.kind >= 0) (this.kinds ??= []).push(this.kind); return this.pos.length / 3 - 1;
  }
  private tri(l: Lods, ...i: number[]): void { if (l !== 1) this.hi.push(...i); if (l !== 0) this.lo.push(...i); }
  /** konik boru; ao: dipte/uçta koyuluk */
  tube(a: Path, seg: number, bark: number, c: THREE.Color, l: Lods = 0, o: { ao0?: number; ao1?: number; oval?: number; ridge?: number; step?: number } = {}): void {
    const N = v3(), B = v3(), n = v3(), p = v3(), st = o.step ?? 1; N.crossVectors(a.d[0], Math.abs(a.d[0].x) < .9 ? v3(1, 0, 0) : v3(0, 1, 0)).normalize(); let prev = -1, len = 0; const rnd = this.r.f();
    for (let i = 0; i < a.p.length; i += (i + st > a.p.length - 1 && i < a.p.length - 1) ? a.p.length - 1 - i : st) {
      const T = a.d[i]; N.addScaledVector(T, -N.dot(T)).normalize(); B.crossVectors(T, N); const t = i / (a.p.length - 1); if (i) len = t * a.len; let first = -1;
      for (let j = 0; j <= seg; j++) { const an = j / seg * Math.PI * 2, rg = o.ridge ? 1 + o.ridge * Math.sin(an * 3 + t * 5 + rnd * 6) : 1; n.copy(N).multiplyScalar(Math.cos(an)).addScaledVector(B, Math.sin(an) * (o.oval ?? 1)); p.copy(a.p[i]).addScaledVector(n, a.r[i] * rg); n.normalize(); const k = this.vert(p, n, c, j / seg, len, bark, rnd, (o.ao0 ?? .75) + ((o.ao1 ?? 1) - (o.ao0 ?? .75)) * Math.min(1, t * 2.5), this.key, a.w0 + (a.w1 - a.w0) * t, a.ph, 0); if (j === 0) first = k; }
      if (prev >= 0) for (let j = 0; j < seg; j++) this.tri(l, prev + j, first + j + 1, prev + j + 1, prev + j, first + j, first + j + 1); prev = first;
    }
  }
  /** Kart: merkez/kök, eksenler; normal dışarıdan (küresel gölgeleme) */
  card(c: V3, X: V3, Y: V3, cell: number, id: number, l: Lods, o: { rnd?: number; ao?: (p: V3) => number; n: (p: V3) => V3; sw: Sway; fl?: number; key?: number; root?: boolean /*c alt kenar ortası*/; tint?: THREE.Color; bend?: V3 }): void {
    const rnd = o.rnd ?? this.r.f(), key = o.key ?? this.r.f(), idx: number[] = [], q = v3(), t = o.tint ?? WHITE, rows = o.bend ? 3 : 1;
    for (let j = 0; j <= rows; j++) for (const u of [0, 1]) { const v = j / rows; q.copy(c).addScaledVector(X, u - .5).addScaledVector(Y, o.root ? v : v - .5); if (o.bend) q.addScaledVector(o.bend, v * v); const n = o.n(q), [a, b] = cellUv(cell, u, v); idx.push(this.vert(q, n, t, a, b, id, rnd, o.ao ? o.ao(q) : 1, key, o.sw.w * (o.root ? .7 + .5 * v : 1), o.sw.ph, (o.fl ?? .02) * (o.root ? v : 1))); }
    for (let j = 0; j < rows; j++) { const k = j * 2; this.tri(l, idx[k], idx[k + 1], idx[k + 3], idx[k], idx[k + 3], idx[k + 2]); }
  }
  /** küçük küre/elipsoid (meyve, yumru, toprak) */
  blob(c: V3, rx: number, ry: number, seg: number, id: number, color: THREE.Color, l: Lods, sw: Sway, key = 0, half = false): void {
    const rows = half ? 2 : 3, rnd = this.r.f(), g: number[][] = []; for (let j = 0; j <= rows; j++) { const a = half ? j / rows * Math.PI / 2 : j / rows * Math.PI, row: number[] = []; for (let i = 0; i <= seg; i++) { const b = i / seg * Math.PI * 2, n = v3(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)); row.push(this.vert(v3(c.x + n.x * rx, c.y + n.y * ry, c.z + n.z * rx), v3(n.x * ry, n.y * rx, n.z * ry).normalize(), color, i / seg, j * .1, id, rnd, .7 + .3 * n.y, key, sw.w, sw.ph, 0)); } g.push(row); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) this.tri(l, g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j][i], g[j + 1][i + 1], g[j + 1][i]);
  }
  build(): PlantGeo {
    const g = new THREE.BufferGeometry() as PlantGeo, f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('uv', f(this.uv, 2)); g.setAttribute('aLeaf', f(this.leaf, 4)); g.setAttribute('aSway', f(this.sway, 4)); if (this.kinds) g.setAttribute('aKind', f(this.kinds, 1));
    const lo = this.lo.length ? this.lo : this.hi; g.setIndex([...this.hi, ...lo]); g.userData = { hi: [0, this.hi.length], lo: [this.hi.length, lo.length] }; g.setDrawRange(0, this.hi.length); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}
export type PlantGeo = THREE.BufferGeometry & { userData: { hi: [number, number]; lo: [number, number] } };
const WHITE = new THREE.Color(1, 1, 1);
/** Rastgele birim vektör */
export function rdir(r: Rng): V3 { const z = r.r(-1, 1), a = r.f() * 6.2832, s = Math.sqrt(1 - z * z); return v3(s * Math.cos(a), z, s * Math.sin(a)); }
export interface Crown { c: V3; rx: number; ry: number }
/** Taç kümesi: dışa bakan, rastgele yatırılmış kartlar; normal = küme küresi + taç küresi karışımı, içeride koyu. */
export function cluster(b: PlantBuilder, c: V3, R: number, n: number, size: number, cell: number, id: number, cr: Crown, sw: Sway, l: Lods, o: { flat?: number /*0..1: kartlar yataya yatar (çam)*/; fl?: number; aoMin?: number } = {}): void {
  const r = b.r, rad = v3((c.x - cr.c.x) / cr.rx, (c.y - cr.c.y) / cr.ry, (c.z - cr.c.z) / cr.rx), out = rad.lengthSq() > .001 ? rad.clone().normalize() : v3(0, 1, 0), tone = r.f();
  const nrm = (p: V3) => { const a = v3().subVectors(p, c); a.divideScalar(Math.max(.05, a.length())); const q = v3((p.x - cr.c.x) / cr.rx, (p.y - cr.c.y) / cr.ry, (p.z - cr.c.z) / cr.rx); q.normalize(); return a.multiplyScalar(.6).addScaledVector(q, .75).add(v3(0, .22, 0)).normalize(); };
  const ao = (p: V3) => { const q = Math.hypot((p.x - cr.c.x) / cr.rx, (p.y - cr.c.y) / cr.ry, (p.z - cr.c.z) / cr.rx), lo = v3().subVectors(p, c); return Math.max(o.aoMin ?? .12, Math.min(1, Math.pow(Math.min(1.05, q), 1.7) * .8 + .2 * (lo.y / R) + .12)); };
  for (let i = 0; i < n; i++) {
    const q = rdir(r).multiplyScalar(R * Math.pow(r.f(), .5) * .8); if (o.flat) q.y *= 1 - o.flat * .75; q.addScaledVector(out, R * .18); const p = c.clone().add(q), N = out.clone().multiplyScalar(.9).addScaledVector(rdir(r), .85); if (o.flat) N.lerp(v3(r.r(-.45, .45), 1, r.r(-.45, .45)), o.flat * (i % 3 === 2 ? .15 : 1)); N.normalize();
    const X = v3().crossVectors(N, rdir(r)).normalize(), Y = v3().crossVectors(N, X), s = size * r.r(.8, 1.2); b.card(p, X.multiplyScalar(s), Y.multiplyScalar(s * r.r(.85, 1)), cell, id, l, { rnd: Math.min(1, Math.max(0, tone * .6 + r.f() * .4)), n: nrm, ao, sw, fl: o.fl ?? .025 });
  }
}
