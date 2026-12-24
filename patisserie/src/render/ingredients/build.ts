import * as THREE from 'three';
import { hash, lerp, mulberry } from '../../core/rng';
import { lathe, merge, rbox, roundProfile } from '../shared/geo';
import { ING } from '../../data/ingredients';
import type { FoodKind, FoodParams } from '../contracts';
import { COL, foodMat, glass, glassTint, std, tag } from './mats';
import { labelTex, tex } from './labels';
import { piece } from './pieces';
import { radius, type LiquidBody } from './liquid';
// Kap kurucularının ortak parçaları
export type G = THREE.BufferGeometry; export type V2 = [number, number]; export const TAU = Math.PI * 2;
export interface Parts { body: THREE.Object3D[]; /** kalkmayan parçalar: kapak, ad kartı, viyol */ rest?: THREE.Object3D[]; mouth: [number, number, number]; tilt: number; liquid?: LiquidBody; eggs?: THREE.InstancedMesh }
export const M = (g: G, m: THREE.Material, cast = true, order = 0) => { const o = new THREE.Mesh(g, m); o.renderOrder = order; if (m.transparent) o.userData.dof = 'scene'; /* look: alan derinliğinde kabıyla birlikte bulanıklaşsın */ o.castShadow = cast; o.receiveShadow = true; return o; };
/** Izgara yüzeyi f(u,v,out[x,y,z,s,t]); ön yüz = du×dv. closed: u dikişi yumuşatılır */
export function surf(nu: number, nv: number, f: (u: number, v: number, o: number[]) => void, closed = false): G {
  const p: number[] = [], uv: number[] = [], ix: number[] = [], o = [0, 0, 0, 0, 0];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { o[3] = i / nu; o[4] = j / nv; f(i / nu, j / nv, o); p.push(o[0], o[1], o[2]); uv.push(o[3], o[4]); if (i < nu && j < nv) { const a = j * (nu + 1) + i, b = a + nu + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  if (closed) { const n = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); } }
  return g;
}
const strip = (g: G) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'aM'].includes(k)) g.deleteAttribute(k); return g; };
export const t = tag;
/** Boyanmış parçaları tek donuk mesh'e toplar */
export const S = (...g: G[]) => M(merge(g.map(strip)), std());
export const GL = (...g: G[]) => { const m = M(merge(g.map(x => strip(x.attributes.color ? x : glassTint(x)))), glass(), false); m.renderOrder = 3; m.receiveShadow = false; return m; };
const mats = new Map<string, THREE.MeshStandardMaterial>();
export const print = (key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, rough = 0.55, o: THREE.MeshStandardMaterialParameters = {}) => { let m = mats.get(key); if (!m) { m = new THREE.MeshStandardMaterial({ map: tex(key, w, h, draw), roughness: rough, ...o }); mats.set(key, m); } return m; };
export const labelMat = (id: string, land = false, onGlass = false) => { const k = `L${id}${land}${onGlass}`; let m = mats.get(k); if (!m) { m = new THREE.MeshStandardMaterial({ map: labelTex(id, land), roughness: 0.62, alphaTest: 0.5, transparent: onGlass, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -4 }); mats.set(k, m); } return m; };
/** Dönel gövdeye saran etiket (+z yüzü) */
export const wrapLabel = (id: string, R: (y: number) => number, y0: number, y1: number, land = false, scale = 1) => { const arc = Math.min(2.4, (((y1 - y0) * (land ? 1.6 : 0.818)) / R((y0 + y1) / 2)) * scale); return M(surf(18, 5, (u, v, o) => { const a = (u - 0.5) * arc, y = lerp(y0, y1, v), q = R(y) + 0.0006; o[0] = Math.sin(a) * q; o[1] = y; o[2] = Math.cos(a) * q; }), labelMat(id, land, true), false, 3.5); };
export const flatLabel = (id: string, w: number, h: number, land = false) => M(new THREE.PlaneGeometry(w, h), labelMat(id, land), false);
export const tubeG = (pts: [number, number, number][], r: number, seg = 24, rs = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, rs);
export const ring = (R: number, r: number, y: number, seg = 40) => new THREE.TorusGeometry(R, r, 7, seg).rotateX(Math.PI / 2).translate(0, y, 0);
/** Kâsenin önünde duran ad kartı: ahşap ayak + kart */
export const sign = (id: string, x: number, z: number) => { const g = new THREE.Group(), c = flatLabel(id, 0.058, 0.0365, true); c.position.set(0, 0.026, 0.0014); g.add(S(t(rbox(0.036, 0.009, 0.013, 0.003).translate(0, 0.0045, 0), COL.oak, 0.6, 0, 'wood'), t(rbox(0.054, 0.033, 0.0012, 0.0005, 1).translate(0, 0.026, 0), COL.cream, 0.8)), c); g.position.set(x, 0, z); g.rotation.x = -0.2; return g; };
const PF: Record<string, [FoodKind, FoodParams]> = {
  flour: ['flour', { color: '#f6efe0' }], 'flour-bread': ['flour', { color: '#efe3cb' }], 'flour-cake': ['flour', { color: '#fbf7ee' }], 'almond-flour': ['flour', { color: '#ecd9b4', scale: 0.6 }], semolina: ['sugar', { color: '#f0d995' }], cornstarch: ['flour', { color: '#fdfcf7' }], cocoa: ['cocoa', { color: '#5a2f1c' }], sugar: ['sugar', { color: '#fcfbf8' }], 'sugar-powder': ['flour', { color: '#ffffff' }], 'sugar-brown': ['sugar', { color: '#a8713a' }],
  yeast: ['sugar', { color: '#b99a6b' }], 'baking-powder': ['flour', { color: '#ffffff' }], 'baking-soda': ['flour', { color: '#ffffff' }], salt: ['sugar', { color: '#fdfdfd' }], cinnamon: ['cocoa', { color: '#a3592a' }], coconut: ['coconut', { color: '#fdfaf0' }], sesame: ['nut', { color: '#ead6a4', scale: 0.4 }], honey: ['honey', { color: '#d08414', gloss: 1 }], jam: ['jam', { gloss: 0.9 }],
  coffee: ['coffee', { gloss: 1 }], milk: ['liquid', { color: '#fdfcf5', gloss: 0.8 }], cream: ['cream', { color: '#fffaee', gloss: 0.7 }], oil: ['liquid', { color: '#e8ab12', gloss: 1, opacity: 0.86 }], water: ['liquid', { color: '#cfe9f1', gloss: 1, opacity: 0.36 }], 'lemon-juice': ['liquid', { color: '#f4e88a', gloss: 0.9, opacity: 0.88 }], vanilla: ['liquid', { color: '#4a2411', gloss: 1, opacity: 0.94 }], 'food-color': ['liquid', { color: '#e4447c', gloss: 1 }],
  'cream-cheese': ['cream', { color: '#fbf7ea', gloss: 0.35 }], mascarpone: ['cream', { color: '#fcf1d4', gloss: 0.4 }], yogurt: ['cream', { color: '#fefdf8', gloss: 0.75 }], 'egg-white': ['egg-white', { gloss: 1 }], 'egg-yolk': ['egg-yolk', { gloss: 0.9 }] };
