// Güneş/ay + gökyüzü + dolgu ışığı, ortak uniformlar, savaş sisi dokusu, yağış, yansıma ortamı, masa. (Özgün kod.)
import * as THREE from 'three';
import { env, type FrameCtx, type Quality, type RenderModule } from '../shared/env';
import type { MapData, SimEvent, SimView } from '../../core/types';
import { FogTexture } from './fow';
import { resolveLook, type Look } from './presets';
import { makeSkyTexture, makeTable } from './sky';
import { WeatherField } from './weather';

const UP = new THREE.Vector3(0, 1, 0), UG_SKY = new THREE.Color('#c9b092'), UG_GROUND = new THREE.Color('#5a4838'), UG_FILL = new THREE.Color('#ffe0b8'), UG_HAZE = new THREE.Color('#1a130d'), UG_DIR = new THREE.Vector3(-0.45, 0.8, 0.4).normalize();
const SHADOW: Record<Quality, number> = { low: 1024, medium: 2048, high: 2048, ultra: 4096 };

export class Atmosphere implements RenderModule {
  look!: Look;
  sun = new THREE.DirectionalLight(0xffffff, 1); fill = new THREE.DirectionalLight(0xffffff, 0); hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  private scene!: THREE.Scene; private fog: FogTexture | null = null; private weather: WeatherField | null = null; private sky: THREE.DataTexture | null = null; private table: THREE.Mesh | null = null; private bg = new THREE.Color();
  private dir = new THREE.Vector3(); private fillDir = new THREE.Vector3(); private q: Quality | null = null; private minH = 0; private maxH = 0; private size = 0; private sim!: SimView;
  private sw = 0; private sh = 0; private R = new THREE.Vector3(); private U = new THREE.Vector3(); private v = new THREE.Vector3(); private o = new THREE.Vector3(); private c = new THREE.Vector3(); private ug = -1;
  private bx0 = 0; private bx1 = 0; private by0 = 0; private by1 = 0; private bd0 = 0; private bd1 = 0;

