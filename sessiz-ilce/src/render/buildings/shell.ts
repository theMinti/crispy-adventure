// Parça (chunk) geometrisi yazıcı: indeksli dörtgenler, sıkıştırılmış nitelikler. Bütün duvar/çatı/cephe tek malzemeyle çizilir.
// aC = (kenarın -yanındaki bina, +yanındaki bina, tür 0 duvar | 1 üst kabuk/çatı | 2 bahçe, eksen 0 N | 1 W); aS = (yüzey, tohum, yıpranma, taban y/40); aU = yüzeye özel ikili; aCol, aCol2 = sRGB renkler.
import * as THREE from 'three';

export type V3 = [number, number, number];
/** Kutunun çizilecek yüzleri */
export const FX = 1, FXN = 2, FY = 4, FYN = 8, FZ = 16, FZN = 32, ALL = 63, SIDES = FX | FXN | FZ | FZN;

export class Shell {
  private n = 0; private ni = 0; private cap = 4096; private capI = 8192;
  private pos = new Float32Array(this.cap * 3); private nor = new Int8Array(this.cap * 4); private col = new Uint8Array(this.cap * 4); private col2 = new Uint8Array(this.cap * 4);
  private s = new Uint8Array(this.cap * 4); private c = new Uint16Array(this.cap * 4); private u = new Uint16Array(this.cap * 2); private idx = new Uint32Array(this.capI);
  // geçerli durum
  private surf = 1; private hex = 0x888888; private hex2 = 0x888888; private wear = .4; private seed = 0; private base = 0; private pu = 0; private pv = 0;
  private i0 = 0; private i1 = 0; private kind = 1; private axis = 0;
  get empty(): boolean { return this.ni === 0; }
  get verts(): number { return this.n; }

  mat(surf: number, hex: number, o: { hex2?: number; wear?: number; seed?: number; u?: number; v?: number } = {}): this { this.surf = surf; this.hex = hex; this.hex2 = o.hex2 ?? hex; if (o.wear !== undefined) this.wear = o.wear; if (o.seed !== undefined) this.seed = o.seed; this.pu = o.u ?? 0; this.pv = o.v ?? 0; return this; }
  /** kesit kimliği */
  who(i0: number, i1: number, kind: 0 | 1 | 2, axis: 0 | 1 = 0): this { this.i0 = i0; this.i1 = i1; this.kind = kind; this.axis = axis; return this; }
  from(y: number): this { this.base = y; return this; }

