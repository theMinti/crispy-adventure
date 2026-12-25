// Parselleme: yol boyunca cepheler taranır, her bina kendi parseline oturur. Önce özel binalar hedef noktalarına, sonra sokak sokak doldurma.
import { G, type BldType, type Building } from '../core/types';
import { O, noise2, type Face, type Gen, type Lot, type Rect } from './gen';
import { stamp } from './build';
import { Names } from './names';
import { makePlan, type Plan } from './plans';
import type { P2, Road, Skeleton } from './roads';

interface Site { r: Rect; face: Face; w: number; d: number }
/** Parsel yerel → dünya: u cephe boyunca, v içeri. Dönen dikdörtgen. */
export function sub(s: { face: Face } & Rect, u0: number, v0: number, u1: number, v1: number): Rect {
  return s.face === 1 ? { x0: s.x0 + u0, x1: s.x0 + u1, z0: s.z1 - v1, z1: s.z1 - v0 } : s.face === 3 ? { x0: s.x0 + u0, x1: s.x0 + u1, z0: s.z0 + v0, z1: s.z0 + v1 } : s.face === 0 ? { z0: s.z0 + u0, z1: s.z0 + u1, x0: s.x1 - v1, x1: s.x1 - v0 } : { z0: s.z0 + u0, z1: s.z0 + u1, x0: s.x0 + v0, x1: s.x0 + v1 };
}
export function pt(s: { face: Face } & Rect, u: number, v: number): P2 { return s.face === 1 ? [s.x0 + u, s.z1 - v] : s.face === 3 ? [s.x0 + u, s.z0 + v] : s.face === 0 ? [s.x1 - v, s.z0 + u] : [s.x0 + v, s.z0 + u]; }
export const lotW = (s: { face: Face } & Rect) => s.face & 1 ? s.x1 - s.x0 : s.z1 - s.z0;
export const lotD = (s: { face: Face } & Rect) => s.face & 1 ? s.z1 - s.z0 : s.x1 - s.x0;

