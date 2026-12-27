// Çalgı atölyesinin eğri / torna / boru yardımcıları (özgün). Hepsi indekssiz, yumuşak normalli geometri döndürür; GeoBuilder.add ile eklenir.
import * as THREE from 'three';
import type { V3 } from '../../core/instruments';
const V = (a: V3) => new THREE.Vector3(a[0], a[1], a[2]);

/** Üçgen biriktirici */
export class Tris {
  p: number[] = []; n: number[] = []; c: number[] = [];
  v(p: THREE.Vector3, n: THREE.Vector3, c?: THREE.Color): void { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); if (c) this.c.push(c.r, c.g, c.b); }
  tri(a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, na?: THREE.Vector3, nb?: THREE.Vector3, nd?: THREE.Vector3, ca?: THREE.Color, cb?: THREE.Color, cd?: THREE.Color): void {
    const f = na && nb && nd ? null : new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize();
    this.v(a, na ?? f!, ca); this.v(b, nb ?? f!, cb); this.v(d, nd ?? f!, cd);
  }
  quad(a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, e: THREE.Vector3, na?: THREE.Vector3, nb?: THREE.Vector3, nd?: THREE.Vector3, ne?: THREE.Vector3): void { this.tri(a, b, d, na, nb, nd); this.tri(a, d, e, na, nd, ne); }
  geo(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), f = (a: number[]) => new THREE.Float32BufferAttribute(a, 3);
    g.setAttribute('position', f(this.p)); g.setAttribute('normal', f(this.n)); if (this.c.length === this.p.length && this.c.length) g.setAttribute('color', f(this.c)); return g;
  }
}

/** Yerel çatı: köken o, Y ekseni y, Z ekseni z'ye en yakın dik; X = Y×Z. */
export function frame(o: V3, y: V3, z: V3): THREE.Matrix4 {
  const Y = V(y).normalize(), Z = V(z).addScaledVector(Y, -V(z).dot(Y)).normalize(), X = new THREE.Vector3().crossVectors(Y, Z);
  return new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(o[0], o[1], o[2]);
}
export const at = (m: THREE.Matrix4, x: number, y: number, z: number): V3 => { const v = new THREE.Vector3(x, y, z).applyMatrix4(m); return [v.x, v.y, v.z]; };
export const axis = (m: THREE.Matrix4, i: 0 | 1 | 2, s = 1): V3 => { const v = new THREE.Vector3().setFromMatrixColumn(m, i).multiplyScalar(s); return [v.x, v.y, v.z]; };
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export interface TubeOpts { seg?: number; /** denetim noktası arası örnek */ sub?: number; caps?: boolean; closed?: boolean; /** kesit basıklığı (ikinci eksen ölçeği) */ flat?: number; up?: V3; /** düz çizgi (spline değil) */ poly?: boolean }
/** Denetim noktalarından geçen boru; r denetim noktası başına yarıçap (ya da sabit). Normaller konikliği hesaba katar. */
export function tube(pts: V3[], r: number | number[], o: TubeOpts = {}): THREE.BufferGeometry {
  const seg = o.seg ?? 8, sub = o.poly ? 1 : o.sub ?? 4, closed = !!o.closed, P = pts.map(V), n = closed ? P.length : P.length - 1, N = n * sub;
  const cr = new THREE.CatmullRomCurve3(P, closed, 'centripetal'); const pos: THREE.Vector3[] = [], rad: number[] = [];
  const R = (i: number) => typeof r === 'number' ? r : r[((i % r.length) + r.length) % r.length];
  for (let k = 0; k <= N; k++) { const u = k / sub, i = Math.min(n - 1, Math.floor(u)), f = u - i; pos.push(o.poly ? P[k % P.length].clone() : cr.getPoint(k / N)); rad.push(R(i) + (R(i + 1) - R(i)) * f); }
  const T: THREE.Vector3[] = pos.map((_, k) => { const a = k ? pos[k - 1] : closed ? pos[N - 1] : pos[0], b = k < N ? pos[k + 1] : closed ? pos[1] : pos[N]; return new THREE.Vector3().subVectors(b, a).normalize(); });
  const A = o.up ? V(o.up) : Math.abs(T[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0); A.addScaledVector(T[0], -A.dot(T[0])).normalize();
  const fr: [THREE.Vector3, THREE.Vector3][] = []; const q = new THREE.Quaternion();
  for (let k = 0; k <= N; k++) { if (k) { A.applyQuaternion(q.setFromUnitVectors(T[k - 1], T[k])); A.addScaledVector(T[k], -A.dot(T[k])).normalize(); } fr.push([A.clone(), new THREE.Vector3().crossVectors(T[k], A)]); }
  if (closed) { const ang = Math.atan2(fr[N][0].dot(fr[0][1]), fr[N][0].dot(fr[0][0])); for (let k = 0; k <= N; k++) { q.setFromAxisAngle(T[k], -ang * k / N); fr[k][0].applyQuaternion(q); fr[k][1].applyQuaternion(q); } }
  const fl = o.flat ?? 1, vp: THREE.Vector3[][] = [], vn: THREE.Vector3[][] = [];
  for (let k = 0; k <= N; k++) {
    const k0 = Math.max(0, k - 1), k1 = Math.min(N, k + 1), ds = pos[k1].distanceTo(pos[k0]) || 1, sl = (rad[k1] - rad[k0]) / ds; vp.push([]); vn.push([]);
    for (let j = 0; j <= seg; j++) { const a = j / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); vp[k].push(pos[k].clone().addScaledVector(fr[k][0], c * rad[k]).addScaledVector(fr[k][1], s * rad[k] * fl)); vn[k].push(new THREE.Vector3().addScaledVector(fr[k][0], c).addScaledVector(fr[k][1], s / fl).normalize().addScaledVector(T[k], -sl).normalize()); }
  }
  const t = new Tris();
  for (let k = 0; k < N; k++) for (let j = 0; j < seg; j++) t.quad(vp[k][j], vp[k][j + 1], vp[k + 1][j + 1], vp[k + 1][j], vn[k][j], vn[k][j + 1], vn[k + 1][j + 1], vn[k + 1][j]);
  if (o.caps && !closed) for (let j = 1; j < seg - 1; j++) { t.tri(vp[0][0], vp[0][j + 1], vp[0][j]); t.tri(vp[N][0], vp[N][j], vp[N][j + 1]); }
  return t.geo();
}

