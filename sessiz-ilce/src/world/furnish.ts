// Oda içi yerleşim: eşyalar duvara yaslanır, önü odaya bakar, kapı önleri ve kap önleri boş kalır, oda bölünmez.
import { E, type BldType, type Building, type Room } from '../core/types';
import { PROPS } from '../data/props';
import { hitBox, mkBox, propCells, type Box, type Face, type Gen } from './gen';

const GAP = .11; // duvar yarı kalınlığı + pay
type Near = 'door' | 'far' | 'window' | [number, number] | undefined;
interface Opt { near?: Near; sides?: number[]; bt?: BldType; n?: number }
const HUNG = new Set(['wallcab']), UNDER = new Set(['kcounter', 'ksink', 'stove']), FLAT = new Set(['rug']);

export class Furnisher {
  bx: Box[] = []; kinds: string[] = []; keepFront = new Set<number>(); dc: [number, number][] = []; wc: [number, number][] = []; wcell = new Set<number>(); bt: BldType; L: number; M: number; cx: number; cz: number;
  constructor(public g: Gen, public rm: Room, public b: Building, public face: Face, bt?: BldType) {
    this.bt = bt ?? b.type; this.L = rm.x1 - rm.x0; this.M = rm.z1 - rm.z0; this.cx = (rm.x0 + rm.x1) / 2; this.cz = (rm.z0 + rm.z1) / 2; const N = g.N;
    for (let z = rm.z0; z < rm.z1; z++) for (let x = rm.x0; x < rm.x1; x++) { const i = z * N + x; for (const k of [i * 2, i * 2 + 1, (i + N) * 2, (i + 1) * 2 + 1]) { const [a, c] = g.sides(k), inA = g.w.room[a] === rm.id, inC = g.w.room[c] === rm.id; if (inA && inC) continue; const e = g.edgeAt(k); if (e === E.door || e === E.garage || e === E.none) this.dc.push([x + .5, z + .5]); if (e === E.window) { this.wc.push([x + .5, z + .5]); this.wcell.add(i); } } }
  }
  get area() { return this.L * this.M; }
  /** Dış cephe duvarına (dükkân önü) bakan kenarın rot karşılığı: o duvara yaslanan eşyanın rot'u */
  get frontRot() { return (this.face + 2) & 3; }
  private valid(kind: string, x: number, z: number, rot: number, yaw?: number): boolean {
    if (PROPS[kind].m === 'vehicle') yaw ??= rot * Math.PI / 2; const g = this.g, rm = this.rm, d = PROPS[kind], b = mkBox(kind, x, z, rot, yaw), ex = Math.abs(b.c) * b.hx + Math.abs(b.s) * b.hz, ez = Math.abs(b.s) * b.hx + Math.abs(b.c) * b.hz;
    if (x - ex < rm.x0 + .08 || x + ex > rm.x1 - .08 || z - ez < rm.z0 + .08 || z + ez > rm.z1 - .08) return false;
    for (let i = 0; i < this.bx.length; i++) { const k = this.kinds[i]; if (FLAT.has(k) || FLAT.has(kind) && !PROPS[k].solid || (HUNG.has(kind) && UNDER.has(k)) || (HUNG.has(k) && UNDER.has(kind))) continue; if (FLAT.has(kind) && ['sofa', 'smalltable', 'bed', 'bed2', 'armchair', 'table'].includes(k)) continue; if (hitBox(b, this.bx[i], .015)) return false; }
    if (!FLAT.has(kind)) for (let j = Math.floor(z - ez + .15); j < z + ez - .15; j++) for (let i = Math.floor(x - ex + .15); i < x + ex - .15; i++) if (g.keep[j * g.N + i]) return false;
    if (!d.solid) return true;
    const cells = propCells(g.N, kind, x, z, rot, yaw); for (const c of cells) if (this.keepFront.has(c) || g.keep[c] || d.h > 1.5 && this.wcell.has(c)) return false;
    let front = -1; if (d.cont || d.act) { front = this.frontCell(kind, x, z, rot, yaw); if (g.w.room[front] !== rm.id || g.blk[front] || cells.includes(front)) return false; }
    // oda tek parça kalmalı
    const old = cells.map(c => g.blk[c]); for (const c of cells) g.blk[c] = 1; const ok = this.connected(); cells.forEach((c, i) => g.blk[c] = old[i]); return ok;
  }
  private frontCell(kind: string, x: number, z: number, rot: number, yaw?: number) { const a = yaw ?? rot * Math.PI / 2, q = PROPS[kind].w / 2 + .5; return this.g.i(x + Math.cos(a) * q, z + Math.sin(a) * q); }
  private static mark = new Uint32Array(65536); private static gen = 0;
  private connected(): boolean {
    const { g, rm } = this, N = g.N, st: number[] = [], M = Furnisher.mark, id = ++Furnisher.gen; let free = 0;
    for (let z = rm.z0; z < rm.z1; z++) for (let x = rm.x0; x < rm.x1; x++) { const i = z * N + x; if (g.blk[i]) continue; free++; if (!st.length) { st.push(i); M[i] = id; } }
    let n = 0; while (st.length) { const i = st.pop()!; n++; for (const c of [i - 1, i + 1, i - N, i + N]) if (M[c] !== id && g.w.room[c] === rm.id && !g.blk[c]) { M[c] = id; st.push(c); } } return n === free && free > 0;
  }
  private commit(kind: string, x: number, z: number, rot: number, yaw?: number, bt?: BldType) { if (PROPS[kind].m === 'vehicle') yaw ??= rot * Math.PI / 2; const p = this.g.add(kind, x, z, rot, { yaw, bt: bt ?? this.bt }); this.bx.push(mkBox(kind, x, z, rot, yaw)); this.kinds.push(kind); if (PROPS[kind].solid && (PROPS[kind].cont || PROPS[kind].act)) this.keepFront.add(this.frontCell(kind, x, z, rot, yaw)); return p; }
  at(kind: string, x: number, z: number, rot = 0, yaw?: number): boolean { if (!this.valid(kind, x, z, rot, yaw)) return false; this.commit(kind, x, z, rot, yaw); return true; }
  /** Duvar boyunca [baş, son] aralığının dayanağı: kapı/boşluk varsa -1, yüksek eşya pencereye denkse -1, alçaksa pencere sayısı */
  private wallCost(rot: number, a: number, b: number, h: number): number { const { g, rm } = this, N = g.N; let c = 0; for (let t = Math.floor(a + .12); t < b - .12; t++) { const k = rot === 0 ? (t * N + rm.x0) * 2 + 1 : rot === 2 ? (t * N + rm.x1) * 2 + 1 : rot === 1 ? (rm.z0 * N + t) * 2 : (rm.z1 * N + t) * 2, e = g.edgeAt(k); if (e !== E.wall && e !== E.window) return -1; if (e === E.window) { if (h > 1.12) return -1; c++; } } return c; }
  private pos(rot: number, t: number, w: number): [number, number] { const { rm } = this, q = GAP + w / 2; return rot === 0 ? [rm.x0 + q, t] : rot === 2 ? [rm.x1 - q, t] : rot === 1 ? [t, rm.z0 + q] : [t, rm.z1 - q]; }
  private score(near: Near, x: number, z: number) { const D = (a: [number, number][]) => a.reduce((s, c) => Math.min(s, Math.hypot(c[0] - x, c[1] - z)), 99); return near === 'door' ? D(this.dc) : near === 'far' ? -D(this.dc) : near === 'window' ? D(this.wc) : near ? Math.hypot(near[0] - x, near[1] - z) : 0; }
  /** Bir ya da yan yana birkaç eşyayı tek duvara yasla */
  wall(kinds: string | string[], o: Opt = {}): boolean {
    const ks = Array.isArray(kinds) ? kinds : [kinds], { rm, g } = this, r = g.r, len = ks.reduce((s, k) => s + PROPS[k].d, 0), c: [number, number, number][] = [];
    for (const rot of o.sides ?? [0, 1, 2, 3]) { const a = rot & 1 ? rm.x0 : rm.z0, b = rot & 1 ? rm.x1 : rm.z1; if (b - a < len + GAP * 2) continue; const ts = new Set<number>([a + GAP, b - GAP - len]); for (let t = a; t <= b - len; t += .5) ts.add(Math.min(b - GAP - len, Math.max(a + GAP, t)));
      for (let i = 0; i < this.bx.length; i++) { const q = this.bx[i], ex = Math.abs(q.c) * q.hx + Math.abs(q.s) * q.hz, ez = Math.abs(q.s) * q.hx + Math.abs(q.c) * q.hz, m = rot & 1 ? q.x : q.z, h = rot & 1 ? ex : ez; for (const t of [m + h, m - h - len]) if (t >= a + GAP && t <= b - GAP - len) ts.add(t); }
      for (const t of ts) { let u = t, cost = 0; for (const k of ks) { const d = PROPS[k], wc = this.wallCost(rot, u, u + d.d, HUNG.has(k) ? 2 : d.h); if (wc < 0) { cost = -1; break; } cost += wc; u += d.d; } if (cost < 0) continue; const [x, z] = this.pos(rot, t + len / 2, PROPS[ks[0]].w); const corner = Math.min(t - a, b - t - len) < .3 ? -.7 : 0; c.push([this.score(o.near, x, z) + cost * 1.5 + corner + r.f() * (o.near ? .8 : 3), rot, t]); } }
    c.sort((p, q) => p[0] - q[0]);
    for (const [, rot, t] of c.slice(0, 24)) { let u = t, ok = true; const done: [string, number, number][] = []; const mark = this.bx.length;
      if (ks.length === 1) { const [x, z] = this.pos(rot, t + len / 2, PROPS[ks[0]].w); if (this.valid(ks[0], x, z, rot)) { this.commit(ks[0], x, z, rot, undefined, o.bt); return true; } continue; }
      // grup: önce sırayla dene (gerçek eklemeden), hepsi sığarsa ekle
      const bl: [number, number][] = [], kf: number[] = []; for (const k of ks) { const d = PROPS[k], [x, z] = this.pos(rot, u + d.d / 2, d.w); if (!this.valid(k, x, z, rot)) { ok = false; break; } done.push([k, x, z]); this.bx.push(mkBox(k, x, z, rot)); this.kinds.push(k); if (d.solid) for (const q of propCells(g.N, k, x, z, rot)) { bl.push([q, g.blk[q]]); g.blk[q] = 1; } if (d.solid && (d.cont || d.act)) { const f = this.frontCell(k, x, z, rot); if (!this.keepFront.has(f)) { this.keepFront.add(f); kf.push(f); } } u += d.d; }
      this.bx.length = mark; this.kinds.length = mark; for (const [q, v] of bl.reverse()) g.blk[q] = v; for (const f of kf) this.keepFront.delete(f); if (!ok) continue; for (const [k, x, z] of done) this.commit(k, x, z, rot, undefined, o.bt); return true; }
    return false;
  }
  many(k: string, n: number, o: Opt = {}) { let c = 0; for (let i = 0; i < n; i++) if (this.wall(k, o)) c++; return c; }
  /** Oda ortasına yakın serbest yer */
  mid(kind: string, o: { rot?: number; near?: [number, number]; clear?: number } = {}): [number, number, number] | null {
    const { rm, g } = this, r = g.r, c: [number, number, number, number][] = [], [nx, nz] = o.near ?? [this.cx, this.cz], cl = o.clear ?? .9;
    for (let z = rm.z0 + .5; z < rm.z1; z += .5) for (let x = rm.x0 + .5; x < rm.x1; x += .5) for (const rot of o.rot !== undefined ? [o.rot] : [0, 1]) { const d = PROPS[kind], ex = (rot & 1 ? d.d : d.w) / 2, ez = (rot & 1 ? d.w : d.d) / 2; if (x - ex < rm.x0 + cl || x + ex > rm.x1 - cl || z - ez < rm.z0 + cl || z + ez > rm.z1 - cl) continue; c.push([Math.hypot(x - nx, z - nz) + r.f() * .6, x, z, rot]); }
    c.sort((a, b) => a[0] - b[0]); for (const [, x, z, rot] of c.slice(0, 30)) if (this.valid(kind, x, z, rot)) { this.commit(kind, x, z, rot); return [x, z, rot]; } return null;
  }
  /** Masa + çevresine sandalyeler (önleri masaya) */
  tableSet(kind: string, chairs: number, o: { near?: [number, number]; clear?: number; chair?: string } = {}): boolean { const t = this.mid(kind, { clear: .7, ...o }); if (!t) return false; this.chairs(kind, t, chairs, o.chair); return true; }
  chairs(kind: string, [x, z, rot]: [number, number, number], n: number, ch = 'chair') {
    const r = this.g.r, d = PROPS[kind], ex = (rot & 1 ? d.d : d.w) / 2 + .3, ez = (rot & 1 ? d.w : d.d) / 2 + .3, s: [number, number, number][] = [[x - ex, z, 0], [x + ex, z, 2], [x, z - ez, 1], [x, z + ez, 3]]; if (d.d > 1.4) { const q = .4; if (rot & 1) s.splice(2, 2, [x - q, z - ez, 1], [x + q, z - ez, 1], [x - q, z + ez, 3], [x + q, z + ez, 3]); else s.splice(0, 2, [x - ex, z - q, 0], [x - ex, z + q, 0], [x + ex, z - q, 2], [x + ex, z + q, 2]); }
    for (const [cx, cz, cr] of r.sh(s)) { if (n <= 0) break; const j = r.ok(.25) ? r.r(.1, .35) : 0, dx = [-1, 0, 1, 0][cr] * j, dz = [0, -1, 0, 1][cr] * j; if (this.at(ch, cx + dx, cz + dz, cr)) n--; }
  }
}

