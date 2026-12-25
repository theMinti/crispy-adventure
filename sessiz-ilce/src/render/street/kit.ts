// Sokak modeli kurucusu: GeoBuilder + malzeme türü (aFx), doku koordinatı (aUv) ve cam/sıvı için ikinci (saydam) geometri.
import * as THREE from 'three';
import { GeoBuilder, type PrimOpts } from '../shared/geo';

/** Katı gölgelendiricideki yüzey türleri (aFx.x). */
export const K = { gen: 0, paint: 1, cloth: 2, lamp: 3, blink: 4, lens: 5, tyre: 6, iron: 7, tint: 8, burnt: 9, ember: 10, sign: 11 } as const;
/** Saydam gölgelendiricideki türler. */
export const KG = { glass: 0, fall: 1, pool: 2, contact: 3 } as const;
export type V3 = [number, number, number];
export type V2 = [number, number];
export const C = {
  black: 0x17181a, rubber: 0x1c1c1d, dark: 0x26282a, plastic: 0x2f3133, chrome: 0x9a9c9c, steel: 0x74787a, galv: 0x8b8f8e, iron: 0x4a4b4a, rust: 0x7c4429, rustDk: 0x4a2a1c,
  wood: 0x6b5238, woodDk: 0x4a3626, woodLt: 0x8a7050, concrete: 0x7d7b74, stone: 0x8c8678, stoneDk: 0x67635a, seat: 0x3e3a35, seatBr: 0x5a4632, olive: 0x4a4d34, canvas: 0x6a6648, white: 0xc2bfb2, cream: 0xb9ab8a, red: 0x7e2a20, amber: 0xb8661c, tail: 0x6e1512, earth: 0x4a3d2e, burlap: 0x8a7a58, blue: 0x3c5a72, green: 0x3f5a44, bone: 0xa89f8c, black2: 0x101112,
};

