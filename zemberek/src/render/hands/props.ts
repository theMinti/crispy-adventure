// Kol (manşet, gömlek, düğmeler), bilek dişlileri, baget ve dev kurma anahtarı. Özgün.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeoBuilder } from '../shared/geo';
import { PAL } from '../shared/stage';

/** Lathe normalleri dışa baksın diye noktaları alttan üste sıralar */
const lat = (p: [number, number][], seg: number, k = 1) => { const a = p[0], b = p[p.length - 1], q = b[1] < a[1] || (b[1] === a[1] && b[0] > a[0]) ? p.slice().reverse() : p; return new THREE.LatheGeometry(q.map(v => new THREE.Vector2(v[0] * k, v[1] * k)), seg); };
type Ring = [z: number, rx: number, ry: number];
/** eliptik profil boyunca boru; açık uçlu, normaller içeri kıvrımda düzgün */
function tube(rings: Ring[], seg: number, fold?: (a: number, z: number) => number): THREE.BufferGeometry {
  const P: number[] = [], I: number[] = [];
  rings.forEach(([z, rx, ry]) => { for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, f = fold ? 1 + fold(a, z) : 1; P.push(Math.cos(a) * rx * f, Math.sin(a) * ry * f, z); } });
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < seg; i++) { const a = r * (seg + 1) + i, b = a + seg + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const N = g.attributes.normal; for (let r = 0; r < rings.length; r++) { const a = r * (seg + 1), b = a + seg; const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
const BRASS = { c: PAL.brass, rough: 0.28, metal: 0.95, paint: 0 };
/** Ön kol yereli: orijin bilek, +Z dirseğe, +Y el sırtı. Birim: gerçek el ölçüsü (m). */
export function sleeveGeometry(): THREE.BufferGeometry {
  const g = new GeoBuilder(), m = 0.001;
  // fildişi gömlek manşeti: kıvrık ağız
  const shirt: Ring[] = [[60, 24, 22], [40, 26.5, 23.5], [31, 28.5, 25], [29.6, 29.6, 26], [29.4, 30.4, 26.8], [30.4, 31.2, 27.6], [33, 31.4, 27.8], [60, 32.6, 29.2], [84, 33, 30]];
  g.add(tube(shirt.map(r => [r[0] * m, r[1] * m, r[2] * m]), 40), 0, 0, 0, { c: 0xe9dcc0, rough: 0.72 });
  g.add(tube([[34.4, 31.75, 28.1], [35.1, 31.9, 28.25], [35.8, 31.85, 28.2]].map(r => [r[0] * m, r[1] * m, r[2] * m]) as Ring[], 40), 0, 0, 0, { c: 0xa9946c, rough: 0.8 });
  // kadife dönük manşet
  const cuff: Ring[] = [[62, 33, 30], [52, 34.5, 31.5], [48.5, 36.5, 33.4], [47.5, 38.5, 35.4], [48.4, 40.4, 37.4], [51, 41.4, 38.4], [70, 42.6, 39.8], [92, 44, 41.4], [97, 43.9, 41.4], [99, 42.6, 40], [99.2, 40, 37.6]];
  g.add(tube(cuff.map(r => [r[0] * m, r[1] * m, r[2] * m]), 44), 0, 0, 0, { c: PAL.petrol, rough: 0.9, paint: 2 });
  // pirinç şerit (biye): manşet ağzı ve üst kenar
  for (const [z, rx, ry] of [[49.2, 40.9, 37.9], [92.5, 44.4, 41.8]]) { const t: Ring[] = []; for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI; t.push([(z + 1.5 - Math.cos(a) * 1.5) * m, (rx + Math.sin(a) * 1.3) * m, (ry + Math.sin(a) * 1.3) * m]); } g.add(tube(t, 44), 0, 0, 0, BRASS); }
  // kol: dirseğe doğru genişleyen, iri kıvrımlı
  const arm: Ring[] = []; for (let i = 0; i <= 26; i++) { const t = i / 26, z = 90 + 860 * Math.pow(t, 1.45), w = 40.5 + 24 * Math.min(1, t * 1.7); arm.push([z * m, w * m, (w - 2.5) * m]); }
  g.add(tube(arm, 40, (a, z) => { const k = Math.min(1, (z - 0.09) * 14); return k * (0.055 * Math.sin(z * 62 + Math.sin(a * 2 + 0.7) * 1.7 + a) * (0.5 + 0.5 * Math.sin(a * 1 + z * 9)) + 0.028 * Math.sin(z * 131 + a * 3)); }), 0, 0, 0, { c: PAL.petrol, rough: 0.9, paint: 2 });
  // dış yanda üç küçük pirinç düğme (serçe tarafı: iki kolda da görünsün diye ±X)
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const z = 60 + i * 12.5, r = 42 + (z - 51) * 0.06; g.push(s * (r + 0.8) * 0.94 * m, r * 0.30 * m, z * m, 0, 0, s * -1.26); g.cyl(3.6 * m, 4.2 * m, 1.6 * m, 14, 0, 0.6 * m, 0, { ...BRASS, smooth: true }).ball(3 * m, 1, 0, 1.3 * m, 0, { ...BRASS, sy: 0.55, smooth: true }); g.pop(); }
  // dişli yuvası: el sırtı tarafında yuvarlak pirinç çerçeve + iki mil
  g.push(0, 40.2 * m, 72 * m, 0, 0.065);
  g.add(new THREE.CylinderGeometry(17.5 * m, 18.5 * m, 2.6 * m, 36), 0, 0.4 * m, 0, { c: PAL.ink, rough: 0.5, metal: 0.4 });
  g.add(new THREE.TorusGeometry(17.6 * m, 1.5 * m, 6, 40), 0, 2.0 * m, 0, { ...BRASS, rx: Math.PI / 2 });
  g.pop();
  return g.build();
}
/** dişlilerin ön kol yerelindeki yerleri: [x, y, z, ölçek, yön, faz] */
export const GEARS: [number, number, number, number, number, number][] = [[-0.0046, 0.0431, 0.0702, 1, 1, 0], [0.0082, 0.0436, 0.0778, 0.6, -1.6667, 0.2]];
/** Y ekseninde dönen küçük dişli */
export function gearGeometry(): THREE.BufferGeometry {
  const T = 15, r0 = 8.6e-3, r1 = 10.6e-3, s = new THREE.Shape();
  for (let i = 0; i < T; i++) { const a = i / T * Math.PI * 2, w = Math.PI * 2 / T; for (const [f, r] of [[0, r0], [0.18, r1], [0.42, r1], [0.6, r0]]) { const b = a + f * w; if (i === 0 && f === 0) s.moveTo(Math.cos(b) * r, Math.sin(b) * r); else s.lineTo(Math.cos(b) * r, Math.sin(b) * r); } }
  s.closePath(); for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2, h = new THREE.Path(); h.absellipse(Math.cos(a) * 4.9e-3, Math.sin(a) * 4.9e-3, 1.9e-3, 1.9e-3, 0, Math.PI * 2, true); s.holes.push(h); }
  const e = new THREE.ExtrudeGeometry(s, { depth: 1.1e-3, bevelEnabled: true, bevelSize: 2.5e-4, bevelThickness: 2.5e-4, bevelSegments: 1, curveSegments: 6 });
  return new GeoBuilder().add(e, 0, 0, 0, { ...BRASS, c: 0xe0b052, rx: -Math.PI / 2 }).cyl(1.5e-3, 1.9e-3, 2.4e-3, 10, 0, 1.6e-3, 0, { ...BRASS, c: PAL.brassDark, smooth: true }).build();
}
/** Baget: kavrama noktası orijin, uç -Z yönünde `len`. Mantar sap arkaya uzanır. */
export function batonGeometry(len: number): THREE.BufferGeometry {
  const g = new GeoBuilder(), m = 0.001; const lathe = (p: [number, number][], seg: number) => lat(p, seg, m); const L = len * 1000, o = { rx: -Math.PI / 2 };
  g.add(lathe([[0, -57], [3.5, -56.4], [6.6, -54], [8.3, -49.5], [8.4, -43], [7.6, -33], [6.6, -20], [5.6, -6], [4.5, 6], [3.7, 13], [3.1, 15], [0, 15.2]], 16), 0, 0, 0, { ...o, c: 0xc08a55, rough: 0.85, paint: 0.35 });
  g.add(lathe([[3.2, 13.5], [3.6, 14], [3.6, 17.5], [3.0, 18.4], [2.4, 18.6]], 14), 0, 0, 0, { ...o, ...BRASS });
  const N = 14, sh: [number, number][] = []; for (let i = 0; i <= N; i++) { const t = i / N; sh.push([2.55 - 1.15 * t, 16 + (L - 16) * t]); } sh.push([1.0, L + 1.0], [0, L + 1.4]);
  g.add(lathe(sh, 8), 0, 0, 0, { ...o, c: 0xf6ecd6, rough: 0.35, emis: 0.05 });
  return g.build();
}
const ellipse = (p: THREE.Path, x: number, y: number, rx: number, ry: number, cw = false) => p.absellipse(x, y, rx, ry, 0, Math.PI * 2, cw);
/** Kurma anahtarı: kelebek kulp XY düzleminde, mil -Z'ye. Kulp yarı genişliği ≈ 0.27 m */
export function keyGeometry(): THREE.BufferGeometry {
  const g = new GeoBuilder(); const s = new THREE.Shape(); const N = 96, pts: THREE.Vector2[] = [];
  // iki kanatlı kapalı eğri: yatayda geniş, ortada bel
  for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, c = Math.cos(a), r = 0.074 + 0.196 * Math.pow(Math.abs(c), 1.35); pts.push(new THREE.Vector2(c * r, Math.sin(a) * r * (0.92 + 0.12 * Math.abs(c)))); }
  s.setFromPoints(pts); for (const k of [1, -1]) { const h = new THREE.Path(); ellipse(h, k * 0.163, 0, 0.056, 0.041, true); s.holes.push(h); }
  const bow = toCreasedNormals(new THREE.ExtrudeGeometry(s, { depth: 0.016, bevelEnabled: true, bevelSize: 0.011, bevelThickness: 0.009, bevelSegments: 3, curveSegments: 28 }), 0.9); g.add(bow, 0, 0, -0.008, BRASS);
  for (const k of [1, -1]) g.add(new THREE.TorusGeometry(0.052, 0.0042, 8, 40), k * 0.163, 0, 0.017, { ...BRASS, c: 0xe6bd62, sx: 1.22, sy: 0.93 });
  // göbek: katmanlı rozet
  g.push(0, 0, 0, 0, Math.PI / 2); const L = (p: [number, number][], seg = 36, o = {}) => g.add(lat(p, seg), 0, 0, 0, { ...BRASS, ...o });
  L([[0, 0.044], [0.012, 0.043], [0.02, 0.038], [0.024, 0.031], [0.033, 0.029], [0.038, 0.024], [0.045, 0.022], [0.05, 0.016], [0.05, 0.0]], 36, { c: 0xe6bd62 });
  L([[0.030, 0], [0.030, -0.03], [0.040, -0.036], [0.040, -0.05], [0.026, -0.057], [0.024, -0.17], [0.036, -0.178], [0.036, -0.2], [0.022, -0.21]], 28);
  g.pop(); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.ball(0.0042, 1, Math.cos(a) * 0.041, Math.sin(a) * 0.041, 0.026, { ...BRASS, c: 0xf0cc78, smooth: true }); }
  // cırcır dişlisi (mille döner)
  const r = new THREE.Shape(), T = 24; for (let i = 0; i < T; i++) { const a = i / T * Math.PI * 2, b = (i + 0.86) / T * Math.PI * 2; if (i) r.lineTo(Math.cos(a) * 0.112, Math.sin(a) * 0.112); else r.moveTo(0.112, 0); r.lineTo(Math.cos(b) * 0.134, Math.sin(b) * 0.134); } r.closePath();
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, h = new THREE.Path(); ellipse(h, Math.cos(a) * 0.075, Math.sin(a) * 0.075, 0.021, 0.021, true); r.holes.push(h); }
  g.add(new THREE.ExtrudeGeometry(r, { depth: 0.012, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 1, curveSegments: 10 }), 0, 0, -0.165, { ...BRASS, c: 0xa87c30 });
  return g.build();
}
/** Sabit ayna (petrol mine, pirinç çerçeve, çakıllar) ve cırcır tırnağı */
export function keyPlateGeometry(): THREE.BufferGeometry {
  const g = new GeoBuilder(); g.push(0, 0, -0.2, 0, Math.PI / 2);
  const L = (p: [number, number][], o = {}) => g.add(lat(p, 56), 0, 0, 0, { ...BRASS, ...o });
  L([[0, 0.006], [0.182, 0.006], [0.186, 0.002]], { c: PAL.petrolLight, metal: 0.1, rough: 0.35 }); L([[0.176, 0.004], [0.18, 0.012], [0.19, 0.016], [0.2, 0.012], [0.206, 0.0], [0.2, -0.02], [0, -0.02]]); L([[0.142, 0.0055], [0.1445, 0.0085], [0.147, 0.0055]]);
  g.pop(); for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2; g.ball(0.0055, 1, Math.cos(a) * 0.162, Math.sin(a) * 0.162, -0.192, { ...BRASS, c: 0xe6bd62, sz: 0.7, smooth: true }); }
  g.extrude([[-0.006, 0.0], [0.03, 0.052], [0.044, 0.044], [0.014, -0.012]], 0.012, 0.018, 0.128, -0.158, { ...BRASS, bevel: 0.002 });
  return g.build();
}
