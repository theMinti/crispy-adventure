// Hamur işi gövdelerinin ortak çekirdeği: gürültü, ızgara, önceden hesaplı durumlar arası lerp, z=0 kesiti, yükseklik haritası.
// Bir gövde beş durumda örneklenir (çiğ → yayılmış → kabarmış, + çatlak, + çökük); setBake yalnız doğrusal karışım yapar.
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../../core/rng';

export interface Pose { rise: number; spread: number; crack: number; sink: number }
/** out: x y z r g b — renk ÇARPANDIR (1 = etkisiz); br 0 çiğ rengi, 1 pişmiş rengi */
export type VertFn = (i: number, p: Pose, br: number, out: Float64Array) => void;
export interface BodyDef { name: string; n: number; index: number[]; fn: VertFn; /** heightAt'e katılır */ top?: boolean; /** kesitte kırpılmaz, z>0 ise atılmış sayılır */ noClip?: boolean; closed?: boolean }
export interface Outline { x0: number; x1: number; lo(x: number): number; hi(x: number): number }
export interface CapDef { name: string; of: string; nu: number; nv: number; fn(o: Outline, u: number, v: number, p: Pose, br: number, out: Float64Array): void }
export interface PartTpl { name: string; index: Uint32Array; pos: Float32Array[]; nor: Float32Array[]; col: Float32Array[]; top: boolean }

const POSES: Pose[] = [
  { rise: 0, spread: 0, crack: 0, sink: 0 }, { rise: 0, spread: 1, crack: 0, sink: 0 }, { rise: 1, spread: 1, crack: 0, sink: 0 },
  { rise: 1, spread: 1, crack: 1, sink: 0 }, { rise: 1, spread: 1, crack: 0, sink: 1 }];

// ── gürültü ──
const { abs } = Math;
const h3 = (x: number, y: number, z: number, s: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); h = Math.imul(h ^ (h >>> 16), 2246822519); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
/** Değer gürültüsü, −1..1 */
export function noise(x: number, y: number, z: number, s = 0): number {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z);
  const a = lerp(lerp(h3(X, Y, Z, s), h3(X + 1, Y, Z, s), u), lerp(h3(X, Y + 1, Z, s), h3(X + 1, Y + 1, Z, s), u), v), b = lerp(lerp(h3(X, Y, Z + 1, s), h3(X + 1, Y, Z + 1, s), u), lerp(h3(X, Y + 1, Z + 1, s), h3(X + 1, Y + 1, Z + 1, s), u), v);
  return lerp(a, b, w) * 2 - 1;
}
export const fbm = (x: number, y: number, z: number, s = 0, o = 3) => { let a = 0.5, r = 0; for (let i = 0; i < o; i++) { r += a * noise(x, y, z, s + i); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; } return r; };
/** Hücre sınırına uzaklık (F2−F1), düzlemde */
export function cell(x: number, y: number, s = 0): number {
  const X = Math.floor(x), Y = Math.floor(y); let a = 9, b = 9;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const dx = X + i + h3(X + i, Y + j, 7, s) - x, dy = Y + j + h3(X + i, Y + j, 13, s) - y, d = Math.sqrt(dx * dx + dy * dy); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return b - a;
}
/** 0..1 çatlak: ince, kesintili */
export const crackle = (x: number, z: number, size: number, width: number, s: number, keep = 0.1) => { const wx = noise(x / size * 1.7, 3, z / size * 1.7, s) * 0.35, wz = noise(x / size * 1.7, 9, z / size * 1.7, s) * 0.35; return (1 - smooth(0, width, cell(x / size + wx, z / size + wz, s))) * smooth(-keep - 0.25, -keep + 0.2, noise(x / size * 0.8, 5, z / size * 0.8, s + 3)); };

