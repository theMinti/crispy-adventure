// Dükkân geometri yardımcıları: malzemeye göre biriktirip tek ağda birleştiren Batch, çerçeve/pervaz profilleri, yaprak.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROOM } from '../../core/layout';
export type P2 = [number, number];
type Col = THREE.ColorRepresentation;

export class Batch<K extends string> {
  private m = new Map<K, THREE.BufferGeometry[]>();
  /** Geometriyi düz köşe rengiyle ekler (varsa kendi köşe rengiyle çarpar) */
  add(k: K, g: THREE.BufferGeometry, color: Col = 0xffffff, mat?: THREE.Matrix4) {
    const h = g.index ? g.toNonIndexed() : g; if (mat) h.applyMatrix4(mat);
    const n = h.attributes.position.count, own = h.getAttribute('color'), o = new THREE.BufferGeometry(), c = new THREE.Color(color), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r * (own ? own.getX(i) : 1); a[i * 3 + 1] = c.g * (own ? own.getY(i) : 1); a[i * 3 + 2] = c.b * (own ? own.getZ(i) : 1); }
    o.setAttribute('position', h.attributes.position); o.setAttribute('normal', h.attributes.normal); o.setAttribute('uv', h.attributes.uv ?? new THREE.BufferAttribute(new Float32Array(n * 2), 2)); o.setAttribute('color', new THREE.BufferAttribute(a, 3));
    const l = this.m.get(k); if (l) l.push(o); else this.m.set(k, [o]); return this;
  }
  build(mats: Record<K, THREE.Material>, opt: Partial<Record<K, { cast?: boolean; receive?: boolean; order?: number }>> = {}) {
    const out: THREE.Mesh[] = [];
    for (const [k, l] of this.m) { const o = new THREE.Mesh(mergeGeometries(l)!, mats[k]), p = opt[k]; o.name = `shop-${k}`; o.castShadow = p?.cast ?? true; o.receiveShadow = p?.receive ?? true; o.renderOrder = p?.order ?? 0; out.push(o); }
    this.m.clear(); return out;
  }
}
export const T = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s));
export const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
/** alt yarıçap, üst yarıçap */
export const cyl = (r0: number, r1: number, h: number, seg = 20, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(r1, r0, h, seg).translate(x, y, z);
export const tube = (pts: number[][], r: number, seg = 24, rs = 8, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])), closed, 'centripetal'), seg, r, rs, closed);
export const bar = (a: number[], b: number[], r: number, rs = 8) => new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(b[0], b[1], b[2])), 1, r, rs);

const quads = (rows: THREE.Vector3[][], uvs: P2[][]) => { // rows[i][j]: düz gölgeli şerit ağı
  const p: number[] = [], u: number[] = [];
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < rows[i].length - 1; j++) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]; for (const [a, b] of q) { p.push(rows[a][b].x, rows[a][b].y, rows[a][b].z); u.push(...uvs[a][b]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.computeVertexNormals(); return g;
};
/** Gönye köşeli dikdörtgen çerçeve; yüzü +z. profil içten dışa [kenardan dışa ofset, z] */
export const mould = (w: number, h: number, prof: P2[]) => {
  const parts: THREE.BufferGeometry[] = []; const cs: P2[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let s = 0; s < 4; s++) { const A = cs[s], B = cs[(s + 1) % 4], L = s % 2 ? h : w; let v = 0; const rows: THREE.Vector3[][] = [], uv: P2[][] = [];
    prof.forEach(([o, z], i) => { if (i) v += Math.hypot(o - prof[i - 1][0], z - prof[i - 1][1]); rows.push([A, B].map(c => new THREE.Vector3(c[0] * (w / 2 + o), c[1] * (h / 2 + o), z))); uv.push([[-o, v], [L + o, v]]); }); parts.push(quads(rows, uv)); }
  return mergeGeometries(parts)!;
};
/** x boyunca düz pervaz, ortası 0; profil alttan üste [duvardan çıkıntı z, y] */
export const strip = (len: number, prof: P2[]) => { let v = 0; const rows: THREE.Vector3[][] = [], uv: P2[][] = []; prof.forEach(([z, y], i) => { if (i) v += Math.hypot(z - prof[i - 1][0], y - prof[i - 1][1]); rows.push([new THREE.Vector3(len / 2, y, z), new THREE.Vector3(-len / 2, y, z)]); uv.push([[len, v], [0, v]]); }); return quads(rows, uv); };
/** (z,y) profilini x boyunca yumuşak normalle çeker (bombeli cam); dış yüz profil yönünün sağı */
export const loft = (prof: P2[], x0: number, x1: number) => {
  const n = prof.length, p: number[] = [], nn: number[] = [], u: number[] = [], ix: number[] = []; let v = 0;
  prof.forEach(([z, y], i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(n - 1, i + 1)], dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy) || 1; if (i) v += Math.hypot(z - prof[i - 1][0], y - prof[i - 1][1]); for (const x of [x0, x1]) { p.push(x, y, z); nn.push(0, -dz / l, dy / l); u.push(x, v); } if (i) { const k = i * 2; ix.push(k - 2, k - 1, k + 1, k - 2, k + 1, k); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g;
};
// ── duvarlar: a = duvar boyunca dünya koordinatı (div/front için x, left/right için z) ──
export type Wall = 'div' | 'front' | 'left' | 'right';
export const on = (w: Wall, a: number, y: number, out = 0) => w === 'div' ? T(a, y, ROOM.sz0 + out) : w === 'front' ? T(a, y, ROOM.sz1 - out, Math.PI) : w === 'left' ? T(ROOM.x0 + out, y, a, Math.PI / 2) : T(ROOM.x1 - out, y, a, -Math.PI / 2);
/** Ortası kıvrık yaprak; sap (0,0,0), +z'ye uzar, ucu sarkar. Köşe rengi: damar açık */
export const leaf = (len: number, w: number, droop = 0.5, fold = 0.25, seg = 5) => {
  const p: number[] = [], c: number[] = [], ix: number[] = [], u: number[] = []; let y = 0, z = 0, a = 0.5;
  for (let i = 0; i <= seg; i++) { const t = i / seg, hw = w * 0.5 * Math.sin(Math.PI * Math.pow(t * 0.94 + 0.05, 0.75)); for (const s of [-1, 0, 1]) { p.push(s * hw, y + Math.abs(s) * hw * fold, z); const k = s === 0 ? 1.25 : 0.88 + t * 0.12; c.push(k, k, k * 0.95); u.push(s * 0.5 + 0.5, t); } if (i) { const b = i * 3; for (const s of [0, 1]) ix.push(b - 3 + s, b + s, b + 1 + s, b - 3 + s, b + 1 + s, b - 2 + s); } a -= (droop * 1.9) / seg; y += (Math.sin(a) * len) / seg; z += (Math.cos(a) * len) / seg; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
};
/** Doku atlasındaki hücreye uv taşır (px, sol üst köken) */
export const cellUV = (g: THREE.BufferGeometry, [x, y, w, h]: readonly number[], W: number, H: number) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (x + u.getX(i) * w) / W, 1 - (y + (1 - u.getY(i)) * h) / H); return g; };
