// Küçük harita: baskı pafta tabanı + savaş sisi + yapılar, birimler, bölgeler, kamera izi, alarm halkaları.
import type { GameApi } from '../game/controller';
import type { SimEvent, SimView } from '../core/types';
import { TopoSheet } from './topo';
import { h } from './dom';

const INK = '#22261c', PAPER = '#e6e4cf', FLARE = '#f0702f';
interface Ring { x: number; z: number; t: number; c: string }
export class Minimap {
  readonly canvas = h('canvas', { class: 'mm-c', width: 400, height: 400 }); private g = this.canvas.getContext('2d')!;
  private sim: SimView | null = null; private topo: TopoSheet | null = null; private fogC = h('canvas'); private fogI: ImageData | null = null; private tunC = h('canvas');
  private acc = 1; private fogAcc = 1; private clock = 0; private rings: Ring[] = []; private dirty: [number, number, number, number] | null = null; private tunDirty = true; private drag = false;
  constructor(private game: GameApi) {
    const c = this.canvas, at = (e: PointerEvent | MouseEvent) => { const r = c.getBoundingClientRect(), n = this.sim?.map.size ?? 1; return [Math.min(n, Math.max(0, (e.clientX - r.left) / r.width * n)), Math.min(n, Math.max(0, (e.clientY - r.top) / r.height * n))] as const; };
    c.addEventListener('pointerdown', e => { if (!this.sim) return; e.preventDefault(); const [x, z] = at(e); if (e.button === 2) { game.minimapOrder(x, z); return; } if (e.button === 0) { this.drag = true; try { c.setPointerCapture(e.pointerId); } catch { /* sentetik olay */ } game.lookAt(x, z); this.acc = 1; } });
    c.addEventListener('pointermove', e => { if (this.drag) { const [x, z] = at(e); game.lookAt(x, z); this.acc = 1; } });
    const up = () => { this.drag = false; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('contextmenu', e => e.preventDefault());
  }
  resize(cssPx: number): void { const d = Math.round(cssPx * Math.min(2, window.devicePixelRatio || 1)); if (this.canvas.width !== d) { this.canvas.width = this.canvas.height = d; this.acc = 1; } }
  private bind(sim: SimView) {
    this.sim = sim; this.topo = TopoSheet.live(sim.map, sim.terrain, 2); const n = sim.map.size; this.fogC.width = this.fogC.height = this.tunC.width = this.tunC.height = n;
    this.fogI = this.fogC.getContext('2d')!.createImageData(n, n); this.rings = []; this.dirty = null; this.tunDirty = true; this.fogAcc = 1;
  }
  onEvent(e: SimEvent): void {
    const add = (x0: number, z0: number, x1: number, z1: number) => { const d = this.dirty; this.dirty = d ? [Math.min(d[0], x0), Math.min(d[1], z0), Math.max(d[2], x1), Math.max(d[3], z1)] : [x0, z0, x1, z1]; };
    if (e.t === 'terrain') { if (e.tunnel) this.tunDirty = true; else add(e.x0, e.z0, e.x1, e.z1); }
    else if (e.t === 'crater') add(Math.floor(e.x - e.r * 1.5), Math.floor(e.z - e.r * 1.5), Math.ceil(e.x + e.r * 1.5), Math.ceil(e.z + e.r * 1.5));
  }
  ring(x: number, z: number, c = FLARE): void { this.rings.push({ x, z, t: this.clock, c }); if (this.rings.length > 8) this.rings.shift(); }
  update(dt: number): void {
    const sim = this.game.sim; if (!sim) return; if (sim !== this.sim) this.bind(sim);
    this.clock += dt; this.acc += dt; this.fogAcc += dt; if (this.acc < .1) return; this.acc = 0;
    if (this.dirty) { this.topo!.redraw(...this.dirty); this.dirty = null; }
    if (this.fogAcc > .3) { this.fogAcc = 0; const f = sim.fog(this.game.me), o = this.fogI!.data; for (let i = 0, q = 0; i < f.length; i++, q += 4) { o[q] = 47; o[q + 1] = 53; o[q + 2] = 39; o[q + 3] = f[i] === 2 ? 0 : f[i] === 1 ? 96 : 226; } this.fogC.getContext('2d')!.putImageData(this.fogI!, 0, 0); }
    if (this.tunDirty) { this.tunDirty = false; const t = sim.terrain.tunnel, g = this.tunC.getContext('2d')!, im = g.createImageData(sim.map.size, sim.map.size); for (let i = 0, q = 0; i < t.length; i++, q += 4) if (t[i]) { im.data[q] = 224; im.data[q + 1] = 205; im.data[q + 2] = 150; im.data[q + 3] = 255; } g.putImageData(im, 0, 0); }
    this.draw(sim);
  }
  private draw(sim: SimView) {
    const { game, g } = this, W = this.canvas.width, n = sim.map.size, k = W / n, u = W / 200, me = game.me, col = (p: number) => sim.players[p]?.color ?? '#8d8b79', ug = game.underground;
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(this.topo!.canvas, 0, 0, W, W); g.drawImage(this.fogC, 0, 0, W, W);
    if (ug) { g.fillStyle = 'rgba(28,30,22,.74)'; g.fillRect(0, 0, W, W); if (sim.players[me]?.faction === 'rebel') { g.imageSmoothingEnabled = false; g.drawImage(this.tunC, 0, 0, W, W); } }
    for (const p of sim.points) { const c = p.owner >= 0 ? col(p.owner) : '#8d8b79'; g.beginPath(); g.arc(p.x * k, p.z * k, Math.max(5 * u, p.r * k), 0, 7); g.globalAlpha = .3; g.fillStyle = c; g.fill(); g.globalAlpha = 1; g.lineWidth = 3.4 * u; g.strokeStyle = INK; g.stroke(); g.lineWidth = 2 * u; g.strokeStyle = p.contested ? FLARE : p.owner >= 0 ? c : PAPER; g.stroke(); }
    for (const s of sim.structures) {
      if (s.type === 'mine' || s.type === 'wire') { if (s.player !== me) continue; } if (!s.alive && !s.isBuilding) continue; if (!s.isBuilding && !sim.structureVisible(me, s)) continue;
      g.save(); g.translate(s.x * k, s.z * k); g.rotate(s.yaw); const w = Math.max(s.w * k, 2.4 * u), d = Math.max(s.d * k, 2.4 * u);
      g.globalAlpha = s.alive ? 1 : .35; g.fillStyle = s.isBuilding ? (s.player >= 0 ? col(s.player) : '#4a4535') : col(s.player); g.fillRect(-w / 2, -d / 2, w, d); if (s.isBuilding && s.player >= 0 || s.type === 'hq') { g.lineWidth = 1.4 * u; g.strokeStyle = INK; g.strokeRect(-w / 2, -d / 2, w, d); } if (s.type === 'hq') { g.fillStyle = PAPER; g.fillRect(-1.5 * u, -1.5 * u, 3 * u, 3 * u); } g.restore();
    }
    const sel = game.selection; g.lineWidth = 1.1 * u;
    for (const t of sim.units) {
      if (!t.alive || (t.player !== me && !sim.visible(me, t))) continue; const x = t.x * k, z = t.z * k, veh = t.kind === 'vehicle', r = (veh ? 3 : t.kind === 'drone' ? 1.5 : 1.95) * u, other = (t.layer === 1) !== ug;
      g.globalAlpha = other ? .45 : 1; g.fillStyle = t.downed ? '#7d7a68' : col(t.player); g.strokeStyle = sel.has(t.id) ? '#fffef0' : INK; g.beginPath(); if (veh) g.rect(x - r, z - r, r * 2, r * 2); else if (t.kind === 'drone') { g.moveTo(x, z - r * 1.8); g.lineTo(x + r * 1.8, z); g.lineTo(x, z + r * 1.8); g.lineTo(x - r * 1.8, z); g.closePath(); } else g.arc(x, z, r, 0, 7);
      g.lineWidth = (sel.has(t.id) ? 3 : 1.6) * u; g.stroke(); g.fill();
    }
    g.globalAlpha = 1;
    const q = game.camera.corners; if (q.length > 2) { g.beginPath(); q.forEach((p, i) => i ? g.lineTo(p.x * k, p.z * k) : g.moveTo(p.x * k, p.z * k)); g.closePath(); g.lineJoin = 'miter'; g.lineWidth = 3.2 * u; g.strokeStyle = 'rgba(34,38,28,.75)'; g.stroke(); g.lineWidth = 1.5 * u; g.strokeStyle = '#fffef0'; g.stroke(); }
    for (const r of this.rings) { const a = (this.clock - r.t) / 3.2; if (a >= 1) continue; const f = (a * 3) % 1; g.globalAlpha = 1 - a * .7; g.lineWidth = 2.6 * u; g.strokeStyle = r.c; g.beginPath(); g.arc(r.x * k, r.z * k, (3 + f * 15) * u, 0, 7); g.stroke(); g.beginPath(); g.arc(r.x * k, r.z * k, 2.2 * u, 0, 7); g.fillStyle = r.c; g.fill(); }
    g.globalAlpha = 1; while (this.rings.length && this.clock - this.rings[0].t > 3.2) this.rings.shift();
  }
}