/** Malzemenin dökülen halinin yiyecek malzemesi */
export const pourMat = (id: string) => { const f = PF[id]; return f ? foodMat(...f) : foodMat('sugar', { color: ING[id]?.color ?? '#eeeeee' }); };
/** Kepçe: ağzı -y'ye bakar, sap +y */
export const scoop = (len = 0.1, s = 1, metal = false): G[] => { const a = (g: G) => (metal ? t(g, COL.brass, 0.28, 1) : t(g, COL.oak, 0.6, 0, 'wood')), bowl = surf(14, 8, (u, v, o) => { const an = Math.PI * (1 + u), r = 0.015 * (v < 0.15 ? Math.sqrt(v / 0.15) : 1 + 0.15 * v); o[0] = Math.cos(an) * r; o[1] = -v * 0.042; o[2] = Math.sin(an) * r * 0.9; }); return [a(bowl), a(new THREE.CapsuleGeometry(0.0042, len, 3, 8).translate(0, len / 2, 0)), a(new THREE.SphereGeometry(0.0065, 10, 8).translate(0, len + 0.003, 0))].map(g => g.scale(s, s, s)); };
/** Dökerken içeri gömülüp kaybolan kepçe */
export const stowed = (...g: G[]) => { const m = S(...g); m.name = 'scoop'; return m; };
export const mtx = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
export const place = (g: G[], x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => { const m = mtx(x, y, z, rx, ry, rz); return g.map(q => q.applyMatrix4(m)); };
/** Cam gövde: dış profil [r,y] + iç duvar */
export const vesselG = (outer: V2[], wall: number, base: number, seg = 40) => { const R = radius(outer.map(p => [p[1], p[0]])), H = outer[outer.length - 1][1], inn: V2[] = []; for (let i = 0; i <= 10; i++) { const y = lerp(H - 0.0006, base, i / 10); inn.push([Math.max(0.001, R(y) - wall), y]); } return { g: lathe([[0, 0], ...outer, ...inn, [0, base]], seg) as G, Rin: (y: number) => Math.max(0.001, R(y) - wall - 0.0006), R, H }; };
export const inst = (g: G, m: THREE.Material, mm: THREE.Matrix4[], vary = 0, rnd: () => number = Math.random) => { const o = new THREE.InstancedMesh(g, m, mm.length), c = new THREE.Color(); mm.forEach((x, i) => { o.setMatrixAt(i, x); const k = 1 - vary * rnd(); o.setColorAt(i, c.setRGB(k, k * (1 - vary * 0.15), k * (1 - vary * 0.25))); }); o.castShadow = o.receiveShadow = true; o.computeBoundingSphere(); return o; };
/** Taneleri kabın duvarına ve üstüne dizer (içi boş: görünmeyeni çizme) */
export const pieceFill = (id: string, R: (y: number) => number, y0: number, y1: number, mound: number): THREE.InstancedMesh => {
  const p = piece(id), rnd = mulberry(hash(id)), mm: THREE.Matrix4[] = [], d = p.r * (id === 'almond' ? 1.25 : 1.72), put = (x: number, y: number, z: number) => mm.push(mtx(x, y, z, rnd() * 6.3, rnd() * 6.3, rnd() * 6.3, 0.9 + rnd() * 0.22));
  for (let y = y0 + p.r * 0.7, l = 0; y < y1; y += d * 0.86, l++) { const r = R(y) - p.r * (id === 'almond' ? 1.9 : id === 'walnut' ? 1.3 : id === 'choc-chips' ? 1.15 : 1), n = Math.max(3, Math.floor((TAU * r) / d)); for (let i = 0; i < n; i++) { const a = ((i + (l % 2) * 0.5 + rnd() * 0.3) / n) * TAU; put(Math.cos(a) * r, y + (rnd() - 0.5) * p.r * 0.5, Math.sin(a) * r); } }
  const rt = R(y1); for (let r = 0; r < rt - p.r * 0.8; r += d * 0.9) { const n = r < 1e-6 ? 1 : Math.floor((TAU * r) / d), y = y1 + mound * (1 - (r / rt) ** 2); for (let i = 0; i < n; i++) { const a = ((i + rnd() * 0.4) / n) * TAU; put(Math.cos(a) * r, y + (rnd() - 0.4) * p.r * 0.6, Math.sin(a) * r); } }
  return inst(p.geo, p.mat, mm, p.vary, rnd);
};
/** Tanelerin arkasındaki koyu dolgu */
export const core = (R: (y: number) => number, y0: number, y1: number, k: number, mound = 0) => { const p: V2[] = [[0, y0]]; for (let i = 0; i <= 8; i++) { const y = lerp(y0, y1, i / 8); p.push([R(y) * k, y]); } p.push([R(y1) * k * 0.5, y1 + mound * 0.7], [0, y1 + mound * 0.8]); return lathe(p, 18); };
/** Seramik kâse: dış, iç, kenar */
export const dish = (r: number, h: number, col: string, inner = '#fdfcf8', rim = col): G[] => [t(lathe(roundProfile([[0, 0], [r * 0.52, 0], [r * 0.55, 0.004], [r * 0.82, h * 0.36], [r, h], [r + 0.001, h + 0.0012]], 0.02, 6), 52), col, 0.2), t(lathe(roundProfile([[r - 0.0015, h + 0.0008], [r - 0.004, h - 0.002], [r * 0.79, h * 0.42], [r * 0.5, 0.007], [0, 0.006]], 0.02, 6), 52), inner, 0.2), t(ring(r - 0.001, 0.0021, h, 52), rim, 0.24)];
