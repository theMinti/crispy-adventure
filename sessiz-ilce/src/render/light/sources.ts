// Işık kaynaklarının defteri: hangi eşya/oda/alev/açıklık şu an ne kadar ışık veriyor? Bu proje için yazıldı.
import * as THREE from 'three';
import { edgeMid, edgeOpaque } from '../../core/grid';
import { E, type LightSrc, type Prop, type Room, type RoomType, type SimView } from '../../core/types';
import { PROPS } from '../../data/props';
import { ITEMS } from '../../data/items';
import { LightGrid, source, type Source } from './grid';

const GRID_ELECTRIC = new Set(['streetlamp', 'gascanopy', 'lampfloor']);           // yalnız şebeke (ya da yakın jeneratör) varken
const STREET = new Set(['streetlamp', 'gascanopy']), FIRE = new Set(['stovewood', 'oven', 'grill', 'b_campfire']), GEN_R = 20;
const ROOM: Partial<Record<RoomType, [number, number]>> = { shop: [0xe9f1ff, 1.05], office: [0xeaf0ff, 0.95], class: [0xeaf0ff, 0.95], ward: [0xe4f2ff, 1.05], storage: [0xffdca8, 0.7], cell: [0xdfe8e0, 0.6], armory: [0xe6eeff, 0.8], workshop: [0xf1f4e6, 0.95], garage: [0xf1f4e6, 0.9], bath: [0xf4f4ea, 0.9], kitchen: [0xffe2b4, 0.95], barn: [0xffc078, 0.6], hall: [0xffd49a, 0.65] };
const c = new THREE.Color();

interface PropEnt { p: Prop; s: Source; elec: boolean; street: boolean; th: number }
interface RoomEnt { r: Room; s: Source[] }
interface SimEnt { s: Source; used: boolean }