  init(scene: THREE.Scene, map: MapData, sim: SimView): void {
    this.scene = scene; this.sim = sim; this.size = map.size; const L = this.look = resolveLook(map);
    let lo = Infinity, hi = -Infinity; for (let i = 0; i < map.height.length; i++) { const h = map.height[i]; if (h < lo) lo = h; if (h > hi) hi = h; } this.minH = lo; this.maxH = hi;
    // güneş yönü (güneşe doğru)
    const az = L.sunAz * Math.PI / 180, el = L.sunEl * Math.PI / 180; this.dir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)); env.uSunDir.value.copy(this.dir);
    this.fillDir.set(-this.dir.x, 0.55, -this.dir.z * 0.4 + 0.5).normalize();
    this.R.crossVectors(UP, this.dir).normalize(); this.U.crossVectors(this.dir, this.R).normalize();
    this.sun.color.copy(L.sun); this.sun.castShadow = true; this.sun.name = 'post:sun'; this.fill.name = 'post:fill';
    const s = this.sun.shadow; s.intensity = L.shadowI; s.radius = L.shadowR; s.camera.near = 0.5; s.autoUpdate = true;
    // ortak uniformlar: doğrudan ışık okuyan özel shader'lar için renk × göreli şiddet (tezgâh ölçeği: 3.2 / 1.7)
    env.uMapSize.value = map.size; env.uSunColor.value.copy(L.sun).multiplyScalar(L.sunI / 3.2); env.uSkyColor.value.copy(L.sky).multiplyScalar(L.skyI / 1.7); env.uGroundColor.value.copy(L.ground).multiplyScalar(L.skyI / 1.7);
    const wl = Math.hypot(L.windX, L.windZ) || 1; env.uWind.value.set(L.windX / wl, L.windZ / wl, L.windS); env.uWet.value = L.wet; env.uSnow.value = L.snow; env.uDust.value = L.dust;
    env.uCloud.value.set(0.011, L.cloudSpeed * (1 + L.windS), L.cloudCover, L.cloudI); env.uUnderground.value = 0; env.uHazeColor.value.copy(L.haze);
    this.fog = new FogTexture(map.size); env.uFow.value = this.fog.tex; env.uFowOn.value = 0;
    this.sky = makeSkyTexture(L, this.dir); this.weather = new WeatherField(scene, sim, L);
    this.table = makeTable(map.size, lo - 9.14, L) /* arazi kaidesinin (minH-9.2) hemen üstü */; this.bg.copy(L.void); scene.background = this.bg;
    scene.add(this.sun, this.sun.target, this.fill, this.fill.target, this.hemi, this.table);
    this.ug = -1; this.sw = this.sh = 0; this.q = null; this.setQuality('high'); this.blend(0);
  }

  setQuality(q: Quality): void {
    if (q === this.q || !this.scene) return; this.q = q; const n = SHADOW[q], s = this.sun.shadow;
    if (s.mapSize.x !== n) { s.map?.dispose(); s.map = null; s.mapSize.set(n, n); this.sw = this.sh = 0; }
    this.scene.environment = q === 'low' ? null : this.sky; this.weather?.setQuality(q); if (this.fog) this.fog.everyOther = q === 'low';
    this.ug = -1; // ışık dengesini yeniden kur (düşük kalitede yansıma ortamı yok → gökyüzü ışığı telafi eder)
  }

  /** yüzey ↔ yeraltı geçişi (0..1) */
  private blend(u: number): void {
    if (u === this.ug) return; this.ug = u; const L = this.look, k = 1 - u, low = this.q === 'low';
    this.sun.intensity = L.sunI * k; this.sun.shadow.autoUpdate = u < 0.995;
    this.hemi.color.copy(L.sky).lerp(UG_SKY, u); this.hemi.groundColor.copy(L.ground).lerp(UG_GROUND, u); this.hemi.intensity = (L.skyI + (low ? L.envI * 1.5 : 0)) * k + 2.3 * u;
    this.fill.color.copy(L.fill).lerp(UG_FILL, u); this.fill.intensity = L.fillI * k + 2.2 * u;
    this.scene.environmentIntensity = L.envI * (1 - 0.8 * u); env.uCloud.value.w = L.cloudI * k; env.uHazeColor.value.copy(L.haze).lerp(UG_HAZE, u);
    env.uWet.value = L.wet * k; env.uSnow.value = L.snow * k; env.uDust.value = L.dust * k; this.bg.copy(L.void).multiplyScalar(1 - 0.6 * u);
    this.v.copy(this.fillDir).lerp(UG_DIR, u).normalize(); this.fill.position.copy(this.v).multiplyScalar(100); this.fill.target.position.set(0, 0, 0);
  }

  update(ctx: FrameCtx): void {
    const L = this.look; if (!L) return; env.uTime.value = ctx.time; if (ctx.quality !== this.q) this.setQuality(ctx.quality);
    const t = ctx.underground ? 1 : 0, u0 = env.uUnderground.value, st = ctx.dt / 0.35, u = Math.abs(t - u0) <= st ? t : u0 + Math.sign(t - u0) * st; env.uUnderground.value = u; this.blend(u * u * (3 - 2 * u));
    // rüzgâr hafif dalgalanır
    env.uWind.value.z = Math.min(1, L.windS * (0.86 + 0.2 * Math.sin(ctx.time * 0.37) + 0.12 * Math.sin(ctx.time * 1.13 + 2)));
    // pus: odak hep aynı optik kalınlıkta kalır → uzaklaşınca görüntü solmaz, ufka doğru artar
    const D = ctx.camera.position.distanceTo(ctx.focus); env.uHaze.value.set(L.hazeT / Math.max(24, D - 40), L.hazeH);
    if (ctx.reveal) env.uFowOn.value = 0; else { env.uFowOn.value = 1; this.fog?.update(ctx.sim, ctx.viewer, ctx.dt); }
    this.weather?.update(ctx); this.fitShadow(ctx);
  }

  onEvent(e: SimEvent): void {
    if (e.t === 'terrain' && !e.tunnel) this.weather?.terrainChanged(this.sim, e.x0, e.z0, e.x1, e.z1); else if (e.t === 'crater') this.weather?.terrainChanged(this.sim, e.x - e.r - 1, e.z - e.r - 1, e.x + e.r + 1, e.z + e.r + 1);
  }

  private grow(p: THREE.Vector3): void { const x = p.dot(this.R), y = p.dot(this.U), d = p.dot(this.dir); if (x < this.bx0) this.bx0 = x; if (x > this.bx1) this.bx1 = x; if (y < this.by0) this.by0 = y; if (y > this.by1) this.by1 = y; if (d < this.bd0) this.bd0 = d; if (d > this.bd1) this.bd1 = d; }

  /** Kamera konisinin zeminde gördüğü alanı ışık uzayında sıkıca sarar; boyut basamaklı, merkez texel'e oturur → titreme yok. */
  private fitShadow(ctx: FrameCtx): void {
    const s = this.sun.shadow, cam = ctx.camera, o = this.o.copy(cam.position), D = o.distanceTo(ctx.focus), yLo = Math.max(this.minH - 2, ctx.focus.y - 6), yHi = ctx.focus.y + 13, cap = Math.max(60, D * 1.9), p = this.v;
    this.bx0 = this.by0 = this.bd0 = Infinity; this.bx1 = this.by1 = this.bd1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      p.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, 0.5).unproject(cam).sub(o).normalize(); const y = i & 4 ? yHi : yLo; let t = p.y < -1e-3 ? (y - o.y) / p.y : cap; if (t < 0) t = 0; if (t > cap) t = cap;
      p.multiplyScalar(t).add(o); p.x = Math.min(this.size + 4, Math.max(-4, p.x)); p.z = Math.min(this.size + 4, Math.max(-4, p.z)); this.grow(p);
    }
    const n = s.mapSize.x, w = Math.max(12, (this.bx1 - this.bx0) * 1.03 + 1), h = Math.max(12, (this.by1 - this.by0) * 1.03 + 1), Q = (v: number) => Math.pow(1.12, Math.ceil(Math.log(v) / Math.log(1.12)));
    if (w > this.sw || w < this.sw * 0.8 || h > this.sh || h < this.sh * 0.8) {
      this.sw = Q(w); this.sh = Q(h); const c = s.camera; c.left = -this.sw / 2; c.right = this.sw / 2; c.bottom = -this.sh / 2; c.top = this.sh / 2; s.normalBias = Math.max(0.035, 1.25 * Math.max(this.sw, this.sh) / n);
    }
    const tx = this.sw / n, ty = this.sh / n, cx = Math.round((this.bx0 + this.bx1) / 2 / tx) * tx, cy = Math.round((this.by0 + this.by1) / 2 / ty) * ty;
    // görünmeyen ama gölgesi düşen yüksek nesneler/uçaklar için ışığa doğru pay; derinlik aralığı da basamaklı
    const top = Math.ceil((this.bd1 + 70) / 16) * 16, bot = Math.floor((this.bd0 - 6) / 16) * 16, range = top - bot; if (s.camera.far !== range) { s.camera.far = range; s.bias = -0.035 / range; } s.camera.updateProjectionMatrix();
    this.c.set(0, 0, 0).addScaledVector(this.R, cx).addScaledVector(this.U, cy); this.sun.position.copy(this.c).addScaledVector(this.dir, top); this.sun.target.position.copy(this.c).addScaledVector(this.dir, bot); this.sun.target.updateMatrixWorld();
  }

  /** uv = xz/mapSize; R görünürlük, G keşif (mini harita da kullanabilir) */
  get fowTexture(): THREE.Texture | null { return this.fog?.tex ?? null; }

  dispose(): void {
    for (const o of [this.sun, this.sun.target, this.fill, this.fill.target, this.hemi, this.table]) o?.removeFromParent(); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null;
    if (this.table) { this.table.geometry.dispose(); (this.table.material as THREE.Material).dispose(); } this.weather?.dispose(); this.fog?.dispose(); this.sky?.dispose();
    if (this.scene) { if (this.scene.environment === this.sky) this.scene.environment = null; this.scene.background = null; } this.weather = null; this.fog = null; this.sky = null; this.table = null; env.uFowOn.value = 0; this.q = null;
  }
}