const shops: Partial<Record<BldType, (f: Furnisher) => void>> = {
  bakkal: f => { cashier(f); f.many('drinkcooler', f.g.r.i(1, 2), { near: 'far' }); f.wall('freezer', { near: 'far' }); f.many('shelf', 3); aisles(f, 'shelflow', 2, false); f.wall('breadrack', { near: 'door' }); f.many('boxes', 1, { near: 'far' }); },
  market: f => { cashier(f); f.wall(['drinkcooler', 'drinkcooler', 'drinkcooler'], { near: 'far' }); f.wall(['freezer', 'freezer'], { near: 'far' }); f.many('shelf', 5); aisles(f, 'shelf', 99, true); f.wall('breadrack', { near: 'door' }); },
  pharmacy: f => { f.wall(['pharmshelf', 'pharmshelf'], { near: 'far' }); cashier(f, true); f.many('pharmshelf', 2); f.wall('medcab'); f.many('chair', 2, { near: 'window' }); f.wall('plantpot', { near: 'window' }); },
  clothing: f => { cashier(f); f.many('clothesrack', 3); f.many('shelf', 2); f.wall('sewing', { near: 'far' }); aisles(f, 'clothesrack', 3, false); },
  gunshop: f => { f.wall(['gunrack', 'gunrack'], { near: 'far' }); cashier(f, true); f.wall('gunrack', { near: 'far' }); f.many('ammoshelf', 2, { near: 'far' }); f.wall('statue'); f.many('shelf', 2); aisles(f, 'shelflow', 1, false); },
  hardware: f => { cashier(f); f.many('shelf', 4); f.wall('toolcab'); aisles(f, 'shelf', 5, true); f.wall('workbench', { near: 'far' }); f.many('crate', 1); },
  gas: f => { cashier(f); f.many('drinkcooler', 2); f.many('shelf', 2); aisles(f, 'shelflow', 1, false); },
};
/** Kasa: kapıya yakın, önü müşteriye bakan banko; arkasında bir kişilik yer */
function cashier(f: Furnisher, back = false) {
  const { rm, face, g } = f, r = g.r, deep = face & 1 ? f.M : f.L; const d = back ? Math.max(2.4, deep - 2.4) : r.pick([1.9, 2.4]); // ön duvardan uzaklık
  const c: [number, number][] = []; if (back) for (const o of r.sh([0, -1, 1])) c.push([o, 1]); // arka duvarın önünde, önü dükkân kapısına
  for (const [o] of c) { const x = face === 0 ? rm.x1 - d : face === 2 ? rm.x0 + d : f.cx + o, z = face === 1 ? rm.z1 - d : face === 3 ? rm.z0 + d : f.cz + o; if (f.at('counter', Math.round(x * 2) / 2, Math.round(z * 2) / 2, face)) { f.at('stool', x - Math.cos(face * Math.PI / 2) * .85, z - Math.sin(face * Math.PI / 2) * .85, face); return; } }
  for (const rot of r.sh(face & 1 ? [0, 2] : [1, 3])) for (const s of [2.1, 2.6, 3.1]) { const q = 1.65; const x = face & 1 ? (rot === 0 ? rm.x0 + q : rm.x1 - q) : face === 0 ? rm.x1 - s : rm.x0 + s, z = face & 1 ? (face === 1 ? rm.z1 - s : rm.z0 + s) : rot === 1 ? rm.z0 + q : rm.z1 - q; if (f.at('counter', x, z, rot)) { f.at('stool', x - Math.cos(rot * Math.PI / 2) * .8, z - Math.sin(rot * Math.PI / 2) * .8, rot); return; } }
  f.wall('counter', { near: 'door' });
}
/** Reyon sıraları: cepheye dik, aralarında yürüme payı */
function aisles(f: Furnisher, kind: string, max: number, pair: boolean) {
  const { rm, face } = f, along = face & 1, rot = along ? 0 : 1, step = pair ? 3.5 : 2.5, A = along ? [rm.x0, rm.x1] : [rm.z0, rm.z1], B = along ? [rm.z0, rm.z1] : [rm.x0, rm.x1]; let n = 0;
  const m = (A[1] - A[0] - 4) / step, k = Math.max(0, Math.floor(m)), a0 = (A[0] + A[1] - k * step) / 2;
  for (let i = 0; i <= k && n < max; i++) for (let b = B[0] + 3; b <= B[1] - 3 && n < max; b += 2) { const a = Math.round(a0 + i * step), h = PROPS[kind].w / 2 + .01, p = (o: number, ro: number) => f.at(kind, along ? a + o : b, along ? b : a + o, ro); if (pair) { if (p(-h, rot + 2)) { n++; p(h, rot); } } else if (p(.5, rot + (i & 1 ? 2 : 0))) n++; }
}

