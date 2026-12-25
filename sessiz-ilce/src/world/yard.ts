// Parsel içleri: çit, kapı, yol, bahçe/arka avlu eşyaları ve özel avlular (karakol, okul, petrol, sağlık ocağı).
import { E, G } from '../core/types';
import { PROPS } from '../data/props';
import { O, type Face, type Gen, type Lot, type Rect } from './gen';
import { lotD, lotW, pt, sub, type Town } from './town';

export const DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1];
export const LIVE = new Set(['car_sedan', 'car_hatch', 'car_wagon', 'pickup']);
/** Binanın dış kapıları: dışarıdaki karo + bakış yönü */
export function extDoors(g: Gen, id: number): { x: number; z: number; f: Face; key: number; garage: boolean }[] {
  const o: ReturnType<typeof extDoors> = []; for (const e of g.w.edges.values()) { if (e.bld !== id || (e.kind !== E.door && e.kind !== E.garage)) continue; const [a, b] = g.sides(e.key), ia = g.w.bld[a] === id, ib = g.w.bld[b] === id; if (ia === ib) continue; const c = ia ? b : a, f = (e.key & 1 ? (ia ? 0 : 2) : ia ? 1 : 3) as Face; o.push({ x: c % g.N, z: c / g.N | 0, f, key: e.key, garage: e.kind === E.garage }); } return o;
}
/** Dikdörtgen içinde rastgele yer dene */
export function scatter(g: Gen, q: Rect, kind: string, n = 1, o: { rot?: number; free?: boolean; ok?: (i: number) => boolean; tries?: number } = {}): number { const r = g.r; let c = 0; for (let k = 0; k < n; k++) for (let t = 0; t < (o.tries ?? 10); t++) if (g.put(kind, Math.round(r.r(q.x0 + .5, q.x1 - .5) * 2) / 2, Math.round(r.r(q.z0 + .5, q.z1 - .5) * 2) / 2, o.rot ?? r.i(0, 3), { yaw: o.free ? +r.r(0, 6.28).toFixed(3) : undefined, ok: o.ok })) { c++; break; } return c; }
/** Parselin arka çitine yasla, önü eve baksın */
function back(g: Gen, l: Lot, kind: string) { const W = lotW(l), D = lotD(l), d = PROPS[kind]; for (let t = 0; t < 8; t++) { const [x, z] = pt(l, g.r.r(d.d / 2 + .4, W - d.d / 2 - .4), D - d.w / 2 - .3); if (g.put(kind, x, z, l.face)) return true; } return false; }