/** Torna: profil [yarıçap, y] sırayla; yukarı giderken dış yüz, geri inerken iç yüz olur (kalak içi). 40°'den keskin köşeler kırık kalır. */
export function lathe(pr: [number, number][], seg = 12): THREE.BufferGeometry {
  const t = new Tris(), nn: [number, number][] = [];
  for (let i = 0; i < pr.length - 1; i++) { const dr = pr[i + 1][0] - pr[i][0], dy = pr[i + 1][1] - pr[i][1], l = Math.hypot(dr, dy) || 1; nn.push([dy / l, -dr / l]); }
  const nAt = (i: number, e: 0 | 1): [number, number] => { const m = nn[i], o = nn[e ? i + 1 : i - 1]; if (!o || m[0] * o[0] + m[1] * o[1] < 0.72) return m; const a = m[0] + o[0], b = m[1] + o[1], l = Math.hypot(a, b); return [a / l, b / l]; };
  const P = (r: number, y: number, j: number) => { const a = j / seg * Math.PI * 2; return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r); };
  const Nn = (n: [number, number], j: number) => { const a = j / seg * Math.PI * 2; return new THREE.Vector3(Math.sin(a) * n[0], n[1], Math.cos(a) * n[0]); };
  for (let i = 0; i < pr.length - 1; i++) {
    const [r0, y0] = pr[i], [r1, y1] = pr[i + 1], n0 = nAt(i, 0), n1 = nAt(i, 1);
    for (let j = 0; j < seg; j++) {
      const a = P(r0, y0, j), b = P(r0, y0, j + 1), c = P(r1, y1, j + 1), d = P(r1, y1, j), na = Nn(n0, j), nb = Nn(n0, j + 1), nc = Nn(n1, j + 1), nd = Nn(n1, j);
      if (r0 > 1e-5) t.tri(a, b, c, na, nb, nc); if (r1 > 1e-5) t.tri(a, c, d, na, nc, nd);
    }
  }
  return t.geo();
}
/** Dişli: XY düzleminde, +Z'ye d kalınlık. n diş. */
export function gear(r: number, n: number, d: number): THREE.BufferGeometry {
  const t = new Tris(), P: THREE.Vector3[][] = [[], []];
  for (let i = 0; i < n * 4; i++) { const a = (i + 0.5) / (n * 4) * Math.PI * 2, q = i % 4 < 2 ? r : r * 0.78; for (const z of [0, 1]) P[z].push(new THREE.Vector3(Math.cos(a) * q, Math.sin(a) * q, z * d)); }
  const m = P[0].length, O = new THREE.Vector3(0, 0, d); for (let i = 0; i < m; i++) { const j = (i + 1) % m; t.tri(O, P[1][i], P[1][j]); t.quad(P[0][i], P[0][j], P[1][j], P[1][i]); }
  return t.geo();
}
/** Çatıya göre yerleştir */
export const place = (g: THREE.BufferGeometry, o: V3, y: V3, z: V3 = [0, 0.013, 1]): THREE.BufferGeometry => g.applyMatrix4(frame(o, y, z));