// ── ızgaralar ──
/** Alt kutup(0) + nr halka × ns + üst kutup. Halkalar aşağıdan yukarı, açı +x'ten +z'ye. */
export function rings(nr: number, ns: number): { n: number; index: number[] } {
  const ix: number[] = [], v = (i: number, j: number) => 1 + i * ns + (j % ns), last = 1 + nr * ns;
  for (let j = 0; j < ns; j++) { ix.push(0, v(0, j), v(0, j + 1)); for (let i = 0; i < nr - 1; i++) ix.push(v(i, j), v(i + 1, j), v(i, j + 1), v(i, j + 1), v(i + 1, j), v(i + 1, j + 1)); ix.push(v(nr - 1, j), last, v(nr - 1, j + 1)); }
  return { n: last + 1, index: ix };
}
/** halka gövdesi için köşe → (t 0..1, açı) */
export const ringFn = (nr: number, ns: number, f: (t: number, a: number, p: Pose, br: number, o: Float64Array) => void): VertFn => (i, p, br, o) => { if (i === 0) f(0, 0, p, br, o); else if (i > nr * ns) f(1, 0, p, br, o); else f((Math.floor((i - 1) / ns) + 1) / (nr + 1), ((i - 1) % ns) / ns * Math.PI * 2, p, br, o); };
/** açık ızgara: (nu+1)×(nv+1) */
export function grid(nu: number, nv: number, flip = false): { n: number; index: number[] } {
  const ix: number[] = [], v = (i: number, j: number) => i * (nv + 1) + j;
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = v(i, j), b = v(i + 1, j), c = v(i, j + 1), d = v(i + 1, j + 1); if (flip) ix.push(a, c, b, b, c, d); else ix.push(a, b, c, c, b, d); }
  return { n: (nu + 1) * (nv + 1), index: ix };
}
/** Birkaç parçayı tek gövdede topla */
export function join(name: string, parts: { n: number; index: number[]; fn: VertFn }[], extra: Partial<BodyDef> = {}): BodyDef {
  let n = 0; const index: number[] = [], start: number[] = []; for (const q of parts) { start.push(n); for (const i of q.index) index.push(i + n); n += q.n; }
  return { name, n, index, fn(i, p, br, o) { let k = parts.length - 1; while (start[k] > i) k--; parts[k].fn(i - start[k], p, br, o); }, ...extra };
}
/** Kapalı gövdede yüzler dışa bakmıyorsa çevir */
const orient = (ix: number[], P: Float32Array) => { let v = 0; for (let k = 0; k < ix.length; k += 3) { const a = ix[k] * 3, b = ix[k + 1] * 3, c = ix[k + 2] * 3; v += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) + P[a + 1] * (P[b + 2] * P[c] - P[b] * P[c + 2]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]); } if (v < 0) for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } };
function normals(ix: ArrayLike<number>, P: Float32Array): Float32Array {
  const N = new Float32Array(P.length);
  for (let k = 0; k < ix.length; k += 3) { const a = ix[k] * 3, b = ix[k + 1] * 3, c = ix[k + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const q of [a, b, c]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; } }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } return N;
}