export class Kit extends GeoBuilder {
  kind = 0; fy = 0; fz = 0; fw = 0; private fx: number[] = []; private uv: number[] = [];
  private _glass?: Kit; footprint: [number, number] = [0, 0];
  constructor(private isGlass = false) { super(); }
  /** yüzey türü + üç parametre (0..1) */
  k(kind: number, fy = 0, fz = 0, fw = 0): this { this.kind = kind; this.fy = fy; this.fz = fz; this.fw = fw; return this; }
  /** Saydam geometri kurucusu; dönüşüm yığını eşlenir. */
  get glass(): Kit { const g = this._glass ??= new Kit(true); g.m.copy(this.m); return g; }
  get hasGlass(): boolean { return !!this._glass && this._glass.vertexCount > 0; }
  override add(g: THREE.BufferGeometry, x = 0, y = 0, z = 0, o: PrimOpts = {}): this {
    const s = g.index ? g.toNonIndexed() : g, U = s.attributes.uv, n = s.attributes.position.count; super.add(s, x, y, z, o);
    for (let i = 0; i < n; i++) { this.fx.push(this.kind, this.fy, this.fz, this.fw); if (U) this.uv.push(U.getX(i), U.getY(i)); else this.uv.push(0, 0); } return this;
  }
  /** Çokgen üçgenleri doğrudan ekle: köşeler, uv'ler, istenirse köşe başına aFx.y */
  tris(p: V3[], uv: V2[] | null, o: PrimOpts = {}, w?: number[]): this {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv ? uv.flat() : new Array(p.length * 2).fill(0), 2)); g.computeVertexNormals();
    const at = this.fx.length; this.add(g, 0, 0, 0, o); if (w) for (let i = 0; i < w.length; i++) this.fx[at + i * 4 + 1] = w[i]; return this;
  }
  /** a,b,c,d saat yönünün tersine (önden bakınca): sol alt, sağ alt, sağ üst, sol üst. r = [u0,v0,u1,v1] */
  quad(a: V3, b: V3, c: V3, d: V3, o: PrimOpts = {}, r: [number, number, number, number] = [0, 0, 1, 1]): this { const A: V2 = [r[0], r[1]], B: V2 = [r[2], r[1]], Q: V2 = [r[2], r[3]], D: V2 = [r[0], r[3]]; return this.tris([a, b, c, a, c, d], [A, B, Q, A, Q, D], o); }
  /** İki dörtgen halka arası altı yüzlü; yüzler kendiliğinden dışa döner. */
  hexa(b: V3[], t: V3[], o: PrimOpts = {}): this {
    const all = [...b, ...t], c = [0, 1, 2].map(i => all.reduce((s, p) => s + p[i], 0) / 8), out: V3[] = [];
    const f = (p: V3[]) => { const u = [0, 1, 2].map(i => p[1][i] - p[0][i]), v = [0, 1, 2].map(i => p[2][i] - p[0][i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; let d = 0; for (let i = 0; i < 3; i++) d += n[i] * ((p[0][i] + p[1][i] + p[2][i] + p[3][i]) / 4 - c[i]); const q = d < 0 ? [p[3], p[2], p[1], p[0]] : p; out.push(q[0], q[1], q[2], q[0], q[2], q[3]); };
    f(b); f(t); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; f([b[i], b[j], t[j], t[i]]); } return this.tris(out, null, o);
  }
  /** Dış hattı tam pts olan, kenarları pahlı levha (Z boyunca). */
  slab(pts: V2[], depth: number, bevel = .03, x = 0, y = 0, z = 0, o: PrimOpts = {}): this {
    const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))), b = bevel, g = new THREE.ExtrudeGeometry(s, { depth: depth - b * 2, bevelEnabled: b > 0, bevelSize: b, bevelOffset: -b, bevelThickness: b, bevelSegments: 1, steps: 1, curveSegments: 1 }); g.translate(0, 0, -(depth - b * 2) / 2); return this.add(g, x, y, z, o);
  }
  /** Pahlı kutu */
  bbox(w: number, h: number, d: number, x: number, y: number, z: number, b = .03, o: PrimOpts = {}): this { b = Math.min(b, w / 2.2, h / 2.2, d / 2.2); return this.slab([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], d, b, x, y, z, o); }
  /** Z eksenli silindir */
  cz(r: number, w: number, seg: number, x: number, y: number, z: number, o: PrimOpts & { r2?: number } = {}): this { return this.cyl(o.r2 ?? r, r, w, seg, x, y, z, { ...o, rx: Math.PI / 2 }); }
  /** X eksenli silindir */
  cx(r: number, w: number, seg: number, x: number, y: number, z: number, o: PrimOpts = {}): this { return this.cyl(r, r, w, seg, x, y, z, { ...o, rz: Math.PI / 2 }); }
  /** Bez/ince yüzey: iki yüzlü ızgara. amp(u,v): rüzgâr genliği (m, en çok 1) */
  sheet(nx: number, ny: number, f: (u: number, v: number) => V3, o: PrimOpts & { amp?: (u: number, v: number) => number; r?: [number, number, number, number]; phase?: number; kind?: number; tinted?: boolean } = {}): this {
    const p: V3[] = [], uv: V2[] = [], w: number[] = [], r = o.r ?? [0, 0, 1, 1], a = o.amp ?? (() => 0); const put = (u: number, v: number, e: number) => { const q = f(u, v); p.push(e ? [q[0], q[1] - e * .003, q[2]] : q); uv.push([r[0] + (r[2] - r[0]) * u, r[1] + (r[3] - r[1]) * v]); w.push(Math.min(1, a(u, v))); };
    for (const e of [0, 1]) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const u0 = i / nx, u1 = (i + 1) / nx, v0 = j / ny, v1 = (j + 1) / ny; if (e) { put(u0, v0, e); put(u1, v1, e); put(u1, v0, e); put(u0, v0, e); put(u0, v1, e); put(u1, v1, e); } else { put(u0, v0, 0); put(u1, v0, 0); put(u1, v1, 0); put(u0, v0, 0); put(u1, v1, 0); put(u0, v1, 0); } }
    this.k(o.kind ?? K.cloth, 0, o.phase ?? 0, o.r ? 1 : o.tinted ? .5 : 0); return this.tris(p, uv, o, w);
  }
  /** Tabela yüzü: merkezde, `yaw` yönüne bakan dikdörtgen. r: atlas uv */
  decal(r: [number, number, number, number], w: number, h: number, x: number, y: number, z: number, yaw = 0, o: PrimOpts & { pitch?: number } = {}): this {
    const k = [this.kind, this.fy, this.fz, this.fw] as const; this.push(x, y, z, -yaw, 0, o.pitch ?? 0).k(K.sign); this.quad([0, -h / 2, w / 2], [0, -h / 2, -w / 2], [0, h / 2, -w / 2], [0, h / 2, w / 2], { c: 0xffffff, rough: .75, ...o }, r); this.pop(); return this.k(...k);
  }
  /** Yerle temas koyuluğu (yumuşak kenarlı) */
  contact(w: number, d: number, k = .7, x = 0, z = 0): this { const g = this.glass.k(KG.contact, k), a = w / 2 + .22, b = d / 2 + .22; g.quad([x - a, .016, z + b], [x + a, .016, z + b], [x + a, .016, z - b], [x - a, .016, z - b], { c: 0x000000 }); return this; }
  /** Sıkıştırılmış nitelikli geometri */
  pack(): THREE.BufferGeometry {
    const s = this as unknown as { pos: number[]; nor: number[]; col: number[]; mat: number[] }, n = s.pos.length / 3, g = new THREE.BufferGeometry(); const N = new Int8Array(n * 4), Co = new Uint16Array(n * 4), M = new Uint8Array(n * 4), F = new Uint8Array(n * 4), U = new Uint16Array(n * 2), u8 = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255), u16 = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 65535);
    for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { N[i * 4 + c] = Math.round(s.nor[i * 3 + c] * 127); Co[i * 4 + c] = u16(s.col[i * 3 + c]); } Co[i * 4 + 3] = 65535; for (let c = 0; c < 4; c++) M[i * 4 + c] = u8(s.mat[i * 4 + c]); F[i * 4] = this.fx[i * 4]; for (let c = 1; c < 4; c++) F[i * 4 + c] = u8(this.fx[i * 4 + c]); U[i * 2] = u16(this.uv[i * 2]); U[i * 2 + 1] = u16(this.uv[i * 2 + 1]); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(s.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(Co, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(M, 4, true)); g.setAttribute('aFx', new THREE.BufferAttribute(F, 4, true)); g.setAttribute('aUv', new THREE.BufferAttribute(U, 2, true)); return g;
  }
}
/** Yay noktaları (derece) */
export function arc(cx: number, cy: number, r: number, a0: number, a1: number, n: number): V2[] { return Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as V2; }); }
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