export function yards(g: Gen, town: Town) {
  const { w, r } = g, N = g.N; void town;
  // önce bütün çit/kapı/yollar, sonra eşyalar: komşu parselin eşyası çit hattına ya da kapı yoluna taşmasın
  for (const pass of [0, 1]) for (const l of g.lots) {
    const inLot = (i: number) => { const x = i % N, z = i / N | 0; return x >= l.x0 && x < l.x1 && z >= l.z0 && z < l.z1; }, W = lotW(l), D = lotD(l), k = l.kind, home = k === 'house' || k === 'farm';
    if (!pass) {
    // zemin
    const paved = k === 'shop' || k === 'apt' || k === 'hall' || k === 'clinic'; if (paved) g.fill(l, G.concrete); else if (k === 'gas') g.fill(l, G.asphalt); else if (l.tag === 'mil' || k === 'works') g.fill(l, G.gravel); else if (l.tag === 'school' || l.tag === 'fire') g.fill(sub(l, 0, 0, W, l.front), G.concrete);
    if (k === 'apt') { const q = sub(l, 0, Math.max(0, D - 4), W, D); g.fill(q, G.grass, i => !w.bld[i]); }
    // ön kapıdan yola yol; gerekirse bahçe kapısı
    const gates = new Set<number>(), dirt = k === 'farm' || r.ok(.3) ? G.dirt : G.concrete;
    for (const e of extDoors(g, l.bld.id)) { if (e.f !== l.face) continue; let x = e.x, z = e.z; for (let n = 0; n < 24; n++) { const i = z * N + x, o = g.occ[i]; if (o !== O.lot && o !== O.free && o !== O.walk) break; g.keep[i] = 1; if (o !== O.walk && !w.bld[i] && !paved && k !== 'gas') w.ground[i] = dirt; const x2 = x + DX[e.f], z2 = z + DZ[e.f]; if (inLot(i) && !inLot(z2 * N + x2)) gates.add(g.segKey(...(e.f === 0 ? [x + 1, z, x + 1, z + 1] : e.f === 2 ? [x, z, x, z + 1] : e.f === 1 ? [x, z + 1, x + 1, z + 1] : [x, z, x + 1, z]) as [number, number, number, number])); x = x2; z = z2; } }
    // çarşı: bina ile yol arasındaki kama kaldırım olsun
    if (paved || k === 'works') for (let u = 0; u < W; u++) for (let v = 1; v <= 6; v++) { const [px, pz] = pt(l, u + .5, -v + .5), i = g.i(px, pz); if (g.occ[i] !== O.free) break; w.ground[i] = k === 'works' ? G.gravel : G.sidewalk; g.occ[i] = O.walk; }
    if (l.fenced) {
      const kind = l.tag === 'mil' || l.tag === 'school' ? E.fence : r.w([[E.low, 4], [E.fence, 3], [E.hedge, 3]] as [E, number][]);
      if (l.tag) { const c = W >> 1; for (const u of l.tag === 'farm' ? [] : [c - 1, c, c + 1]) { const [ax, az] = pt(l, u, 0), [bx, bz] = pt(l, u + 1, 0); gates.add(g.segKey(ax, az, bx, bz)); for (let v = -4; v < l.front; v++) { const [px, pz] = pt(l, u + .5, v + .5); if (inLot(g.i(px, pz)) || g.occ[g.i(px, pz)] === O.free) g.keep[g.i(px, pz)] = 1; } } }
      const open = r.ok(l.tag === 'mil' ? .5 : .3); for (const q of gates) { const e = g.edge(q, E.gate, 0, 120)!; e.open = open; } const gap = r.ok(.15) ? r.i(0, 40) : -1; let n = 0; g.ring(l, kind, () => n++ === gap);
    }
    continue; }
    // eşyalar
    const yard = sub(l, 0, l.front, W, D), front = sub(l, 0, 0, W, l.front);
    if (home) {
      if (r.ok(.55)) back(g, l, 'woodpile'); if (r.ok(.5)) scatter(g, yard, 'clothesline', 1); if (r.ok(k === 'farm' ? 1 : .3)) back(g, l, 'chickencoop'); if (r.ok(.35)) { if (scatter(g, yard, 'gardentable')) { const p = w.props[w.props.length - 1]; for (const f of [0, 1, 2, 3]) if (r.ok(.6)) g.put('plasticchair', p.x - DX[f] * .95, p.z - DZ[f] * .95, f, { yaw: +(f * Math.PI / 2 + r.r(-.5, .5)).toFixed(3) }); } } if (r.ok(.25)) scatter(g, yard, 'grill'); if (r.ok(.18)) back(g, l, 'watertank'); if (r.ok(.4)) scatter(g, front, 'mailbox', 1, { rot: l.face }); if (r.ok(.3)) scatter(g, l, 'trashcan');
      if (W > 14 && r.ok(.4)) scatter(g, l, r.pick(['car_sedan', 'car_hatch', 'motorbike', 'pickup']), 1, { rot: undefined, free: false, ok: inLot }); const t = k === 'farm' ? 3 : r.i(0, 3); for (let i = 0; i < t; i++) g.tree(r.pick(['fruit', 'fruit', 'olive', 'oak'] as const), r.r(l.x0 + .8, l.x1 - .8), r.r(l.z0 + .8, l.z1 - .8), r.r(.7, 1)); for (let i = 0; i < 3; i++) g.tree('bush', r.r(l.x0 + .6, l.x1 - .6), r.r(l.z0 + .6, l.z1 - .6), r.r(.7, 1.1));
      if (k === 'farm') { if (l.tag === 'farm') scatter(g, yard, 'well'); if (r.ok(.7)) scatter(g, l, 'tractor'); if (r.ok(.6)) scatter(g, l, 'trailer'); }
    } else if (k === 'shop' || k === 'apt') {
      const y = sub(l, 0, l.front + lotD({ ...l.bld, face: l.face }), W, D); if (r.ok(.55)) scatter(g, y, 'dumpster', 1, { rot: l.face }); if (r.ok(.35)) scatter(g, y, 'propanerack', 1, { rot: l.face }); if (r.ok(.3)) scatter(g, y, 'woodpile'); if (k === 'apt') { scatter(g, y, 'clothesline', r.i(0, 2)); if (r.ok(.4)) scatter(g, y, 'bench'); for (let i = 0; i < 2; i++) g.tree(r.pick(['oak', 'poplar', 'fruit'] as const), r.r(y.x0 + .6, y.x1 - .6), r.r(y.z0 + .6, y.z1 - .6), r.r(.7, 1)); } if (r.ok(.12)) scatter(g, l, 'rubble', 1, { free: true });
      if (l.bld.type === 'cafe') { const f = sub(l, 0, -5, W, 0); for (let i = 0; i < 4; i++) if (scatter(g, f, 'gardentable', 1, { ok: i => g.occ[i] !== O.road })) { const p = w.props[w.props.length - 1]; for (const q of [0, 1, 2, 3]) if (r.ok(.7)) g.put('plasticchair', p.x - DX[q] * .95, p.z - DZ[q] * .95, q, { yaw: +(q * Math.PI / 2 + r.r(-.6, .6)).toFixed(3) }); } }
    } else if (k === 'works') { scatter(g, l, r.pick([...LIVE]), r.i(1, 2), { ok: inLot }); if (r.ok(.6)) scatter(g, l, 'wreck', 1, { ok: inLot }); if (r.ok(.35)) scatter(g, l, r.pick(['truck', 'van', 'pickup']), 1, { ok: inLot }); if (r.ok(.6)) scatter(g, l, 'dumpster'); if (r.ok(.3)) scatter(g, l, 'watertank'); if (r.ok(.25)) scatter(g, l, r.pick(['cementmixer', 'scaffolding'])); scatter(g, l, 'rubble', r.i(0, 2), { free: true }); }
    else if (l.tag === 'mil') {
      for (const u of [1.6, W - 1.6]) { const [x, z] = pt(l, u, 1.6); g.put('watchtower', x, z, l.face); } { const [x, z] = pt(l, W - 1.6, D - 1.6); g.put('watchtower', x, z, l.face); }
      for (const u of [2.5, 4.7, W - 2.5, W - 4.7]) { const [x, z] = pt(l, u, 3.4); g.put('sandbags', x, z, l.face); } scatter(g, front, 'jandarma', 2); scatter(g, l, 'miltruck', 1, { tries: 40 }); scatter(g, l, 'jandarma', 1, { tries: 30 }); scatter(g, yard, 'tent', 1, { tries: 40 }); scatter(g, l, 'barbedwire', 4); scatter(g, front, 'flagpole'); scatter(g, l, 'bodybag', 4, { free: true });
      for (let u = 2; u < W - 1; u += 3) { const [x, z] = pt(l, u, -1.2); g.put(r.ok(.5) ? 'barbedwire' : 'barrier', x, z, l.face, { ok: i => g.occ[i] !== O.road }); }
    } else if (l.tag === 'school') { scatter(g, front, 'flagpole'); scatter(g, front, 'bench', 3); scatter(g, l, 'trashcan', 2); scatter(g, front, 'bus', 1, { tries: 30 }); scatter(g, front, 'fountain'); for (let i = 0; i < 6; i++) g.tree('oak', r.r(l.x0 + 1, l.x1 - 1), r.r(l.z0 + 1, l.z1 - 1), 1); }
    else if (k === 'gas') { const [x, z] = pt(l, W / 2, 6); g.put('gascanopy', x, z, l.face, { keep: true, pad: 0 }); for (const u of [-2.6, 2.6]) for (const v of [4.8, 7.4]) { const [px, pz] = pt(l, W / 2 + u, v); const hang = g.boxes.pop(); g.boxes.push(hang!); if (!g.hitsEdge({ x: px, z: pz, c: 1, s: 0, hx: .4, hz: .6 })) g.add('gaspump', px, pz, l.face, { data: { road: 1 } }); } const [sx, sz] = pt(l, 1.2, 1.5); g.put('signpylon', sx, sz, l.face, { data: { road: 1 } }); const [a, b] = pt(l, 3, 5); g.put('car_hatch', a, b, 0, { yaw: l.face * Math.PI / 2 + .15 }); const [t1, t2] = pt(l, W - 3, 6); g.put(r.ok(.5) ? 'van' : 'minibus', t1, t2, 0, { yaw: l.face * Math.PI / 2 + Math.PI }); }
    else if (k === 'clinic') { scatter(g, sub(l, W - 7, 0, W, D), 'tent', 1, { tries: 60 }) || scatter(g, l, 'tent', 1, { tries: 60 }); scatter(g, sub(l, 0, -3, W, l.front), 'ambulance', 1, { tries: 40 }); scatter(g, l, 'bodybag', 5, { free: true }); scatter(g, sub(l, 0, 0, W, l.front), 'barrier', 2, { rot: l.face }); scatter(g, front, 'roadcone', 3); }
    else if (l.tag === 'fire') { scatter(g, front, 'firetruck', 1, { rot: l.face, tries: 40 }); scatter(g, l, 'watertank'); scatter(g, l, 'flagpole'); scatter(g, l, 'car_jeep'); }
    else if (k === 'hut') { scatter(g, l, 'woodpile'); scatter(g, l, 'grill'); }
  }
}
