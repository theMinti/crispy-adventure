// Yerleşim ağacı, önbellekli geometri, tezgâh montajı ve oyun içi birleşik model.
import * as THREE from 'three'; import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GunState, ItemInst } from '../../core/types'; import { PARTS, PLATFORMS, slotKeys } from '../../data/weapons'; import { ITEMS } from '../../data/items';
import { WB, type V3 } from './kit'; import { PG, PLG, type Sock } from './defs'; import { benchMaterial, gameMaterial, glassMaterial } from './mats'; import { toolFor } from './tools';
import './p_ar'; import './p_ak'; import './p_hk'; import './p_pistol'; import './p_long'; import './p_common'; import './p_melee';
export type Kind = 'rifle' | 'pistol' | 'long' | 'one' | 'two' | 'tool'; export interface SlotAt { pos: V3; dir: V3 }
export interface HeldData { left: THREE.Vector3; muzzle: THREE.Vector3; length: number; kind: Kind; back: number /*dipçik/dip ucu x*/ }
type Built = ReturnType<WB['build']>;
const geoC = new Map<string, Built>(); const plOf = (id: string) => PLG[id] ?? PLG.m_long;
const vOf = (id: string, g?: GunState): number => { const d = PG[id]; return d?.vary && g ? d.vary(g) : d?.v0 ?? 0; };
function partGeo(id: string, v: number, hi: boolean): Built { const k = `${id}|${v}|${hi}`; let b = geoC.get(k); if (!b) { const w = new WB(hi, v); (PG[id]?.b ?? ((q: WB) => q.mat('steelD').box(-20, 20, -10, 10, -10, 10)))(w, v); geoC.set(k, b = w.build()); } return b; }
function platGeo(id: string, hi: boolean): Built { const k = `@${id}|${hi}`; let b = geoC.get(k); if (!b) { const w = new WB(hi); plOf(id).b(w, 0); geoC.set(k, b = w.build()); } return b; }

/** Yuva → tasarım eksenindeki konum (mm) ve patlatma kayması (mm). */
interface At { pos: V3; off: V3; dir: V3 } const norm = (d: V3): V3 => { const l = Math.hypot(...d) || 1; return [d[0] / l, d[1] / l, d[2] / l]; };
function layout(g: GunState): Record<string, At> {
  const out: Record<string, At> = {}, Pl = PLATFORMS[g.plat], G = plOf(g.plat), base = G.s(G.vary ? G.vary(g) : 0), busy = new Set<string>();
  const sockOf = (id: string): Record<string, Sock> => PG[id]?.s?.(vOf(id, g)) ?? {};
  const res = (key: string): At => {
    if (out[key]) return out[key]; if (busy.has(key)) return { pos: [0, 0, 0], off: [0, 0, 0], dir: [0, 1, 0] }; busy.add(key); const s = key.replace('2', ''), mount = PARTS[g.parts[key]?.id ?? '']?.mount; const c: { from: string | null; sock: Sock; mounts: string[] }[] = [];
    if (key === s && Pl.slots[s as never] && base[s]) c.push({ from: null, sock: base[s], mounts: Pl.slots[s as never] }); for (const k in g.parts) { if (k === key) continue; const d = PARTS[g.parts[k].id], m = d?.gives?.[s as never] as string[] | undefined; if (!m || (d.slot === s ? s + '2' : s) !== key) continue; const q = sockOf(d.id)[s]; if (q) c.push({ from: k, sock: q, mounts: m }); }
    const p = (mount && c.find(x => x.mounts.includes(mount))) || c[c.length - 1] || { from: null, sock: base[s] ?? { pos: [0, 0, 0] as V3 }, mounts: [] }; const par = p.from ? res(p.from) : null, d = norm(p.sock.dir ?? [0, 1, 0]), k = p.sock.d ?? 90; busy.delete(key);
    return out[key] = { pos: [0, 1, 2].map(i => p.sock.pos[i] + (par?.pos[i] ?? 0)) as V3, off: [0, 1, 2].map(i => d[i] * k + (par?.off[i] ?? 0)) as V3, dir: d };
  };
  for (const k of new Set([...slotKeys(g), ...Object.keys(g.parts)])) res(k); return out;
}
const toM = (p: V3, o: [number, number]): V3 => [(p[0] - o[0]) / 1000, (p[1] - o[1]) / 1000, p[2] / 1000];
/** Bütün yuvaların (boşlar ve 'optic2' dahil) birleşik hâldeki konumu, metre. */
export function slotTransforms(g: GunState): Record<string, SlotAt> { const L = layout(g), o = plOf(g.plat).org, r: Record<string, SlotAt> = {}; for (const k in L) r[k] = { pos: toM(L[k].pos, o), dir: L[k].dir }; return r; }
/** Platformun ya da parçanın verdiği yuvalar, kendi köküne göre (metre). */
export function partSockets(id: string): Partial<Record<string, SlotAt>> { const P = PLG[id], s = P ? P.s(0) : PG[id]?.s?.(PG[id].v0 ?? 0) ?? {}, r: Record<string, SlotAt> = {}; for (const k in s) r[k] = { pos: toM(s[k].pos, P ? P.org : [0, 0]), dir: norm(s[k].dir ?? [0, 1, 0]) }; return r; }

