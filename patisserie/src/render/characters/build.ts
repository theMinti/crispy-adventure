// Geometri kurucu: bütün parçalar tek SkinnedMesh'te birleşir (1 çizim çağrısı).
import * as THREE from 'three';
export const K = { skin: 0, face: 1, cloth: 2, hair: 3, smooth: 4, metal: 5, knit: 6 } as const;
export const PAT = { none: 0, stripe: 1, plaid: 2, dots: 3, gingham: 4, flower: 5, twill: 6, quilt: 7, vstripe: 8 } as const;
/** Kemik ağırlığı: [kemik, ağırlık] (en çok 4) */
export type W = [number, number][];
export type WFn = (p: THREE.Vector3) => W;
export interface Part { k: number; c: THREE.ColorRepresentation; c2?: THREE.ColorRepresentation; pat?: number; w: number | WFn; m?: THREE.Matrix4; /** uv → metre çarpanı */ uv?: [number, number]; /** kumaş: önü açık yarı genişlik (m); ten: incelik 0..1; saç: 9 = çeneyle oynar */ x?: number | ((p: THREE.Vector3) => number); /** köşe gölgesi (0..1 çarpan) */ ao?: (p: THREE.Vector3) => number }
const v = new THREE.Vector3(), nn = new THREE.Vector3(), nm = new THREE.Matrix3(), ca = new THREE.Color(), cb = new THREE.Color();
export class Builder {
  P: number[] = []; N: number[] = []; C: number[] = []; D: number[] = []; S: number[] = []; X: number[] = []; SI: number[] = []; SW: number[] = []; I: number[] = [];
  add(g: THREE.BufferGeometry, o: Part) {
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, base = this.P.length / 3, su = o.uv?.[0] ?? 1, sv = o.uv?.[1] ?? 1; ca.set(o.c); cb.set(o.c2 ?? o.c); if (o.m) nm.getNormalMatrix(o.m); const flip = !!o.m && o.m.determinant() < 0;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); nn.fromBufferAttribute(n, i); if (o.m) { v.applyMatrix4(o.m); nn.applyMatrix3(nm).normalize(); }
      const a = o.ao ? o.ao(v) : 1; this.P.push(v.x, v.y, v.z); this.N.push(nn.x, nn.y, nn.z); this.C.push(ca.r * a, ca.g * a, ca.b * a); this.D.push(cb.r * a, cb.g * a, cb.b * a);
      this.S.push(o.k, o.pat ?? 0, uv ? uv.getX(i) * su : 0, uv ? uv.getY(i) * sv : 0); this.X.push(typeof o.x === 'function' ? o.x(v) : o.x ?? 0);
      const w: W = typeof o.w === 'number' ? [[o.w, 1]] : o.w(v); let s = 0; for (const q of w) s += q[1]; for (let j = 0; j < 4; j++) { this.SI.push(w[j]?.[0] ?? 0); this.SW.push(w[j] ? w[j][1] / s : 0); }
    }
    const ix = g.index; const c = ix ? ix.count : p.count; for (let i = 0; i < c; i += 3) { const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, d = ix ? ix.getX(i + 2) : i + 2; if (flip) this.I.push(base + a, base + d, base + b); else this.I.push(base + a, base + b, base + d); }
  }
  /** cut: büst için bu yüksekliğin altını düz tabana bastırır */
  build(cut = -1): THREE.BufferGeometry {
    if (cut > 0) { const P = this.P, keep: number[] = []; for (let i = 0; i < this.I.length; i += 3) { const [a, b, c] = [this.I[i], this.I[i + 1], this.I[i + 2]]; if (Math.max(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]) > cut) keep.push(a, b, c); } this.I = keep; for (let i = 1; i < P.length; i += 3) if (P[i] < cut) P[i] = cut; }
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.P, 3)); g.setAttribute('normal', f(this.N, 3)); g.setAttribute('color', f(this.C, 3)); g.setAttribute('aCol2', f(this.D, 3)); g.setAttribute('aSurf', f(this.S, 4)); g.setAttribute('aX', f(this.X, 1));
    if (cut < 0) { g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(this.SI), 4)); g.setAttribute('skinWeight', f(this.SW, 4)); } g.setIndex(this.I);
    if (cut > 0) { /* kullanılmayan köşeler kutuyu büyütmesin */ const used = new Uint8Array(this.P.length / 3); for (const i of this.I) used[i] = 1; const a = g.attributes.position as THREE.BufferAttribute; const f0 = this.I[0]; for (let i = 0; i < used.length; i++) if (!used[i]) a.setXYZ(i, a.getX(f0), a.getY(f0), a.getZ(f0)); }
    return g;
  }
}
export interface Ring { c: THREE.Vector3; s: THREE.Vector3; f: THREE.Vector3; rx: number; rz: number }
export interface LoftOpts { e?: number; cap0?: number; cap1?: number; ref?: number; arc?: [number, number]; wob?: (a: number, t: number) => number }
const spow = (x: number, e: number) => Math.sign(x) * Math.pow(Math.abs(x), e);
/** Halkalardan gövde. a=0 → f yönü (ön), +a → s yönü; dikiş arkada. e: süper elips (2 = elips). wob: açıya göre yarıçap çarpanı */
export function loft(R: Ring[], seg = 20, o: LoftOpts = {}): THREE.BufferGeometry {
  const rings: Ring[] = [], cap = (r: Ring, d: THREE.Vector3, h: number, start: boolean) => { const q: Ring[] = []; const nc = seg <= 9 ? 2 : 3; for (let i = 1; i <= nc; i++) { const t = (i / nc) * Math.PI / 2, k = Math.max(Math.cos(t), 0.002); q.push({ c: r.c.clone().addScaledVector(d, Math.sin(t) * h), s: r.s, f: r.f, rx: r.rx * k, rz: r.rz * k }); } if (start) rings.unshift(...q.reverse()); else rings.push(...q); };
  rings.push(...R); if (o.cap0 !== undefined) cap(R[0], R[0].c.clone().sub(R[1].c).normalize(), o.cap0, true); if (o.cap1 !== undefined) { const n = R.length; cap(R[n - 1], R[n - 1].c.clone().sub(R[n - 2].c).normalize(), o.cap1, false); }
  const [a0, a1] = o.arc ?? [-Math.PI, Math.PI], e = 2 / (o.e ?? 2), ref = o.ref ?? Math.max(...R.map(r => (r.rx + r.rz) / 2)), P: number[] = [], U: number[] = [], I: number[] = [], m = seg + 1; let len = 0;
  for (let i = 0; i < rings.length; i++) { const r = rings[i]; if (i) len += r.c.distanceTo(rings[i - 1].c) + Math.abs(r.rx - rings[i - 1].rx) * 0.5; for (let j = 0; j <= seg; j++) { const a = a0 + ((a1 - a0) * j) / seg, w = o.wob ? o.wob(a, i / (rings.length - 1)) : 1, x = spow(Math.sin(a), e) * r.rx * w, z = spow(Math.cos(a), e) * r.rz * w; P.push(r.c.x + r.s.x * x + r.f.x * z, r.c.y + r.s.y * x + r.f.y * z, r.c.z + r.s.z * x + r.f.z * z); U.push(a * ref, len); if (i && j) { const q = i * m + j; I.push(q - m - 1, q - m, q, q - m - 1, q, q - 1); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  if (!o.arc) { const n = g.attributes.normal; for (let i = 0; i < rings.length; i++) { const a = i * m, b = a + seg, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); } }
  return g;
}
const cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
/** Catmull-Rom ile satır listesi örnekleme (aralık eşit) */
export const resample = (rows: number[][], n: number): number[][] => { const o: number[][] = [], L = rows.length - 1; for (let i = 0; i <= n; i++) { const x = (i / n) * L, k = Math.min(L - 1, Math.floor(x)), t = x - k, A = rows[Math.max(0, k - 1)], B = rows[k], C = rows[k + 1], D = rows[Math.min(L, k + 2)]; o.push(B.map((_, j) => cr(A[j], B[j], C[j], D[j], t))); } return o; };
const AX = new THREE.Vector3(1, 0, 0), AZ = new THREE.Vector3(0, 0, 1);
/** dikey gövde: [y, rx, rz, z] satırları alttan üste */
export const column = (rows: number[][], n: number, seg: number, o: LoftOpts & { x?: number } = {}) => loft(resample(rows, n).map(r => ({ c: new THREE.Vector3(o.x ?? 0, r[0], r[3] ?? 0), s: AX, f: AZ, rx: r[1], rz: r[2] })), seg, o);
/** Noktalar boyunca boru/tutam: w(t), h(t) yarı genişlik ve kalınlık; up: kalınlık yönü (dışa) */
export function tube(pts: THREE.Vector3[], n: number, seg: number, w: (t: number) => number, h?: (t: number) => number, up?: (t: number, p: THREE.Vector3) => THREE.Vector3, o: LoftOpts = {}): THREE.BufferGeometry {
  const cur: THREE.Curve<THREE.Vector3> = pts.length > 2 ? new THREE.CatmullRomCurve3(pts, false, 'centripetal') : new THREE.LineCurve3(pts[0], pts[1]), R: Ring[] = []; let last = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i <= n; i++) { const t = i / n, c = cur.getPoint(t), d = cur.getTangent(t).normalize(), f = (up ? up(t, c) : last).clone(); f.addScaledVector(d, -f.dot(d)); if (f.lengthSq() < 1e-6) f.set(1, 0, 0).addScaledVector(d, -d.x); f.normalize(); last = f.clone(); /* s × d = f → s = d × f */ const s = d.clone().cross(f); R.push({ c, s, f, rx: Math.max(w(t), 1e-4), rz: Math.max((h ?? w)(t), 1e-4) }); }
  return loft(R, seg, o);
}
export const ball = (rx: number, ry: number, rz: number, ws = 16, hs = 12) => new THREE.SphereGeometry(1, ws, hs).scale(rx, ry, rz);
