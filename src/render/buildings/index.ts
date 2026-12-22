// BİNALAR — sim.structures içindeki isBuilding yapıları tek BatchedMesh ile çizer (1 çağrı + gölge), bayraklar 1 InstancedMesh.
import * as THREE from 'three';
import { BUILDINGS, FLOOR_H, FOOTPRINT, toLocal } from '../../core/layout';
import { FACTION } from '../../core/defs';
import { clamp, hash2 } from '../../core/rng';
import type { BuildingType, MapData, SimEvent, SimView, Structure } from '../../core/types';
import { env, type FrameCtx, type Quality, type RenderModule } from '../shared/env';
import { GeoBuilder } from '../shared/geo';
import { uberMaterial } from '../shared/worldfx';
import { buildModel, type Model, type Site } from './models';
import { palette } from './palettes';
import { MAX_BITE, MAX_REV, ROW, T_BITE, T_PAL, T_REV, buildingMaterials, type BldUniforms } from './shader';

const CUT_TIME = 0.35, COLLAPSE_TIME = 1.8, CUT_H = 1.2, MAX_PTS = 64;
const cache = new Map<string, Model>();
const model = (t: BuildingType, v: number): Model => { const k = `${t}${v}`; let m = cache.get(k); if (!m) cache.set(k, m = buildModel(t, v)); return m; };
const ease = (t: number) => t * t * (3 - 2 * t);

interface Bld {
  s: Structure; type: BuildingType; m: Model; id: number; inner: number; ruin: number; row: number; rrow: number;
  dmg: number; col: number; cut: number; cutF: number; ghost: number; hover: number; open: number; vis: number; visT: number; flag: number;
  hits: Site[]; cs: number; sn: number; lit: number; mainOn: boolean; innerOn: boolean; ruinOn: boolean; flagKey: number; flagPlayer: number;
}

export class BuildingsRenderer implements RenderModule {
  private scene!: THREE.Scene; private mesh: THREE.BatchedMesh | null = null; private flags: THREE.InstancedMesh | null = null;
  private data!: Float32Array; private tex!: THREE.DataTexture; private u!: BldUniforms; private mats: THREE.Material[] = [];
  private list: Bld[] = []; private byId = new Map<number, Bld>(); private dirty = false; private hoverId = -1; private hoverFloor = -1;
  private pts = new Float32Array(MAX_PTS * 4); private nPts = 0; private night = 0; private frame = 0; private map!: MapData;
  private _m = new THREE.Matrix4(); private _q = new THREE.Quaternion(); private _p = new THREE.Vector3(); private _s = new THREE.Vector3(1, 1, 1); private _c = new THREE.Color(); private _up = new THREE.Vector3(0, 1, 0); private _own = new Float32Array(8 * 4);

