// Salon için yüzey/profil süpürme yardımcıları (özgün). Hepsi GeoBuilder'a ekler.
import * as THREE from 'three';
import type { GeoBuilder, PrimOpts } from '../shared/geo';
export type P3 = [number, number, number]; export type P2 = [number, number];
/** Yol noktası: p konum, n profilin u ekseni, b profilin v ekseni */
export interface PathPt { p: P3; n: P3; b: P3 }

/** Parametrik yüzey; `to` = yüzün baktığı nokta (sarım yönü ondan bulunur). col verilirse köşe rengi (doğrusal rgb). */
export function surf(g: GeoBuilder, nu: number, nv: number, f: (u: number, v: number) => P3, to: P3, o: PrimOpts = {}, col?: (u: number, v: number) => P3): void {
  const pos: number[] = [], c: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...f(i / nu, j / nv)); if (col) c.push(...col(i / nu, j / nv)); }
  const W = nu + 1; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i; idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (col) geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const N = geo.attributes.normal; let dot = 0; for (let k = 0; k < N.count; k += 3) dot += Math.sign(N.getX(k) * (to[0] - pos[k * 3]) + N.getY(k) * (to[1] - pos[k * 3 + 1]) + N.getZ(k) * (to[2] - pos[k * 3 + 2]));
  if (dot < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } geo.setIndex(idx); geo.computeVertexNormals(); }
  g.add(geo, 0, 0, 0, o);
}

/** Profili yol boyunca süpür. Profil (u,v): v artarken yüz +u'ya bakar. Yumuşak köşe eşiği ~40°. */
export function sweep(g: GeoBuilder, path: PathPt[], prof: P2[], o: PrimOpts = {}, closed = false): void {
  const pos: number[] = [], nor: number[] = []; const S: { n0: P2; n1: P2 }[] = []; const segN: P2[] = [];
  for (let i = 0; i < prof.length - 1; i++) { const du = prof[i + 1][0] - prof[i][0], dv = prof[i + 1][1] - prof[i][1], l = Math.hypot(du, dv) || 1; segN.push([dv / l, -du / l]); }
  const avg = (a: P2, b: P2 | undefined): P2 => { if (!b || a[0] * b[0] + a[1] * b[1] < 0.76) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return [x / l, y / l]; };
  for (let i = 0; i < segN.length; i++) S.push({ n0: avg(segN[i], segN[i - 1]), n1: avg(segN[i], segN[i + 1]) });
  const P = (k: PathPt, q: P2): P3 => [k.p[0] + k.n[0] * q[0] + k.b[0] * q[1], k.p[1] + k.n[1] * q[0] + k.b[1] * q[1], k.p[2] + k.n[2] * q[0] + k.b[2] * q[1]];
  const Nn = (k: PathPt, q: P2): P3 => [k.n[0] * q[0] + k.b[0] * q[1], k.n[1] * q[0] + k.b[1] * q[1], k.n[2] * q[0] + k.b[2] * q[1]];
  const M = closed ? path.length : path.length - 1;
  for (let s = 0; s < M; s++) { const A = path[s], B = path[(s + 1) % path.length];
    for (let i = 0; i < S.length; i++) {
      const a = P(A, prof[i]), b = P(B, prof[i]), c = P(B, prof[i + 1]), d = P(A, prof[i + 1]); const na = Nn(A, S[i].n0), nb = Nn(B, S[i].n0), nc = Nn(B, S[i].n1), nd = Nn(A, S[i].n1);
      const e1 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], e2 = [d[0] - b[0], d[1] - b[1], d[2] - b[2]]; const fx = e1[1] * e2[2] - e1[2] * e2[1], fy = e1[2] * e2[0] - e1[0] * e2[2], fz = e1[0] * e2[1] - e1[1] * e2[0];
      const m = [na[0] + nc[0], na[1] + nc[1], na[2] + nc[2]]; const ok = fx * m[0] + fy * m[1] + fz * m[2] >= 0;
      const T = ok ? [[a, na], [b, nb], [c, nc], [a, na], [c, nc], [d, nd]] : [[a, na], [c, nc], [b, nb], [a, na], [d, nd], [c, nc]]; for (const [p, n] of T) { pos.push(...p); nor.push(...n); }
    } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.add(geo, 0, 0, 0, o);
}

