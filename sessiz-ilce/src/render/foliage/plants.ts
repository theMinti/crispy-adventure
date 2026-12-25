// Ekinler, kurumuş tarla bitkileri, yaprak yığını, kütük ve uçuşan parça geometrileri.
import * as THREE from 'three';
import { Rng } from '../../core/rng';
import { CELL } from './atlas';
import { BARK, LEAF, PlantBuilder, at, path, rdir, v3, type PlantGeo, type V3 } from './build';
const C = (h: number) => new THREE.Color(h);
export const CROPS = ['tomato', 'potato', 'pepper', 'cabbage', 'onion'] as const;
/** Bütün ekinler tek geometride; köşe gölgelendiricisi aKind ≠ aCrop.x olanları çökertir. aLeaf.w = görünmeye başladığı büyüme (grow). */
export function cropGeo(): PlantGeo {
  const r = new Rng(5), b = new PlantBuilder(r); b.flex = .03; const up = (c: V3) => (p: V3) => v3().subVectors(p, c).multiplyScalar(1.4).add(v3(0, .7, 0)).normalize(), no = { w: 0, ph: 0 }; let id = 0;
  const spread = (c: V3, n: number, size: number, tilt: number, cell: number, leaf: number, y0: number, y1: number, k0: number, k1: number) => { for (let i = 0; i < n; i++) { const t = (i + r.f() * .6) / n, a = i * 2.4 + r.f() * .5, y = y0 + (y1 - y0) * t, s = size * r.r(.8, 1.15) * (1.1 - t * .35), X = v3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(s), e = tilt + r.r(-.3, .3) + t * .35, Y = v3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).multiplyScalar(s); b.card(v3(c.x + Y.x * .42, y + Y.y * .3, c.z + Y.z * .42), X, Y, cell, leaf, 2, { n: up(v3(c.x, y - .1, c.z)), ao: p => Math.min(1, .35 + Math.hypot(p.x - c.x, p.z - c.z) * 1.7 + t * .35), sw: { w: .02, ph: a }, fl: .014, key: k0 + (k1 - k0) * t }); } };
  const mound = (x: number, z: number, w = .34) => b.blob(v3(x + r.r(-.03, .03), -.012, z + r.r(-.03, .03)), w * r.r(1.05, 1.25), .06, 10, BARK.soil, C(0x5a4836), 2, no, 0, true);
  b.kind = id++; for (const [x, z] of [[-.24, -.05], [.24, .06]]) { // domates: sırık + bağ
    mound(x, z); b.tube(path(r, v3(x + .05, 0, z), v3(.02, 1, .01), 1.5, .017, .014, { n: 2, gnarl: .01 }), 4, BARK.stake, C(0x8a7350), 2, { ao1: 1 }); b.key = .12; b.tube(path(r, v3(x, 0, z), v3(0, 1, 0), 1.25, .014, .006, { n: 5, gnarl: .06, pull: .1 }), 3, BARK.stem, C(0x55602f), 2); b.key = 0;
    spread(v3(x, 0, z), 15, .46, .15, CELL.pinnate, LEAF.tomato, .12, 1.22, .08, .8); for (let i = 0; i < 11; i++) { const a = r.f() * 6.28; b.blob(v3(x + Math.cos(a) * .15, r.r(.25, .95), z + Math.sin(a) * .15), .042, .038, 5, BARK.produce, C(i % 4 ? 0x7e2418 : 0x86692a), 2, no, r.r(.72, .95)); } }
  b.kind = id++; for (const [x, z] of [[-.25, -.25], [.25, -.22], [-.24, .26], [.26, .24]]) { mound(x, z, .27); spread(v3(x, 0, z), 9, .36, .35, CELL.broad, LEAF.potato, .06, .36, .05, .85); for (let i = 0; i < 2; i++) b.blob(v3(x + r.r(-.2, .2), .05, z + r.r(-.2, .2)), .045, .035, 5, BARK.produce, C(0x9a7d52), 2, no, .9); }
  b.kind = id++; for (const [x, z] of [[-.25, -.24], [.25, -.25], [-.25, .25], [.24, .25]]) { mound(x, z, .24); b.key = .1; b.tube(path(r, v3(x, 0, z), v3(0, 1, 0), .5, .011, .005, { n: 3, gnarl: .08 }), 3, BARK.stem, C(0x55602f), 2); b.key = 0; spread(v3(x, 0, z), 9, .3, .3, CELL.broad, LEAF.pepper, .14, .56, .05, .8); for (let i = 0; i < 6; i++) { const a = r.f() * 6.28; b.blob(v3(x + Math.cos(a) * .12, r.r(.2, .42), z + Math.sin(a) * .12), .02, .062, 4, BARK.produce, C(i % 3 ? 0x8f2416 : 0x5d6a26), 2, no, r.r(.72, .95)); } }
  b.kind = id++; for (const [x, z] of [[-.25, -.25], [.25, -.24], [-.24, .25], [.25, .25]]) { mound(x, z, .24); const c = v3(x, .1, z); for (let i = 0; i < 11; i++) { const ring = i < 5 ? 0 : i < 9 ? 1 : 2, a = i * 2.4 + r.f() * .3, e = [.25, .75, 1.2][ring], s = [.3, .25, .19][ring], X = v3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(s), Y = v3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).multiplyScalar(s); b.card(c.clone().addScaledVector(Y, .1), X, Y, CELL.cabbage, LEAF.cabbage, 2, { n: up(c), ao: p => Math.min(1, .45 + Math.hypot(p.x - x, p.z - z) * 3), sw: no, fl: .003, key: [.0, .2, .4][ring], root: true, bend: v3(0, ring ? .02 : .07, 0), rnd: .3 + ring * .25 }); } b.blob(v3(x, .15, z), .105, .1, 8, BARK.produce, C(0x7d8a5a), 2, no, .5); }
  b.kind = id++; for (let i = 0; i < 9; i++) { const x = (i % 3 - 1) * .3 + r.r(-.03, .03), z = (Math.floor(i / 3) - 1) * .3 + r.r(-.03, .03), a = r.f() * 3; b.blob(v3(x, .02, z), .055, .05, 6, BARK.produce, C(0x93683c), 2, no, .45); for (const q of [0, 1.57]) b.card(v3(x, .03, z), v3(Math.cos(a + q) * .4, 0, Math.sin(a + q) * .4), v3(r.r(-.04, .04), .52, r.r(-.04, .04)), CELL.onion, LEAF.onion, 2, { n: () => v3(0, 1, 0), ao: p => Math.min(1, .5 + p.y * 1.6), sw: { w: .015, ph: a }, fl: .012, key: 0, root: true }); }
  return b.build();
}
/** Kurumuş mısır (0) ya da ayçiçeği (1): kind 0/1 sağlam, 2 kırık/eğilmiş */
export function fieldGeo(type: 0 | 1): PlantGeo {
  const r = new Rng(31 + type), b = new PlantBuilder(r); b.flex = .06; const id = type ? LEAF.sunflower : LEAF.corn, c = C(type ? 0x6e5c40 : 0x8a7848);
  for (let k = 0; k < 3; k++) { b.kind = k; const H = k === 2 ? .62 : 1.12 + k * .12, st = path(r, v3(), v3(r.r(-.06, .06), 1, r.r(-.06, .06)), H, .02, .012, { n: 3, gnarl: .05, w1: .02 }); b.tube(st, 3, BARK.stem, c, 0, { ao0: .5 }); b.tube(st, 3, BARK.stem, c, 1, { step: 3 });
    if (k === 2) { const e = at(st, 1); b.tube(path(r, e.p, v3(.8, -.35, .3), .55, .013, .008, { n: 2, gnarl: .1, w0: .02, w1: .05 }), 3, BARK.stem, c, 2); }
    const n = k === 2 ? 3 : type ? 5 : 7; for (let i = 0; i < n; i++) { const t = .22 + .72 * i / n, q = at(st, t), a = type ? i * 2.4 : i * Math.PI + r.r(-.5, .5) + k, L = type ? r.r(.26, .36) : r.r(.5, .72), w = type ? .26 : .15, X = v3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(w), Y = v3(Math.cos(a) * L * .8, L * (type ? .1 : .55), Math.sin(a) * L * .8); b.card(q.p, X, Y, type ? CELL.broad : CELL.corn, id, i % 2 ? 0 : 2, { n: p => v3(p.x * 1.2, .8, p.z * 1.2).normalize(), ao: p => Math.min(1, .3 + p.y * .75), sw: { w: q.w + .02, ph: a }, fl: .02, key: .1, root: true, bend: v3(0, -L * (type ? .75 : .95), 0) }); }
    if (k < 2) { const e = at(st, 1); if (type) { const a = r.f() * 6, Y = v3(Math.cos(a) * .22, -.26, Math.sin(a) * .22), X = v3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(.36); b.card(e.p.add(v3(Math.cos(a) * .1, -.02, Math.sin(a) * .1)), X, Y, CELL.sunflower, id, 2, { n: () => v3(Math.cos(a) * .4, .9, Math.sin(a) * .4).normalize(), sw: { w: .04, ph: 1 }, fl: .01, key: .1, ao: () => .75, rnd: .9 }); } else { for (const q of [0, 1.57]) b.card(e.p, v3(Math.cos(q) * .3, 0, Math.sin(q) * .3), v3(0, .36, 0), CELL.twig, LEAF.corn, q ? 0 : 2, { n: () => v3(0, 1, 0), sw: { w: .03, ph: 1 }, fl: .015, key: .1, root: true, rnd: .5 }); if (k) { const q = at(st, .5); b.tube(path(r, q.p, v3(.5, .8, .2), .2, .026, .012, { n: 2 }), 5, BARK.stem, C(0xa08c58), 0); } } } }
  return b.build();
}
/** Yarıçapı ~1 olan yaprak yığını; kartlar yere yatık. kind 0 yaprak, 1 iğne */
export function litterGeo(): PlantGeo {
  const r = new Rng(8), b = new PlantBuilder(r); b.flex = 0; for (let k = 0; k < 2; k++) { b.kind = k; for (let i = 0; i < 15; i++) { const a = i * 2.4, d = Math.pow(i / 15, .6) * .72, s = r.r(.55, .85), t = r.f() * 6.28, y = .028 + r.f() * .035, X = v3(Math.cos(t) * s, r.r(-.012, .012), Math.sin(t) * s), Y = v3(-Math.sin(t) * s, r.r(-.012, .012), Math.cos(t) * s); b.card(v3(Math.cos(a) * d, y, Math.sin(a) * d), X, Y, k ? CELL.needles : CELL.litter, 1, 2, { n: () => v3(0, 1, 0), sw: { w: 0, ph: 0 }, fl: 0, key: i / 15 }); } } return b.build();
}
/** Kütük: birim yarıçap 1 → ölçekle; üst yüz kesik odun */
export function stumpGeo(): PlantGeo {
  const r = new Rng(3), b = new PlantBuilder(r); b.flex = 0; const n = 9, top: V3[] = []; b.tube(path(r, v3(), v3(0, 1, 0), 1, 1, 1, { n: 2, gnarl: 0, flare: .45 }), n, BARK.oak, C(0x5a4c40), 2, { ao0: .5 });
  for (let i = 0; i < n; i++) { const a = i / n * 6.283; top.push(v3(Math.cos(a) * 1.02, 1 + (i % 2 ? .06 : -.02), Math.sin(a) * 1.02)); } b.blob(v3(0, .97, 0), 1.0, .1, n, BARK.cut, C(0xa5885c), 2, { w: 0, ph: 0 }, 0, true);
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + r.f() * .4; b.tube(path(r, v3(Math.cos(a) * .7, .3, Math.sin(a) * .7), v3(Math.cos(a), -.32, Math.sin(a)), 1.3, .38, .1, { n: 2, gnarl: .1 }), 4, BARK.oak, C(0x5a4c40), 0, { ao0: .8 }); } return b.build();
}
/** Tek yaprak kartı (düşen yaprak, yonga) */
export function leafQuad(): THREE.BufferGeometry { const b = new PlantBuilder(new Rng(1)); b.flex = 0; b.card(v3(), v3(1, 0, 0), v3(0, 0, .8), CELL.single, 1, 2, { n: () => v3(0, 1, 0), sw: { w: 0, ph: 0 }, fl: 0, key: 0, rnd: .5 }); const g = b.build(); g.setDrawRange(0, 6); return g; }
void rdir;
