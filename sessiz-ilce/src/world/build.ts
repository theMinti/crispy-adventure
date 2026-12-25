// Planı dünyaya oturtur: karolar, duvarlar, kapılar; ikinci geçişte pencereler ve perdeler.
import { E, type BldType, type Building, type Room, type T2 } from '../core/types';
import type { Face, Gen } from './gen';
import type { Plan } from './plans';

export function stamp(g: Gen, type: BldType, p: Plan, x0: number, z0: number, face: Face, o: { name?: T2; sign?: string } = {}): Building {
  const w = g.w, r = g.r, mir = r.ok(.5), side = face === 1 || face === 3, X = side ? p.W : p.D, Z = side ? p.D : p.W;
  /** yerel köşe → dünya köşesi */
  const P = (u: number, v: number): [number, number] => { if (mir) u = p.W - u; return face === 1 ? [x0 + u, z0 + p.D - v] : face === 3 ? [x0 + u, z0 + v] : face === 0 ? [x0 + p.D - v, z0 + u] : [x0 + v, z0 + u]; };
  const key = (u0: number, v0: number, u1: number, v1: number) => { const a = P(u0, v0), b = P(u1, v1); return g.segKey(a[0], a[1], b[0], b[1]); };
  const b: Building = { id: w.buildings.length, type, x0, z0, x1: x0 + X, z1: z0 + Z, storeys: p.storeys, wallH: p.wallH ?? 2.8, roof: p.roof, ridge: X >= Z ? 'x' : 'z', style: r.i(0, 999999), rooms: [], ...o };
  if (p.roof === 'shed') b.ridge = side ? 'x' : 'z'; w.buildings.push(b);
  const rooms: Room[] = p.rooms.map(q => { const a = P(q[0], q[1]), c = P(q[2], q[3]), rm: Room = { id: w.rooms.length, bld: b.id, type: q[4], x0: Math.min(a[0], c[0]), z0: Math.min(a[1], c[1]), x1: Math.max(a[0], c[0]), z1: Math.max(a[1], c[1]), floor: q[5], lit: r.ok(.35) }; w.rooms.push(rm); b.rooms.push(rm.id); for (let z = rm.z0; z < rm.z1; z++) for (let x = rm.x0; x < rm.x1; x++) { const i = z * g.N + x; w.bld[i] = b.id; w.room[i] = rm.id; w.floor[i] = q[5]; } return rm; });
  for (const m of rooms) g.ring(m, E.wall);
  const mark = (k: number) => { for (const c of g.sides(k)) if (c >= 0) g.keep[c] = 1; };
  // iç bağlantılar
  for (const [ia, ib, kind] of p.links) {
    const A = p.rooms[ia], B = p.rooms[ib], c: number[] = [];
    if (A[3] === B[1] || B[3] === A[1]) { const v = A[3] === B[1] ? A[3] : B[3]; for (let u = Math.max(A[0], B[0]); u < Math.min(A[2], B[2]); u++) c.push(key(u, v, u + 1, v)); }
    else if (A[2] === B[0] || B[2] === A[0]) { const u = A[2] === B[0] ? A[2] : B[2]; for (let v = Math.max(A[1], B[1]); v < Math.min(A[3], B[3]); v++) c.push(key(u, v, u, v + 1)); }
    if (!c.length) throw new Error(`plan ${type}: oda ${ia}-${ib} komşu değil`);
    if (kind === 'open') { for (const k of c) { g.edge(k, E.none); mark(k); } continue; }
    // kapı duvarın ucuna yakın dursun ki duvarda eşyaya yer kalsın; köşe dibi yerine bir karo içeri
    const j = c.length <= 2 ? r.i(0, c.length - 1) : r.ok(.75) ? r.pick([Math.min(1, c.length - 1), c.length - 2]) : r.i(0, c.length - 1), k = c[j], e = g.edge(k, E.door, b.id, type === 'gendarmerie' ? 400 : 160)!; e.open = r.ok(.35); mark(k);
    const t = [A[4], B[4]]; if (g.opts.locked && (t.includes('armory') || (t.includes('cell') && r.ok(.5)) || (t.includes('storage') && r.ok(.2)))) { e.locked = true; e.open = false; }
  }
  // dış kapılar
  for (const [s, ri, off, kind, n = 1] of p.ext) { const q = p.rooms[ri]; for (let j = 0; j < n; j++) { const a = off + j, k = s === 'F' ? key(q[0] + a, q[1], q[0] + a + 1, q[1]) : s === 'B' ? key(q[0] + a, q[3], q[0] + a + 1, q[3]) : s === 'L' ? key(q[0], q[1] + a, q[0], q[1] + a + 1) : key(q[2], q[1] + a, q[2], q[1] + a + 1); g.edge(k, kind, b.id, kind === E.garage ? 500 : 300); mark(k); } }
  return b;
}