  private grow(): void {
    const g = <A extends Float32Array | Int8Array | Uint8Array | Uint16Array>(a: A, k: number): A => { const b = new (a.constructor as any)(this.cap * k); b.set(a); return b; };
    this.cap *= 2; this.pos = g(this.pos, 3); this.nor = g(this.nor, 4); this.col = g(this.col, 4); this.col2 = g(this.col2, 4); this.s = g(this.s, 4); this.c = g(this.c, 4); this.u = g(this.u, 2);
  }
  private vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number): void {
    if (this.n >= this.cap) this.grow(); const i = this.n++, a = i * 4;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.nor[a] = nx * 127; this.nor[a + 1] = ny * 127; this.nor[a + 2] = nz * 127;
    this.col[a] = this.hex >> 16; this.col[a + 1] = this.hex >> 8 & 255; this.col[a + 2] = this.hex & 255; this.col[a + 3] = 255; this.col2[a] = this.hex2 >> 16; this.col2[a + 1] = this.hex2 >> 8 & 255; this.col2[a + 2] = this.hex2 & 255; this.col2[a + 3] = 255;
    this.s[a] = this.surf; this.s[a + 1] = this.seed; this.s[a + 2] = Math.min(1, Math.max(0, this.wear)) * 255; this.s[a + 3] = Math.min(255, this.base * 40); this.c[a] = this.i0; this.c[a + 1] = this.i1; this.c[a + 2] = this.kind; this.c[a + 3] = this.axis;
    this.u[i * 2] = Math.min(1, Math.max(0, u)) * 65535; this.u[i * 2 + 1] = Math.min(1, Math.max(0, v)) * 65535;
  }
  private tri3(a: number, b: number, c: number): void { if (this.ni + 3 > this.idx.length) { const q = new Uint32Array(this.idx.length * 2); q.set(this.idx); this.idx = q; } this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c; }

  /** Düzlemsel çokgen (3 ya da 4 köşe). out: yüzün bakması gereken yaklaşık yön. uv verilmezse durumdaki (u,v). */
  poly(p: V3[], out: V3, uv?: [number, number][]): this {
    const [a, b, c] = p; let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const l = Math.hypot(nx, ny, nz) || 1, flip = nx * out[0] + ny * out[1] + nz * out[2] < 0, k = (flip ? -1 : 1) / l; nx *= k; ny *= k; nz *= k; const o = this.n;
    for (let i = 0; i < p.length; i++) this.vert(p[i][0], p[i][1], p[i][2], nx, ny, nz, uv ? uv[i][0] : this.pu, uv ? uv[i][1] : this.pv);
    if (flip) { this.tri3(o, o + 2, o + 1); if (p.length > 3) this.tri3(o, o + 3, o + 2); } else { this.tri3(o, o + 1, o + 2); if (p.length > 3) this.tri3(o, o + 2, o + 3); } return this;
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m = ALL): this {
    if (x0 > x1) [x0, x1] = [x1, x0]; if (z0 > z1) [z0, z1] = [z1, z0];
    if (m & FX) this.poly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0]); if (m & FXN) this.poly([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], [-1, 0, 0]);
    if (m & FY) this.poly([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]); if (m & FYN) this.poly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]);
    if (m & FZ) this.poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]); if (m & FZN) this.poly([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1]); return this;
  }
  /** a→b arası dört köşeli kiriş (r yarı genişlik) */
  beam(a: V3, b: V3, r: number, sides = 4): this {
    const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; d[0] /= l; d[1] /= l; d[2] /= l; const up: V3 = Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0];
    let u: V3 = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]]; const ul = Math.hypot(...u); u = [u[0] / ul, u[1] / ul, u[2] / ul]; const v: V3 = [u[1] * d[2] - u[2] * d[1], u[2] * d[0] - u[0] * d[2], u[0] * d[1] - u[1] * d[0]];
    const P = (q: V3, i: number): V3 => { const t = (i + .5) / sides * Math.PI * 2, c = Math.cos(t) * r * (sides === 4 ? 1.414 : 1), s = Math.sin(t) * r * (sides === 4 ? 1.414 : 1); return [q[0] + u[0] * c + v[0] * s, q[1] + u[1] * c + v[1] * s, q[2] + u[2] * c + v[2] * s]; };
    for (let i = 0; i < sides; i++) { const t = (i + 1) / sides * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); this.poly([P(a, i), P(a, i + 1), P(b, i + 1), P(b, i)], [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s]); }
    if (sides > 4 || r > .05) { const top: V3[] = [], n = sides; for (let i = 0; i < n; i++) top.push(P(b, i)); for (let i = 1; i + 1 < n; i += 2) this.poly(i + 2 < n ? [top[0], top[i], top[i + 1], top[i + 2]] : [top[0], top[i], top[i + 1]], d); } return this;
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.n; g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, n * 4), 4, true));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col.slice(0, n * 4), 4, true)); g.setAttribute('aCol2', new THREE.BufferAttribute(this.col2.slice(0, n * 4), 4, true)); g.setAttribute('aS', new THREE.BufferAttribute(this.s.slice(0, n * 4), 4)); g.setAttribute('aC', new THREE.BufferAttribute(this.c.slice(0, n * 4), 4)); g.setAttribute('aU', new THREE.BufferAttribute(this.u.slice(0, n * 2), 2, true));
    g.setIndex(new THREE.BufferAttribute(this.idx.slice(0, this.ni), 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}

/** Eksene paralel cephe parçası: a boyunca, c çizgisinde, dışa bakış sgn. (a, y, dışarı) → dünya. */
export interface Run { axis: 0 | 1; c: number; a0: number; a1: number; sgn: 1 | -1 }
export const runN = (r: Run): V3 => r.axis ? [r.sgn, 0, 0] : [0, 0, r.sgn];
export const runP = (r: Run, a: number, y: number, o: number): V3 => r.axis ? [r.c + r.sgn * o, y, a] : [a, y, r.c + r.sgn * o];
/** Cephe koordinatında kutu; arka yüz (duvara bakan) çizilmez */
export function runBox(s: Shell, r: Run, a0: number, a1: number, y0: number, y1: number, o0: number, o1: number, back = false, bottom = true): void {
  const p = runP(r, a0, y0, o0), q = runP(r, a1, y1, o1); let m = ALL; if (!bottom) m &= ~FYN; if (!back) m &= ~(r.axis ? (r.sgn > 0 ? FXN : FX) : (r.sgn > 0 ? FZN : FZ)); s.box(p[0], y0, p[2], q[0], y1, q[2], m);
}
/** Dışarıdan bakana göre soldan sağa u, aşağıdan yukarı v ile dörtgen */
export function runQuad(s: Shell, r: Run, a0: number, a1: number, y0: number, y1: number, o: number, uv: [number, number, number, number] = [0, 0, 1, 1], oTop = o): void {
  const right = r.axis ? -r.sgn : r.sgn, L = right > 0 ? a0 : a1, R = right > 0 ? a1 : a0; s.poly([runP(r, L, y0, o), runP(r, R, y0, o), runP(r, R, y1, oTop), runP(r, L, y1, oTop)], runN(r), [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]);
}