export class Town {
  names: Names; faces = new Map<number, Face>();
  constructor(public g: Gen, public sk: Skeleton) { this.names = new Names(g.r); }
  /** Yol örneğinin yanında w×[dmin..dmax] boş yer */
  site(o: Road, i: number, side: 1 | -1, w: number, dmin: number, dmax: number, wedge = 4): Site | null {
    const { g } = this, N = g.N, p = o.pts[i], t = o.tan[i], ax = Math.abs(t[0]) >= Math.abs(t[1]); if (Math.min(Math.abs(t[0]), Math.abs(t[1])) * w > 9) return null;
    const c = Math.floor((ax ? p[0] : p[1]) - w / 2 + .5), v = Math.floor(ax ? p[1] : p[0]), lim = Math.ceil(o.hw + o.walk + wedge), at = (a: number, b: number) => ax ? b * N + a : a * N + b; if (c < 2 || c + w > N - 2) return null; let front = 0;
    for (let a = c; a < c + w; a++) for (let k = lim; k >= front; k--) { const b = v + side * k; if (b < 1 || b >= N - 1) return null; const q = g.occ[at(a, b)]; if (q === O.road || q === O.walk || q === O.plaza) { front = k + 1; break; } } if (front > lim) return null;
    let d = 0; for (; d < dmax; d++) { const b = v + side * (front + d); if (b < 2 || b >= N - 2) break; let ok = true; for (let a = c; a < c + w; a++) if (g.occ[at(a, b)] !== O.free) { ok = false; break; } if (!ok) break; } if (d < dmin) return null;
    const b0 = side > 0 ? v + front : v - front - d + 1, face: Face = ax ? (side > 0 ? 3 : 1) : side > 0 ? 2 : 0; return { r: ax ? { x0: c, x1: c + w, z0: b0, z1: b0 + d } : { z0: c, z1: c + w, x0: b0, x1: b0 + d }, face, w, d };
  }
  /** Binayı parsele koy. ml: soldan, fr: önden pay */
  build(t: BldType, p: Plan, s: Site, ml: number, fr: number, kind: string, o: { fenced?: boolean; tag?: string; nameAs?: BldType } = {}): Lot {
    const { g } = this, q = { ...s.r, face: s.face }, b0 = sub(q, ml, fr, ml + p.W, fr + p.D), nm = this.names.of(o.nameAs ?? t); const wantName = t !== 'apartment' || !!o.nameAs || g.r.ok(.6);
    const b = stamp(g, t, p, b0.x0, b0.z0, s.face, nm && wantName ? { name: nm.name, sign: nm.sign } : {}); this.faces.set(b.id, s.face); for (let z = s.r.z0; z < s.r.z1; z++) for (let x = s.r.x0; x < s.r.x1; x++) g.occ[z * g.N + x] = O.lot;
    const lot: Lot = { ...s.r, bld: b, face: s.face, kind, fenced: !!o.fenced, tag: o.tag, front: fr }; g.lots.push(lot); return lot;
  }
  dims(t: BldType, p: Plan, kind: string): { ml: number; mr: number; fr: number; back: [number, number] } {
    const r = this.g.r; switch (kind) { case 'shop': return { ml: 0, mr: 1, fr: 0, back: [2, r.i(3, 6)] }; case 'apt': return { ml: 1, mr: r.i(1, 2), fr: r.i(1, 2), back: [2, r.i(4, 8)] }; case 'house': return { ml: r.i(1, 2), mr: r.i(1, 3), fr: r.i(2, 3), back: [2, r.i(4, 8)] }; case 'farm': return { ml: 2, mr: r.i(3, 6), fr: 3, back: [3, 9] };
      case 'yard': return { ml: r.i(3, 4), mr: r.i(4, 6), fr: r.i(7, 9), back: [3, 9] }; case 'clinic': return { ml: 2, mr: 6, fr: 4, back: [2, 6] }; case 'gas': return { ml: 6, mr: 6, fr: 12, back: [2, 3] }; case 'works': return { ml: 1, mr: r.i(2, 4), fr: r.i(3, 6), back: [2, 5] }; case 'hall': return { ml: 2, mr: 2, fr: 1, back: [2, 6] }; default: return { ml: 1, mr: 1, fr: 1, back: [1, 4] }; }
  }
  tryAt(t: BldType, kind: string, o: Road, i: number, side: 1 | -1, tag = '', plan?: Plan, fenced = false, nameAs?: BldType, tight = false, ahead = false): Lot | null { const p = plan ?? makePlan(t, this.g.r, tag), d = this.dims(t, p, kind); if (tight) { d.ml = Math.min(d.ml, 1); d.mr = Math.min(d.mr, 1); d.fr = Math.min(d.fr, 1 + this.g.r.i(0, 1)); d.back[0] = 1; } if (ahead) i = Math.min(o.pts.length - 1, i + d.ml + p.W + d.mr); const flip = this.g.r.ok(.5), s = this.site(o, i, side, d.ml + p.W + d.mr, d.fr + p.D + d.back[0], d.fr + p.D + d.back[1]); return s && this.build(t, p, s, flip ? d.mr : d.ml, d.fr, kind, { fenced, tag, nameAs }); }
  /** Hedefe en yakın uygun cepheye yerleştir */
  special(t: BldType, kind: string, at: P2, o: { fenced?: boolean; roads?: string[]; min?: number; tag?: string; plaza?: boolean } = {}): Lot | null {
    const { g, sk } = this, c: [number, Road, number, 1 | -1][] = []; const roads = o.plaza ? this.plazaRoads() : sk.roads; for (const q of roads) { if (o.roads && !o.roads.includes(q.id)) continue; if (!o.plaza && q.cls === 'track' && !o.roads) continue; for (let i = 6; i < q.pts.length - 6; i += 2) { const d = Math.hypot(q.pts[i][0] - at[0], q.pts[i][1] - at[1]); if (d < (o.min ?? 0)) continue; c.push([d + g.r.r(0, 4), q, i, 1], [d + g.r.r(0, 4), q, i, -1]); } } c.sort((a, b) => a[0] - b[0]);
    const shop = o.tag?.startsWith('shop:') ? o.tag.slice(5) as BldType : undefined; for (let k = 0; k < 4; k++) { // en yakın uygun yerin 12 m çevresinde, komşusuna en iyi yaslananı seç
      const p = makePlan(t, g.r, shop ? 'shop' : o.tag), d = this.dims(t, p, kind), flip = g.r.ok(.5), w = d.ml + p.W + d.mr; let best: Site | null = null, bs = 1e9, lim = 1e9;
      for (const [dist, q, i, s] of c) { if (dist > lim) break; const e = this.site(q, i, s, w, d.fr + p.D + d.back[0], d.fr + p.D + d.back[1]); if (!e) continue; if (lim > 1e8) lim = dist + 12; const v = dist - 7 * this.touch(e); if (v < bs) { bs = v; best = e; } }
      if (best) return this.build(t, p, best, flip ? d.mr : d.ml, d.fr, kind, { fenced: o.fenced, tag: o.tag, nameAs: shop });
    } return null;
  }
  private touch(s: Site) { const q = { ...s.r, face: s.face }; let n = 0; for (const u of [-1, s.w]) { const a = sub(q, u, s.d >> 1, u + 1, (s.d >> 1) + 1); if (this.g.occ[a.z0 * this.g.N + a.x0] !== O.free) n++; } return n; }
  private plazaRoads(): Road[] { const p = this.sk.plaza, cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2, mk = (a: P2, b: P2, hw: number): Road => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2), pts: P2[] = [], tan: P2[] = [], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let i = 0; i <= n; i++) { pts.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); tan.push([(b[0] - a[0]) / l, (b[1] - a[1]) / l]); } return { id: 'plaza', pts, tan, hw, walk: 0, ground: G.cobble, cls: 'alley' }; }; return [mk([p.x0 - 2, cz], [p.x1 + 2, cz], (p.z1 - p.z0) / 2), mk([cx, p.z0 - 2], [cx, p.z1 + 2], (p.x1 - p.x0) / 2)]; }

  layout() {
    const { g, sk } = this, r = g.r, T = sk.T, C: P2 = [(sk.plaza.x0 + sk.plaza.x1) / 2, (sk.plaza.z0 + sk.plaza.z1) / 2];
    const S = (t: BldType, kind: string, x: number, z: number, o: Parameters<Town['special']>[3] = {}) => this.special(t, kind, T([x, z]), o);
    // büyük parseller önce
    S('gendarmerie', 'yard', 204, 62, { fenced: true, tag: 'mil', roads: ['jan', 's9', 'kuzey', 'dogukoy', 'dogukoy2'] }) ?? S('gendarmerie', 'yard', 204, 62, { fenced: true, tag: 'mil' }); S('school', 'yard', 108, 74, { fenced: true, tag: 'school' }); S('gas', 'gas', 120, 219, { roads: ['cevre'] }); S('firestation', 'yard', 160, 219, { tag: 'fire', roads: ['cevre', 's6', 's7'] });
    S('townhall', 'hall', 124, 112, { plaza: true }) ?? S('townhall', 'hall', 124, 112); S('cafe', 'shop', 109, 130, { plaza: true }); S('restaurant', 'shop', 120, 115, { plaza: true }); S('bakery', 'shop', 109, 122, { plaza: true });
    S('clinic', 'clinic', 100, 148); S('market', 'shop', 150, 146); S('bakkal', 'shop', 134, 104); S('pharmacy', 'shop', 104, 142); S('clothing', 'shop', 146, 128); S('hardware', 'shop', 152, 112); S('gunshop', 'shop', 143, 88); S('cafe', 'shop', 100, 122); S('pharmacy', 'shop', 146, 156); S('bakery', 'shop', 90, 160); S('restaurant', 'shop', 150, 214, { roads: ['cevre', 'carsi'] });
    // apartmanlar: çarşı çevresi ve doğudaki toplu konut
    for (const [x, z] of [[124, 146], [150, 122], [132, 152], [98, 134], [148, 104], [128, 96], [160, 114]]) this.special('apartment', 'apt', T([x, z]), { tag: 'shop:' + r.pick(['bakkal', 'clothing', 'pharmacy', 'hardware', 'bakkal']) }); for (const [x, z] of [[188, 176], [204, 178], [196, 192], [188, 160], [212, 196], [160, 168], [110, 156]]) S('apartment', 'apt', x, z, { tag: r.ok(.5) ? 'big' : '' });
    // sanayi sitesi
    for (const [x, z] of [[196, 108], [206, 118], [214, 112], [224, 126], [216, 136], [190, 118], [222, 152]]) S('garage', 'works', x, z); for (const [x, z] of [[216, 124], [226, 140], [212, 150]]) S('warehouse', 'works', x, z); S('hardware', 'works', 200, 116);
    for (const [x, z] of [[88, 98], [168, 80], [92, 178], [178, 176], [72, 160], [140, 70], [205, 166]]) S('bakkal', 'shop', x, z); S('market', 'shop', 184, 204); S('clothing', 'shop', 136, 100); S('bakkal', 'shop', 138, 176); S('restaurant', 'shop', 142, 100);
    // çiftlikler
    for (const [x, z, rd] of [[24, 158, 'tarla1'], [27, 196, 'tarla1'], [31, 112, 'tarla2'], [34, 78, 'tarla2'], [28, 48, 'tarla2']] as [number, number, string][]) { S('house', 'farm', x, z, { fenced: true, tag: 'farm', roads: [rd] }); S('barn', 'farm', x, z, { tag: 'barn', roads: [rd] }); }
    S('barn', 'farm', 160, 35, { tag: 'barn', roads: ['kuzey'] }); S('barn', 'farm', 68, 66, { tag: 'barn', roads: ['nw'] }); S('shed', 'hut', 80, 22, { tag: 'hut', roads: ['orman'] });
    // sokak sokak doldurma: merkeze yakın yollar önce
    const near = (o: Road) => o.pts.reduce((m, p) => Math.min(m, Math.hypot(p[0] - C[0], p[1] - C[1])), 999), order = sk.roads.filter(o => o.cls !== 'track' || o.id === 'orman' || o.id === 'orman2' || o.id === 'tarla1').sort((a, b) => near(a) - near(b)), apt = T([198, 186]);
    for (const pass of [0, 1, 2, 3]) for (const o of order) for (const side of r.sh([1, -1] as (1 | -1)[])) for (let i = r.i(5, 9); i < o.pts.length - 8;) {
      const p = o.pts[i], dc = Math.hypot(p[0] - C[0], p[1] - C[1]), da = Math.hypot(p[0] - apt[0], p[1] - apt[1]); let l: Lot | null = null; const t2 = pass > 0;
      if (o.cls === 'hw' && r.ok(.9)) { i += 6; continue; } if (!this.site(o, Math.min(o.pts.length - 1, i + 9), side, 9, 9, 9)) { i++; continue; }
      if (dc < 40) { if (!pass) { const t = r.w([['shopApt', 5], ['apartment', 4], ['bakkal', .7], ['clothing', .8], ['cafe', .5], ['restaurant', .5]] as [BldType | 'shopApt', number][]); l = t === 'shopApt' ? this.aptShop(o, i, side) : this.tryAt(t, t === 'apartment' ? 'apt' : 'shop', o, i, side, '', undefined, false, undefined, false, true); } }
      else if (dc < 70 && r.ok(.45)) l = r.ok(.5) ? this.aptShop(o, i, side) : this.tryAt('apartment', 'apt', o, i, side, '', undefined, false, undefined, t2, true); else if (da < 34 && r.ok(.8)) l = this.tryAt('apartment', 'apt', o, i, side, '', undefined, false, undefined, t2, true);
      for (let k = 0; !l && k < (t2 ? 5 : 2) && (dc > 34 || t2); k++) l = this.tryAt('house', 'house', o, i, side, k > 2 ? 'small' : '', undefined, r.ok(.88), undefined, t2 && k > 0, true);
      if (l) { const len = o.pts.length, e = Math.abs(o.tan[i][0]) >= Math.abs(o.tan[i][1]) ? 0 : 1, end = e ? (o.tan[i][1] > 0 ? l.z1 : l.z0) : (o.tan[i][0] > 0 ? l.x1 : l.x0), sg = Math.sign(o.tan[i][e]) || 1; while (i < len && (o.pts[i][e] - end) * sg < 0) i++; i += r.i(0, 2) + (o.cls === 'lane' && !pass ? r.i(2, 18) : 0); } else i += 1;
    }
    // odunluk/müştemilat
    const P: Record<string, number> = { house: .95, farm: 1, apt: .9, works: .7, shop: .7 }, Q: Record<string, number> = { house: .55, farm: .8, works: .5, apt: .5 };
    for (const l of g.lots.slice()) { if (r.ok(P[l.kind] ?? 0)) this.shed(l); if (r.ok(Q[l.kind] ?? 0)) this.shed(l); }
  }
  private aptShop(o: Road, i: number, side: 1 | -1) { const as = this.g.r.pick(['bakkal', 'clothing', 'pharmacy', 'hardware', 'bakkal'] as const); return this.tryAt('apartment', 'apt', o, i, side, 'shop:' + as, makePlan('apartment', this.g.r, 'shop'), false, as, false, true); }
  private shed(l: Lot) { const { g } = this, W = lotW(l), D = lotD(l), p = makePlan('shed', g.r); for (const right of g.r.sh([true, false])) for (const f of [0, 1]) { const face = f ? l.face : ((l.face + (right ? 2 : 0) + (l.face & 1 ? 1 : 1)) & 3) as Face; const sw = f || !((face ^ l.face) & 1) ? p.W : p.D, sd = f || !((face ^ l.face) & 1) ? p.D : p.W; const u = right ? W - sw - 1 : 1, v = D - sd - 1; if (v < 1) continue; const q = sub(l, u, v, u + sw, v + sd); let ok = true; for (let z = q.z0 - 1; z <= q.z1 && ok; z++) for (let x = q.x0 - 1; x <= q.x1; x++) if (g.w.bld[z * g.N + x] && (x >= q.x0 && x < q.x1 && z >= q.z0 && z < q.z1 || !(l.kind === 'shop')) || g.keep[z * g.N + x]) { ok = false; break; } if (!ok) continue; const b = stamp(g, 'shed', p, q.x0, q.z0, f ? l.face : face); this.faces.set(b.id, f ? l.face : face); return; } }
}
/** Zeminler: ot, toprak benek, parsel içi */
export function baseGround(g: Gen) { const { N, w } = g; for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) w.ground[z * N + x] = noise2(w.seed + 3, x, z, 11) > .68 ? G.dirt : G.grass; }
export const faceOf = (t: Town) => (b: Building): Face => t.faces.get(b.id) ?? 1;
