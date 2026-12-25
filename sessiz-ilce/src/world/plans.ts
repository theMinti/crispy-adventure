// Oda planları. Yerel eksen: u cephe boyunca, v derinlik (v=0 ön cephe). Odalar tam sayı karo dikdörtgenleri.
import { E, F, type BldType, type Building } from '../core/types';
import type { Rng } from '../core/rng';
import type { RoomSpec } from './gen';
/** Dış kapı: [cephe, oda sırası, odanın kenarında kayma, tür, genişlik] */
export type ExtDoor = ['F' | 'B' | 'L' | 'R', number, number, E.door | E.garage, number?];
export interface Plan { W: number; D: number; rooms: RoomSpec[]; links: [number, number, ('door' | 'open')?][]; ext: ExtDoor[]; storeys: number; wallH?: number; roof: Building['roof'] }
const { door, garage } = { door: E.door as E.door, garage: E.garage as E.garage };
const wf = F.wood, tl = F.tile, cp = F.carpet, cc = F.concrete, ln = F.lino, mb = F.marble;

function house(r: Rng): Plan {
  const roof = r.pick(['gable', 'hip', 'hip', 'gable', 'shed'] as const), st = r.ok(.3) ? 2 : 1, k = r.f();
  if (k < .3) { // sofalı ev: ortada koridor
    const a = r.i(4, 5), b = r.i(4, 5), D = r.i(8, 10), W = a + 2 + b, l = r.i(4, D - 4), bd = D - 3;
    return { W, D, storeys: st, roof, rooms: [[a, 0, a + 2, D, 'hall', wf], [0, 0, a, l, 'living', wf], [0, l, a, D, 'kitchen', tl], [a + 2, 0, W, bd, 'bed', cp], [a + 2, bd, W, D, 'bath', tl]], links: [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2]], ext: [['F', 0, r.i(0, 1), door], ['B', 0, r.i(0, 1), door]] };
  }
  if (k < .65) { // salona girilen ev, bazen L kanatlı
    const a = r.i(5, 6), W = a + r.i(4, 5), dl = r.i(4, 5), D = dl + r.i(3, 4), L = r.ok(.45); const p: Plan = { W, D, storeys: L ? 1 : st, roof: L ? r.pick(['hip', 'gable'] as const) : roof, rooms: [[0, 0, a, dl, 'living', wf], [a, 0, W, dl, 'bed', cp], [0, dl, a - 1, D, 'kitchen', tl], [a - 1, dl, a + 1, D, 'hall', wf], [a + 1, dl, W, D, 'bath', tl]], links: [[0, 2], [0, 3], [3, 1], [3, 4]], ext: [['F', 0, r.i(1, a - 2), door], ['B', 3, r.i(0, 1), door]] };
    if (L) { const d2 = r.i(3, 4); p.rooms.push([0, D, a - 1, D + d2, r.pick(['bed', 'storage', 'bed'] as const), wf]); p.links.push([2, 5]); p.D = D + d2; } return p;
  }
  if (k < .85) { // küçük köy evi
    const a = r.i(4, 5), W = a + r.i(3, 4), D = r.i(7, 8); return { W, D, storeys: 1, roof, rooms: [[0, 0, a, D, 'living', wf], [a, 0, W, 3, 'kitchen', tl], [a, 3, W, D, 'bed', wf]], links: [[0, 1], [0, 2]], ext: [['F', 0, r.i(1, a - 2), door]] };
  }
  const a = r.i(6, 7), W = a + r.i(4, 5), b = r.i(4, 5); // büyük ev: iki yatak odası
  return { W, D: 10, storeys: st, roof, rooms: [[0, 0, a, 4, 'living', wf], [a, 0, W, 4, 'kitchen', tl], [0, 4, W, 6, 'hall', wf], [0, 6, b, 10, 'bed', cp], [b, 6, b + 3, 10, 'bath', tl], [b + 3, 6, W, 10, 'bed', wf]], links: [[0, 1], [0, 2], [2, 3], [2, 4], [2, 5], [1, 2]], ext: [['F', 0, r.i(1, a - 2), door], [r.ok(.5) ? 'L' : 'R', 2, r.i(0, 1), door]] };
}
function apartment(r: Rng, shop: boolean, small = false): Plan {
  const storeys = r.i(3, 5), roof = r.ok(.7) ? 'flat' as const : 'hip' as const;
  if (shop) { // zemin: dükkân + merdiven koridoru + arka daire
    const s = r.i(9, 10), W = s + 2, D = 12, dv = r.i(5, 6);
    return { W, D, storeys, roof, rooms: [[0, 0, s, dv, 'shop', ln], [s, 0, W, D, 'hall', mb], [0, dv, s, dv + 1, 'hall', ln], [0, dv + 1, 4, D, 'living', wf], [4, dv + 1, 7, D, 'kitchen', tl], [7, dv + 1, s, D, 'bath', tl]], links: [[0, 2], [1, 2], [2, 3], [2, 4], [2, 5]], ext: [['F', 0, r.i(2, s - 3), door], ['F', 1, r.i(0, 1), door], ['B', 1, 0, door]] };
  }
  if (small) { const w = r.i(7, 8), D = r.i(11, 12), W = w + 2, k = r.i(3, 4); return { W, D, storeys, roof, rooms: [[w, 0, W, D, 'hall', mb], [0, 0, w - 3, 5, 'living', wf], [w - 3, 0, w, 5, 'kitchen', tl], [0, 5, w, 6, 'hall', ln], [0, 6, k, D, 'bed', cp], [k, 6, w, 9, 'bath', tl], [k, 9, w, D, r.ok(.5) ? 'bed' : 'storage', ln]], links: [[0, 3], [3, 1], [1, 2], [3, 2], [3, 4], [3, 5], [4, 6]], ext: [['F', 0, r.i(0, 1), door], ['B', 0, r.i(0, 1), door]] }; }
  const w = r.i(7, 8), D = r.i(11, 12), W = 2 * w + 2, k = r.i(3, 4), R = w + 2; // iki daire, ortada merdiven
  return { W, D, storeys, roof, rooms: [[w, 0, R, D, 'hall', mb],
    [0, 0, w - 3, 5, 'living', wf], [w - 3, 0, w, 5, 'kitchen', tl], [0, 5, w, 6, 'hall', ln], [0, 6, k, D, 'bed', cp], [k, 6, w, 9, 'bath', tl], [k, 9, w, D, 'storage', ln],
    [R + 3, 0, W, 5, 'living', cp], [R, 0, R + 3, 5, 'kitchen', tl], [R, 5, W, 6, 'hall', ln], [W - k, 6, W, D, 'bed', wf], [R, 6, W - k, 9, 'bath', tl], [R, 9, W - k, D, 'bed', wf]],
    links: [[0, 3], [3, 1], [1, 2], [3, 2], [3, 4], [3, 5], [4, 6], [0, 9], [9, 7], [7, 8], [9, 8], [9, 10], [9, 11], [10, 12]], ext: [['F', 0, r.i(0, 1), door], ['B', 0, r.i(0, 1), door]] };
}
/** Dar parsel için iki odalı ev */
function hut2(r: Rng): Plan { const a = r.i(4, 5), D = r.i(6, 7); return { W: a + 3, D, storeys: 1, roof: r.pick(['gable', 'hip', 'shed'] as const), rooms: [[0, 0, a, D, 'living', wf], [a, 0, a + 3, 3, 'kitchen', tl], [a, 3, a + 3, D, 'bed', wf]], links: [[0, 1], [0, 2]], ext: [['F', 0, r.i(1, a - 2), door]] }; }
/** Önde dükkân, arkada depo ve tuvalet */
function shop(r: Rng, W: number, D: number, st: number, o: { main?: RoomSpec[4]; floor?: F; back?: RoomSpec[4]; backF?: F; bd?: number } = {}): Plan {
  const bd = o.bd ?? 3, v = D - bd, b = W - r.i(2, 3); return { W, D, storeys: st, roof: st > 1 ? (r.ok(.75) ? 'flat' : 'hip') : r.pick(['flat', 'hip', 'gable'] as const), rooms: [[0, 0, W, v, o.main ?? 'shop', o.floor ?? ln], [0, v, b, D, o.back ?? 'storage', o.backF ?? cc], [b, v, W, D, 'bath', tl]], links: [[0, 1], [o.back === 'kitchen' ? 0 : 1, 2]], ext: [['F', 0, r.i(1, W - 2), door], ['B', 1, r.i(0, Math.max(0, b - 1)), door]] };
}
export function makePlan(t: BldType, r: Rng, tag = ''): Plan {
  const up = () => r.w([[1, 3], [2, 5], [3, 4], [4, 2]] as const);
  switch (t) {
    case 'house': return tag === 'small' ? hut2(r) : house(r);
    case 'apartment': return apartment(r, tag === 'shop', tag !== 'big' && r.ok(.6));
    case 'bakkal': return shop(r, r.i(7, 9), r.i(8, 10), up());
    case 'market': return shop(r, r.i(14, 16), r.i(13, 15), r.i(1, 2), { bd: 4 });
    case 'pharmacy': return shop(r, r.i(7, 9), r.i(9, 10), up(), { floor: tl });
    case 'clothing': return shop(r, r.i(8, 10), r.i(9, 10), up(), { floor: wf });
    case 'gunshop': return shop(r, r.i(9, 10), r.i(9, 10), r.i(1, 2), { floor: wf });
    case 'hardware': return shop(r, r.i(10, 12), r.i(10, 12), r.i(1, 2), { floor: cc });
    case 'cafe': return shop(r, r.i(9, 11), r.i(9, 11), r.i(1, 3), { main: 'dining', floor: wf });
    case 'restaurant': return shop(r, r.i(9, 11), r.i(10, 12), up(), { main: 'dining', floor: tl, back: 'kitchen', backF: tl, bd: 4 });
    case 'bakery': return shop(r, r.i(9, 10), r.i(10, 11), r.i(1, 3), { floor: tl, back: 'kitchen', backF: cc, bd: 5 });
    case 'gas': { const p = shop(r, 10, 8, 1, { floor: tl }); p.roof = 'flat'; return p; }
    case 'clinic': return { W: 16, D: 12, storeys: 2, roof: 'flat', rooms: [[6, 0, 10, 12, 'hall', ln], [0, 0, 6, 4, 'office', ln], [0, 4, 6, 12, 'ward', ln], [10, 0, 16, 5, 'ward', ln], [10, 5, 16, 8, 'storage', tl], [10, 8, 13, 12, 'bath', tl], [13, 8, 16, 12, 'office', ln]], links: [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [4, 6]], ext: [['F', 0, 1, door], ['F', 0, 2, door], ['B', 0, 1, door]] };
    case 'gendarmerie': return { W: 22, D: 14, storeys: 2, roof: 'hip', rooms: [[9, 0, 13, 14, 'hall', ln], [0, 0, 9, 5, 'office', ln], [0, 5, 9, 10, 'bed', ln], [0, 10, 9, 14, 'dining', tl], [13, 0, 22, 5, 'office', ln], [13, 5, 17, 8, 'cell', cc], [13, 8, 17, 11, 'cell', cc], [17, 5, 22, 11, 'armory', cc], [13, 11, 17, 14, 'bath', tl], [17, 11, 22, 14, 'storage', cc]], links: [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [4, 7], [0, 8], [7, 9]], ext: [['F', 0, 1, door], ['F', 0, 2, door], ['B', 0, r.i(0, 3), door]] };
    case 'school': return { W: 25, D: 14, storeys: 2, roof: 'hip', rooms: [[0, 6, 25, 8, 'hall', ln], [9, 0, 12, 6, 'hall', ln], [0, 0, 9, 6, 'class', wf], [12, 0, 16, 6, 'office', wf], [16, 0, 25, 6, 'class', wf], [0, 8, 8, 14, 'class', wf], [8, 8, 16, 14, 'class', wf], [16, 8, 20, 14, 'bath', tl], [20, 8, 25, 14, 'storage', cc]], links: [[0, 1, 'open'], [0, 2], [1, 3], [0, 4], [0, 5], [0, 6], [0, 7], [0, 8]], ext: [['F', 1, 1, door], ['L', 0, r.i(0, 1), door], ['R', 0, r.i(0, 1), door]] };
    case 'townhall': return { W: 19, D: 13, storeys: 3, roof: 'hip', rooms: [[7, 0, 12, 13, 'hall', mb], [0, 0, 7, 5, 'office', wf], [0, 5, 7, 9, 'office', wf], [0, 9, 7, 13, 'storage', ln], [12, 0, 19, 6, 'office', cp], [12, 6, 19, 10, 'office', wf], [12, 10, 19, 13, 'bath', tl]], links: [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6]], ext: [['F', 0, 2, door], ['F', 0, 3, door], ['B', 0, r.i(1, 3), door]] };
    case 'firestation': return { W: 19, D: 13, storeys: 1, wallH: 4, roof: 'flat', rooms: [[0, 0, 11, 13, 'garage', cc], [11, 0, 19, 5, 'office', ln], [11, 5, 19, 9, 'bed', ln], [11, 9, 16, 13, 'kitchen', tl], [16, 9, 19, 13, 'bath', tl]], links: [[0, 1], [0, 2], [0, 3], [2, 4]], ext: [['F', 0, 1, garage, 4], ['F', 0, 6, garage, 4], ['F', 1, r.i(2, 5), door], ['B', 0, r.i(2, 8), door]] };
    case 'garage': { const W = r.i(10, 13), D = r.i(10, 12), v = D - 3, a = r.i(4, 5); return { W, D, storeys: 1, wallH: 3.6, roof: r.ok(.6) ? 'metal' : 'flat', rooms: [[0, 0, W, v, 'workshop', cc], [0, v, a, D, 'office', ln], [a, v, W, D, 'storage', cc]], links: [[0, 1], [0, 2]], ext: [['F', 0, 1, garage, r.i(3, 4)], ['F', 0, W - 3, door], ['B', 2, r.i(1, 3), door]] }; }
    case 'warehouse': { const W = r.i(16, 20), D = r.i(12, 15); return { W, D, storeys: 1, wallH: 4.4, roof: 'metal', rooms: [[5, 0, W, D, 'storage', cc], [0, 0, 5, 4, 'office', ln], [0, 4, 5, D, 'storage', cc]], links: [[0, 1], [0, 2]], ext: [['F', 0, r.i(3, W - 10), garage, 4], ['F', 1, r.i(1, 3), door], ['B', 0, r.i(2, W - 8), door]] }; }
    case 'barn': { const W = r.i(8, 10), D = r.i(10, 13); return { W, D, storeys: 1, wallH: 3.6, roof: r.ok(.6) ? 'gable' : 'metal', rooms: [[0, 0, W, D - 3, 'barn', cc], [0, D - 3, W, D, 'storage', wf]], links: [[0, 1]], ext: [['F', 0, (W >> 1) - 1, garage, 3], ['L', 0, r.i(2, 5), door]] }; }
    case 'shed': { if (tag === 'hut') return { W: 5, D: 5, storeys: 1, wallH: 2.5, roof: 'gable', rooms: [[0, 0, 5, 5, 'living', wf]], links: [], ext: [['F', 0, r.i(1, 3), door]] }; const W = r.i(3, 4), D = r.i(3, 4); return { W, D, storeys: 1, wallH: 2.4, roof: r.ok(.7) ? 'shed' : 'metal', rooms: [[0, 0, W, D, 'storage', cc]], links: [], ext: [['F', 0, r.i(0, W - 1), door]] }; }
  }
}
