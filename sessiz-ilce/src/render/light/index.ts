// Işık ve görüş modülü: güneş/ay, ışık ızgarası, görüş maskesi, fener. env.ts'teki [ışık] uniform'larının tek yazarı.
import * as THREE from 'three';
import type { SimEvent, SimView } from '../../core/types';
import { clamp, lerp, lerpAngle, smooth } from '../../core/math';
import { env, type FrameCtx, type Quality, type RenderModule } from '../shared/env';
import { Occluders } from './occl';
import { LightGrid } from './grid';
import { Sources } from './sources';
import { LightCompose, VisMask } from './gpu';
import { Torch } from './torch';
import { HEMI, Sky, SUN_REF } from './sky';

export class Light implements RenderModule {
  readonly sun = new THREE.DirectionalLight(0xffffff, 0); readonly hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, HEMI); readonly sky = new Sky();
  occ!: Occluders; grid!: LightGrid; torch!: Torch; private src!: Sources; private comp!: LightCompose; private vis!: VisMask; private sim!: SimView; private scene!: THREE.Scene; private prev: any = null; private hook: any = null;
  private q: Quality = 'high'; private rev = { edges: -1, props: -1, block: -1 }; private due = false; private fx = 0; private fz = 0; private half = 50; private dt = 0; private frame = 0; private yaw = 0; private yawInit = false; private revT = 0;
  private flash = 0; private flashT = -1; private flashK = 0; private shR = 0; private hor = new THREE.Color(); private cx = new THREE.Vector3(); private cy = new THREE.Vector3(); private v = new THREE.Vector3(); private tc = new THREE.Color();
  /** ölçüm: son karenin CPU süresi, ms */ cpu = 0; initMs = 0;
  /** açıkken maske kapatılabilir (harita/ölüm kamerası) */ fow = true;

  init(scene: THREE.Scene, sim: SimView): void {
    const t = performance.now(); this.sim = sim; this.scene = scene; const w = sim.world; this.occ = new Occluders(w); this.grid = new LightGrid(this.occ, w); this.src = new Sources(this.grid, sim); this.comp = new LightCompose(this.grid, this.occ); this.vis = new VisMask(this.occ); this.torch = new Torch(scene);
    const s = this.sun; s.castShadow = true; s.shadow.bias = -0.0004; s.shadow.normalBias = 0.035; s.shadow.radius = 1.6; scene.add(s, s.target, this.hemi); this.setQuality(this.q);
    this.sky.update(sim.time, sim.weather, sim.opts.darkness ?? 1); this.src.update(this.sky.night); this.src.prime(); this.grid.sortQueue(sim.player.x, sim.player.z); this.grid.work(130, 40); // kalanı karelere yayılır
    this.rev = { edges: sim.rev.edges, props: sim.rev.props, block: sim.rev.block };
    // GPU geçişleri ana çizimden hemen önce, sahne kancasında; ana döngü isterse prepass(renderer)'ı kendisi de çağırabilir
    this.prev = scene.onBeforeRender; const prev = this.prev; this.hook = function (this: any, r: THREE.WebGLRenderer, ...a: any[]) { self.prepass(r); prev?.call(scene, r, ...a); }; const self = this; scene.onBeforeRender = this.hook; this.initMs = performance.now() - t;
  }

  update(ctx: FrameCtx): void {
    const t0 = performance.now(), { sim, dt } = ctx, P = sim.player, w = sim.weather; if (sim !== this.sim) this.sim = sim; if (ctx.quality !== this.q) this.setQuality(ctx.quality); this.frame++; this.dt += dt;
    const dark = sim.opts.darkness ?? 1; this.sky.update(sim.time, w, dark); this.lightning(dt); this.sunlight(ctx);
    // --- dünya değişti mi
    if (sim.rev.edges !== this.rev.edges || (this.revT -= dt) < 0) { this.rev.edges = sim.rev.edges; this.revT = 1; if (this.occ.syncEdges()) { this.src.edgesChanged(this.occ.changed); this.comp.edges(); this.vis.stale = true; } }
    if (sim.rev.block !== this.rev.block || sim.rev.props !== this.rev.props) { this.rev.block = sim.rev.block; this.rev.props = sim.rev.props; if (this.occ.syncBlock()) { this.src.blockChanged(); this.vis.stale = true; } }
    // --- bakış
    const yaw = P.aiming ? Math.atan2(P.aimZ - ctx.plz, P.aimX - ctx.plx) : lerpAngle(P.pyaw, P.yaw, ctx.alpha); if (!this.yawInit) { this.yaw = yaw; this.yawInit = true; } this.yaw = lerpAngle(this.yaw, yaw, 1 - Math.exp(-dt * 13));
    this.torch.update(ctx, this.occ, this.sky.night, ctx.plx, ctx.plz, lerpAngle(P.pyaw, P.yaw, ctx.alpha));
    const T = this.torch, bd = Math.min(T.hitDist - 0.5, 6.5); this.src.setBounce(ctx.plx + T.dirX * bd, ctx.plz + T.dirZ * bd, T.on > 0.5 && bd > 0.3 ? 0.3 * (1 - smooth(4, 16, T.hitDist)) + 0.05 : 0, T.col);
    const sk = this.grid.skyAt(ctx.plx, ctx.plz) * this.sky.day; this.src.setAura(ctx.plx, ctx.plz, 0.17 * (1 - smooth(0.12, 0.5, sk)) / clamp(dark, 0.6, 1.5));
    this.src.update(this.sky.night); this.grid.work(0.7, 1); this.grid.flush();
    this.mask(ctx, dark); this.fx = ctx.focus.x; this.fz = ctx.focus.z; this.half = Math.min(110, ctx.viewRadius + 12); this.due = true;
    env.uLightK.value = lerp(0.5, 1, this.sky.night) * 1.15; this.cpu = lerp(this.cpu || 1, performance.now() - t0, 0.1);
  }

  private mask(ctx: FrameCtx, dark: number): void {
    const P = ctx.sim.player, w = ctx.sim.weather, u = this.vis.u, n = this.sky.night, sight = 1 + (P.traits.includes('catseyes') ? 0.2 : 0) - (P.traits.includes('shortsight') ? 0.2 : 0), pan = smooth(35, 95, P.panic), tired = smooth(70, 100, P.fatigue) * 0.15 + clamp(P.drunk / 100, 0, 1) * 0.2;
    this.vis.update(ctx.plx, ctx.plz); u.uP.value.set(ctx.plx, ctx.plz, Math.cos(this.yaw), Math.sin(this.yaw));
    const ha = lerp(100, 72, pan) * Math.PI / 180; u.uCone.value.set(P.dead ? -2 : Math.cos(Math.min(3.1, ha + 0.3)), P.dead ? -1.5 : Math.cos(ha - 0.12), 0.3, 3 * (P.crouch ? 0.9 : 1));
    const fog = clamp(w.fog, 0, 1), far = 62 * (1 - 0.72 * fog) * (1 - 0.22 * w.rain) * (1 - 0.2 * pan) * (1 - tired) * sight; u.uRange.value.set(lerp(13, 7.5 / clamp(dark, 0.5, 1.5), n) * sight * (1 - 0.15 * pan), far, clamp(this.sky.day + this.flash * 0.7, 0, 1), pan);
    u.uTorch.value.set(this.torch.dirX, this.torch.dirZ, this.torch.on * 0.8, this.torch.range);
  }

  private sunlight(ctx: FrameCtx): void {
    const S = this.sky, s = this.sun, sh = s.shadow; s.color.copy(S.sun); s.intensity = S.intensity; if (this.flash > 0) { this.tc.setRGB(0.78, 0.86, 1); s.color.lerp(this.tc, Math.min(1, this.flash * 1.5)); s.intensity += this.flash * 5.5; }
    env.uSunDir.value.copy(S.dir); env.uSunColor.value.copy(s.color).multiplyScalar(s.intensity / SUN_REF); env.uNight.value = S.night;
    env.uSkyColor.value.copy(S.sky); env.uGroundColor.value.copy(S.ground); if (this.flash > 0) { this.tc.setRGB(0.55, 0.66, 0.9).multiplyScalar(this.flash * 0.9); env.uSkyColor.value.add(this.tc); env.uGroundColor.value.add(this.tc.multiplyScalar(0.3)); }
    this.hemi.color.copy(env.uSkyColor.value); this.hemi.groundColor.copy(env.uGroundColor.value); this.hor.copy(S.horizon); if (this.flash > 0) { this.tc.setRGB(0.5, 0.6, 0.85); this.hor.add(this.tc.multiplyScalar(this.flash * 0.6)); }
    // Gölge kamerası: kademeli boy (yakınlaşırken teksel sürekli değişmesin), odağı izler, ışık uzayında teksele oturur
    const R = Math.min(64, Math.ceil(clamp(ctx.viewRadius * 0.92, 18, 64) / 6) * 6), c = sh.camera; if (R !== this.shR) { this.shR = R; c.left = c.bottom = -R; c.right = c.top = R; c.near = 1; c.far = 190; c.updateProjectionMatrix(); }
    const d = S.dir, X = this.cx.set(0, 1, 0).cross(d).normalize(), Y = this.cy.copy(d).cross(X).normalize(), tx = 2 * R / sh.mapSize.x, f = ctx.focus, a = Math.round((f.x * X.x + f.z * X.z) / tx) * tx, b = Math.round((f.x * Y.x + f.z * Y.z) / tx) * tx, e = f.x * d.x + f.z * d.z;
    this.v.copy(X).multiplyScalar(a).addScaledVector(Y, b).addScaledVector(d, e); s.target.position.copy(this.v); s.position.copy(this.v).addScaledVector(d, 95); s.updateMatrixWorld(); s.target.updateMatrixWorld();
    const eco = this.q === 'low' || this.q === 'medium'; sh.autoUpdate = !eco; if (eco) sh.needsUpdate = (this.frame & 1) === 0 || this.frame < 3; sh.intensity = 0.5 * (1 - 0.5 * clamp(ctx.sim.weather.cloud - 0.6, 0, 0.4) * 2.5); // soluk gölge: düz ışık, ama yere basma duygusu kalsın
  }

  /** Şimşek: 2–3 kısa vuruş; gök ışığına eklenir, pencerelerden içeri de düşer. */
  private lightning(dt: number): void { if (this.flashT < 0) { this.flash = 0; return; } this.flashT += dt; const t = this.flashT, p = (c: number, w: number) => t < c ? 0 : Math.exp(-(t - c) / w); this.flash = this.flashK * Math.min(1, p(0, 0.05) + 0.55 * p(0.11, 0.04) + 0.9 * p(0.19, 0.13)); if (t > 0.95) this.flashT = -1; }
  onEvent(e: SimEvent): void { if (e.t === 'thunder') { this.flashT = 0; this.flashK = clamp(1.15 - e.dist / 2600, 0.25, 1); } }

  /** GPU geçişleri; kare başına bir kez çalışır (kanca birden çok sahne çiziminde güvenli). */
  prepass(r: THREE.WebGLRenderer): void {
    if (!this.due) return; this.due = false; const rt = r.getRenderTarget(), ac = r.autoClear, sa = r.shadowMap.autoUpdate, sn = r.shadowMap.needsUpdate; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false;
    r.autoClear = false; this.comp.render(r, this.fx, this.fz, this.half, this.dt, this.sim.time.t); env.uLight.value = this.comp.rt.texture; r.autoClear = true; this.vis.render(r); this.vis.publish(); if (!this.fow) env.uVisRect.value.w = 0; this.dt = 0;
    r.autoClear = ac; r.shadowMap.autoUpdate = sa; r.shadowMap.needsUpdate = sn; r.setRenderTarget(rt);
  }
  /** Işınlanma/yükleme sonrası: geçişleri atla, bölgeyi hemen hazırla. */
  snap(): void { this.grid.sortQueue(this.sim.player.x, this.sim.player.z); this.grid.work(60, 20); this.grid.flush(); this.comp.reset(); this.yawInit = false; this.vis.stale = true; }

  setQuality(q: Quality): void {
    this.q = q; const n = q === 'low' ? 1024 : q === 'ultra' ? 4096 : 2048, s = this.sun.shadow; if (s.mapSize.x !== n) { s.mapSize.set(n, n); s.map?.dispose(); s.map = null; } this.vis?.setPixels(q === 'low' ? 512 : 1024); this.torch?.setQuality(q === 'low');
  }
  /** 0..1: o noktanın aydınlığı (gök + yapay ışık + fener). Sim görünürlük hesabında kullanabilir. */
  lightAt(x: number, z: number): number {
    let v = this.grid.skyAt(x, z) * this.sky.day + Math.max(0, this.grid.lumAt(x, z) - this.src.auraAt(Math.hypot(x - this.sim.player.x, z - this.sim.player.z))) * 1.6; const T = this.torch; if (T.on > 0.3) { const P = this.sim.player, dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz); if (d < 1.2) v += 0.35; else if (d < T.range && (dx * T.dirX + dz * T.dirZ) / d > 0.9 && this.occ.clear(P.x, P.z, x, z, false)) v += 0.9 * (1 - d / T.range); } return clamp(v, 0, 1);
  }
  /** Ufuk rengi (doğrusal, gün ışığı ölçeğinde): post arka plan/pus için. */
  skyColor(): THREE.Color { return this.hor; }
  dispose(): void { if (this.scene.onBeforeRender === this.hook) this.scene.onBeforeRender = this.prev; this.sun.removeFromParent(); this.sun.target.removeFromParent(); this.sun.dispose(); this.hemi.removeFromParent(); this.torch.dispose(); this.comp.dispose(); this.vis.dispose(); this.grid.dispose(); }
}