/** Gövdeleri beş durumda örnekler; cut ise z=0'da keser ve kesit yüzlerini kurar */
export function buildTemplate(bodies: BodyDef[], caps: CapDef[], cut: boolean): PartTpl[] {
  const o = new Float64Array(6), out: PartTpl[] = [], outlines = new Map<string, Outline[]>();
  for (const b of bodies) {
    const pos = POSES.map(() => new Float32Array(b.n * 3)), col = [0, 1, 2].map(() => new Float32Array(b.n * 3));
    POSES.forEach((p, s) => { for (let i = 0; i < b.n; i++) { o[3] = o[4] = o[5] = 1; b.fn(i, p, s === 0 ? 0 : 1, o); pos[s].set([o[0], o[1], o[2]], i * 3); const c = s === 0 ? 0 : s === 2 ? 1 : s === 3 ? 2 : -1; if (c >= 0) col[c].set([o[3], o[4], o[5]], i * 3); } });
    let ix = b.index.slice(); if (b.closed !== false) orient(ix, pos[2]); let P = pos, C = col, N = pos.map(q => normals(ix, q));
    if (cut) {
      const Z = pos[2], src: number[][] = [], remap = new Map<number, number>(), nix: number[] = [], seg: number[] = [];
      const keep = (i: number) => { let k = remap.get(i); if (k === undefined) { k = src.length; src.push([i, i, 0]); remap.set(i, k); } return k; };
      const mid = (a: number, c: number) => { const key = -(Math.min(a, c) * b.n + Math.max(a, c)) - 1; let k = remap.get(key); if (k === undefined) { const za = Z[a * 3 + 2], zc = Z[c * 3 + 2]; k = src.length; src.push([a, c, clamp(za / (za - zc || 1e-9))]); remap.set(key, k); } return k; };
      if (b.noClip) { for (let k = 0; k < ix.length; k += 3) nix.push(keep(ix[k]), keep(ix[k + 1]), keep(ix[k + 2])); }
      else for (let k = 0; k < ix.length; k += 3) {
        const t = [ix[k], ix[k + 1], ix[k + 2]], ins = t.map(i => Z[i * 3 + 2] < -1e-7), c = +ins[0] + +ins[1] + +ins[2]; if (!c) continue; if (c === 3) { nix.push(...t.map(keep)); continue; }
        const r = c === 1 ? ins.indexOf(true) : ins.indexOf(false), A = t[r], B = t[(r + 1) % 3], D = t[(r + 2) % 3], ab = mid(A, B), ad = mid(A, D); seg.push(ab, ad);
        if (c === 1) nix.push(keep(A), ab, ad); else nix.push(ab, keep(B), keep(D), ab, keep(D), ad);
      }
      const remixed = (S: Float32Array[]) => S.map(a => { const r = new Float32Array(src.length * 3); src.forEach(([i, j, t], k) => { for (let q = 0; q < 3; q++) r[k * 3 + q] = lerp(a[i * 3 + q], a[j * 3 + q], t); }); return r; });
      P = remixed(pos); N = remixed(N); C = remixed(col); if (!b.noClip) for (const a of P) src.forEach((q, k) => { if (q[0] !== q[1]) a[k * 3 + 2] = 0; }); ix = nix;
      outlines.set(b.name, P.map(a => { const S = seg.map(k => [a[k * 3], a[k * 3 + 1]]); let x0 = 1e9, x1 = -1e9; for (const q of S) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); }
        const col1 = (x: number) => { let lo = 1e9, hi = -1e9; x = clamp(x, x0 + 1e-6, x1 - 1e-6); for (let k = 0; k < S.length; k += 2) { const [a, b] = [S[k], S[k + 1]]; if ((a[0] - x) * (b[0] - x) > 0) continue; const t = a[0] === b[0] ? 0 : (x - a[0]) / (b[0] - a[0]), y = lerp(a[1], b[1], t); lo = Math.min(lo, y); hi = Math.max(hi, y); if (a[0] === b[0]) { lo = Math.min(lo, b[1]); hi = Math.max(hi, b[1]); } } if (lo > hi) { let d = 1e9; for (const q of S) if (abs(q[0] - x) < d) { d = abs(q[0] - x); lo = hi = q[1]; } } return [lo, hi]; };
        const memo = new Map<number, number[]>(), g = (x: number) => { let r = memo.get(x); if (!r) { r = col1(x); memo.set(x, r); } return r; }; return { x0, x1, lo: x => g(x)[0], hi: x => g(x)[1] }; }));
    }
    out.push({ name: b.name, index: new Uint32Array(ix), pos: P, nor: N, col: C, top: !!b.top });
  }
  if (cut) for (const c of caps) {
    const L = outlines.get(c.of); if (!L) continue; const g = grid(c.nu, c.nv), pos = POSES.map(() => new Float32Array(g.n * 3)), col = [0, 1, 2].map(() => new Float32Array(g.n * 3));
    POSES.forEach((p, s) => { for (let i = 0; i <= c.nu; i++) for (let j = 0; j <= c.nv; j++) { const k = i * (c.nv + 1) + j; o[3] = o[4] = o[5] = 1; c.fn(L[s], i / c.nu, j / c.nv, p, s ? 1 : 0, o); pos[s].set([o[0], o[1], o[2]], k * 3); const q = s === 0 ? 0 : s === 2 ? 1 : s === 3 ? 2 : -1; if (q >= 0) col[q].set([o[3], o[4], o[5]], k * 3); } });
    out.push({ name: c.name, index: new Uint32Array(g.index), pos, nor: pos.map(q => normals(g.index, q)), col, top: false });
  }
  // aynı adlı parçalar (ör. gövde + kesitteki uzantısı) tek geometride birleşir
  const by = new Map<string, PartTpl>(), cat = (a: Float32Array, b: Float32Array) => { const r = new Float32Array(a.length + b.length); r.set(a); r.set(b, a.length); return r; };
  for (const t of out) { const e = by.get(t.name); if (!e) { by.set(t.name, t); continue; } const n = e.pos[0].length / 3, ix = new Uint32Array(e.index.length + t.index.length); ix.set(e.index); t.index.forEach((v, i) => { ix[e.index.length + i] = v + n; }); e.index = ix; e.pos = e.pos.map((a, i) => cat(a, t.pos[i])); e.nor = e.nor.map((a, i) => cat(a, t.nor[i])); e.col = e.col.map((a, i) => cat(a, t.col[i])); }
  return [...by.values()];
}