const seedOf = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 997; return h / 100; };
function meshes(b: Built, cond: number, dirt: number, seed: number, detail: boolean): THREE.Group { const g = new THREE.Group(), m = new THREE.Mesh(b.solid, detail ? benchMaterial(cond, dirt, seed) : gameMaterial()); m.castShadow = m.receiveShadow = true; g.add(m); if (b.glass && detail) { const q = new THREE.Mesh(b.glass, glassMaterial()); q.renderOrder = 2; g.add(q); } return g; }
export function buildPart(id: string, cond = 1, dirt = 0): THREE.Group { const g = meshes(partGeo(id, vOf(id), true), cond, dirt, seedOf(id), true); g.userData = { partId: id, slot: PARTS[id]?.slot }; return g; }
export function buildPlatform(id: string, cond = 1, dirt = 0): THREE.Group { const o = plOf(id).org, r = new THREE.Group(), g = meshes(platGeo(id, true), cond, dirt, seedOf(id), true); g.position.set(-o[0] / 1000, -o[1] / 1000, 0); r.add(g); r.userData = { partId: id, slot: 'body' }; return r; }
export function setExplode(r: THREE.Group, k: number): void { for (const c of r.children) { const b = c.userData.base as V3 | undefined, o = c.userData.off as V3; if (b) c.position.set(b[0] + o[0] * k, b[1] + o[1] * k, b[2] + o[2] * k); } }
/** Tezgâh modeli: her parça ayrı çocuk. userData: slot, partId, base, off. */
export function assembleWeapon(g: GunState, o: { explode?: number; detail?: boolean } = {}): THREE.Group {
  const r = new THREE.Group(), hi = o.detail !== false, org = plOf(g.plat).org, L = layout(g), ps = Object.values(g.parts), avg = ps.length ? ps.reduce((s, p) => s + p.cond, 0) / ps.length : 1; const put = (b: Built, slot: string, id: string, cond: number, pos: V3, off: V3) => { const c = meshes(b, cond, g.dirt, seedOf(id + slot), hi); c.userData = { slot, partId: id, base: toM(pos, org), off: off.map(v => v / 1000) }; r.add(c); };
  put(platGeo(g.plat, hi), 'body', g.plat, avg, [0, 0, 0], [0, 0, 0]); for (const k in g.parts) { const id = g.parts[k].id; if (!L[k]) continue; put(partGeo(id, vOf(id, g), hi), k, id, g.parts[k].cond, L[k].pos, L[k].off); } setExplode(r, o.explode ?? 0); return r;
}