const LOCK: Partial<Record<BldType, number>> = { gunshop: 1, gendarmerie: .5, pharmacy: .8, hardware: .6, warehouse: .7, garage: .5, clothing: .6, market: .5, townhall: .5, school: .5, clinic: .3, shed: .35, barn: .15, house: .45, apartment: .2, cafe: .2, bakery: .4 };
/** Kilit, açık kalmış kapılar */
export function lockDoors(g: Gen) {
  const w = g.w, r = g.r, garageState = new Map<string, boolean>();
  for (const e of w.edges.values()) { if (!e.bld) continue; const [a, b] = g.sides(e.key), ext = w.bld[a] !== w.bld[b]; if (!ext) continue; const t = w.buildings[e.bld].type;
    if (e.kind === E.garage) { const id = `${e.bld}:${e.key & 1}:${e.key & 1 ? (e.key >> 1) % g.N : (e.key >> 1) / g.N | 0}:${w.room[a] || w.room[b]}`; if (!garageState.has(id)) garageState.set(id, r.ok(t === 'barn' ? .5 : .3)); e.open = garageState.get(id)!; e.locked = !e.open && !!g.opts.locked && r.ok(.5); continue; }
    if (e.kind !== E.door) continue; if (g.opts.locked && r.ok(LOCK[t] ?? .35)) e.locked = true; else if (r.ok(.14)) e.open = true; if (r.ok(.03)) { e.broken = true; e.hp = 0; e.locked = false; e.open = false; } }
}

const glazing: Record<Room['type'], number> = { living: .55, kitchen: .4, bed: .45, bath: .2, hall: .3, shop: .3, storage: .15, office: .45, class: .7, ward: .5, cell: .15, armory: 0, workshop: .3, barn: .15, dining: .4, garage: .2 };
export function windows(g: Gen, faceOf: (b: Building) => Face) {
  const w = g.w, r = g.r, N = g.N;
  for (const rm of w.rooms) { if (!rm) continue; const b = w.buildings[rm.bld], face = faceOf(b), showy = rm.type === 'shop' || rm.type === 'dining';
    for (const s of [0, 1, 2, 3] as Face[]) { // s: duvarın baktığı yön
      const horiz = s === 1 || s === 3, L = horiz ? rm.x1 - rm.x0 : rm.z1 - rm.z0, free: number[] = [];
      for (let t = 0; t < L; t++) { const x = horiz ? rm.x0 + t : s === 0 ? rm.x1 : rm.x0, z = horiz ? (s === 1 ? rm.z1 : rm.z0) : rm.z0 + t, k = (z * N + x) * 2 + (horiz ? 0 : 1); const ox = horiz ? x : s === 0 ? x : x - 1, oz = horiz ? (s === 1 ? z : z - 1) : z, dx = s === 0 ? 1 : s === 2 ? -1 : 0, dz = s === 1 ? 1 : s === 3 ? -1 : 0; if (g.edgeAt(k) === E.wall && !w.bld[oz * N + ox] && !w.bld[(oz + dz) * N + ox + dx]) free[t] = k; }
      const set = (t: number) => { const k = free[t]; if (k === undefined) return; const e = g.edge(k, E.window, b.id, 40)!; const home = rm.type === 'living' || rm.type === 'bed' || rm.type === 'kitchen' || rm.type === 'ward' || rm.type === 'office'; e.curtain = home ? (r.ok(.45) ? 2 : 1) : rm.type === 'bath' ? (r.ok(.5) ? 2 : 0) : 0; if (r.ok(.07)) { e.broken = true; e.hp = 0; } else if (r.ok(.05)) e.planks = r.i(1, 3); delete free[t]; };
      if (showy && s === face) { for (let t = 0; t < L; t++) set(t); continue; }
      let want = Math.round(L * glazing[rm.type] * r.r(.7, 1.3)); if (rm.type === 'bath' && L >= 3) want = 1; if (s !== face && rm.type === 'storage' && r.ok(.5)) want = 0;
      for (let guard = 0; want > 0 && guard < 8; guard++) { const two = want >= 2 && L >= 4, t = r.i(L > 2 ? 1 : 0, L - (L > 2 ? 2 : 1) - (two ? 1 : 0)); const ok = (q: number) => free[q] !== undefined, clear = (q: number) => { const k = horiz ? q : q; return !(k >= 0 && k < L) || !isWin(k); }; const isWin = (q: number) => { const x = horiz ? rm.x0 + q : s === 0 ? rm.x1 : rm.x0, z = horiz ? (s === 1 ? rm.z1 : rm.z0) : rm.z0 + q; return (horiz ? w.edgeN : w.edgeW)[z * N + x] === E.window; };
        if (!ok(t) || (two && !ok(t + 1)) || !clear(t - 1) || !clear(t + (two ? 2 : 1))) continue; set(t); if (two) set(t + 1); want -= two ? 2 : 1; }
    } }
}
