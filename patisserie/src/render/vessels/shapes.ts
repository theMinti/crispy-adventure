// Kap gövdeleri: iç profil (hacim ↔ yükseklik) ve görünen geometri
import * as THREE from 'three';
import { lathe, merge, mesh, rbox, roundProfile, tint } from '../shared/geo';
import type { VesselKind } from '../../core/types';
/** Kapalı profil: yönü ne olursa olsun yüzler dışa bakar */
export const solid = (p: [number, number][], seg = 48) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return lathe(a < 0 ? p.slice().reverse() : p, seg); };
export interface Inner { y0: number; y1: number; r(y: number): number; prof: number[]; volume(y: number): number; level(v: number): number; max: number }
const superR = (R: number, H: number, p: number) => (y: number) => { const t = Math.min(1, Math.max(0, y / H)); return R * Math.pow(Math.max(0, 1 - Math.pow(1 - t, p)), 1 / p); };
function inner(y0: number, y1: number, f: (y: number) => number, n: number): Inner {
  const N = 96, V = [0]; for (let i = 1; i <= N; i++) { const h = (y1 - y0) / N, a = f((i - 0.5) * h); V.push(V[i - 1] + Math.PI * a * a * h); }
  const r = (y: number) => f(y - y0); return { y0, y1, r, max: f(y1 - y0), prof: Array.from({ length: n }, (_, i) => r(y0 + ((y1 - y0) * i) / (n - 1))), volume: y => { const t = Math.min(1, Math.max(0, (y - y0) / (y1 - y0))) * N, i = Math.min(N - 1, Math.floor(t)); return V[i] + (V[i + 1] - V[i]) * (t - i); }, level: v => { let i = 0; while (i < N - 1 && V[i + 1] < v) i++; return y0 + ((i + Math.min(1.0, (v - V[i]) / (V[i + 1] - V[i]))) / N) * (y1 - y0); } };
}
const M = (() => { let c: Record<string, THREE.Material> | null = null; return () => (c ??= {
  glazeOut: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, clearcoat: 0.85, clearcoatRoughness: 0.12 }),
  steel: new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 1, roughness: 0.24, clearcoat: 0.25, clearcoatRoughness: 0.35 }),
}); })();
export const steelMat = () => M().steel;
const STEEL = '#d3d6d4', prof = (f: (y: number) => number, y0: number, y1: number, d: number, n = 26): [number, number][] => Array.from({ length: n }, (_, i) => { const t = i / (n - 1), y = (y1 - y0) * t * t; return [Math.max(0, f(y) + d), y0 + y] as [number, number]; });
export interface Body { group: THREE.Group; inner: Inner; meshes: THREE.Mesh[]; H: number }
export function buildVessel(kind: VesselKind, n: number): Body {
  const group = new THREE.Group(), meshes: THREE.Mesh[] = []; const add = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = mesh(g, m); o.name = 'vessel:' + kind; group.add(o); meshes.push(o); };
  if (kind === 'saucepan') {
    const H = 0.112, y0 = 0.007, f = (y: number) => superR(0.0975, 0.018, 2.2)(y) + 0.0012 * (y / H), I = inner(y0, H, f, n);
    const wall = lathe(([...prof(f, y0, H, 0, 40), [0.1005, H + 0.0016], [0.1035, H + 0.0012], [0.1048, H - 0.0012], [0.1032, H - 0.004], [0.1016, H - 0.008], [0.1014, 0.028]] as [number, number][]).reverse(), 96), cop = solid(roundProfile([[0.1014, 0.031], [0.1022, 0.029], [0.1018, 0.006], [0.095, 0], [0, 0]], 0.006), 96);
    // sap: hafif yukarı kıvrılan yassı çelik, ucu asma delikli; perçin plakası
    const pts = [[0.098, 0.088], [0.135, 0.096], [0.19, 0.109], [0.255, 0.119], [0.292, 0.120]], c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], 0))), rows = 40, sg = 14, P: number[] = [], ix: number[] = [];
    for (let i = 0; i <= rows; i++) { const t = i / rows, p = c.getPoint(t), tg = c.getTangent(t), nx = -tg.y, ny = tg.x, end = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.93) / 0.07), 2))), w = (0.0075 + 0.0045 * THREE.MathUtils.smoothstep(t, 0.25, 0.8)) * end, h = (0.0036 + 0.002 * t) * (0.3 + 0.7 * end); for (let j = 0; j < sg; j++) { const a = (j / sg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), u = Math.sign(sa) * Math.pow(Math.abs(sa), 0.7) * h; P.push(p.x + nx * u, p.y + ny * u, ca * w); } }
    for (let i = 0; i < rows; i++) for (let j = 0; j < sg; j++) { const a = i * sg + j, b = i * sg + ((j + 1) % sg); ix.push(a, a + sg, b, b, a + sg, b + sg); } const hd = new THREE.BufferGeometry(); hd.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); hd.setIndex(ix); hd.computeVertexNormals(); const strip = (g: THREE.BufferGeometry) => { g.deleteAttribute('uv'); return g; };
    const parts = [strip(tint(wall, STEEL)), strip(tint(cop, '#c9764a')), tint(hd, STEEL), strip(tint(rbox(0.005, 0.03, 0.034, 0.0022).translate(0.1035, 0.086, 0), STEEL)), ...[-0.0095, 0.0095].map(z => strip(tint(new THREE.SphereGeometry(0.0034, 12, 8).scale(0.6, 1, 1).translate(0.1062, 0.079, z), '#e6e6e0')))];
    add(merge(parts), M().steel); return { group, inner: I, meshes, H };
  }
  if (kind === 'mixer-bowl') {
    const H = 0.126, y0 = 0.010, f = (y: number) => superR(0.1005, 0.092, 2.5)(y) + 0.006 * Math.pow(y / H, 2), I = inner(y0, H, f, n), strip = (g: THREE.BufferGeometry) => { g.deleteAttribute('uv'); return g; };
    const inn = prof(f, y0, H, 0, 44), out = prof(f, y0, H, 0.0016, 40).reverse().filter(p => p[1] > 0.0185);
    const wall = solid([...inn, [0.1078, H + 0.0014], [0.1102, H + 0.0014], [0.1112, H - 0.0006], [0.1102, H - 0.0026], [0.1085, H - 0.003], ...out.slice(1), [0.052, 0.0165], [0.050, 0.012], [0.054, 0.002], [0.0525, 0], [0, 0.0005]], 96);
    // kulp: dikey yassı halka
    const hc = new THREE.CatmullRomCurve3([[0.103, 0.108], [0.128, 0.111], [0.146, 0.100], [0.149, 0.079], [0.137, 0.057], [0.114, 0.048], [0.095, 0.046]].map(p => new THREE.Vector3(p[0], p[1], 0))), h = new THREE.TubeGeometry(hc, 48, 0.0042, 14), pa = h.attributes.position; for (let i = 0; i < pa.count; i++) pa.setZ(i, pa.getZ(i) * 2.3); h.computeVertexNormals();
    const g = merge([strip(tint(wall, STEEL)), strip(tint(h, STEEL))]).rotateY(-Math.PI * 0.30 + Math.PI); add(g, M().steel); return { group, inner: I, meshes, H };
  }
  // Seramik kâse: fildişi iç, soluk gök sır, sırsız taban halkası, dökme ağzı
  const H = 0.116, y0 = 0.0095, f = superR(0.1155, H - y0 + 0.012, 2.15), I = inner(y0, H, f, n), ivory = '#f8f3e6', sky = '#a9d3e2';
  const rev = (p: [number, number][], n: number) => lathe(p.reverse(), n), inn = rev([...prof(f, y0, H, 0, 44), [0.1158, H + 0.0022], [0.1182, H + 0.0026], [0.1204, H + 0.0008], [0.1206, H - 0.002]], 112), oy = (y: number) => f(Math.max(0, y - 0.004)) + 0.0048;
  const rings = Array.from({ length: 120 }, (_, i) => { const y = H - 0.002 - ((H - 0.012) * i) / 119, k = y > 0.045 && y < 0.088 ? 0.0008 * Math.cos(((y - 0.045) / 0.043) * Math.PI * 6) - 0.0008 : 0; return [oy(y) + (y > H - 0.006 ? 0.0002 : 0) + k, y] as [number, number]; });
  const outg = rev([[0.1206, H - 0.002], ...rings.slice(1), [0.0535, 0.009], [0.052, 0.004]], 112), foot = rev([[0.052, 0.004], [0.0512, 0.0005], [0.046, 0.0002], [0.044, 0.004], [0, 0.0045]], 80);
  const g = merge([tint(inn, ivory), tint(outg, sky), tint(foot, '#d8c4a4')]); const p = g.attributes.position, c = g.attributes.color, sp = new THREE.Color('#7a5a3c');
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = THREE.MathUtils.smoothstep(y, H - 0.022, H + 0.002), a = Math.atan2(p.getZ(i), p.getX(i)) - 2.35, d = Math.exp(-Math.pow(Math.atan2(Math.sin(a), Math.cos(a)) / 0.16, 2)) * k; if (d > 0.001) { p.setX(i, p.getX(i) * (1 + 0.075 * d)); p.setZ(i, p.getZ(i) * (1 + 0.075 * d)); p.setY(i, y - 0.0035 * d); } if (y > H + 0.0012) { const t = new THREE.Color(c.getX(i), c.getY(i), c.getZ(i)).lerp(sp, 0.12); c.setXYZ(i, t.r, t.g, t.b); } }
  g.computeVertexNormals(); smoothNormals(g); add(g, M().glazeOut); return { group, inner: I, meshes, H };
}
/** Dikişsiz normal: aynı konumdaki köşelerin normalini ortala (renk sınırı korunur) */
export function smoothNormals(g: THREE.BufferGeometry, tol = 1e-5) { const p = g.attributes.position, n = g.attributes.normal, m = new Map<string, number[]>(); for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) / tol)},${Math.round(p.getY(i) / tol)},${Math.round(p.getZ(i) / tol)}`; const a = m.get(k); if (a) a.push(i); else m.set(k, [i]); } const v = new THREE.Vector3(); for (const a of m.values()) { v.set(0, 0, 0); for (const i of a) v.add(new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i))); v.normalize(); for (const i of a) n.setXYZ(i, v.x, v.y, v.z); } return g; }
