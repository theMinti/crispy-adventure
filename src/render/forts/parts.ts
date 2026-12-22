// Tahkimat parça kurucusu: GeoBuilder üstüne parça bazlı nitelikler ekler.
//  aPart = (inşa sırası 0..1, kırılma eşiği (damage > b → parça düşer; 2 = asla), stok eşiği (charge > c → görünür; -1 = hep), tür K.*)
//  aPiv  = (parça dayanağı xyz, floor(parça yüksekliği*20) + rastgele 0..1)
import * as THREE from 'three';
import { GeoBuilder, type PrimOpts } from '../shared/geo';
import { Rng } from '../../core/rng';

/** Parça türleri (shader'daki kulKind ile aynı). */
export const K = { solid: 0, wire: 1, net: 2, spin: 3, gun: 4, scaf: 5, rubble: 6, blink: 7, cloth: 8, shaft: 9, screen: 10 } as const;

export interface PartOpts { o?: number; b?: number; c?: number; k?: number; piv?: [number, number, number] }
interface Rec extends PartOpts { s: number; e: number; r: number }
type V3 = [number, number, number];

const bagCache: THREE.BufferGeometry[] = [];
/** Sarkık kum torbası (birim: 1×1×1; X boyunca, taban y=0). Altıgen kesit, uçları büzük, yumuşak normal. */
export function bagGeo(v: number): THREE.BufferGeometry {
  v = v % 4; if (bagCache[v]) return bagCache[v];
  const r = new Rng(v * 31 + 5), S = 6, ts = [-0.5, -0.34, 0, 0.34, 0.5], rad = [0.6, 0.97, 1.03, 0.97, 0.6], P: V3[][] = [];
  for (let i = 0; i < 5; i++) {
    const row: V3[] = [];
    for (let j = 0; j < S; j++) {
      const a = j / S * Math.PI * 2 + 0.2, c = Math.cos(a), s = Math.sin(a), q = rad[i] * (1 + r.range(-0.07, 0.07));
      let y = 0.5 + 0.5 * Math.sign(s) * Math.pow(Math.abs(s), 0.55) * (i === 0 || i === 4 ? 0.68 : 1); y = Math.max(0, y) * (i === 2 ? 0.94 : 1);
      row.push([ts[i] + r.range(-0.012, 0.012), y, 0.5 * Math.sign(c) * Math.pow(Math.abs(c), 0.6) * q]);
    } P.push(row);
  }
  const pos: number[] = [], nor: number[] = []; const N = (i: number, j: number): V3 => { const p = P[i][j], k = i === 0 ? -0.8 : i === 4 ? 0.8 : ts[i] * 0.5; const n = new THREE.Vector3(k, (p[1] - 0.5) * 1.5, p[2] * 1.3).normalize(); return [n.x, n.y, n.z]; };
  const tri = (a: [number, number], b: [number, number], c: [number, number]) => { for (const [i, j] of [a, b, c]) { pos.push(...P[i][j % S]); nor.push(...N(i, j % S)); } };
  for (let i = 0; i < 4; i++) for (let j = 0; j < S; j++) { tri([i, j], [i, j + 1], [i + 1, j]); tri([i + 1, j], [i, j + 1], [i + 1, j + 1]); }
  for (const i of [0, 4]) for (let j = 1; j < S - 1; j++) i ? tri([i, 0], [i, j], [i, j + 1]) : tri([i, 0], [i, j + 1], [i, j]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return bagCache[v] = g;
}

export class Parts {
  g = new GeoBuilder(); r: Rng; private recs: Rec[] = [];
  constructor(seed = 1, public ghost = false) { this.r = new Rng(seed); }
  /** fn içinde eklenen her şey tek parça olur. */
  part(o: PartOpts, fn: (g: GeoBuilder) => void): this {
    if (this.ghost && (o.k === K.scaf || o.k === K.rubble)) return this;
    const s = this.g.vertexCount; fn(this.g); if (this.g.vertexCount > s) this.recs.push({ ...o, s, e: this.g.vertexCount, r: this.r.next() }); return this;
  }
  bag(x: number, y: number, z: number, ry: number, c: THREE.ColorRepresentation, L = 0.68, H = 0.25, W = 0.4, o: PartOpts & { rz?: number } = {}): this {
    const col = new THREE.Color(c).multiplyScalar(this.r.range(0.95, 1.3));
    return this.part(o, g => g.add(bagGeo(this.r.int(0, 3)), x, y, z, { ry: ry + this.r.range(-0.09, 0.09), rx: this.r.range(-0.05, 0.05), rz: (o.rz ?? 0) + this.r.range(-0.05, 0.05), sx: L * this.r.range(0.95, 1.07), sy: H * this.r.range(0.95, 1.12), sz: W * this.r.range(0.94, 1.08), c: col, rough: 0.96, shade: 0.28 }));
  }
  /** (x0,z0)-(x1,z1) boyunca torba duvarı; örgülü derz, üst sıra kırılabilir. */
  bagWall(x0: number, z0: number, x1: number, z1: number, layers: number, c: THREE.ColorRepresentation[], o: { L?: number; H?: number; W?: number; rows?: number; y?: number; gap?: number } = {}): this {
    const L = o.L ?? 0.68, H = o.H ?? 0.25, W = o.W ?? 0.4, rows = o.rows ?? 1, dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), a = Math.atan2(dz, dx), ux = dx / len, uz = dz / len;
    for (let l = 0; l < layers; l++) for (let k = 0; k < (l >= layers - 1 && rows > 1 ? rows - 1 : rows); k++) {
      const n = Math.max(1, Math.round(len / (L * 0.96)) - (l % 2)), st = len / Math.max(n, 1), off = (k - ((l >= layers - 1 && rows > 1 ? rows - 1 : rows) - 1) / 2) * W * 0.92;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) * st; if (l === layers - 1 && this.r.chance(o.gap ?? 0.08)) continue;
        this.bag(x0 + ux * t - uz * off, (o.y ?? 0) + l * H * 0.93 - 0.03, z0 + uz * t + ux * off, -a, this.r.pick(c), L, H, W, { b: l === 0 ? (this.r.chance(0.15) ? 0.85 : 2) : 0.25 + this.r.next() * 0.75 + (l === 1 ? 0.2 : 0) });
      }
    } return this;
  }
  /** Tabanı araziye oturtan düzensiz toprak kümbeti (kenarı gömülü). */
  mound(x: number, z: number, rx: number, rz: number, h: number, c: THREE.ColorRepresentation, o: PartOpts & { seg?: number; rings?: number; pow?: number; rough?: number; hole?: number; y?: number; sq?: boolean } = {}): this {
    const seg = o.seg ?? 13, rings = o.rings ?? 3, pw = o.pow ?? 1.4, C = new THREE.Color(c), pos: number[] = [], col: number[] = [], P: V3[][] = [], h0 = o.hole ?? 0;
    for (let i = 0; i <= rings; i++) { const row: V3[] = []; for (let j = 0; j < seg; j++) { const a = j / seg * 6.2832 + i * 0.21, t = h0 + (1 - h0) * i / rings, w = (i === 0 && !h0 ? 0 : 1 + this.r.range(-0.1, 0.1)) * (o.sq ? 1 / Math.pow(Math.pow(Math.abs(Math.cos(a)), 5) + Math.pow(Math.abs(Math.sin(a)), 5), 0.2) : 1); const y = i === rings ? -0.09 : h * (1 - Math.pow(t, pw)) * this.r.range(0.88, 1.12); row.push([Math.cos(a) * rx * t * w, y, Math.sin(a) * rz * t * w]); } P.push(row); }
    if (!h0) { const y = h; for (const p of P[0]) p[1] = y; }
    const tri = (a: V3, b: V3, d: V3) => { pos.push(...a, ...b, ...d); const k = this.r.range(0.84, 1.1); for (let i = 0; i < 3; i++) col.push(C.r * k, C.g * k, C.b * k); };
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const k = (j + 1) % seg; if (i > 0 || h0) tri(P[i][j], P[i][k], P[i + 1][j]); tri(P[i + 1][j], P[i][k], P[i + 1][k]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const N = g.attributes.normal; for (let i = 0; i < N.count; i += 3) if (N.getY(i) < 0) for (let j = 0; j < 3; j++) N.setXYZ(i + j, -N.getX(i + j), -N.getY(i + j), -N.getZ(i + j)); // normal hep yukarı (aşağıda sarım da düzeltilir)
    fixWinding(g); return this.part({ o: 0, ...o }, b => b.add(g, x, o.y ?? 0, z, { rough: o.rough ?? 0.97 }));
  }
  /** Çift yüzlü kumaş/ağ: f(u,v) → konum. */
  sheet(f: (u: number, v: number) => V3, nu: number, nv: number, c: THREE.ColorRepresentation, o: PartOpts & { prim?: PrimOpts; vary?: number } = {}): this {
    const pos: number[] = [], col: number[] = [], C = new THREE.Color(c), q = (i: number, j: number) => f(i / nu, j / nv), vr = o.vary ?? 0.1;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = q(i, j), b = q(i + 1, j), d = q(i, j + 1), e = q(i + 1, j + 1);
      for (const t of [[a, b, d], [d, b, e], [a, d, b], [d, e, b]]) { const k = 1 + this.r.range(-vr, vr); for (const p of t) { pos.push(...p); col.push(C.r * k, C.g * k, C.b * k); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    return this.part({ k: K.cloth, ...o }, b => b.add(g, 0, 0, 0, { rough: 0.95, ...o.prim }));
  }
  /** Sandık: gövde, kapak çıtası, köşe demiri, grup bandı. */
  crate(x: number, y: number, z: number, ry: number, w: number, h: number, d: number, c: THREE.ColorRepresentation, band: boolean, o: PartOpts = {}): this {
    return this.part(o, g => { const k = this.r.range(0.86, 1.1), C = new THREE.Color(c).multiplyScalar(k); g.push(x, y, z, ry); g.box(w, h, d, 0, h / 2, 0, { c: C, shade: 0.3 }); g.box(w * 1.04, h * 0.1, d * 1.04, 0, h * 0.86, 0, { c: C.clone().multiplyScalar(0.72) });
      for (const s of [-1, 1]) g.box(w * 0.07, h * 1.01, d * 1.05, s * w * 0.36, h / 2, 0, { c: C.clone().multiplyScalar(0.66) });
      if (band) g.box(w * 0.2, h * 0.34, d * 1.06, 0, h * 0.42, 0, { paint: 1, c: 0x999999, rough: 0.7 }); g.pop(); });
  }
  /** İnşa iskelesi: köşe kazıkları, çapraz tahtalar, ip. */
  scaffold(w: number, d: number, h: number, o: { plank?: boolean } = {}): this {
    const wd = 0x9a7a4c, x = w / 2 + 0.12, z = d / 2 + 0.12;
    return this.part({ k: K.scaf }, g => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.beam([sx * x, -0.2, sz * z], [sx * x * 1.01, h + 0.18, sz * z], 0.035, 4, { c: wd });
      for (const y of h > 1.2 ? [h * 0.45, h * 0.95] : [h * 0.8]) { for (const s of [-1, 1]) { g.beam([-x, y, s * z], [x, y + 0.04, s * z], 0.022, 4, { c: 0xb09468 }); g.beam([s * x, y, -z], [s * x, y - 0.03, z], 0.022, 4, { c: 0xb09468 }); } }
      if (o.plank ?? h > 1.2) { g.beam([-x, 0, z], [x, h * 0.95, z], 0.025, 4, { c: wd }); g.beam([-x, h * 0.95, -z], [x, 0, -z], 0.025, 4, { c: wd }); g.box(w * 0.9, 0.05, 0.3, 0, h * 0.47, z + 0.1, { c: 0xa5865a }); }
      g.box(0.5, 0.12, 0.3, x + 0.35, 0.06, z * 0.4, { c: 0x8a6d47, ry: 0.4 }); g.beam([x + 0.5, 0, -z * 0.3], [x + 0.2, 0.95, -z * 0.35], 0.02, 5, { c: wd }); g.box(0.2, 0.26, 0.03, x + 0.5, 0.08, -z * 0.3, { c: 0x55565a, metal: 0.6, rough: 0.5 });
    });
  }
  /** Yıkıldıktan sonra kalan küçük moloz. */
  rubble(w: number, d: number, c: THREE.ColorRepresentation[], n = 9, big = 0.34): this {
    this.mound(0, 0, w * 0.46, d * 0.46, 0.2, 0x3d3226, { k: K.rubble, seg: 11, rings: 2 });
    return this.part({ k: K.rubble, piv: [0, 0, 0] }, g => { for (let i = 0; i < n; i++) { const a = this.r.next() * 6.28, q = Math.sqrt(this.r.next()) * 0.46, s = big * this.r.range(0.5, 1.2); g.box(s * this.r.range(0.8, 2.6), s * 0.45, s, Math.cos(a) * w * q, 0.14 + this.r.next() * 0.12, Math.sin(a) * d * q, { c: this.r.pick(c), ry: this.r.next() * 6.28, rz: this.r.range(-0.5, 0.5), rx: this.r.range(-0.4, 0.4), jitter: s * 0.12 }); } });
  }
  build(): THREE.BufferGeometry {
    const g = this.g.build(), P = g.attributes.position as THREE.BufferAttribute, n = P.count, A = new Float32Array(n * 4), B = new Float32Array(n * 4); let H = 0.3;
    for (const q of this.recs) if (q.k !== K.scaf && q.k !== K.rubble) for (let i = q.s; i < q.e; i++) H = Math.max(H, P.getY(i));
    for (const q of this.recs) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = q.s; i < q.e; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const pv = q.piv ?? [(x0 + x1) / 2, y0, (z0 + z1) / 2], o = Math.min(0.88, q.o ?? 0.04 + Math.max(0, y0) / H * 0.76 + q.r * 0.08);
      for (let i = q.s; i < q.e; i++) { A.set([o, q.b ?? 2, q.c ?? -1, q.k ?? 0], i * 4); B.set([pv[0], pv[1], pv[2], Math.floor(Math.max(0.05, y1 - y0) * 20) + q.r * 0.98], i * 4); }
    }
    g.setAttribute('aPart', new THREE.BufferAttribute(A, 4)); g.setAttribute('aPiv', new THREE.BufferAttribute(B, 4)); g.userData.h = H; return g;
  }
}
/** Üçgen sarımını normal yönüne uydur. */
export function fixWinding(g: THREE.BufferGeometry): void {
  const P = g.attributes.position, N = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < P.count; i += 3) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2); n.fromBufferAttribute(N, i); const k = b.clone().sub(a).cross(c.clone().sub(a)).dot(n); if (k < 0) { P.setXYZ(i + 1, c.x, c.y, c.z); P.setXYZ(i + 2, b.x, b.y, b.z); } }
}
