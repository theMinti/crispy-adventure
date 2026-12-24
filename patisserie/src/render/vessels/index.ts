import * as THREE from 'three';
import { lathe, merge, mesh, rbox, tint } from '../shared/geo';
import { clamp, damp, hash, smooth } from '../../core/rng';
import type { ToolId, VesselKind } from '../../core/types';
import type { MixerModel, Vessel, VesselContents } from '../contracts';
import type { Ctx } from '../shared/env';
import { buildVessel } from './shapes';
import { colorOf, compose, lookOf, newStyle, type Entry, type Style } from './compose';
import { ING } from '../../data/ingredients';
import { MixSim } from './sim';
import { bandGeometry, discGeometry, filmMaterial, lumpDepth, lumpMaterial, makeUniforms, PROF, surfaceMaterial, type Uniforms } from './surface';
import { PieceSet, type Field, type Piece } from './pieces';
import { buildMixer } from './mixer';
/** Sözleşmenin üstüne: takım türü (iz biçimi), takım kalkınca kalan tepe, karışım rengi/kıvamı (fx, dökme animasyonu için) */
export interface VesselX extends Vessel { setTool(t: ToolId | null, mech?: boolean): void; lift(x: number, z: number): void; readonly style: Style; readonly uniforms: Uniforms; readonly radius: number; hook: number; /** tıklanabilir gövde */ meshes: THREE.Mesh[]; dispose(): void }
let DISC: THREE.BufferGeometry | null = null, BAND: THREE.BufferGeometry | null = null, BALL: THREE.BufferGeometry | null = null, SPAT: THREE.BufferGeometry | null = null, HAND: THREE.Material | null = null;
/** El spatulası: ucu orijinde, sap +y; vişne silikon + meşe */
function spatula() { if (!SPAT) { const strip = (g: THREE.BufferGeometry) => { g.deleteAttribute('uv'); return g; }; const head = rbox(0.046, 0.078, 0.009, 0.0042, 4).translate(0, 0.036, 0), p = head.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = clamp(y / 0.075), x = p.getX(i); p.setZ(i, p.getZ(i) * (0.45 + 0.75 * t)); p.setY(i, y - (x > 0 ? 0 : 0.010 * (1 - t) * Math.pow(-x / 0.023, 2)) * -1); p.setX(i, x * (1 - 0.28 * smooth(0.65, 1, t))); } head.computeVertexNormals(); SPAT = merge([strip(tint(head, '#d6233f')), strip(tint(lathe([[0, 0.066], [0.0085, 0.067], [0.0095, 0.072], [0.0078, 0.09], [0.0066, 0.12], [0.0076, 0.2], [0.0088, 0.262], [0.0080, 0.274], [0, 0.279]], 20), '#b98552'))]); } return SPAT; }
const TAU = Math.PI * 2, wrap = (a: number) => a - TAU * Math.round(a / TAU);
interface Heap { x: number; z: number; a: number; h: number }
export function createVessel(kind: VesselKind): VesselX {
  const body = buildVessel(kind, PROF), { group, inner } = body, sim = new MixSim(inner.max * 1.05, 224), U = makeUniforms(sim, inner.prof, inner.y0, inner.y1), ballU: Uniforms = { uBall: { value: new THREE.Vector4(0.05, 0, 0, 0) }, uBallW: { value: new THREE.Vector3(3.1, 1.7, 5.2) } };
  const surfM = surfaceMaterial(U), surf = mesh((DISC ??= discGeometry()), surfM, false, true), film = mesh((BAND ??= bandGeometry()), filmMaterial(U), false, true), ball = mesh((BALL ??= new THREE.SphereGeometry(1, 72, 48)), lumpMaterial(U, ballU), true, true);
  surf.name = film.name = ball.name = 'vessel:mix'; for (const m of [surf, film, ball]) { m.frustumCulled = false; m.visible = false; group.add(m); } surf.renderOrder = 1;
  ball.customDepthMaterial = lumpDepth(ballU); const spat = mesh(spatula(), (HAND ??= new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3 }))); spat.visible = false; group.add(spat);
  const entries = new Map<string, Entry>(), sets = new Map<string, PieceSet>(), setList: PieceSet[] = [], style = newStyle(); let list: Entry[] = [], C: VesselContents = { items: [], homog: 0, air: 0, gluten: 0, over: 0, heat: 0, boil: 0 };
  let homog = 0, pendK = 0, pre = false, active = 0, level = inner.y0, target = inner.y0, heaps: Heap[] = [], filmTop = 0, spin = 0, lastA = 0, lastR = 0, stirred = 9, tool: ToolId | null = null, mech = false, sp = { x: 0, z: 0, t: 9 }, ballK = 0, ballX = 0, ballZ = 0, ballRot = 0, time = 0, spatA = 0, vol = 0, sig = -1;
  const floorAt = (r: number) => { const p = inner.prof; let i = 0; while (i < PROF - 2 && p[i + 1] < r) i++; const t = clamp((r - p[i]) / Math.max(1e-6, p[i + 1] - p[i])); return inner.y0 + ((i + t) / (PROF - 1)) * (inner.y1 - inner.y0); };
  const heapAt = (x: number, z: number) => { let h = 0; for (const o of heaps) h += o.h * Math.exp(-((x - o.x) ** 2 + (z - o.z) ** 2) / (o.a * o.a)); return h; };
  const field: Field = { level, rad: y => inner.r(Math.min(inner.y1, Math.max(inner.y0, y))), floor: floorAt, surf: (x, z) => level + heapAt(x, z) };
  const slot = (id: string, n: number, rad: number) => { const a = n * 2.39996 + 0.7 + (hash(id) % 100) * 0.004; return { x: Math.cos(a) * rad * 0.46, z: Math.sin(a) * rad * 0.46 }; };
  const effHomog = (c: VesselContents) => Math.max(c.homog, c.heat > 0.3 ? smooth(0.3, 1, c.heat) * 0.97 : 0);
  const solidOf = (e: Entry) => { const p = e.look.piece; if (!p) return 0; const melt = smooth(0.06, 0.62, C.heat); if (p.shape === 'yolk') return 1 - smooth(0.04, 0.2, e.inc); if (e.id === 'choc-chips') return 1 - melt; if (p.keep) return 1; if (p.shape === 'chunk') return style.dough > 0.3 ? 1 : 1 - Math.max(smooth(0.2, 0.92, e.inc), melt); return 1 - Math.max(smooth(0.05, 0.6, e.inc), e.id === 'butter' ? melt : melt * 0.8); };
  function reset() { entries.clear(); for (const s of setList) { s.list.length = 0; s.mesh.count = 0; } heaps = []; sim.reset(); homog = 0; pendK = 0; filmTop = 0; ballK = 0; pre = true; }
  function pour(e: Entry, dg: number, idx: number) {
    const l = e.look, dry = l.body > 0.9 && !l.piece && !l.fat ? 1 : 0, rad = Math.max(0.03, inner.r(target)), s0 = slot(e.id, idx, rad), hit = sp.t < 1.2, x = hit ? sp.x + s0.x * 0.4 : s0.x, z = hit ? sp.z + s0.z * 0.4 : s0.z;
    if (l.piece) { let s = sets.get(e.id); if (!s) { s = new PieceSet(e.id, hash(e.id)); sets.set(e.id, s); setList.push(s); group.add(s.mesh); } field.level = level; s.spawn(s.want(e.g), field, setList, x, z, l.piece.shape === 'yolk' ? 0.5 : 0.92); if (l.piece.shape !== 'yolk') { if (e.solid > 0.9) return; } }
    const egg = e.id === 'egg', V = ((egg ? dg * 0.66 : dg) / l.rho) * 1e-6, keep = dry || l.body > 0.7 ? 0.5 : 0.35, Vt = Math.max(V, (e.g / l.rho) * 1e-6 * 0.5), a = clamp(Math.cbrt(Vt / (dry ? 1.25 : 0.7)), 0.011, rad * (dry ? 0.6 : 0.7)), h = Math.min((V * keep) / (Math.PI * a * a), dry ? 0.05 : l.body > 0.4 ? 0.02 : 0.004);
    const color = egg ? colorOf('egg-white', true) : colorOf(e.id); sim.deps.push({ x, z, a, h, color, dry: dry ? (l.body < 1 ? 0.97 : 1) : 0, body: l.body }); if (l.body > 0.5) { const o = heaps.find(q => Math.hypot(q.x - x, q.z - z) < 0.008); if (o) { const v = o.h * o.a * o.a + h * a * a; o.a = Math.max(o.a, a); o.h = v / (o.a * o.a); } else heaps.push({ x, z, a, h }); }
  }
  const V: VesselX = {
    group, kind, style, uniforms: U, radius: inner.max, hook: 0, meshes: body.meshes, surfaceY: () => level + heapAt(0, 0),
    setTool(t, m = false) { tool = t; mech = m; },
    setContents(c) {
      let sg = c.homog + c.air * 7.1 + c.heat * 31.7 + c.gluten * 101.3 + c.over * 311.9 + c.boil * 0.013 + (c.scorched ?? 0) * 0.17 + c.items.length * 1009; for (let i = 0; i < c.items.length; i++) sg += c.items[i].g * (1 + i * 0.37); if (sg === sig && c.goal === C.goal && c.items[0]?.ing === C.items[0]?.ing) { C = c; return; } sig = sg; // değişmeyen karışım benzetimi uyandırmaz
      C = c; const g = new Map<string, number>(); let tot = 0; for (const i of c.items) { if (i.g > 0 && ING[i.ing]) { g.set(i.ing, (g.get(i.ing) ?? 0) + i.g); tot += i.g; } }
      let old = 0, gone = false; for (const e of entries.values()) { old += e.g; if (!g.has(e.id)) gone = true; } if (gone || tot < old * 0.6 || (!entries.size && tot > 0 && c.homog + c.heat > 0.02)) reset();
      const h = clamp(effHomog(c)), fresh = pre, added: [Entry, number][] = []; if (h > homog && !fresh) { const k = h >= 0.995 ? 1 : (h - homog) / (1 - homog); pendK = 1 - (1 - pendK) * (1 - k); for (const e of entries.values()) e.inc = 1 - (1 - e.inc) * (1 - k); }
      for (const [id, q] of g) { let e = entries.get(id); if (!e) { e = { id, g: 0, inc: fresh ? h : 0, solid: 1, look: lookOf(id), ing: ING[id] }; entries.set(id, e); } const d = q - e.g; if (Math.abs(d) > 0.005) { if (d > 0) { if (!fresh) e.inc = (e.inc * e.g) / q; added.push([e, d]); } e.g = q; } }
      list = [...entries.values()]; if (fresh) for (const e of list) e.inc = h; homog = h; compose(list, c, style); for (const e of list) e.solid = solidOf(e); compose(list, c, style); target = inner.level(Math.min(style.fluid, inner.volume(inner.y1 - 0.004))); if (fresh || !old) level = Math.max(inner.y0, target);
      for (const [e, d] of added) pour(e, d, list.indexOf(e)); active = 2.2;
    },
    stir(angle, r, speed) {
      const R = Math.max(0.03, inner.r(level)), rr = Math.min(r > 0.15 ? r * R : r, R * 0.92), s = clamp(speed); if (s <= 0) { stirred = 9; return; } const w = tool === 'whisk' ? 0.024 : tool === 'hook' ? 0.012 : tool === 'paddle' ? 0.017 : 0.013;
      if (stirred > 0.3) { lastA = angle; lastR = rr; } let da = wrap(angle - lastA); const n = Math.min(4, 1 + Math.floor(Math.abs(da) / 0.4)); for (let i = 0; i < n; i++) { const a0 = lastA + (da * i) / n, a1 = lastA + (da * (i + 1)) / n, r0 = lastR + ((rr - lastR) * i) / n, r1 = lastR + ((rr - lastR) * (i + 1)) / n, seg = { ax: Math.cos(a0) * r0, az: Math.sin(a0) * r0, bx: Math.cos(a1) * r1, bz: Math.sin(a1) * r1, w, wires: tool === 'whisk' ? 1 : 0, f: 0.35 + 0.65 * s }; sim.segs.push(seg); for (const p of setList) p.push(seg.ax, seg.az, seg.bx, seg.bz, w); }
      if (sim.segs.length > 12) sim.segs.splice(0, sim.segs.length - 12); spin += (Math.sign(da) * s - spin) * 0.1; lastA = angle; lastR = rr; stirred = 0; active = 2.2; if (homog > 0.9) for (const e of list) e.inc += (homog - e.inc) * 0.04;
    },
    splash(x, z, amount) { const k = clamp(amount), R = inner.r(level) * 0.9, q = Math.hypot(x, z); if (q > R) { x *= R / q; z *= R / q; } sp = { x, z, t: 0 }; if (k > 0 && sim.deps.length < 24) { sim.deps.push({ x, z, a: 0.008 + 0.006 * k, h: -0.0022 * k, color: null, dry: -1, body: 0 }); active = 2.2; } },
    lift(x, z) { const s = style.stiff * smooth(0.3, 0.7, homog); if (s < 0.3 || !list.length) return; for (let i = 0; i < 4; i++) sim.deps.push({ x: x + i * i * 0.0011 * (1.15 - s), z: z + i * 0.0006, a: 0.021 - i * 0.0052, h: 0.0062 * s, color: null, dry: -1, body: 1 }); active = 2.2; },
    update(ctx: Ctx) {
      const dt = Math.min(ctx.dt, 0.1); time += dt; sp.t += dt; stirred += dt; if (stirred > 0.25) spin = damp(spin, 0, 1.6, dt);
      if (active > 0 || pre) { compose(list, C, style); for (const e of list) e.solid = solidOf(e); }
      const doughy = smooth(0.35, 0.8, style.dough), bk = smooth(0.28, 0.6, C.gluten) * doughy; ballK = pre ? bk : damp(ballK, bk, 4, dt); vol = Math.min(style.fluid, inner.volume(inner.y1 - 0.004)); let held = 0; for (const h of heaps) held += Math.PI * h.a * h.a * h.h;
      target = inner.level(Math.max(0, (vol - Math.min(held, vol * 0.5)) * (1 - ballK * 0.99))); level = pre ? target : damp(level, target, 6, dt); field.level = level; const rad = inner.r(level);
      U.uLevel.value = level; U.uRad.value = rad; (U.uMix.value as THREE.Color).copy(style.color); (U.uDry.value as THREE.Color).copy(style.dry); U.uGrain.value = style.grain; U.uHomog.value = homog; U.uAir.value = C.air; U.uOver.value = smooth(0.6, 1.05, C.over) * smooth(0.3, 0.8, homog) * (1 - 0.6 * doughy); U.uBoil.value = clamp(C.boil); U.uStiff.value = style.stiff; U.uGloss.value = style.gloss; U.uClear.value = style.clear; U.uScorch.value = clamp(C.scorched ?? 0); U.uSpin.value = spin * smooth(0.02, 0.2, homog + 0.05); U.uChoc.value = clamp(style.choc * 1.6); U.uSss.value = 1 - style.choc; U.uShade.value = 1 - 0.12 * clamp((inner.y1 - level) / (inner.y1 - inner.y0));
      U.uClump.value = doughy * smooth(0.25, 0.75, homog) * (1 - 0.75 * smooth(0.1, 0.5, C.gluten)) * 0.9;
      const clear = style.clear > 0.03; if (surfM.transparent !== clear) { surfM.transparent = clear; surfM.needsUpdate = true; } const wet = vol > 1.5e-6 && list.length > 0; surf.visible = wet && ballK < 0.97;
      // ── benzetim adımı
      const o = { rad, k: 0, stiff: style.stiff, follow: homog > 0.97 ? 1 : 0, mix: style.color };
      if (pre) { pre = false; if (homog > 0.03) movePieces(0); if (wet) { sim.run(ctx.renderer, 2 + Math.ceil(sim.deps.length / 6), o); sim.run(ctx.renderer, 12, o); if (homog > 0.02) preroll(ctx, o); } pendK = 0; if (homog > 0.05) for (const p of setList) for (let i = 0; i < 20 * homog; i++) { const a = i * 0.8; p.push(Math.cos(a) * rad * 0.5, Math.sin(a) * rad * 0.5, Math.cos(a + 0.4) * rad * 0.5, Math.sin(a + 0.4) * rad * 0.5, 0.014); } for (const s of setList) { const e = entries.get(s.id); if (e) for (const p of s.list) p.st *= 1 - smooth(0, 0.3, homog); } movePieces(0); if (homog > 0.08) filmTop = level + 0.006 + 0.016 * smooth(0.05, 0.6, homog); }
      else if (active > 0) { active -= dt; if (wet) { o.k = pendK; pendK = 0; const n = Math.max(1, Math.min(4, Math.ceil(sim.segs.length / 3), 4), Math.min(3, Math.ceil(sim.deps.length / 6))); o.k = 1 - Math.pow(1 - o.k, 1 / n); sim.run(ctx.renderer, n, o); } for (const h of heaps) h.h *= (stirred < 0.1 ? 1 - 0.6 * dt : 1); movePieces(dt); }
      const hk = 1 - 0.9 * homog; if (homog > 0.02) for (const h of heaps) h.h = Math.min(h.h, 0.05 * hk); if (homog > 0.97) heaps.length = 0; else if (stirred < 0.1) heaps = heaps.filter(h => h.h > 0.0008);
      if (stirred < 0.1 && homog > 0.04) filmTop = Math.max(filmTop, damp(filmTop || level, level + 0.006 + 0.018 * smooth(0.05, 0.6, homog) * (0.6 + 0.4 * Math.abs(spin)), 0.9, dt)); film.visible = wet && filmTop > level + 0.002 && style.clear < 0.5; (U.uFilm.value as THREE.Vector2).set(level - 0.0025, Math.min(inner.y1 - 0.003, filmTop));
      ball.visible = ballK > 0.02 && wet; if (ball.visible) { const r = Math.cbrt((Math.max(0.16, ballK) * vol * 0.75) / Math.PI / 0.92), lim = Math.max(0, inner.r(inner.y0 + r * 0.8) - r * 1.06); const tx = stirred < 0.2 ? Math.cos(lastA) * Math.min(lim, lastR * 0.7) : ballX, tz = stirred < 0.2 ? Math.sin(lastA) * Math.min(lim, lastR * 0.7) : ballZ; ballX = damp(ballX, tx, 14, dt); ballZ = damp(ballZ, tz, 14, dt); V.hook = damp(V.hook, tool === 'hook' && mech ? 1 : 0.0, 3, dt); if (stirred < 0.2) ballRot += spin * dt * 4; (ballU.uBall.value as THREE.Vector4).set(r, smooth(0.35, 0.95, C.gluten), V.hook, ballRot); ball.position.set(ballX, inner.y0 + r * 0.80 - 0.001, ballZ); ball.rotation.y = -ballRot * 1.6; }
      // ── el spatulası: karıştırırken görünür, bırakınca kabın kenarına yaslanıp kaybolur
      if (!mech) { const on = stirred < 0.6; spatA = damp(spatA, on ? 1 : 0, on ? 14 : 5, dt); spat.visible = spatA > 0.04; if (spat.visible) { const x = Math.cos(lastA) * lastR, z = Math.sin(lastA) * lastR; spat.position.set(x, Math.max(floorAt(lastR) + 0.004, level - 0.014) + (1 - spatA) * 0.12, z); spat.rotation.set(0.30 + 0.28 * Math.sin(lastA), -lastA * 0.25, -0.42 - 0.24 * Math.cos(lastA)); spat.scale.setScalar(0.6 + 0.4 * spatA); } } else spat.visible = false;
    },
    dispose() { sim.dispose(); for (const m of [surf, film, ball]) (m.material as THREE.Material).dispose(); for (const s of setList) s.mesh.dispose(); },
  };
  /** Kayıttan/ortadan başlayan karışım: aynı benzetimi hızlıca çevirip o ana gelir */
  function preroll(ctx: Ctx, o: { rad: number; k: number; stiff: number; follow: number; mix: THREE.Color }) { const n = 12 + Math.round(34 * homog), k = 1 - Math.pow(1 - Math.min(homog, 0.995), 1 / n), wires = tool === 'whisk' || (tool === null && style.foam > 0.6 && C.air > 0.2) ? 1 : 0, w = wires ? 0.024 : 0.014; let a = 0.4; const R = o.rad; for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) { const b = a + 0.3, q = (t: number) => { const r = homog > 0.8 ? R * (0.12 + 0.70 * Math.abs(Math.sin(t * 0.052 + 0.9))) : R * (0.47 + 0.27 * Math.sin(t * 0.31)); return [Math.cos(t) * r, Math.sin(t) * r]; }; const [ax, az] = q(a), [bx, bz] = q(b); sim.segs.push({ ax, az, bx, bz, w, wires, f: 1 }); a = b; } sim.run(ctx.renderer, 1, { ...o, k: homog > 0.97 && i > n * 0.4 ? 1 : k }); } sim.run(ctx.renderer, 3, { ...o, k: 0 }); lastA = a; }
  function movePieces(dt: number) { for (const s of setList) { const e = entries.get(s.id); if (!e) { s.mesh.count = 0; continue; } s.update(field, e.solid, e.inc, dt, melted); } }
  function melted(p: Piece, s: PieceSet) { if (sim.deps.length > 40) return; const yolk = s.shape === 'yolk'; sim.deps.push({ x: p.x, z: p.z, a: p.s * (yolk ? 1.25 : 0.95), h: yolk ? 0.0011 : 0.0007, color: colorOf(s.id === 'egg' ? 'egg-yolk' : s.id, s.shape === 'berry'), dry: 0, body: yolk ? 0.05 : 0.3 }); }
  return V;
}
export function createMixer(): MixerModel { return buildMixer(createVessel('mixer-bowl')); }