export function furnish(g: Gen, rm: Room, b: Building, face: Face, shopAs?: BldType) {
  const f = new Furnisher(g, rm, b, face, shopAs), r = g.r, A = f.area, t = b.type, poor = t === 'house' && r.ok(.5);
  switch (rm.type) {
    case 'living': {
      if (t === 'shed') { f.wall('stovewood'); f.wall('bed', { near: 'far' }); f.wall('table'); f.wall('stool'); f.wall('crate'); f.wall('wallcab'); return; }
      f.wall('sofa', { near: 'window' }); const s = f.bx[f.bx.length - 1]; if (s) { const o = Math.min(f.L, f.M) - 1; f.wall('tv', { near: [s.x + s.c * o, s.z + s.s * o] }); f.at('rug', Math.min(rm.x1 - 1.4, Math.max(rm.x0 + 1.4, s.x + s.c * 1.5)), Math.min(rm.z1 - 1.4, Math.max(rm.z0 + 1.4, s.z + s.s * 1.5)), Math.round(Math.atan2(s.s, s.c) / (Math.PI / 2)) & 3); if (A >= 16) f.at('smalltable', s.x + s.c * 1.35, s.z + s.s * 1.35, Math.round(Math.atan2(s.s, s.c) / (Math.PI / 2)) & 3); }
      if (poor || r.ok(.4)) f.wall('stovewood', { near: 'far' }); if (r.ok(.6)) f.wall('armchair'); if (r.ok(.55)) f.wall('bookshelf'); if (r.ok(.5)) f.wall('lampfloor'); if (r.ok(.5)) f.wall('plantpot', { near: 'window' }); if (A >= 26) f.tableSet('table', r.i(2, 4)); if (A > 20 && r.ok(.4)) f.wall('dresser'); return;
    }
    case 'kitchen': {
      if (t === 'bakery') { f.wall('oven', { near: 'far' }) || f.mid('oven'); f.wall('table'); f.wall('kcounter'); f.wall('ksink'); f.many('breadrack', 2); f.many('boxes', 2); f.wall('pallet'); return; }
      const big = t === 'restaurant'; f.wall(r.sh(['fridge', 'stove', 'ksink', 'kcounter']), { near: 'far' }) || f.wall(['stove', 'ksink', 'kcounter']) && f.wall('fridge') || f.wall(['stove', 'ksink']) && f.wall('fridge') || (['ksink', 'stove', 'fridge'].forEach(k => f.wall(k)), 0);
      f.many('kcounter', big ? 4 : A > 14 ? 2 : 1); if (big) { f.wall('stove'); f.wall('freezer'); } f.bx.slice().forEach((q, i) => { if (f.kinds[i] === 'kcounter' && r.ok(.7)) { const ro = Math.round(Math.atan2(q.s, q.c) / (Math.PI / 2)) & 3; const x = ro === 0 ? rm.x0 + GAP + .2 : ro === 2 ? rm.x1 - GAP - .2 : q.x, z = ro === 1 ? rm.z0 + GAP + .2 : ro === 3 ? rm.z1 - GAP - .2 : q.z; if (!windowBehind(f, x, z, ro)) f.at('wallcab', x, z, ro); } });
      if (A >= 12) f.tableSet(big ? 'table' : A > 18 ? 'table' : 'cafetable', r.i(2, 4), { clear: .6 }); else if (r.ok(.5)) f.wall('stool'); if (r.ok(.3)) f.wall('boxes'); return;
    }
    case 'bed': {
      if (t === 'gendarmerie' || t === 'firestation') { f.many('cellbunk', t === 'firestation' ? 2 : 4); f.many('locker', 3); f.wall('table'); return; }
      if (A >= 14 && r.ok(.65)) { f.wall('bed2', { near: 'far' }) || f.wall('bed', { near: 'far' }); } else { f.wall('bed', { near: 'far' }); if (A >= 14) f.wall('bed'); }
      const q = f.bx[0]; if (q) f.wall('nightstand', { near: [q.x, q.z] }); f.wall('wardrobe'); if (A >= 12) f.wall('dresser'); if (A >= 16 && r.ok(.5)) f.wall(r.ok(.5) ? 'desk' : 'computer'); f.mid('rug', { clear: .15 }); if (r.ok(.3)) f.wall('chair'); return;
    }
    case 'bath': { const pub = t !== 'house' && t !== 'apartment'; f.wall('toilet', { near: 'far' }); f.wall('bathsink', { near: 'door' }); if (pub) { if (A >= 10) { f.wall('toilet'); f.wall('bathsink'); } } else { if (A >= 7) f.wall('bathtub', { near: 'far' }); if (A >= 8) f.wall('washer'); } return; }
    case 'hall': {
      if (t === 'house') { if (r.ok(.5)) f.wall('dresser'); if (r.ok(.4)) f.wall('plantpot'); return; } if (t === 'apartment') { if (A > 14) { f.wall('plantpot'); if (r.ok(.4)) f.wall('boxes'); } return; }
      if (t === 'school') { if (A > 30) { f.many('locker', 6); f.many('plantpot', 2); f.wall('statue'); } return; } if (t === 'clinic' || t === 'townhall' || t === 'gendarmerie') { f.many('chair', 5, { near: 'door' }); f.many('plantpot', 2); if (t !== 'gendarmerie') f.wall('counter', { near: 'far' }); if (t === 'townhall') { f.wall('statue'); f.mid('rug', { clear: 1 }); } if (t === 'clinic') f.wall('ivstand'); } return;
    }
    case 'shop': (shops[f.bt] ?? shops.bakkal!)(f); return;
    case 'storage': {
      if (t === 'apartment' || t === 'house') { f.wall('shelf'); f.many('boxes', 2); if (A > 9) f.wall('crate'); f.wall('washer'); return; } if (t === 'shed') { f.wall(r.pick(['toolcab', 'workbench', 'crate'])); f.wall(r.pick(['boxes', 'crate', 'shelf'])); if (A > 9) f.wall('crate'); return; }
      if (t === 'barn') { f.wall('toolcab'); f.wall('workbench'); f.many('crate', 2); f.wall('boxes'); return; } if (t === 'clinic') { f.many('medcab', 3); f.wall('pharmshelf'); f.wall('boxes'); return; } if (t === 'pharmacy') { f.many('pharmshelf', 2); f.wall('medcab'); f.many('boxes', 2); return; }
      if (t === 'gunshop') { f.wall('gunsafe', { near: 'far' }); f.wall('workbench'); f.wall('ammoshelf'); f.many('crate', 2); return; } if (t === 'gendarmerie') { f.wall('shelf'); f.many('crate', 2); f.many('boxes', 2); f.wall('locker'); return; }
      if (t === 'warehouse') { if (A > 60) { f.many('shelf', 5); for (let i = 0, n = A / 13; i < n; i++) f.mid(r.w([['crate', 4], ['boxes', 3], ['pallet', 2]] as const), { near: [r.r(rm.x0 + 1, rm.x1 - 1), r.r(rm.z0 + 1, rm.z1 - 1)], clear: .6 }); f.wall('toolcab'); } else { f.many('boxes', 3); f.wall('crate'); f.wall('shelf'); } return; }
      f.wall('shelf'); f.many('boxes', Math.round(A / 9) + 1); f.many('crate', Math.max(1, Math.round(A / 14))); if (t === 'market') { f.wall('freezer'); f.many('shelf', 2); f.wall('pallet'); } if (r.ok(.3)) f.wall('pallet'); return;
    }
    case 'office': {
      const n = A >= 30 ? 3 : A >= 20 ? 2 : 1; if (t === 'gendarmerie') f.wall('radio', { near: 'far' });
      for (let i = 0; i < n; i++) { const k = r.ok(.5) ? 'desk' : 'computer'; const m = f.bx.length; if (f.wall(k, { near: i ? undefined : 'window' }) && f.bx[m]) { const q = f.bx[m]; f.at('chair', q.x + q.c * .72, q.z + q.s * .72, (Math.round(Math.atan2(q.s, q.c) / (Math.PI / 2)) + 2) & 3); } }
      f.many('filing', n); f.wall('bookshelf'); if (A >= 24) { f.wall('sofa'); f.wall('plantpot'); } if (t === 'clinic') { f.wall('medcab'); f.wall('hospbed'); } if (t === 'garage' || t === 'warehouse') f.wall('locker'); if (t === 'townhall' && A > 40) f.mid('rug', { clear: .5 }); return;
    }
    case 'class': {
      const bs = [0, 1, 2, 3]; let br = -1; for (const q of r.sh(bs)) { if (f.wall('blackboard', { sides: [q] })) { br = q; break; } } if (br < 0) br = 0;
      const wx = br & 1; // tahta kuzey/güney duvarında mı
      const T: [number, number] = br === 0 ? [rm.x0 + 1.5, f.cz] : br === 2 ? [rm.x1 - 1.5, f.cz] : br === 1 ? [f.cx, rm.z0 + 1.5] : [f.cx, rm.z1 - 1.5]; f.mid('desk', { near: T, clear: .7, rot: br }); const lenD = wx ? f.M : f.L, lenW = wx ? f.L : f.M;
      for (let a = 3.5; a <= lenD - .9; a += 1.5) for (let c = 1.5; c <= lenW - 1.4; c += 2) { const x = wx ? rm.x0 + c : br === 0 ? rm.x0 + a : rm.x1 - a, z = wx ? (br === 1 ? rm.z0 + a : rm.z1 - a) : rm.z0 + c; if (r.ok(.9)) f.at('schooldesk', x, z, (br + 2) & 3); } f.wall('bookshelf'); f.wall('locker'); return;
    }
    case 'ward': { f.many('hospbed', Math.max(2, Math.floor(A / 9))); f.many('ivstand', 2); f.wall('medcab'); f.wall('bathsink', { near: 'door' }); f.wall('chair'); return; }
    case 'cell': f.wall('cellbunk', { near: 'far' }); f.wall('toilet'); return;
    case 'armory': f.wall('gunsafe', { near: 'far' }); f.many('gunrack', 3); f.many('ammoshelf', 2); f.wall('gunsafe'); f.wall('locker'); f.mid('crate', { clear: 1 }); return;
    case 'workshop': { const v = f.L > f.M ? 0 : 1; f.many('workbench', 2, { near: 'far' }); f.many('toolcab', 2); f.many('tireshelf', 2); f.wall('weldrig'); if (r.ok(.7)) f.mid(r.pick(['car_sedan', 'car_hatch', 'pickup', 'car_wagon'])!, { rot: b.type === 'garage' ? f.face : v, clear: .9 }); f.mid('engineblock', { near: [r.r(rm.x0 + 1, rm.x1 - 1), r.r(rm.z0 + 1, rm.z1 - 1)], clear: .5 }); f.wall('crate'); f.wall('boxes'); return; }
    case 'garage': { const s = f.face & 1 ? [1, 0] : [0, 1]; f.mid('firetruck', { rot: f.face, near: [f.cx - s[0] * 2.5, f.cz - s[1] * 2.5], clear: .6 }); if (r.ok(.6)) f.mid('car_jeep', { rot: f.face, near: [f.cx + s[0] * 3, f.cz + s[1] * 3], clear: .6 }); f.many('locker', 3); f.wall('toolcab'); f.many('crate', 2); f.wall('workbench'); return; }
    case 'barn': f.many('haystack', r.i(2, 3), { near: 'far' }); f.many('feedtrough', 2); if (r.ok(.45)) f.mid('tractor', { rot: f.face, clear: .8 }); else f.mid('haystack', { clear: .8 }); f.wall('crate'); f.wall('boxes'); f.wall('toolcab'); return;
    case 'dining': {
      if (t === 'gendarmerie') { f.wall(['fridge', 'stove', 'ksink', 'kcounter']); f.tableSet('table', 4); f.tableSet('table', 4); return; }
      if (t === 'cafe') { f.wall('teaurn', { near: 'far' }); f.wall('stovewood'); f.wall('tv', { near: 'far' }); } else { f.wall('counter', { near: 'far' }); f.wall('drinkcooler', { near: 'far' }); } f.wall('plantpot', { near: 'window' });
      for (let z = rm.z0 + 1.5; z < rm.z1 - 1; z += 2.6) for (let x = rm.x0 + 1.5; x < rm.x1 - 1; x += 2.6) { const x2 = Math.round(x * 2) / 2, z2 = Math.round(z * 2) / 2; if (f.at('cafetable', x2, z2, 0)) f.chairs('cafetable', [x2, z2, 0], r.i(2, 4), t === 'cafe' && r.ok(.3) ? 'stool' : 'chair'); } return;
    }
  }
}
function windowBehind(f: Furnisher, x: number, z: number, ro: number) { const { rm, g } = f, N = g.N, ks: number[] = []; const push = (a: number) => ks.push(ro === 0 ? (a * N + rm.x0) * 2 + 1 : ro === 2 ? (a * N + rm.x1) * 2 + 1 : ro === 1 ? (rm.z0 * N + a) * 2 : (rm.z1 * N + a) * 2); if (ro & 1) { push(Math.floor(x - .38)); push(Math.floor(x + .38)); } else { push(Math.floor(z - .38)); push(Math.floor(z + .38)); } return ks.some(k => g.edgeAt(k) !== E.wall); }