export class Sources {
  private props: PropEnt[] = []; private seenProps = 0; private gens: Prop[] = []; private rooms: RoomEnt[] = []; private sims: SimEnt[] = []; private open = new Map<number, Source>(); readonly all: Source[] = [];
  private roomLight = new Set<number>(); private hand: Source; private bounce: Source; private aura: Source; /** göz uyumu ışığının gücü */ auraK = 0; activeFlicker = 0;
  constructor(private g: LightGrid, private sim: SimView) {
    this.scanProps(); const w = sim.world;
    for (const r of w.rooms) { if (!r) continue; const W = r.x1 - r.x0, D = r.z1 - r.z0, nx = Math.max(1, Math.round(W / 7)), nz = Math.max(1, Math.round(D / 7)), [hex, k] = ROOM[r.type] ?? [0xffd8a2, 0.85]; c.setHex(hex); const L: Source[] = [];
      const cw = W / nx, cd = D / nz, R = Math.max(cw, cd) * 0.75 + 3.2; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const s = source(r.x0 + (i + 0.5) * cw, r.z0 + (j + 0.5) * cd, 2.4, R, c, k * (nx * nz > 1 ? 0.75 : 1), { on: false }); L.push(s); this.all.push(s); } this.rooms.push({ r, s: L }); }
    for (const k of w.edges.keys()) this.opening(k);
    c.setHex(0xffffff); this.hand = source(-99, -99, 1.1, 6, c, 1, { on: false, flick: 0.35 }); this.bounce = source(-99, -99, 1, 5, c, 0.2, { on: false, sky: 2 }); this.aura = source(-99, -99, 1, 6, c, 0.1, { on: false, sky: 2 }); this.all.push(this.hand, this.bounce, this.aura);
  }
  private scanProps(): void { const P = this.sim.world.props; for (; this.seenProps < P.length; this.seenProps++) { const p = P[this.seenProps]; if (!p) continue; if (p.kind === 'b_generator') this.gens.push(p); const d = PROPS[p.kind]?.light; if (!d) continue; c.setHex(d.col);
    const s = source(p.x, p.z, d.y, d.r, c, d.k * (STREET.has(p.kind) ? 0.95 : 1), { on: false, flick: FIRE.has(p.kind) ? 0.6 : 0, seed: (p.seed % 997) / 997 }); if (p.kind === 'streetlamp' && p.seed % 11 === 3) s.flick = 0.95; this.props.push({ p, s, elec: GRID_ELECTRIC.has(p.kind), street: STREET.has(p.kind), th: 0.42 + 0.3 * ((p.seed * 0.618) % 1) }); this.all.push(s); } }
  private opening(key: number): void { // dış duvardaki saydam açıklık → içeri gök ışığı
    const w = this.sim.world, i = key >> 1, W = key & 1, a = W ? i - 1 : i - w.N, A = a >= 0 ? w.bld[a] : 0, B = w.bld[i]; let s = this.open.get(key); if (!A === !B) return; const on = !edgeOpaque(w, key);
    if (!s) { if (!on) return; const [x, z] = edgeMid(w, key), sg = B ? 1 : -1, door = w.edges.get(key)?.kind !== E.window; c.setHex(0xffffff); s = source(x - (W ? sg * 0.05 : 0), z - (W ? 0 : sg * 0.05), 1.4, door ? 6 : 5, c, 1, { sky: 1, nx: W ? sg : 0, nz: W ? 0 : sg, on: false }); s.x += W ? sg * 0.06 : 0; s.z += W ? 0 : sg * 0.06; this.open.set(key, s); this.all.push(s); }
    if (s.on !== on) { s.on = on; this.g.touch(s); }
  }
  /** Kenarlar değişti: kapsama alanındaki kaynakları yeniden hesaplat. */
  edgesChanged(keys: number[]): void { const w = this.sim.world; for (const k of keys) { this.opening(k); const [x, z] = edgeMid(w, k); this.near(x, z); } }
  blockChanged(): void { for (const s of this.all) if (s.y < 2 && s.sky === 0) { s.stale = true; if (s.on) this.g.touch(s); } }
  private near(x: number, z: number): void { for (const s of this.all) { const d = s.r + 0.7; if (Math.abs(s.x - x) < d && Math.abs(s.z - z) < d) { s.stale = true; if (s.on) this.g.touch(s, true); } } }

  private want(s: Source, on: boolean, first = false): void { if (s.on !== on) { s.on = on; this.g.touch(s, first); } }
  /** Her karede; ucuz (birkaç yüz karşılaştırma). night: 0..1 */
  update(night: number): void {
    const { sim } = this, w = sim.world; if (w.props.length > this.seenProps) this.scanProps();
    // sim.lights: konum/şiddet değişince yeniden hesapla (0.25 m eşik)
    this.roomLight.clear(); const S = this.sims; for (const e of S) e.used = false; let fl = 0;
    for (let i = 0; i < sim.lights.length; i++) { const l = sim.lights[i]; if (l.room) this.roomLight.add(l.room); if (this.dupOfProp(l)) continue; const e = this.match(l); e.used = true; const s = e.s; c.setHex(l.col);
      if (Math.abs(s.x - l.x) + Math.abs(s.z - l.z) > 0.25 || Math.abs(s.r - Math.min(24, l.r)) > 0.3) { s.x = l.x; s.z = l.z; s.y = l.y; s.r = Math.min(24, l.r); s.stale = true; this.g.touch(s, true); } const k = l.k; if (Math.abs(s.cr - c.r * k) + Math.abs(s.cg - c.g * k) > 0.06) { s.cr = c.r * k; s.cg = c.g * k; s.cb = c.b * k; this.g.touch(s, true); } s.flick = Math.min(1, l.flicker * 0.6); this.want(s, true, true); if (l.flicker) fl++; }
    for (const e of S) if (!e.used) this.want(e.s, false, true);
    for (const e of this.props) { const p = e.p; let on = !!p.on && !p.removed; if (on && e.elec) on = sim.power || this.nearGen(p.x, p.z); if (on && e.street) on = night > e.th || (e.s.on && night > e.th - 0.12); this.want(e.s, on); if (on && e.s.flick) fl++; }
    for (const e of this.rooms) { const on = e.r.lit && !this.roomLight.has(e.r.id) && (sim.power || this.nearGen((e.r.x0 + e.r.x1) / 2, (e.r.z0 + e.r.z1) / 2)); for (const s of e.s) this.want(s, on); }
    // elde/üstte koni olmayan ışık (gaz lambası, çakmak): oyuncuyla gezer
    const P = sim.player, it = P.flashlight ? this.handItem() : null; if (it) { const d = ITEMS[it.id].light!; c.setHex(d.col); this.move(this.hand, P.x, P.z, d.r, 0.95 * Math.min(1, 0.3 + (it.fill ?? 1) * 5), true); } else this.want(this.hand, false, true); if (this.hand.on) fl++;
    this.activeFlicker = fl;
  }
  private handItem() { const P = this.sim.player; for (const it of [P.left, P.right, P.worn.belt]) { const d = it && ITEMS[it.id]?.light; if (d && !d.cone && (it!.fill ?? 1) > 0) return it!; } return null; }
  /** Fenerin çarptığı yerden dönen yumuşak ışık. k=0 kapatır. */
  setBounce(x: number, z: number, k: number, col: THREE.Color): void { if (k <= 0.01) { this.want(this.bounce, false, true); return; } c.copy(col); this.move(this.bounce, x, z, 5.5, k, true); }
  /** Göz uyumu: karanlıkta oyuncunun dibi (duvara saygılı, ~6 m) seçilebilsin; soğuk ve çok loş. */
  setAura(x: number, z: number, k: number): void { this.auraK = k; if (k < 0.01) { this.want(this.aura, false); return; } c.setRGB(0.72, 0.86, 1.05); this.move(this.aura, x, z, 6, k, true); }
  auraAt(d: number): number { return this.aura.on && d < 6 ? this.auraK * 0.7 * (1 - d / 6) ** 2 : 0; }
  private move(s: Source, x: number, z: number, r: number, k: number, first: boolean): void { if (Math.abs(s.x - x) + Math.abs(s.z - z) > 0.4 || s.r !== r) { s.x = x; s.z = z; s.r = r; s.stale = true; this.g.touch(s, first); } if (Math.abs(s.cr - c.r * k) > 0.012) { this.g.touch(s, first); s.cr = c.r * k; s.cg = c.g * k; s.cb = c.b * k; } this.want(s, true, first); }
  private nearGen(x: number, z: number): boolean { for (const g of this.gens) if (g.on && !g.removed && (g.x - x) ** 2 + (g.z - z) ** 2 < GEN_R * GEN_R) return true; return false; }
  private dupOfProp(l: LightSrc): boolean { for (const e of this.props) if (Math.abs(e.p.x - l.x) + Math.abs(e.p.z - l.z) < 0.6 && e.p.on && !e.p.removed) return true; return false; }
  private match(l: LightSrc): SimEnt { let b: SimEnt | null = null, bd = 2.2; for (const e of this.sims) { if (e.used) continue; const d = e.s.on ? Math.abs(e.s.x - l.x) + Math.abs(e.s.z - l.z) : 2.1; if (d < bd) { bd = d; b = e; } } if (b) return b; c.setHex(l.col); const e = { s: source(l.x, l.z, l.y, l.r, c, l.k, { on: false }), used: true }; this.sims.push(e); this.all.push(e.s); return e; }
  /** Açılışta: tüm açık kaynakları kuyruğa al. */
  prime(): void { for (const s of this.all) if (s.on) this.g.touch(s); }
}
