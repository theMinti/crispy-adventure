// Çizim: renderer, kamera, modüller, son işlem.
import * as THREE from 'three';
import type { SimEvent, SimView } from '../core/types'; import { angDiff, clamp, lerp } from '../core/math';
import { env, type FrameCtx, type Quality, type RenderModule } from '../render/shared/env';
import { Terrain } from '../render/terrain'; import { Buildings } from '../render/buildings'; import { Interior } from '../render/interior'; import { Street } from '../render/street'; import { Foliage } from '../render/foliage'; import { Characters, muzzleWorld } from '../render/characters'; import { Items } from '../render/weapons'; import { Fx } from '../render/fx'; import { Light } from '../render/light'; import { Post, Weather } from '../render/post';
const DPR: Record<Quality, [number, number]> = { low: [.75, .75], medium: [1, 1], high: [1, 1.5], ultra: [1, 2] };
interface Slot { n: string; m: RenderModule; err: number }
export class View {
  readonly renderer: THREE.WebGLRenderer; readonly cam = new THREE.PerspectiveCamera(28, 1, 1, 320);
  scene = new THREE.Scene(); private mods: Slot[] = []; private post?: Post; fx?: Fx; private q: Quality = 'high'; private scale = 1; private slowT = 0; private fastT = 0; ready = false;
  /** kamera: çeyrek tur hedefi, yumuşatılmış açı, uzaklık */ quarter = 0; yaw = Math.PI / 4; dist = 34; distT = 34; private fx0 = 0; private fz0 = 0; private snap = true; private shakeV = new THREE.Vector3();
  readonly ctx: FrameCtx; private ray = new THREE.Raycaster(); private ndc = new THREE.Vector2(); private hit = new THREE.Vector3(); private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); shakeK = 1; gore = 1;
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.info.autoReset = false;
    this.ctx = { dt: 0, simDt: 0, time: 0, alpha: 1, sim: null as unknown as SimView, camera: this.cam, focus: new THREE.Vector3(), viewRadius: 40, plx: 0, plz: 0, quality: 'high' }; addEventListener('resize', () => this.resize());
  }
  /** Yeni dünya: eski sahneyi bırak, modülleri sırayla kur. say: yükleme satırı */
  async load(sim: SimView, say: (tr: string, en: string, k: number) => void): Promise<void> {
    this.ready = false; for (const s of this.mods) try { s.m.dispose(); } catch (e) { console.warn(s.n, e); } this.mods = []; this.post?.dispose(); this.scene = new THREE.Scene(); env.uN.value = sim.world.N; this.ctx.sim = sim;
    const L: [string, string, string, () => RenderModule][] = [['light', 'Işık', 'Light', () => new Light()], ['terrain', 'Toprak ve yollar', 'Ground and roads', () => new Terrain()], ['buildings', 'Binalar', 'Buildings', () => new Buildings()], ['interior', 'Ev eşyası', 'Furniture', () => new Interior()], ['street', 'Sokaklar', 'Streets', () => new Street()], ['foliage', 'Ağaçlar', 'Trees', () => new Foliage()], ['characters', 'Ölüler', 'The dead', () => new Characters()], ['items', 'Eşyalar', 'Items', () => new Items()], ['fx', 'Duman ve ateş', 'Smoke and fire', () => new Fx()], ['weather', 'Hava', 'Weather', () => new Weather()]];
    for (let i = 0; i < L.length; i++) { const [n, tr, en, mk] = L[i]; say(tr, en, i / L.length); await new Promise(r => setTimeout(r)); const t = performance.now(); try { const m = mk(); await m.init(this.scene, sim); this.mods.push({ n, m, err: 0 }); if (n === 'fx') this.fx = m as Fx; } catch (e) { console.error('modül kurulamadı:', n, e); } times[n] = Math.round(performance.now() - t); }
    if (this.fx) { (this.fx as { muzzleOverride?: unknown }).muzzleOverride = muzzleWorld; } this.post = new Post(this.renderer, this.scene, this.cam); this.setQuality(this.q); this.snap = true; this.quarter = 0; this.yaw = Math.PI / 4; say('Sokaklar boşalıyor', 'The streets empty out', 1); await new Promise(r => setTimeout(r)); this.ready = true;
  }
  setQuality(q: Quality): void { this.q = q; this.ctx.quality = q; this.scale = 1; for (const s of this.mods) try { s.m.setQuality?.(q); } catch (e) { console.warn(s.n, e); } this.post?.setQuality(q); this.resize(); }
  resize(): void { const [lo, hi] = DPR[this.q], r = clamp(devicePixelRatio, lo, hi) * this.scale; this.renderer.setPixelRatio(this.q === 'low' ? .75 * this.scale : r); this.renderer.setSize(innerWidth, innerHeight, false); this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix(); this.post?.setSize(innerWidth, innerHeight); }
  rotate(d: number): void { this.quarter += d; } zoom(d: number): void { this.distT = clamp(this.distT * (1 + d * .1), 17, 56); }
  event(e: SimEvent): void { for (const s of this.mods) if (s.m.onEvent) try { s.m.onEvent(e, this.ctx); } catch (x) { this.fail(s, x); } }
  private fail(s: Slot, e: unknown): void { if (s.err++ < 3) console.error('modül hatası:', s.n, e); }
  /** Ekran noktası → y yüksekliğindeki dünya noktası */
  pick(sx: number, sy: number, y: number): THREE.Vector3 { this.ndc.set(sx / innerWidth * 2 - 1, 1 - sy / innerHeight * 2); this.ray.setFromCamera(this.ndc, this.cam); this.plane.constant = -y; return this.ray.ray.intersectPlane(this.plane, this.hit) ?? this.hit; }
  frame(dt: number, simDt: number, alpha: number, aim: { x: number; z: number; k: number } | null, draw = true, orbit = 0): void {
    const c = this.ctx, p = c.sim.player, a = Math.min(1, alpha); c.dt = dt; c.simDt = simDt; c.alpha = a; c.time = c.sim.time.t + (a - 1) / 30; c.plx = lerp(p.px, p.x, a); c.plz = lerp(p.pz, p.z, a); const want = Math.PI / 4 + this.quarter * Math.PI / 2 + orbit; this.yaw = this.snap ? want : this.yaw + angDiff(this.yaw, want) * (1 - Math.exp(-dt * 9)); this.dist += (this.distT - this.dist) * (1 - Math.exp(-dt * 8));
    let ox = 0, oz = 0; if (aim) { ox = (aim.x - c.plx) * aim.k; oz = (aim.z - c.plz) * aim.k; const l = Math.hypot(ox, oz), m = 7; if (l > m) { ox *= m / l; oz *= m / l; } } const k = this.snap ? 1 : 1 - Math.exp(-dt * 7); this.fx0 += (ox - this.fx0) * (this.snap ? 1 : 1 - Math.exp(-dt * 4)); this.fz0 += (oz - this.fz0) * (this.snap ? 1 : 1 - Math.exp(-dt * 4)); void k; this.snap = false; c.focus.set(c.plx + this.fx0, 0, c.plz + this.fz0);
    const pt = .92 - clamp((26 - this.dist) / 60, 0, .16), h = Math.cos(pt) * this.dist; this.cam.position.set(c.focus.x + Math.cos(this.yaw) * h, Math.sin(pt) * this.dist + .8, c.focus.z + Math.sin(this.yaw) * h); const sh = (this.fx as { shake?: number } | undefined)?.shake ?? 0; if (sh > .001 && this.shakeK > 0) { const t = performance.now() * .04; this.shakeV.set(Math.sin(t * 1.7), Math.sin(t * 2.3 + 1), Math.sin(t * 1.9 + 2)).multiplyScalar(sh * this.shakeK * .35); this.cam.position.add(this.shakeV); } this.cam.lookAt(c.focus.x, .8, c.focus.z); this.cam.updateMatrixWorld(); c.viewRadius = this.dist * Math.max(.75, this.cam.aspect * .42) + 9;
    env.uTime.value = c.time; env.uPlayer.value.set(c.plx, 0, c.plz); env.uCut.value.set(Math.cos(this.yaw), Math.sin(this.yaw), 3.2, 1); env.uInBld.value = p.inBld; if (this.fx) (this.fx as { gore?: number }).gore = this.gore;
    for (const s of this.mods) if (s.err < 60) try { s.m.update(c); } catch (e) { this.fail(s, e); } if (draw && this.post) { this.renderer.info.reset(); this.post.render(c); } this.adapt(dt);
  }
  /** Kare süresi uzarsa çözünürlüğü kademeli düşür */ private adapt(dt: number): void { if (document.hidden || dt > .2) return; if (dt > .03) { this.slowT += dt; this.fastT = 0; } else { this.slowT = Math.max(0, this.slowT - dt * .7); if (dt < .0175) this.fastT += dt; } if (this.slowT > 2.5 && this.scale > .55) { this.scale = Math.max(.55, this.scale - .12); this.slowT = 0; this.resize(); } else if (this.fastT > 20 && this.scale < 1) { this.scale = Math.min(1, this.scale + .08); this.fastT = 0; this.resize(); } }
}
export const times: Record<string, number> = {};
