import * as THREE from 'three';
import type { Prop } from '../../core/types';
import { wireMaterial } from './materials';

const SEG = 14, TOPS: [number, number, number][] = [[0.08, 7.78, -1.02], [0, 8.22, 0], [0.08, 7.78, 1.02]];
const MAX_SPAN = 46;
interface Span { a: number; b: number }

/** Elektrik direkleri: yakın direkleri zincirler (derece ≤2), yönlerini hatta diker, aralarına sarkan tel çizer. */
export class Wires {
  readonly spans: Span[] = []; readonly mesh: THREE.LineSegments; private pos: THREE.BufferAttribute; private va = new THREE.Vector3(); private vb = new THREE.Vector3();
  /** poles: props dizisindeki indeksler */
  constructor(props: readonly Prop[], poles: number[]) {
    const cand: { a: number; b: number; d: number }[] = []; for (let i = 0; i < poles.length; i++) for (let j = i + 1; j < poles.length; j++) { const p = props[poles[i]], q = props[poles[j]], d = Math.hypot(p.x - q.x, p.z - q.z); if (d < MAX_SPAN && d > 3) cand.push({ a: poles[i], b: poles[j], d }); }
    cand.sort((x, y) => x.d - y.d); const link = new Map<number, number[]>(), root = new Map<number, number>(); const find = (i: number): number => { let r = i; while ((root.get(r) ?? r) !== r) r = root.get(r)!; return r; };
    for (const c of cand) {
      const la = link.get(c.a) ?? [], lb = link.get(c.b) ?? []; if (la.length > 1 || lb.length > 1 || find(c.a) === find(c.b)) continue;
      const sharp = (at: number, other: number, l: number[]) => { if (!l.length) return false; const P = props[at], Q = props[other], R = props[l[0]], ux = Q.x - P.x, uz = Q.z - P.z, vx = R.x - P.x, vz = R.z - P.z; return (ux * vx + uz * vz) / (Math.hypot(ux, uz) * Math.hypot(vx, vz)) > 0.3; };
      if (sharp(c.a, c.b, la) || sharp(c.b, c.a, lb)) continue;
      la.push(c.b); lb.push(c.a); link.set(c.a, la); link.set(c.b, lb); root.set(find(c.a), find(c.b)); this.spans.push({ a: c.a, b: c.b });
    }
    this.yaw = new Map(); for (const [i, l] of link) { const P = props[i], A = props[l[0]]; let dx = A.x - P.x, dz = A.z - P.z; const m = Math.hypot(dx, dz); dx /= m; dz /= m; if (l.length > 1) { const B = props[l[1]], ex = P.x - B.x, ez = P.z - B.z, k = Math.hypot(ex, ez); dx += ex / k; dz += ez / k; } this.yaw.set(i, Math.atan2(dz, dx)); }
    const n = Math.max(1, this.spans.length) * TOPS.length * SEG * 2, g = new THREE.BufferGeometry(); this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.pos.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pos);
    const nor = new Float32Array(n * 3), mat = new Float32Array(n * 4), aw = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { nor[i * 3 + 1] = 1; mat[i * 4] = 0.9; const s = (i >> 1) % SEG + (i & 1); aw[i * 2] = Math.sin(s / SEG * Math.PI); aw[i * 2 + 1] = Math.floor(i / 2 / SEG) * 1.7; }
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4)); g.setAttribute('aW', new THREE.BufferAttribute(aw, 2));
    this.mesh = new THREE.LineSegments(g, wireMaterial()); this.mesh.frustumCulled = false; this.mesh.visible = this.spans.length > 0; this.mesh.name = 'props-wires';
  }
  readonly yaw: Map<number, number>;
  /** M: tüm prop matrisleri (16'lı), ground: zemin yüksekliği. only ≥0 ise yalnız o direğe bağlı hatlar. */
  update(M: Float32Array, ground: (x: number, z: number) => number, only = -1): void {
    const a = this.pos.array as Float32Array, { va, vb } = this;
    for (let s = 0; s < this.spans.length; s++) {
      const sp = this.spans[s]; if (only >= 0 && sp.a !== only && sp.b !== only) continue;
      for (let w = 0; w < TOPS.length; w++) {
        const t = TOPS[w], tb = TOPS[w]; this.pt(M, sp.a, t, va); this.pt(M, sp.b, tb, vb); const d = va.distanceTo(vb), sag = Math.min(2.2, 0.35 + d * 0.03) + Math.abs(va.y - vb.y) * 0.25; let o = (s * TOPS.length + w) * SEG * 6;
        for (let i = 0; i < SEG; i++) for (let k = 0; k < 2; k++) { const u = (i + k) / SEG, x = va.x + (vb.x - va.x) * u, z = va.z + (vb.z - va.z) * u; a[o++] = x; a[o++] = Math.max(va.y + (vb.y - va.y) * u - sag * 4 * u * (1 - u), ground(x, z) + 0.05); a[o++] = z; }
      }
    }
    this.pos.needsUpdate = true;
  }
  private pt(M: Float32Array, i: number, l: [number, number, number], out: THREE.Vector3): void { const o = i * 16, [x, y, z] = l; out.set(M[o] * x + M[o + 4] * y + M[o + 8] * z + M[o + 12], M[o + 1] * x + M[o + 5] * y + M[o + 9] * z + M[o + 13], M[o + 2] * x + M[o + 6] * y + M[o + 10] * z + M[o + 14]); }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