/** Kıvrımlı, incelen dal (art nouveau "kamçı" çizgisi) */
export function vine(g: GeoBuilder, pts: P3[], r0: number, r1: number, seg = 18, rad = 5, o: PrimOpts = {}): void {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), fr = c.computeFrenetFrames(seg, false), pos: number[] = [], nor: number[] = [], idx: number[] = []; const p = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) { c.getPoint(i / seg, p); const r = r0 + (r1 - r0) * i / seg, N = fr.normals[i], B = fr.binormals[i]; for (let j = 0; j < rad; j++) { const a = j / rad * Math.PI * 2, x = Math.cos(a), y = Math.sin(a); const n = [N.x * x + B.x * y, N.y * x + B.y * y, N.z * x + B.z * y]; nor.push(...n); pos.push(p.x + n[0] * r, p.y + n[1] * r, p.z + n[2] * r); } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * rad + j, b = i * rad + (j + 1) % rad; idx.push(a, b, a + rad, b, b + rad, a + rad); }
  // sarım: normal dışa baksın
  const A = new THREE.Vector3(pos[0], pos[1], pos[2]), B = new THREE.Vector3(pos[3], pos[4], pos[5]), C = new THREE.Vector3(pos[rad * 3], pos[rad * 3 + 1], pos[rad * 3 + 2]); if (B.sub(A).cross(C.sub(A)).dot(new THREE.Vector3(nor[0], nor[1], nor[2])) < 0) for (let k = 0; k < idx.length; k += 3) { const t = idx[k]; idx[k] = idx[k + 1]; idx[k + 1] = t; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setIndex(idx); g.add(geo, 0, 0, 0, o);
}

/** Dikey eksenli yay yolu: açı 0 = -Z, sola eksi (RISERS ile aynı). s=+1 dışa, -1 merkeze bakan yüz */
export function arcPath(r: number, a0: number, a1: number, seg: number, s: 1 | -1, y = 0): PathPt[] { const o: PathPt[] = []; for (let i = 0; i <= seg; i++) { const a = a0 + (a1 - a0) * i / seg, x = Math.sin(a), z = -Math.cos(a); o.push({ p: [x * r, y, z * r], n: [x * s, 0, z * s], b: [0, 1, 0] }); } return o; }
/** XY düzleminde kapalı/açık çizgi; n = dışa düzlem normali, b = +Z */
export function planePath(pts: P2[], z: number, closed: boolean, bz = 1): PathPt[] {
  const N = pts.length, o: PathPt[] = []; let A = 0; for (let i = 0; i < N; i++) { const a = pts[i], b = pts[(i + 1) % N]; A += a[0] * b[1] - b[0] * a[1]; } const w = A >= 0 ? 1 : -1;
  for (let i = 0; i < N; i++) { const a = pts[closed ? (i - 1 + N) % N : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % N : Math.min(N - 1, i + 1)]; const tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1; o.push({ p: [pts[i][0], pts[i][1], z], n: [ty / l * w, -tx / l * w, 0], b: [0, 0, bz] }); }
  return o;
}
/** Süperelips kemer: ayaklar y0..ys, tepe ys+h; sağdan sola (saat yönü tersi) */
export function archPts(a: number, y0: number, ys: number, h: number, seg: number, pw: number, legs = 1): P2[] {
  const o: P2[] = []; for (let i = 0; i < legs; i++) o.push([a, y0 + (ys - y0) * i / legs]);
  for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI, c = Math.cos(t), s = Math.sin(t), e = 2 / pw; o.push([a * Math.sign(c) * Math.abs(c) ** e, ys + h * Math.abs(s) ** e]); }
  for (let i = legs - 1; i >= 0; i--) o.push([-a, y0 + (ys - y0) * i / legs]); return o;
}
export const archY = (x: number, a: number, ys: number, h: number, pw: number): number => ys + h * Math.max(0, 1 - Math.min(1, Math.abs(x) / a) ** pw) ** (1 / pw);