  init(scene: THREE.Scene, map: MapData, sim: SimView): void {
    this.dispose(); this.scene = scene; this.map = map; const ss = sim.structures.filter(s => s.isBuilding); if (!ss.length) return;
    this.night = map.time === 'night' ? 1 : map.time === 'dusk' ? 0.55 : 0;
    const plan = ss.map(s => { const type = (BUILDINGS as string[]).includes(s.type) ? s.type as BuildingType : 'house_a'; return { s, type, v: hash2(Math.floor(s.seed * 1e6), 17, 3) < 0.5 ? 0 : 1 }; });
    const uniq = new Map<string, { m: Model; g: number; n: number; r: number }>(); let nv = 0, ni = 0;
    for (const p of plan) { const k = p.type + p.v; if (!uniq.has(k)) { const m = model(p.type, p.v); uniq.set(k, { m, g: -1, n: -1, r: -1 }); for (const g of [m.geo, m.inner, m.ruin]) { nv += g.attributes.position.count; ni += g.index!.count; } } }
    const cap = ss.length * 2; /* veri satırı: bina başına sağlam+yıkıntı */ this.data = new Float32Array(ROW * cap * 4); this.tex = new THREE.DataTexture(this.data, ROW, cap, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    this.u = { uBD: { value: this.tex }, uBSnow: { value: map.biome === 'winter' ? 0.85 : 0 }, uNight: { value: this.night } };
    const { main, depth } = buildingMaterials(this.u); this.mats = [main, depth];
    const mesh = this.mesh = new THREE.BatchedMesh(ss.length * 3, nv, ni, main); mesh.name = 'buildings'; mesh.customDepthMaterial = depth; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    for (const e of uniq.values()) { e.g = mesh.addGeometry(e.m.geo); e.n = mesh.addGeometry(e.m.inner); e.r = mesh.addGeometry(e.m.ruin); }
    for (const p of plan) {
      const e = uniq.get(p.type + p.v)!, s = p.s, k3 = this.list.length, id = mesh.addInstance(e.g), inner = mesh.addInstance(e.n), ruin = mesh.addInstance(e.r);   // sıra sabit: shader satırı id/3'ten bulur
      this._m.compose(this._p.set(s.x, s.y, s.z), this._q.setFromAxisAngle(this._up, -s.yaw), this._s.set(1, 1, 1)); mesh.setMatrixAt(id, this._m); mesh.setMatrixAt(inner, this._m); mesh.setMatrixAt(ruin, this._m); mesh.setVisibleAt(ruin, false); mesh.setVisibleAt(inner, false);
      const b: Bld = { s, type: p.type, m: e.m, id, inner, ruin, row: k3 * 2, rrow: k3 * 2 + 1, dmg: s.damage, col: s.alive ? 0 : 1, cut: 0, cutF: e.m.floors - 1, ghost: 0, hover: 0, open: s.garrison.length ? 1 : 0, vis: 0, visT: 0, flag: 0, hits: [], cs: Math.cos(s.yaw), sn: Math.sin(s.yaw), lit: 0, mainOn: true, innerOn: false, ruinOn: false, flagKey: NaN, flagPlayer: -2 };
      const pal = palette(p.type, map.biome, s.seed), j = 0.94 + 0.12 * hash2(s.id, 5, 5);
      for (const r of [b.row, b.rrow]) { this.set(r, T_PAL, 1, 1, 1, 0); pal.forEach((c, i) => { this._c.set(c); const k = i === 0 || i === 4 ? j : 1; this.set(r, T_PAL + 1 + i, this._c.r * k, this._c.g * k, this._c.b * k, 0); }); this.set(r, 2, e.m.hw, e.m.hd, e.m.roofY, 0); }
      this.list.push(b); this.byId.set(s.id, b);
    }
    scene.add(mesh); this.makeFlags(ss.length);
  }
  private makeFlags(n: number): void {
    const g = new GeoBuilder(); g.cyl(0.035, 0.045, 2.7, 5, 0, 1.35, 0, { c: 0x3b3c3c, rough: 0.6 }).ball(0.07, 0, 0, 2.74, 0, { c: 0x8c8a82 });
    const cloth = new THREE.PlaneGeometry(1.45, 0.82, 9, 3).translate(0.76, 2.24, 0); { const P = cloth.attributes.position; for (let i = 0; i < P.count; i++) { const k = P.getX(i) / 1.45; P.setY(i, 2.24 + (P.getY(i) - 2.24) * (1 - 0.42 * k)); } } g.add(cloth, 0, 0, 0, { c: 0xffffff, rough: 0.9, paint: 1 });
    const mat = uberMaterial({ grime: 0.25, weather: false, key: 'bldflag', params: { side: THREE.DoubleSide }, vertMain: `float fk = aMat.w * clamp(position.x / 1.45, 0., 1.); vec2 ip = instanceMatrix[3].xz; float ft = uTime * (3.2 + 3. * uWind.z) + ip.x * 1.7 + ip.y;
transformed.z += fk * (.16 + .12 * uWind.z) * sin(ft - position.x * 5.2); transformed.y += fk * (.06 * sin(ft * .8 - position.x * 3.) - .3 * (1. - uWind.z)); vColor.rgb = mix(color, instanceColor.rgb * (.86 + .14 * sin(ft - position.x * 5.2 + 1.2)), aMat.w);` });
    const f = this.flags = new THREE.InstancedMesh(g.build(), mat, n); f.name = 'building-flags'; f.castShadow = true; f.frustumCulled = false; this.mats.push(mat); this._m.makeScale(0, 0, 0); for (let i = 0; i < n; i++) { f.setMatrixAt(i, this._m); f.setColorAt(i, this._c.set(0xffffff)); } f.count = n; this.scene.add(f);
  }
  private set(row: number, i: number, x: number, y: number, z: number, w: number): void { const d = this.data, k = (row * ROW + i) * 4; x = Math.fround(x); y = Math.fround(y); z = Math.fround(z); w = Math.fround(w); if (d[k] !== x || d[k + 1] !== y || d[k + 2] !== z || d[k + 3] !== w) { d[k] = x; d[k + 1] = y; d[k + 2] = z; d[k + 3] = w; this.dirty = true; } }

  /** Fareyle üzerine gelinen yapı (-1: yok). floor verilirse o kat açılır, verilmezse en üst dolu/üst kat. */
  setHover(structureId: number, floor = -1): void { this.hoverId = structureId; this.hoverFloor = floor; }
  /** Bina arkasında kalan birimler: [x,y,z,yarıçap]*count (dünya). Kamera–nokta hattını kapatan duvarlar dither ile incelir. */
  setRevealPoints(pts: Float32Array, count: number): void { const n = Math.min(count, MAX_PTS); this.pts.set(pts.subarray(0, n * 4)); this.nPts = n; }
  /** Yıkılmış bina molozunun zemine göre görsel yüksekliği (m); moloz yoksa 0. Yıkıntıda yürüyen birimleri kaldırmak için. */
  rubbleHeightAt(x: number, z: number): number {
    for (let i = 0; i < this.list.length; i++) { const b = this.list[i]; if (b.col <= 0) continue; const dx = x - b.s.x, dz = z - b.s.z, M = b.m.mound; if (dx * dx + dz * dz > (M.w * M.w + M.d * M.d) / 4) continue;
      const u = ((dx * b.cs + dz * b.sn) / M.w + 0.5) * M.nx, v = ((-dx * b.sn + dz * b.cs) / M.d + 0.5) * M.nz; if (u < 0 || v < 0 || u >= M.nx || v >= M.nz) continue; const i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0, k = j0 * (M.nx + 1) + i0, h = M.h;
      return Math.max(0, (h[k] * (1 - fu) + h[k + 1] * fu) * (1 - fv) + (h[k + M.nx + 1] * (1 - fu) + h[k + M.nx + 2] * fu) * fv) * b.col; }
    return 0;
  }
  /** 0..1 cutaway miktarı; açık kat indeksi (UI/overlay için). */
  cutState(structureId: number): { amount: number; floor: number } | null { const b = this.byId.get(structureId); return b ? { amount: ease(b.cut), floor: Math.round(b.cutF) } : null; }

  update(ctx: FrameCtx): void {
    const mesh = this.mesh; if (!mesh) return; const vis = !ctx.underground; mesh.visible = vis; if (this.flags) this.flags.visible = vis; if (!vis) return;
    this.frame++; const dt = ctx.dt, sim = ctx.sim, fog = ctx.reveal ? null : sim.fog(ctx.viewer), N = this.map.size, cam = ctx.camera.position;
    for (let bi = 0; bi < this.list.length; bi++) {
      const b = this.list[bi], s = b.s, m = b.m;
      // çöküş
      if (!s.alive) { if (b.col < 1) b.col = Math.min(1, b.col + ctx.simDt / COLLAPSE_TIME); } else b.col = 0;
      const mainOn = b.col < 1, ruinOn = b.col > 0; if (mainOn !== b.mainOn) { mesh.setVisibleAt(b.id, mainOn); b.mainOn = mainOn; } if (ruinOn !== b.ruinOn) { mesh.setVisibleAt(b.ruin, ruinOn); b.ruinOn = ruinOn; }
      const dT = s.alive ? s.damage : 1; b.dmg += (dT - b.dmg) * Math.min(1, dt * 9); if (Math.abs(dT - b.dmg) < 0.002) b.dmg = dT;
      // garnizon → kesit
      let want = 0, top = -1, roof = 0; const slots = FOOTPRINT[b.type].slots; let nOwn = 0;
      if (s.alive) for (let i = 0; i < s.garrison.length; i++) { const un = sim.unit(s.garrison[i]); if (!un || !(un.player === ctx.viewer || ctx.reveal || sim.visible(ctx.viewer, un))) continue; const sl = slots[un.slot]; if (sl ? sl.kind === 'roof' : un.y - s.y > m.floors * FLOOR_H - 0.5) { roof = 1; continue; } want = 1; const f = clamp(Math.floor(((sl ? sl.y : un.y - s.y) + 0.3) / FLOOR_H), 0, m.floors - 1); if (f > top) top = f; }
      const hov = s.id === this.hoverId && s.alive; if (hov) { want = 1; if (this.hoverFloor >= 0) top = Math.min(this.hoverFloor, m.floors - 1); else if (top < 0) top = m.floors - 1; }
      if (s.garrison.length) b.open = 1; if (!s.alive) want = 0;
      b.cut = clamp(b.cut + (want ? dt : -dt) / CUT_TIME, 0, 1); if (top >= 0) { if (b.cut < 0.05) b.cutF = top; else b.cutF += clamp(top - b.cutF, -dt * 6, dt * 6); }
      b.ghost += ((roof && !hov ? 0.3 : 0) - b.ghost) * Math.min(1, dt * 8); b.hover += ((hov ? 1 : 0) - b.hover) * Math.min(1, dt * 12); if (b.hover < 0.004) b.hover = 0;
      const e = ease(b.cut), floorCut = b.cutF * FLOOR_H + CUT_H, cutY = m.top + 1 + (floorCut - m.top - 1) * e;
      // savaş sisi: bina bütün olarak görünür/karanlık okunur
      if (fog) { if ((this.frame + bi) % 8 === 0) { let v = 0; for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, lx = clamp(Math.cos(a) * 1.5, -1, 1) * (m.hw + 1.4), lz = clamp(Math.sin(a) * 1.5, -1, 1) * (m.hd + 1.4), x = Math.floor(s.x + lx * b.cs - lz * b.sn), z = Math.floor(s.z + lx * b.sn + lz * b.cs); if (x >= 0 && z >= 0 && x < N && z < N && fog[z * N + x] === 2) v++; } b.visT = clamp(v / 4, 0, 1); if (want && !hov) b.visT = 1; } } else b.visT = 1;
      b.vis += (b.visT - b.vis) * Math.min(1, dt * 5);
      // ışıklar
      const busy = b.type === 'warehouse' || b.type === 'barn' ? 0.12 : 0.42; let lit = this.night * busy * (b.dmg > 0.55 ? 0.25 : 1) * (s.garrison.length ? 0.4 : 1); const since = ctx.time - s.lastHit; if (since >= 0 && since < 0.7 && hash2(Math.floor(ctx.time * 22), s.id, 1) < 0.5) lit = 0;
      // satırlar
      this.set(b.row, 0, b.dmg, cutY, e, b.col < 1 ? b.col : 1); this.set(b.row, 1, 0, s.seed, lit, b.open); this.set(b.row, 2, m.hw, m.hd, m.roofY, fog ? b.vis : 0);
      const innerOn = mainOn && (e > 0.001 || b.dmg > 0.19 || b.hits.length > 0 || b.col > 0); if (innerOn !== b.innerOn) { mesh.setVisibleAt(b.inner, innerOn); b.innerOn = innerOn; }
      let nb = 0; if (mainOn) for (let i = 0; i < m.sites.length + b.hits.length && nb < MAX_BITE; i++) { const st = i < m.sites.length ? m.sites[i] : b.hits[i - m.sites.length]; if (b.dmg <= st.t) continue; const g = st.t < 0 ? 1 : 0.6 + 0.4 * clamp((b.dmg - st.t) / 0.28, 0, 1); this.set(b.row, T_BITE + nb++, st.x, st.y, st.z, st.r * g); }
      // kamera–birim hattı
      let nr = 0; if (mainOn) {
        if (e > 0.01) for (let i = 0; i < s.garrison.length && nOwn < 8; i++) { const un = sim.unit(s.garrison[i]); if (!un || (un.player !== ctx.viewer && !ctx.reveal) || un.y - s.y > floorCut - CUT_H - 0.6) continue; const k = nOwn++ * 4; this._own[k] = un.x; this._own[k + 1] = un.y + 0.95; this._own[k + 2] = un.z; this._own[k + 3] = 1.15 * e; }
        for (let i = 0; i < nOwn && nr < MAX_REV; i++) nr = this.reveal(b, cam, this._own, i, nr); for (let i = 0; i < this.nPts && nr < MAX_REV; i++) nr = this.reveal(b, cam, this.pts, i, nr);
      }
      this.set(b.row, 3, nb, nr, b.ghost < 0.01 ? 0 : b.ghost, b.hover);
      if (ruinOn) { this.set(b.rrow, 0, 1, 99, 0, b.col); this.set(b.rrow, 1, 1, s.seed, 0, 1); this.set(b.rrow, 2, m.hw, m.hd, m.roofY, fog ? b.vis : 0); this.set(b.rrow, 3, 0, 0, 0, 0); }
      this.flag(bi, b, ctx, cutY, e);
    }
    if (this.dirty) { this.tex.needsUpdate = true; this.dirty = false; }
  }
  private reveal(b: Bld, cam: THREE.Vector3, P: Float32Array, i: number, n: number): number {
    const k = i * 4, r = P[k + 3], s = b.s, m = b.m; if (r <= 0.02) return n; const px = P[k] - s.x, pz = P[k + 2] - s.z, cx = cam.x - s.x, cz = cam.z - s.z;
    const lx = px * b.cs + pz * b.sn, lz = -px * b.sn + pz * b.cs, ly = P[k + 1] - s.y, ax = cx * b.cs + cz * b.sn, az = -cx * b.sn + cz * b.cs, ay = cam.y - s.y; let t0 = 0, t1 = 1;
    for (let a = 0; a < 3; a++) { const o = a === 0 ? lx : a === 1 ? ly : lz, d = (a === 0 ? ax : a === 1 ? ay : az) - o, hi = (a === 0 ? m.hw + 1.2 : a === 1 ? m.top : m.hd + 1.2) + r * 0.5, lo = a === 1 ? -0.5 : -hi; if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) return n; continue; } let u = (lo - o) / d, v = (hi - o) / d; if (u > v) { const t = u; u = v; v = t; } if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 > t1) return n; }
    this.set(b.row, T_REV + n, P[k], P[k + 1], P[k + 2], r); return n + 1;
  }
  private flag(i: number, b: Bld, ctx: FrameCtx, cutY: number, e: number): void {
    const f = this.flags!, s = b.s, show = s.alive && s.player >= 0 && (ctx.reveal || ctx.sim.structureVisible(ctx.viewer, s)) ? 1 : 0; b.flag = clamp(b.flag + (show ? ctx.dt : -ctx.dt) * 3, 0, 1);
    const w = env.uWind.value, yaw = Math.atan2(-w.y, w.x), y = Math.min(b.m.flag[1], cutY - 0.35), key = b.flag * 1000 + y * 7.13 + yaw * 0.37; if (key === b.flagKey && s.player === b.flagPlayer) return; b.flagKey = key;
    const [lx, , lz] = b.m.flag, k = b.flag; this._m.compose(this._p.set(s.x + lx * b.cs - lz * b.sn, s.y + y, s.z + lx * b.sn + lz * b.cs), this._q.setFromAxisAngle(this._up, yaw), this._s.set(k, k, k)); f.setMatrixAt(i, this._m); f.instanceMatrix.needsUpdate = true;
    if (s.player >= 0 && s.player !== b.flagPlayer) { const p = ctx.sim.players[s.player]; f.setColorAt(i, this._c.set(p?.color ?? (s.faction ? FACTION[s.faction].color : '#cccccc'))); f.instanceColor!.needsUpdate = true; } b.flagPlayer = s.player;
  }
  onEvent(e: SimEvent, _ctx: FrameCtx): void {
    if (e.t === 'collapse') { const b = this.byId.get(e.structure); if (b && b.col === 0 && !b.s.alive) b.col = 0.001; }
    else if (e.t === 'structHit' && e.big) {
      const b = this.byId.get(e.structure); if (!b) return; const l = toLocal(b.s.x, b.s.z, b.s.yaw, e.x, e.z), m = b.m; let y = clamp(e.y - b.s.y, 0.5, m.top - 1), x = clamp(l.x, -m.hw, m.hw), z = clamp(l.z, -m.hd, m.hd); if (y < m.roofY - 0.2) { if (m.hw - Math.abs(x) < m.hd - Math.abs(z)) x = Math.sign(x || 1) * (m.hw - 0.12); else z = Math.sign(z || 1) * (m.hd - 0.12); }
      for (const h of b.hits) if (Math.hypot(h.x - x, h.y - y, h.z - z) < 1.1) { h.r = Math.min(1.7, h.r + 0.16); return; }
      if (b.hits.length >= MAX_BITE - m.sites.length) b.hits.shift(); b.hits.push({ x, y, z, r: 0.62 + 0.3 * hash2(Math.floor(e.x * 9), Math.floor(e.z * 9), 4), t: -1 });
    }
  }
  setQuality(_q: Quality): void { /* tek çağrı; kalite düşüşünde gölge ışığı atmosfer modülünde ayarlanır */ }
  dispose(): void { if (this.mesh) { this.scene.remove(this.mesh); this.mesh.dispose(); this.mesh = null; } if (this.flags) { this.scene.remove(this.flags); this.flags.geometry.dispose(); this.flags.dispose(); this.flags = null; } this.tex?.dispose(); for (const m of this.mats) m.dispose(); this.mats = []; this.list = []; this.byId.clear(); this.nPts = 0; this.hoverId = -1; }
}
