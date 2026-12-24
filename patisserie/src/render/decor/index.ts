// Süsleme sistemi: kaplama → akıtma → krema → süs/elle süs → yazı → pudra → elle krema. set() yalnız değişen katmanı yeniden kurar.
import * as THREE from 'three';
import type { Decor, Placed, Stroke } from '../../core/types';
import type { DecorModel, DecorSurface } from '../contracts';
import { arrange, matrixOf, placedItem, type Item } from './arrange';
import { buildCoat, coatKind, coatThick } from './coat';
import { buildDrip, dripKind } from './drip';
import { buildDust } from './dust';
import { V, type Buf } from './geomkit';
import { mat } from './materials';
import { buildPiping, pipeKind, type Piped } from './piping';
import { StrokeMesh } from './strokes';
import { Area, Field } from './surface';
import { buildText } from './text';
import { topping } from './toppings';
const creamMat = () => mat('buttercream', { color: '#ffffff', vertexColors: true });
export function createDecor(surface: DecorSurface, decor: Decor, seed = 1): DecorModel {
  const group = new THREE.Group(), a = new Area(surface), layer: Record<string, THREE.Object3D[]> = {}, keys: Record<string, string> = {}; let f0: Field | null = null, f1: Field | null = null, pp: Piped | null = null, bufs: { coat?: Buf; drip?: Buf } = {}, cur: Decor = {}, off = 0, H = a.top;
  /** krema altı yüzey ve krema dahil yüzey: gerekince kurulur (sade üründe hiç) */
  const under = () => { if (!f0) { f0 = new Field(a, skinY); if (bufs.coat) f0.add(bufs.coat); if (bufs.drip) f0.add(bufs.drip); } return f0; }, full = () => (f1 ??= pp ? under().over(pp.buf) : under());
  const clear = (k: string) => { for (const o of layer[k] ?? []) { group.remove(o); const im = o as THREE.InstancedMesh; if (im.isInstancedMesh) im.dispose(); if (!o.userData.shared) (o as THREE.Mesh).geometry.dispose(); } layer[k] = []; };
  const add = (k: string, o: THREE.Object3D, shared = false) => { o.userData.shared = shared; o.userData.decor = k; group.add(o); (layer[k] ??= []).push(o); };
  const solid = (k: string, b: Buf, m: THREE.Material) => { const o = new THREE.Mesh(b.geometry(), m); o.castShadow = o.receiveShadow = true; add(k, o); };
  const changed = (k: string, v: unknown) => { const s = JSON.stringify(v ?? null); if (keys[k] === s) return false; keys[k] = s; return true; };
  const skinY = (x: number, z: number) => { const y = a.y(x, z); return off ? Math.max(a.top, y) + off : y; };
  /** kaplama sonradan eklenince içeride kalan noktayı yüzeye çıkarır */
  const lift = (p: THREE.Vector3, n: THREE.Vector3) => { if (!off) return; if (n.y > 0.5) p.y = Math.max(p.y, skinY(p.x, p.z)); else { const d = off - 0.0002 - a.sd(p.x, p.z); if (d > 0 && d < 0.02) { const l = Math.hypot(n.x, n.z) || 1; p.x += (n.x / l) * d; p.z += (n.z / l) * d; } } };
  function instances(k: string, items: Item[]) {
    clear(k); const by = new Map<string, Item[]>(); for (const i of items) { const q = i.id + ':' + i.variant; (by.get(q) ?? by.set(q, []).get(q)!).push(i); }
    for (const L of by.values()) { const t = topping(L[0].id), v = t.variants[L[0].variant]; v.parts.forEach((p, pi) => { const im = new THREE.InstancedMesh(p.g, p.m(false), L.length); L.forEach((it, i) => { im.setMatrixAt(i, it.m); if (t.tints || t.vary) im.setColorAt(i, it.tint && (pi === 0 || !t.tints) ? it.tint : new THREE.Color(1, 1, 1)); }); im.castShadow = im.receiveShadow = p.shadow !== false; if (p.shadow === false) { im.renderOrder = 2; im.userData.ghost = true; } im.computeBoundingSphere(); add(k, im, true); }); }
  }
  // ── elle krema: her çizgi bir kez kurulur, hepsi tek mesh ──
  const made = new Map<Stroke, { sm: StrokeMesh; off: number }>(); let strokeSig: Stroke[] = [], strokeOff = -1;
  function strokes(list: Stroke[]) {
    if (strokeOff === off && list.length === strokeSig.length && list.every((s, i) => s === strokeSig[i])) return; strokeSig = list.slice(); strokeOff = off; clear('strokes'); if (!list.length) return; const L = list.map(s => { let m = made.get(s); if (!m || m.off !== off) { const sm = new StrokeMesh(s, lift, Math.min(400, 12 + s.pts.length / 2)); sm.update(); made.set(s, (m = { sm, off })); } return m.sm; }); for (const k of made.keys()) if (!list.includes(k)) made.delete(k);
    let nV = 0, nI = 0; for (const m of L) { nV += m.rings * m.nv; nI += m.indexCount; } const p = new Float32Array(nV * 3), n = new Float32Array(nV * 3), c = new Float32Array(nV * 3), I = new Uint32Array(nI); let v = 0, i = 0; for (const m of L) { const q = m.rings * m.nv * 3; p.set(m.pos.subarray(0, q), v * 3); n.set(m.nor.subarray(0, q), v * 3); c.set(m.col.subarray(0, q), v * 3); const e = m.indexCount; for (let k = 0; k < e; k++) I[i + k] = m.idx[k] + v; i += e; v += m.rings * m.nv; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); const o = new THREE.Mesh(g, creamMat()); o.castShadow = o.receiveShadow = true; add('strokes', o);
  }
  function set(d: Decor) {
    cur = d; const coat = surface.coatable ? d.coat : undefined, tops = (d.toppings ?? []).filter(t => t.n > 0), want = tops.find(t => topping(t.id).mode === 'feature')?.n ?? 0, c = changed('coat', coat), dr = changed('drip', d.drip) || c, pi = changed('piping', [d.piping, d.piping?.pattern === 'rosettes' ? want : 0]) || dr;
    if (c) { clear('coat'); off = coatThick(coat); H = a.top + off; bufs.coat = undefined; if (coat) { bufs.coat = buildCoat(a, coat, seed); solid('coat', bufs.coat, mat(coatKind(coat), { color: coat.color, vertexColors: true, ...(coat.kind === 'mirror' ? { gloss: 1 } : coat.kind === 'ganache' ? { gloss: 0.75 } : {}) }, coat.kind === 'naked' ? { key: 'naked', tweak: m => { m.transparent = true; } } : {})); } }
    if (dr) { clear('drip'); bufs.drip = undefined; if (d.drip && d.drip.amount > 0) { bufs.drip = buildDrip(a, d.drip, seed, { off, H, b: Math.min(coat ? (coat.kind === 'fondant' || coat.kind === 'mirror' ? 0.0095 : coat.kind === 'ganache' ? 0.005 : 0.0028) : Math.min(surface.bevel, 0.012), H * 0.4), y: skinY }); solid('drip', bufs.drip, mat(dripKind(d.drip), { color: d.drip.color, gloss: d.drip.kind === 'icing' ? 0.6 : 0.9 })); } }
    if (pi) { clear('piping'); pp = null; f0 = f1 = null; if (d.piping) { const u = under(); pp = buildPiping(a, d.piping, seed, (x, z) => { const q = a.clamp(x, z, a.min * 0.05); return u.at(q[0], q[1]); }, want, coat ? { off, y0: H } : undefined); solid('piping', pp.buf, mat(pipeKind(d.piping.material), { color: d.piping.color, vertexColors: true })); } }
    // yazı ve sos kremadan önceki yüzeye, süsler kremanın üstüne oturur
    const flat = (x: number, z: number) => under().at(x, z); if (changed('text', d.text) || pi) { clear('text'); const pad = Math.max(a.min * 0.1, pp && !pp.peak ? pp.band + 0.002 : 0); const b = d.text && !pp?.peak ? buildText(a, d.text.value, d.text.color, pad, flat) : null; if (b) solid('text', b.drop(a.void), mat('buttercream', { color: d.text!.color, vertexColors: true })); }
    if (changed('top', [tops, d.placed ?? [], !!d.text?.value]) || pi) instances('top', [...(tops.length ? arrange(a, full(), pp, tops, seed, !!d.text?.value) : []), ...(d.placed ?? []).map((p, i) => { const q = V(p.x, p.y, p.z), n = V(p.nx, p.ny, p.nz); lift(q, n); return placedItem({ ...p, x: q.x, y: q.y, z: q.z }, i); })]);
    if (changed('dust', d.dust) || pi) { clear('dust'); if (d.dust && d.dust.amount > 0.01) for (const o of buildDust(a, full(), d.dust.kind, d.dust.amount, seed)) add('dust', o); }
    strokes(d.strokes ?? []);
  }
  // ── canlı çizgi ──
  let live: { sm: StrokeMesh; o: THREE.Mesh; s: Stroke; cap: number } | null = null; const endLive = () => { if (live) { group.remove(live.o); live.o.geometry.dispose(); live = null; } };
  function setLive(s: Stroke | null) {
    if (!s) return endLive(); if (live && live.s !== s) endLive();
    if (!live) { const sm = new StrokeMesh(s, lift, 512), o = new THREE.Mesh(new THREE.BufferGeometry(), creamMat()); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.userData.ghost = true; group.add(o); live = { sm, o, s, cap: 0 }; }
    const { sm, o } = live, from = sm.update(), g = o.geometry; if (live.cap !== sm.cap) { g.dispose(); for (const [k, v] of [['position', sm.pos], ['normal', sm.nor], ['color', sm.col]] as const) g.setAttribute(k, new THREE.BufferAttribute(v, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(new THREE.BufferAttribute(sm.idx, 1)); live.cap = sm.cap; }
    else { const st = Math.max(0, from - 1) * sm.nv * 3, n = sm.rings * sm.nv * 3 - st; for (const k of ['position', 'normal', 'color']) { const at = g.attributes[k] as THREE.BufferAttribute; at.clearUpdateRanges(); at.addUpdateRange(st, n); at.needsUpdate = true; } } g.setDrawRange(0, sm.indexCount);
  }
  // ── hayalet ──
  let gh: { id: string; g: THREE.Object3D } | null = null;
  function ghost(p: Placed | null) {
    if (!p) { if (gh) gh.g.visible = false; return; } if (gh?.id !== p.id) { if (gh) group.remove(gh.g); const g = createTopping(p.id, true); g.matrixAutoUpdate = false; g.userData.ghost = true; g.traverse(o => { o.userData.ghost = true; o.castShadow = false; }); gh = { id: p.id, g }; group.add(g); }
    const t = topping(p.id), n = V(p.nx, p.ny, p.nz); if (n.lengthSq() < 1e-6) n.set(0, 1, 0); n.normalize(); gh!.g.visible = true; gh!.g.matrix.copy(matrixOf({ ...t, align: n.y < 0.5 && t.h < 0.03 ? 1 : t.align, variants: [{ parts: [] }] }, V(p.x, p.y, p.z), n, p.rot, p.s || 1, 0)); gh!.g.matrixWorldNeedsUpdate = true;
  }
  set(decor); void cur;
  return { group, set, live: setLive, ghost, dispose() { endLive(); for (const k of Object.keys(layer)) clear(k); made.clear(); if (gh) group.remove(gh.g); gh = null; } };
}
/** Tek süs (tepsi, simge, elde tutulan). Geometri ve malzeme paylaşılır: dispose etme. */
export function createTopping(id: string, ghost = false): THREE.Object3D {
  const t = topping(id), v = t.variants[0], g = new THREE.Group(); for (const p of v.parts) { const m = new THREE.Mesh(p.g, p.m(ghost)); m.castShadow = m.receiveShadow = p.shadow !== false; if (v.pose) { m.matrixAutoUpdate = false; m.matrix.copy(v.pose); } g.add(m); }
  if (t.tints && v.parts[0]) { const m = g.children[0] as THREE.Mesh, im = new THREE.InstancedMesh(m.geometry, m.material, id === 'sprinkles' ? 5 : 1); for (let i = 0; i < im.count; i++) { im.setMatrixAt(i, new THREE.Matrix4().makeRotationY(i * 1.3).setPosition(i ? Math.cos(i * 1.57) * 0.0052 : 0, 0, i ? Math.sin(i * 1.57) * 0.0052 : 0)); im.setColorAt(i, new THREE.Color(t.tints[i % t.tints.length])); } im.castShadow = im.receiveShadow = true; g.remove(m); g.add(im); } return g;
}