// ---------- oyun içi ----------
const RUST = new THREE.Color(0x5d3a24); const q4 = (c: number) => Math.round(Math.max(0, Math.min(1, c)) * 3);
/** Az çokgenli kopya: aKind atılır, kondisyon renge işlenir. */
function lite(b: THREE.BufferGeometry, pos: V3, org: [number, number], cq: number): THREE.BufferGeometry { const g = b.clone(); g.deleteAttribute('aKind'); const p = toM(pos, org); g.translate(p[0], p[1], p[2]); if (cq < 3) { const C = g.attributes.color, M = g.attributes.aMat, k = (3 - cq) * .16; for (let i = 0; i < C.count; i++) { const f = M.getY(i) > .3 ? k : k * .35, d = 1 - k * .25; C.setXYZ(i, (C.getX(i) * (1 - f) + RUST.r * f) * d, (C.getY(i) * (1 - f) + RUST.g * f) * d, (C.getZ(i) * (1 - f) + RUST.b * f) * d); M.setX(i, Math.min(1, M.getX(i) + f * .5)); M.setY(i, M.getY(i) * (1 - f)); } } return g; }
/** Görünüm anahtarı: aynıysa model aynıdır. */
export function weaponKey(it: ItemInst): string { const g = it.gun; return g ? `${g.plat}:${Object.keys(g.parts).sort().map(k => `${k}=${g.parts[k].id}${q4(g.parts[k].cond)}`).join(',')}` : 'i:' + it.id; }
interface Held { geo: THREE.BufferGeometry; data: HeldData } const heldC = new Map<string, Held>();
export function heldModel(it: ItemInst): Held {
  const key = weaponKey(it); let h = heldC.get(key); if (h) return h; const v = (a: V3) => new THREE.Vector3(...a);
  if (it.gun && PLATFORMS[it.gun.plat]) {
    const g = it.gun, G = plOf(g.plat), L = layout(g), gs = [lite(platGeo(g.plat, false).solid, [0, 0, 0], G.org, 3)]; let left: V3 = G.left.map(x => x / 1000) as V3, mz: V3 = [G.end, 0, 0]; const endOf = (id: string): number => { const e = PG[id]?.end; return typeof e === 'function' ? e(vOf(id, g)) : e ?? 0; };
    if (!['one', 'two', 'pistol'].includes(G.kind)) left = toM(left.map(x => x * 1000) as V3, G.org); else if (G.kind === 'pistol') left = toM(G.left, G.org);
    let hp = 0; for (const k in g.parts) { const id = g.parts[k].id; if (!L[k]) continue; gs.push(lite(partGeo(id, vOf(id, g), false).solid, L[k].pos, G.org, q4(g.parts[k].cond))); const hd = PG[id]?.hold, pr = k === 'under' ? 3 : k === 'handguard' ? 2 : 1; if (hd && pr > hp && G.kind !== 'pistol') { hp = pr; left = toM([0, 1, 2].map(i => hd[i] + L[k].pos[i]) as V3, G.org); } if ((k === 'barrel' && !g.parts.muzzle) || k === 'muzzle' || k === 'head') mz = [L[k].pos[0] + endOf(id), L[k].pos[1], 0]; }
    const geo = mergeGeometries(gs)!; gs.forEach(x => x.dispose()); geo.computeBoundingBox(); geo.computeBoundingSphere(); const bb = geo.boundingBox!; h = { geo, data: { left: v(left), muzzle: v(toM(mz, G.org)), length: bb.max.x - bb.min.x, kind: G.kind, back: bb.min.x } };
  } else {
    const t = toolFor(it.id, ITEMS[it.id]), w = new WB(false); let geo: THREE.BufferGeometry; if (PG[it.id]) geo = liteGeo(it.id); else { t.b(w); geo = w.build().solid; geo.deleteAttribute('aKind'); } const bb = (geo.computeBoundingBox(), geo.boundingBox!); h = { geo, data: { left: v((t.left ?? [90, 0, 0]).map(x => x / 1000) as V3), muzzle: new THREE.Vector3(bb.max.x, 0, 0), length: bb.max.x - bb.min.x, kind: t.kind ?? 'tool', back: bb.min.x } };
  }
  if (heldC.size > 160) { const k0 = heldC.keys().next().value!; heldC.delete(k0); } heldC.set(key, h); return h;
}
/** Yerdeki tek parça için az çokgenli geometri. */
export function liteGeo(partId: string): THREE.BufferGeometry { return lite(partGeo(partId, vOf(partId), false).solid, [0, 0, 0], [0, 0], 3); }
/** Elde tutulan model. Köken sağ avuç, +X namlu/uç. Geometri ortak: dispose etme. */
export function buildWeapon(it: ItemInst): THREE.Group { const h = heldModel(it), g = new THREE.Group(), m = new THREE.Mesh(h.geo, gameMaterial()); m.castShadow = m.receiveShadow = true; g.add(m); g.userData = { left: h.data.left.clone(), muzzle: h.data.muzzle.clone(), length: h.data.length, kind: h.data.kind, back: h.data.back }; return g; }
/** Sabit eşyanın ayrıntılı modeli (tezgâh/inceleme). */
export function buildItem(id: string, cond = 1): THREE.Group { const w = new WB(true); toolFor(id, ITEMS[id]).b(w); return meshes(w.build(), cond, 0, seedOf(id), true); }