/** Şablondan canlı geometri: pose() yalnız çarpıp toplar */
export class Live {
  geo = new THREE.BufferGeometry(); private w = [NaN, 0, 0, 0, 0, 0];
  constructor(public tpl: PartTpl) { for (const [k, a] of [['position', tpl.pos[2]], ['normal', tpl.nor[2]], ['color', tpl.col[1]]] as const) this.geo.setAttribute(k, new THREE.BufferAttribute(a.slice(), 3)); this.geo.setIndex(new THREE.BufferAttribute(tpl.index, 1)); this.geo.computeBoundingSphere(); this.geo.boundingSphere!.radius *= 1.25; }
  /** değiştiyse true */
  pose(p: Pose, br: number): boolean {
    const w = this.w, n = [p.spread, p.rise, p.crack, p.sink, br]; let d = isNaN(w[0]) ? 1 : 0; for (let i = 0; i < 5; i++) d = Math.max(d, Math.abs(n[i] - w[i])); if (d < 0.003) return false; for (let i = 0; i < 5; i++) w[i] = n[i];
    // yayılmadan kabarma da görünsün: kabarma farkı tam uygulanır, yalnız çatlak/çökme pişmişlikle ölçeklenir
    const m = clamp(p.spread * 0.5 + p.rise * 0.7), c = p.crack * m, k = p.sink * m, s = p.spread, r = p.rise, a0 = 1 - s, a1 = s - r, a2 = r - c - k;
    const mix = (S: Float32Array[], name: string) => { const at = this.geo.attributes[name] as THREE.BufferAttribute, o = at.array as Float32Array, [A, B, C, D, E] = S; for (let i = 0; i < o.length; i++) o[i] = A[i] * a0 + B[i] * a1 + C[i] * a2 + D[i] * c + E[i] * k; at.needsUpdate = true; };
    mix(this.tpl.pos, 'position'); mix(this.tpl.nor, 'normal'); const at = this.geo.attributes.color as THREE.BufferAttribute, o = at.array as Float32Array, [A, B, C] = this.tpl.col, b = clamp(br, 0, 1.35); for (let i = 0; i < o.length; i++) o[i] = Math.max(0.04, A[i] + (B[i] - A[i]) * b + (C[i] - B[i]) * c); at.needsUpdate = true; return true;
  }
}

/** Gerçek üst yüzey: üçgenlerden 56×56 yükseklik haritası, ilk soruda kurulur */
const MAP = 56;
export class HeightMap {
  private g = new Float32Array(MAP * MAP); private R = 0.05; dirty = true; constructor(private parts: Live[]) {}
  private build() {
    const N = MAP, g = this.g; g.fill(-1); let R = 0.001; for (const l of this.parts) { const P = l.geo.attributes.position.array; for (let i = 0; i < P.length; i += 3) R = Math.max(R, Math.abs(P[i]), Math.abs(P[i + 2])); } this.R = R *= 1.02; const k = (N - 1) / (2 * R);
    for (const l of this.parts) { const P = l.geo.attributes.position.array, I = l.tpl.index; for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ax = (P[a] + R) * k, az = (P[a + 2] + R) * k, bx = (P[b] + R) * k, bz = (P[b + 2] + R) * k, cx = (P[c] + R) * k, cz = (P[c + 2] + R) * k, D = (bx - ax) * (cz - az) - (bz - az) * (cx - ax); if (Math.abs(D) < 1e-9) continue;
      const x1 = Math.min(N - 1, Math.floor(Math.max(ax, bx, cx))), z1 = Math.min(N - 1, Math.floor(Math.max(az, bz, cz))); for (let x = Math.ceil(Math.min(ax, bx, cx)); x <= x1; x++) for (let z = Math.ceil(Math.min(az, bz, cz)); z <= z1; z++) { const v = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / D, w = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / D; if (v < -1e-6 || w < -1e-6 || v + w > 1.000001) continue; const y = P[a + 1] + v * (P[b + 1] - P[a + 1]) + w * (P[c + 1] - P[a + 1]); if (y > g[x * N + z]) g[x * N + z] = y; } } }
    this.dirty = false;
  }
  at(x: number, z: number): number {
    if (this.dirty) this.build(); const N = MAP, k = (N - 1) / (2 * this.R), X = (x + this.R) * k, Z = (z + this.R) * k; if (X < 0 || Z < 0 || X >= N - 1 || Z >= N - 1) return 0; const i = Math.floor(X), j = Math.floor(Z), u = X - i, v = Z - j; let s = 0, w = 0;
    for (const [di, dj, q] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]]) { const h = this.g[(i + di) * N + j + dj]; if (h >= 0) { s += h * q; w += q; } } return w > 0.25 ? s / w : 0;
  }
}
