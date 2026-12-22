// VehiclesRenderer: araçlar + dronlar. Tip+grup başına tek InstancedMesh; eklem hareketi köşe gölgelendiricisinde.
import * as THREE from 'three';
import { DRONE, TICK } from '../../core/defs';
import { angDiff, clamp, hash2, lerp, lerpAngle, smooth } from '../../core/rng';
import { FACTIONS, type FactionId, type MapData, type SimView, type Unit } from '../../core/types';
import { env, type FrameCtx, type Quality, type RenderModule } from '../shared/env';
import { GLOW, GlowBatch } from './glow';
import { setVehicleBiome, vehicleMaterials } from './material';
import { fpvModel, RECON_GIMBAL, reconModel, type DroneModel } from './models_air';
import { DEFAULT_OF, GROUND, type VehicleModel } from './models_ground';

const STRIDE = 20;
class Variant {
  mesh: THREE.InstancedMesh; data: Float32Array; buf: THREE.InstancedInterleavedBuffer; n = 0;
  constructor(public key: string, geo: THREE.BufferGeometry, mat: THREE.Material, depth: THREE.Material, public cap: number, public vm: VehicleModel | null, public dm: DroneModel | null) {
    this.data = new Float32Array(cap * STRIDE); this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1); this.buf.setUsage(THREE.DynamicDrawUsage);
    ['iTurQ', 'iTurP', 'iArt', 'iState', 'iSus'].forEach((k, i) => geo.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    const m = this.mesh = new THREE.InstancedMesh(geo, mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.customDepthMaterial = depth; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.visible = false; m.name = `veh-${key}`;
  }
}
/** Birim başına görsel durum (yaylanma, palet, enkaz animasyonu). */
class St {
  stamp = 0; fresh = true; v!: Variant; y = 0; pitch = 0; roll = 0; sp = 0; sr = 0; vp = 0; vr = 0; spd = 0; acc = 0; tl = 0; tr = 0; lastTrack = 0; lastYaw = 0; yawRate = 0; steer = 0; shots = 0; lastShot = -99; bp = 0; rec = 0;
  cook = -1; done = false; x = 0; z = 0; tilt = 0; m = new THREE.Matrix4(); q = new THREE.Quaternion(); tq = new THREE.Quaternion(); tp = new THREE.Vector3();
}
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _p1 = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _m = new THREE.Matrix4(), _im = new THREE.Matrix4();

const DISC_VS = `attribute float iPh; varying vec2 vP; varying float vPh; void main(){ vP = position.xz; vPh = iPh; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }`;
const DISC_FS = /* glsl */`uniform float uTime; uniform vec3 uSunColor; varying vec2 vP; varying float vPh;
void main(){ float r = length(vP); if (r > 1.) discard; float a = atan(vP.y, vP.x), sp = uTime * 43. + vPh; float b = pow(abs(cos(a - sp)), 10.) * .5 + pow(abs(cos(a - sp * .23 + 1.)), 4.) * .22;
  float rim = smoothstep(.8, .95, r) * smoothstep(1., .96, r); float al = (.13 + b * .5 + rim * .3) * smoothstep(.05, .16, r); gl_FragColor = vec4(mix(vec3(.05), uSunColor * .55, .25 + b * .5 + rim * .4), al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class VehiclesRenderer implements RenderModule {
  private scene!: THREE.Scene; private sim!: SimView; private variants = new Map<string, Variant>(); private st = new Map<number, St>(); private pool: St[] = []; private frame = 0;
  private mat!: THREE.MeshStandardMaterial; private depth!: THREE.MeshDepthMaterial; private group = new THREE.Group(); private glow!: GlowBatch; private discs!: THREE.InstancedMesh; private discN = 0; private night = 0; private list: Variant[] = [];

  init(scene: THREE.Scene, map: MapData, sim: SimView): void {
    this.scene = scene; this.sim = sim; const M = vehicleMaterials(); this.mat = M.mat; this.depth = M.depth; setVehicleBiome(map); this.night = map.time === 'night' ? 1 : map.time === 'dusk' ? 0.45 : map.weather === 'dust' || map.weather === 'snow' ? 0.3 : 0;
    this.group.name = 'vehicles'; scene.add(this.group);
    const F = new Set<FactionId>(sim.players.map(p => p.faction)); for (const u of sim.units) F.add(u.faction); // yalnız maçtaki gruplar baştan kurulur
    for (const k in GROUND) if (F.has(k.split('_')[1] as FactionId)) this.make(k); this.make('fpv'); this.make('recon');
    this.glow = new GlowBatch(96); this.group.add(this.glow.mesh);
    const dg = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), cap = 256; dg.setAttribute('iPh', new THREE.InstancedBufferAttribute(new Float32Array(cap).map((_, i) => hash2(i, 3) * 6.28), 1));
    this.discs = new THREE.InstancedMesh(dg, new THREE.ShaderMaterial({ vertexShader: DISC_VS, fragmentShader: DISC_FS, uniforms: { uTime: env.uTime, uSunColor: env.uSunColor }, transparent: true, depthWrite: false, side: THREE.DoubleSide }), cap);
    this.discs.frustumCulled = false; this.discs.count = 0; this.discs.visible = false; this.discs.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.discs.renderOrder = 5; this.group.add(this.discs);
  }
  private make(key: string): Variant {
    const dm = key === 'fpv' ? fpvModel() : key === 'recon' ? reconModel() : null, vm = dm ? null : GROUND[key](); if (dm) dm.model.mudH = 0.001;
    const v = new Variant(key, (dm ?? vm)!.model.build(), this.mat, this.depth, key === 'fpv' || key === 'ugv_rebel' ? 96 : 48, vm, dm); this.variants.set(key, v); this.list.push(v); this.group.add(v.mesh); return v;
  }
  private resolve(u: Unit): Variant {
    let k: string; if (u.kind === 'drone') k = u.type === 'recon' ? 'recon' : 'fpv'; else { k = `${u.type}_${u.faction}`; if (!GROUND[k]) k = DEFAULT_OF[u.type] ?? 'truck_rebel'; } return this.variants.get(k) ?? this.make(k);
  }
  setQuality(q: Quality): void { for (const v of this.list) v.mesh.castShadow = v.vm ? true : q !== 'low'; }

  update(ctx: FrameCtx): void {
    this.frame++; const eye = this.eye; this.eye = -1; for (const v of this.list) v.n = 0; this.discN = 0; this.glow.begin(); const R = ctx.viewRadius * 1.25 + 14, R2 = R * R;
    const U = ctx.sim.units; for (let i = 0; i < U.length; i++) {
      const u = U[i]; if (u.kind === 'soldier') continue; let s = this.st.get(u.id);
      if (!s) { s = this.pool.pop() ?? new St(); s.fresh = true; s.v = this.resolve(u); this.st.set(u.id, s); } s.stamp = this.frame;
      const show = (u.layer === 1) === ctx.underground && (ctx.reveal || ctx.sim.visible(ctx.viewer, u)) && (u.x - ctx.focus.x) ** 2 + (u.z - ctx.focus.z) ** 2 < R2;
      if (u.kind === 'vehicle') this.vehicle(u, s, ctx, show); else this.drone(u, s, ctx, show && u.id !== eye); s.fresh = false;
    }
    for (const v of this.list) { const m = v.mesh; m.count = v.n; m.visible = v.n > 0; if (v.n) { m.instanceMatrix.needsUpdate = true; v.buf.needsUpdate = true; } }
    this.discs.count = this.discN; this.discs.visible = this.discN > 0; if (this.discN) this.discs.instanceMatrix.needsUpdate = true; this.glow.end();
    if (this.frame % 180 === 0) for (const [id, s] of this.st) if (s.stamp !== this.frame) { this.st.delete(id); s.cook = -1; s.done = false; s.shots = 0; s.lastShot = -99; s.sp = s.sr = s.vp = s.vr = 0; this.pool.push(s); }
  }

  private vehicle(u: Unit, s: St, ctx: FrameCtx, show: boolean): void {
    const M = s.v.vm!, a = ctx.alpha, T = ctx.sim.terrain, dt = Math.min(0.1, ctx.simDt), x = lerp(u.px, u.x, a), z = lerp(u.pz, u.z, a), yaw = lerpAngle(u.pyaw, u.yaw, a), c = Math.cos(yaw), n = Math.sin(yaw);
    if (s.fresh) { s.lastTrack = u.track; s.lastYaw = yaw; s.spd = u.speed; s.lastShot = u.lastShot; s.tl = u.track; s.tr = u.track + u.seed; s.steer = u.steer; s.acc = 0; s.yawRate = 0; s.tilt = (hash2(u.id, 7) - 0.5) * 2; s.cook = -1; s.done = false; }
    s.x = x; s.z = z; const wk = u.alive ? 0 : clamp((ctx.time - u.wreckTime) / 1.6, 0.03, 1);
    // --- zemine oturma: dört nokta
    if (!(s.done && wk >= 1)) {
      let y: number, tp = 0, tr = 0;
      if (u.layer === 1) y = lerp(u.py, u.y, a);
      else {
        const L = M.hl, W = M.hw, fx = c * L, fz = n * L, rx = -n * W, rz = c * W;
        const fl = T.heightAt(x + fx - rx, z + fz - rz), fr = T.heightAt(x + fx + rx, z + fz + rz), bl = T.heightAt(x - fx - rx, z - fz - rz), br = T.heightAt(x - fx + rx, z - fz + rz);
        y = Math.max((fl + fr + bl + br) / 4, T.heightAt(x, z) - 0.12); tp = Math.atan2((fl + fr - bl - br) / 2, 2 * L); tr = Math.atan2((fl + bl - fr - br) / 2, 2 * W);
      }
      const k = s.fresh ? 1 : 1 - Math.exp(-dt * 10); s.y += (y - s.y) * (s.fresh ? 1 : 1 - Math.exp(-dt * 16)); s.pitch += (clamp(tp, -0.6, 0.6) - s.pitch) * k; s.roll += (clamp(tr, -0.5, 0.5) - s.roll) * k;
    }
    // --- paletler / tekerler
    const dy = angDiff(s.lastYaw, yaw), dtr = u.track - s.lastTrack; if (Math.abs(dtr) < 4) { s.tl += dtr + dy * M.hw; s.tr += dtr - dy * M.hw; } s.lastTrack = u.track; s.lastYaw = yaw;
    const rel = angDiff(yaw, lerpAngle(u.paimYaw, u.aimYaw, a)), cr = Math.cos(rel), sr = Math.sin(rel);
    // --- yaylı kütle
    if (u.lastShot !== s.lastShot) { if (ctx.time - u.lastShot < 0.5 && u.alive) { s.vp += M.kick * cr; s.vr -= M.kick * sr * 1.5; } s.shots++; s.lastShot = u.lastShot; }
    if (dt > 0 && u.alive) {
      const ks = 1 - Math.exp(-dt * 6); const na = (u.speed - s.spd) * 6; s.spd += (u.speed - s.spd) * ks; s.acc += (na - s.acc) * ks; s.yawRate += (dy / dt - s.yawRate) * ks; s.steer += (clamp(u.steer, -1, 1) - s.steer) * (1 - Math.exp(-dt * 8));
      const bump = u.speed > 0.3 ? Math.sin(s.tl * 2.1 + u.seed * 9) * Math.min(1, u.speed / 6) * 0.05 : 0, w = M.stiff, tp = clamp(s.acc * 0.008, -0.07, 0.07) + bump * 0.25, tr = clamp(-s.yawRate * u.speed * 0.008, -0.08, 0.08) + bump * 0.2 * Math.sin(s.tr * 1.3);
      let left = dt; while (left > 1e-5) { const h = Math.min(left, 1 / 90); s.vp += (-w * w * (s.sp - tp) - 0.5 * w * s.vp) * h; s.vr += (-w * w * (s.sr - tr) - 0.5 * w * s.vr) * h; s.sp += s.vp * h; s.sr += s.vr * h; left -= h; }
    } else if (!u.alive) { s.sp = s.sr = 0; }
    // --- geri tepme
    const rt = ctx.time - u.lastShot; s.rec = M.recoil > 0 && rt >= 0 && rt < 3 && u.alive ? M.recoil * (rt < 0.05 ? rt / 0.05 : Math.exp(-(rt - 0.05) * M.recoilRate)) : 0;
    // --- gövde matrisi
    const sink = M.tracked ? 0.1 : 0.16, st = smooth(0, 1, wk);
    s.q.setFromEuler(_e.set(s.roll + st * s.tilt * 0.05, -yaw, s.pitch + st * (hash2(u.id, 9) - 0.5) * 0.06, 'YZX')); s.m.compose(_p.set(x, s.y - (M.tracked ? 0 : st * 0.08), z), s.q, _s.set(1, 1, 1));
    // --- kule
    s.bp = u.alive ? clamp(u.aimPitch - (s.pitch * cr - s.roll * sr) - s.sp * cr, -0.18, M.maxPitch) : lerp(s.bp, -0.13, 1 - Math.exp(-Math.max(dt, 0.02) * 3));
    s.tq.set(0, Math.sin(-rel / 2), 0, Math.cos(-rel / 2)); s.tp.set(M.turret[0], M.turret[1], M.turret[2]);
    if (!u.alive) this.wreckTurret(u, s, M, ctx, st, x, z); else s.cook = -1;
    if (!show) return;
    const v = s.v; if (v.n >= v.cap) return; const i = v.n++, d = v.data, o = i * STRIDE; s.m.toArray(v.mesh.instanceMatrix.array as Float32Array, i * 16);
    const lamp = u.alive && this.night > 0 ? this.night : 0, vib = u.alive ? Math.sin(ctx.time * 74 + u.seed * 30) * (u.speed > 0.3 ? 0.007 : 0.004) : 0;
    d[o] = s.tq.x; d[o + 1] = s.tq.y; d[o + 2] = s.tq.z; d[o + 3] = s.tq.w; d[o + 4] = s.tp.x; d[o + 5] = s.tp.y; d[o + 6] = s.tp.z; d[o + 7] = s.rec;
    d[o + 8] = s.bp; d[o + 9] = s.tl; d[o + 10] = s.tr; d[o + 11] = s.steer * 0.52; d[o + 12] = u.alive ? 1 - clamp(u.hp / u.maxHp, 0, 1) : 1; d[o + 13] = u.burning > 0 ? clamp(u.burning / 6, 0.25, 1) : 0; d[o + 14] = wk; d[o + 15] = FACTIONS.indexOf(u.faction) + u.seed * 0.97 + 0.01;
    d[o + 16] = s.sp; d[o + 17] = s.sr; d[o + 18] = vib - st * sink; d[o + 19] = lamp * 1.4;
    if (lamp > 0.35 && !ctx.underground && u.type !== 'ugv') for (let k = -1; k <= 1; k += 2) { _p.set(M.lamp[0] + 0.05, M.lamp[1], M.lamp[2] * k).applyMatrix4(s.m); _p1.set(1, -0.16, k * 0.04).normalize().applyQuaternion(s.q); this.glow.add(GLOW.beam, _p.x, _p.y, _p.z, _p1.x, _p1.y, _p1.z, 8, 1.7, 1, 0.86, 0.6, 0.17 * lamp, u.seed, 0.3); }
  }

  /** Enkaz kulesi: ya yerinden oynar ya da (cookoff) havaya fırlayıp yana düşer. Dünya uzayında hesaplanır, gövde uzayına çevrilir. */
  private wreckTurret(u: Unit, s: St, M: VehicleModel, ctx: FrameCtx, st: number, x: number, z: number): void {
    if (s.cook < 0) s.cook = u.type === 'tank' && hash2(u.id, 21) < M.cook ? u.wreckTime + 0.05 : 1e9;
    const h1 = hash2(u.id, 31), h2 = hash2(u.id, 37), h3 = hash2(u.id, 41), t = ctx.time - s.cook;
    if (t < 0) { // yerinden oynamış
      _q1.setFromEuler(_e.set((h1 - 0.5) * 0.28 * st, (h3 - 0.5) * 0.3 * st, (h2 - 0.35) * 0.16 * st, 'YZX')); s.tq.premultiply(_q1); s.tp.x += (h2 - 0.6) * 0.3 * st; s.tp.z += (h1 - 0.5) * 0.3 * st; s.tp.y += 0.04 * st; if (st >= 1) s.done = true; return;
    }
    // sim her araç ölümünde 'cookoff' patlaması yolladığından karar olaydan değil, birime özgü olasılıktan gelir. İki duruş: yan yatmış, ters dönmüş.
    const TF = 2.1, k = Math.min(1, t / TF), dir = h1 * Math.PI * 2, dist = 3.6 + h2 * 1.2, side = h3 < 0.55, ex = x + Math.cos(dir) * dist, ez = z + Math.sin(dir) * dist, ey = ctx.sim.terrain.heightAt(ex, ez) + (side ? 0.34 : M.h + 0.08);
    _p.set(M.turret[0], M.turret[1], M.turret[2]).applyMatrix4(s.m); const by = t > TF ? Math.max(0, 0.35 * Math.sin((t - TF) * 7)) * +(t - TF < 0.448) : 0; // küçük sekme
    _p1.set(lerp(_p.x, ex, k), lerp(_p.y, ey, k) + 4 * (5.5 + h2 * 2) * k * (1 - k) + by, lerp(_p.z, ez, k));
    _q.copy(s.q).multiply(s.tq); _q2.setFromEuler(_e.set(side ? (h2 < 0.5 ? 0.42 : -0.42) : Math.PI - 0.2, h2 * 6.28, side ? -0.13 : -0.06, 'YZX')); _q.slerp(_q2, smooth(0, 1, k)); if (k < 1) { _q1.setFromAxisAngle(_p.set(h1 - 0.5, 0.25, h2 - 0.5).normalize(), (1 - k) * -9.5); _q1.multiply(_q2.setFromAxisAngle(_p, 9.5)); _q.premultiply(_q1); }
    _im.copy(s.m).invert(); s.tp.copy(_p1).applyMatrix4(_im); s.tq.copy(s.q).invert().multiply(_q); if (t > TF + 0.5 && st >= 1) s.done = true;
  }

  /** Kamerası izlenen keşif dronu: gövdesi kendi görüşünü kapatmasın diye çizilmez. */
  private eye = -1;
  private drone(u: Unit, s: St, ctx: FrameCtx, show: boolean): void {
    const D = s.v.dm!, a = ctx.alpha, x = lerp(u.px, u.x, a), y = lerp(u.py, u.y, a), z = lerp(u.pz, u.z, a), yaw = lerpAngle(u.pyaw, u.yaw, a), dt = Math.min(0.1, ctx.simDt);
    const vx = (u.x - u.px) / TICK, vy = (u.y - u.py) / TICK, vz = (u.z - u.pz) / TICK, c = Math.cos(yaw), n = Math.sin(yaw), vf = vx * c + vz * n, vs = -vx * n + vz * c, fpv = u.type !== 'recon', max = DRONE[fpv ? 'fpv' : 'recon'].speed;
    if (s.fresh) { s.pitch = s.roll = s.acc = 0; s.lastYaw = yaw; s.yawRate = 0; } s.spd = yaw;
    const k = s.fresh ? 1 : 1 - Math.exp(-dt * 7), dy = angDiff(s.lastYaw, yaw); s.lastYaw = yaw; if (dt > 0) s.yawRate += (dy / dt - s.yawRate) * k;
    let tp = -clamp(vf / max, -1, 1) * (fpv ? 0.62 : 0.34); if (fpv && vy < -2) tp += Math.max(-0.7, vy * 0.045); const tr = clamp(vs / max * 0.5 + s.yawRate * (fpv ? 0.22 : 0.12), -0.9, 0.9); // dönüşe yatma
    s.pitch += (tp - s.pitch) * k; s.roll += (tr - s.roll) * k; const bob = u.alive ? Math.sin(ctx.time * 2.1 + u.seed * 20) * 0.05 : 0;
    s.acc += (Math.atan2(vy, Math.max(5, Math.abs(vf))) - 0.17 - s.acc) * k; // kamera eğimi = uçuş hattı
    s.q.setFromEuler(_e.set(u.alive ? s.roll : 2.4, -yaw, u.alive ? s.pitch : 0.3, 'YZX')); s.x = x; s.y = y + bob; s.z = z; s.m.compose(_p.set(x, s.y + (u.alive ? 0 : 0.12), z), s.q, _s.set(1, 1, 1)); if (!show) return;
    const v = s.v; if (v.n >= v.cap) return; const i = v.n++, d = v.data, o = i * STRIDE; s.m.toArray(v.mesh.instanceMatrix.array as Float32Array, i * 16);
    const rel = angDiff(yaw, lerpAngle(u.paimYaw, u.aimYaw, a)); s.tq.setFromEuler(_e.set(0, -rel, clamp(u.aimPitch, -1.2, 0.2) - 0.5, 'YZX')); d[o] = s.tq.x; d[o + 1] = s.tq.y; d[o + 2] = s.tq.z; d[o + 3] = s.tq.w; d[o + 4] = RECON_GIMBAL[0]; d[o + 5] = RECON_GIMBAL[1]; d[o + 6] = RECON_GIMBAL[2]; d[o + 7] = 0;
    d[o + 8] = d[o + 9] = d[o + 10] = d[o + 11] = 0; d[o + 12] = u.alive ? 0 : 0.7; d[o + 13] = 0; d[o + 14] = 0; d[o + 15] = FACTIONS.indexOf(u.faction) + u.seed * 0.97 + 0.01; d[o + 16] = d[o + 17] = d[o + 18] = d[o + 19] = 0;
    if (u.alive) for (const r of D.rotors) { if (this.discN >= 256) break; _p.set(r.p[0], r.p[1], r.p[2]).applyMatrix4(s.m); _m.compose(_p, s.q, _s.set(r.r, 1, r.r)).toArray(this.discs.instanceMatrix.array as Float32Array, this.discN++ * 16); }
  }

  /** Namlu ucu (dünya). Çok namlulu araçlarda sıradaki tüpü verir. */
  muzzleWorld(unitId: number, out: THREE.Vector3): boolean {
    const s = this.st.get(unitId); if (!s || !s.v.vm) return false; const M = s.v.vm, z = M.muzzles[s.shots % M.muzzles.length], t = M.trun, c = Math.cos(s.bp), n = Math.sin(s.bp), dx = z[0] - t[0], dy = z[1] - t[1];
    out.set(t[0] + c * dx - n * dy, t[1] + n * dx + c * dy, z[2]).applyQuaternion(s.tq).add(s.tp).applyMatrix4(s.m); return true;
  }
  /** FPV görüşü: kamerayı dronun burnuna, uçuş yönüne koyar (gövde yatışıyla). fov'a dokunmaz. */
  droneCamera(unitId: number, cam: THREE.PerspectiveCamera, _ctx: FrameCtx): boolean {
    const s = this.st.get(unitId); if (!s || !s.v.dm) return false; if (s.v.key !== 'fpv') this.eye = unitId; const D = s.v.dm; _p.set(D.nose[0] + 0.06, D.nose[1] + 0.03, D.nose[2]).applyMatrix4(s.m); cam.position.copy(_p);
    // Bakış, gövde eğimine değil uçuş hattına oturur (dalışta hedefe bakar), ufuk gövdeyle yatar. three kamerası -Z'ye bakar.
    _q.setFromEuler(_e.set(s.roll * 0.8, -s.spd, s.v.key === 'fpv' ? s.acc : -0.45, 'YZX')); _q1.setFromEuler(_e.set(0, -Math.PI / 2, 0, 'XYZ')); cam.quaternion.copy(_q).multiply(_q1); cam.updateMatrixWorld(); return true;
  }
  dispose(): void { for (const v of this.list) { v.mesh.geometry.dispose(); v.mesh.dispose(); } this.mat.dispose(); this.depth.dispose(); this.glow.dispose(); this.discs.geometry.dispose(); (this.discs.material as THREE.Material).dispose(); this.discs.dispose(); this.scene.remove(this.group); this.group.clear(); this.variants.clear(); this.list.length = 0; this.st.clear(); this.pool.length = 0; }
}
