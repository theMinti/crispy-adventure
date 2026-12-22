// Piyade çizimi: her karede görünür askerlerin kemikleri CPU'da çözülür, tek DataTexture'a yazılır; görünüm (grup×rol) başına bir örneklenmiş çağrı.
import * as THREE from 'three';
import { Anim, FACTIONS, Stance, type FactionId, type MapData, type Role, type SimEvent, type SimView, type Unit } from '../../core/types';
import { TICK, WEAPON } from '../../core/defs';
import { angDiff, clamp, hash2, lerp, lerpAngle } from '../../core/rng';
import { env, type FrameCtx, type Quality, type RenderModule } from '../shared/env';
import { uberMaterial } from '../shared/worldfx';
import { B, BIND, NB, P, Q, fkAll } from './rig';
import { Bit, C, LAUNCH_MX, MORTAR_MUZZLE, O, WSPEC, cycleLen, evaluate, ground } from './pose';
import { buildLook, mortarGeometry, toolGeometry } from './model';
import { TEX_W, blobMaterial, bodyMaterial, depthMaterial } from './shader';

const ROLES: Role[] = ['rifle', 'mg', 'at', 'marksman', 'medic', 'engineer', 'droneop', 'mortar'];
const MAX = 384, MAX_CORPSE = 120, ROW = TEX_W * 4, NF = NB * 4 + 15, CORPSE_HOLD = 40, CORPSE_FADE = 14, FALL = 0.62, MAX_MORTAR = 32;
const FREE = [B.pelvis, B.weapon, B.launcher, B.tool, B.prop]; // konumu FK'den gelmeyen kemikler

const send = (a: THREE.InstancedBufferAttribute, n: number): void => { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; };
const CALM = new Set<Anim>([Anim.Idle, Anim.CrouchIdle, Anim.ProneIdle, Anim.Aim, Anim.CrouchAim, Anim.ProneAim, Anim.Heal, Anim.Operate, Anim.Downed, Anim.Reload]);
interface RS { // birim başına çizim durumu
  frame: number; anim: Anim; from: Float32Array; last: Float32Array; bt: number; bd: number; phase: number; lean: number; mdx: number; mdz: number;
  launchT: number; deadAt: number; deadYaw: number; yaw0: number; lying0: boolean; mirror: number; variant: number; gone: boolean; row: Float32Array | null; rowAt: number;
  nx: number; nz: number; gx: number; gz: number; yaw: number; lying: boolean; mx: number; my: number; mz: number; mframe: number;
  uAnim: number; cx: number; cy: number; cz: number; cw: number; ca: number; mort: boolean; listed: boolean;
  head: number; bodyV: number; tr: number; tg: number; tb: number; pr: number; pg: number; pb: number; tone: number; bL: number; bW: number; bX: number; tool: number;
}
const lin = (h: number) => new THREE.Color(h);
const TOPS = [0x6b5a41, 0x3d3a36, 0x8a6a3c, 0x5d6048, 0x4c5560, 0x7a6f5c, 0x6a4038, 0x2f3130].map(lin), PANTS = [0x4b4a45, 0x5e5340, 0x3a4250, 0x6e6450, 0x33302c, 0x55583f].map(lin);

export class InfantryRenderer implements RenderModule {
  /** Yıkıntı gibi simülasyonun bilmediği yükseltiler (BuildingsRenderer.rubbleHeightAt). */
  lift: ((x: number, z: number) => number) | null = null;
  private scene!: THREE.Scene; private group = new THREE.Group(); private data = new Float32Array(MAX * ROW); private tex!: THREE.DataTexture;
  private mat!: THREE.MeshStandardMaterial; private depth!: THREE.MeshDepthMaterial; private looks = new Map<string, { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; slots: THREE.InstancedBufferAttribute; n: number; heads: number }>();
  private tools!: { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; slots: THREE.InstancedBufferAttribute; n: number };
  private blob!: { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; p: THREE.InstancedBufferAttribute; s: THREE.InstancedBufferAttribute; n: THREE.InstancedBufferAttribute; c: number };
  private mortars!: THREE.InstancedMesh; private rs = new Map<number, RS>(); private corpses: number[] = []; private frame = 0; private used = 0; private nm = 0;
  private rx = 0; private ry = 0; private rz = 0; private rc = 1; private rsn = 0; private sim!: SimView; private m4 = new THREE.Matrix4(); private low = false;

  init(scene: THREE.Scene, _map: MapData, sim: SimView): void {
    this.scene = scene; this.sim = sim; this.group.name = 'infantry'; scene.add(this.group);
    this.tex = new THREE.DataTexture(this.data, TEX_W, MAX, THREE.RGBAFormat, THREE.FloatType); this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.generateMipmaps = false; this.tex.needsUpdate = true;
    this.mat = bodyMaterial(this.tex); this.depth = depthMaterial(this.tex);
    const mk = (g: THREE.BufferGeometry, cap: number) => {
      const geo = new THREE.InstancedBufferGeometry(); for (const k in g.attributes) geo.setAttribute(k, g.attributes[k]); geo.setIndex(g.index); const slots = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); slots.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aSlot', slots); geo.instanceCount = 0;
      const mesh = new THREE.Mesh(geo, this.mat); mesh.customDepthMaterial = this.depth; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; this.group.add(mesh); return { mesh, geo, slots, n: 0 };
    };
    // yalnız maçtaki gruplar şimdi; başkası çıkarsa ilk görüldüğünde kurulur
    const facs = new Set<FactionId>(sim.players.map(p => p.faction)); for (const u of sim.units) facs.add(u.faction);
    this.makeLook = (f, r) => { const l = buildLook(f, r); const e = { ...mk(l.geo, MAX), heads: l.heads }; e.mesh.name = `inf-${f}-${r}`; this.looks.set(f + r, e); return e; };
    for (const f of FACTIONS) if (facs.has(f)) for (const r of ROLES) this.makeLook(f, r);
    this.tools = mk(toolGeometry(), MAX); this.tools.mesh.name = 'inf-tools';
    const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); const ia = (n: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    const p = ia(4), s = ia(4), n = ia(2); q.setAttribute('aP', p); q.setAttribute('aS', s); q.setAttribute('aN', n); q.instanceCount = 0; const bm = new THREE.Mesh(q, blobMaterial(env.uNoise)); bm.frustumCulled = false; bm.matrixAutoUpdate = false; bm.renderOrder = 1; bm.name = 'inf-blob'; this.group.add(bm); this.blob = { mesh: bm, geo: q, p, s, n, c: 0 };
    this.mortars = new THREE.InstancedMesh(mortarGeometry(), uberMaterial({ grime: 0.5, objectNoise: true }), MAX_MORTAR); this.mortars.castShadow = this.mortars.receiveShadow = true; this.mortars.frustumCulled = false; this.mortars.count = 0; this.mortars.visible = false; this.mortars.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mortars.name = 'inf-mortars'; this.group.add(this.mortars);
    ground.fn = (x, z) => { const wx = this.rx + x * this.rc - z * this.rsn, wz = this.rz + x * this.rsn + z * this.rc; return this.sim.terrain.heightAt(wx, wz) + (this.lift ? this.lift(wx, wz) : 0) - this.ry; };
  }
  private makeLook!: (f: FactionId, r: Role) => { mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; slots: THREE.InstancedBufferAttribute; n: number; heads: number };
  setQuality(q: Quality): void { this.low = q === 'low'; }

  private state(u: Unit, time: number): RS {
    let r = this.rs.get(u.id); if (r) return r; const h = (k: number) => hash2(Math.floor(u.seed * 99991), k, 41), look = this.looks.get(u.faction + (u.type as Role)); const heads = look?.heads ?? 1;
    let t = lin(0xffffff), p = lin(0xffffff); const v = 0.88 + h(3) * 0.22;
    if (u.faction === 'rebel') { t = TOPS[Math.floor(h(1) * TOPS.length)].clone(); p = PANTS[Math.floor(h(2) * PANTS.length)].clone(); } t.multiplyScalar(v); p.multiplyScalar(0.9 + h(4) * 0.2);
    r = { frame: -9, anim: u.anim, from: new Float32Array(NF), last: new Float32Array(NF), bt: 9, bd: 0.18, phase: h(5), lean: 0, mdx: 1, mdz: 0, launchT: -99, deadAt: -1, deadYaw: 0, yaw0: 0, lying0: false, mirror: h(6) < 0.5 ? -1 : 1, variant: 0, gone: false, row: null, rowAt: 0,
      nx: 0, nz: 0, gx: 0, gz: 0, yaw: u.yaw, lying: false, mx: 0, my: 0, mz: 0, mframe: -9, head: 1 + Math.floor(h(7) * heads * 0.999), bodyV: 1 + Math.floor(h(8) * 2.999), tr: t.r, tg: t.g, tb: t.b, pr: p.r, pg: p.g, pb: p.b, tone: u.faction === 'rebel' ? 0.25 + h(9) * 0.6 : 0.2 + h(9) * 0.8, bL: 0.4, bW: 0.3, bX: 0, tool: 0, uAnim: -1, cx: 0, cy: 0, cz: 0, cw: 0, ca: 0, mort: false, listed: false };
    if (!u.alive) { r.deadAt = time - u.animTime; } this.rs.set(u.id, r); return r;
  }

  onEvent(e: SimEvent, ctx: FrameCtx): void {
    if (e.t === 'launch') { const u = ctx.sim.unit(e.unit); if (u && u.kind === 'soldier') this.state(u, ctx.time).launchT = ctx.sim.time; }
  }

  /** Son karede çizilen namlu ucu (dünya). Asker çizilmediyse false. */
  muzzleWorld(unitId: number, out: THREE.Vector3): boolean { const r = this.rs.get(unitId); if (!r || r.mframe < this.frame - 1) return false; out.set(r.mx, r.my, r.mz); return true; }

  update(ctx: FrameCtx): void {
    const { sim, focus } = ctx, fr = ++this.frame, R = ctx.viewRadius * 1.08 + 5, R2 = R * R, fog = ctx.reveal ? null : sim.fog(ctx.viewer), N = sim.map.size; this.sim = sim; this.used = 0; this.nm = 0; this.blob.c = 0;
    for (const l of this.looks.values()) l.n = 0; this.tools.n = 0;
    for (const u of sim.units) {
      if (u.kind !== 'soldier') continue; const known = this.rs.get(u.id);
      if (!u.alive) { // ölüm anı görünmese de kaydedilir
        const r = known ?? this.state(u, ctx.time); if (r.gone) continue; if (r.deadAt < 0) this.die(u, r, ctx.time, fr); if (!r.listed) { r.listed = true; this.corpses.push(u.id); if (this.corpses.length > MAX_CORPSE) { const o = this.rs.get(this.corpses.shift()!); if (o) { o.gone = true; o.row = null; } } }
        if (ctx.time - r.deadAt > CORPSE_HOLD + CORPSE_FADE) { r.gone = true; r.row = null; continue; }
      }
      if ((u.layer === 1) !== ctx.underground) continue; const dx = u.x - focus.x, dz = u.z - focus.z; if (dx * dx + dz * dz > R2) continue;
      if (u.alive ? !(ctx.reveal || sim.visible(ctx.viewer, u)) : !!fog && fog[clamp(u.z | 0, 0, N - 1) * N + clamp(u.x | 0, 0, N - 1)] !== 2) continue;
      if (this.used >= MAX) break; this.draw(u, known ?? this.state(u, ctx.time), ctx, fr);
    }
    // yükle
    if (this.used) this.tex.needsUpdate = true;
    for (const l of this.looks.values()) { l.mesh.visible = l.n > 0; l.geo.instanceCount = l.n; if (l.n) { l.slots.clearUpdateRanges(); l.slots.addUpdateRange(0, l.n); l.slots.needsUpdate = true; } }
    const t = this.tools; t.mesh.visible = t.n > 0; t.geo.instanceCount = t.n; if (t.n) { t.slots.clearUpdateRanges(); t.slots.addUpdateRange(0, t.n); t.slots.needsUpdate = true; }
    const b = this.blob; b.mesh.visible = b.c > 0; b.geo.instanceCount = b.c; if (b.c) { send(b.p, b.c * 4); send(b.s, b.c * 4); send(b.n, b.c * 2); }
    this.mortars.count = this.nm; this.mortars.visible = this.nm > 0; if (this.nm) this.mortars.instanceMatrix.needsUpdate = true;
    if (fr % 600 === 0) for (const id of this.rs.keys()) if (!sim.unit(id)) { this.rs.delete(id); const i = this.corpses.indexOf(id); if (i >= 0) this.corpses.splice(i, 1); }
  }

  /** Düşüş türü ve son yön: gövde deathDir'e doğru, en az dönüşle devrilir. */
  private die(u: Unit, r: RS, time: number, fr: number): void {
    r.deadAt = time; r.lying0 = r.lying && r.frame >= fr - 2; r.yaw0 = r.frame >= fr - 2 ? r.yaw : u.yaw; r.row = null;
    let v = u.deathVariant & 3; const rel = angDiff(r.yaw0, u.deathDir);
    if (r.lying0) { v = r.anim === Anim.Downed || r.anim === Anim.Dragged ? (v & 1 ? 3 : 0) : 1; r.deadYaw = r.yaw0; } // zaten yerde: olduğu yerde kalır
    else { if (v === 1 && Math.abs(rel) > 2.2) v = 3; else if ((v === 0 || v === 3) && Math.abs(rel) < 0.9) v = v ? 2 : 1; r.deadYaw = v === 1 ? u.deathDir : v === 2 ? u.deathDir - Math.PI / 2 : u.deathDir + Math.PI; }
    r.variant = v;
  }

  private draw(u: Unit, r: RS, ctx: FrameCtx, fr: number): void {
    const a = ctx.alpha, time = ctx.time, role = (WSPEC[u.type as Role] ? u.type : 'rifle') as Role, look = this.looks.get(u.faction + role) ?? this.makeLook(u.faction, role); const slot = this.used, D = this.data, o = slot * ROW, dead = !u.alive;
    const x = lerp(u.px, u.x, a), z = lerp(u.pz, u.z, a), y = lerp(u.py, u.y, a) + (this.lift && u.layer === 0 && u.garrison < 0 ? this.lift(x, z) : 0), snap = r.frame < fr - 1, dt = ctx.simDt;
    let fade = 0; if (dead) fade = clamp((time - r.deadAt - CORPSE_HOLD) / CORPSE_FADE, 0, 1);
    const onTerrain = u.layer === 0 && u.garrison < 0, yawI = lerpAngle(u.pyaw, u.yaw, a), aimI = lerpAngle(u.paimYaw, u.aimYaw, a);
    // yerleşmiş ceset ya da kıpırdamayan, ateş etmeyen asker: satır önbellekten (askerde iki karede bir, cesette ~1.5 sn'de bir tazelenir)
    if (dead ? r.row && r.rowAt > 0 && time - r.rowAt < 1.2 + u.seed && time >= r.rowAt : !snap && r.row && (fr + u.id & 1) && CALM.has(u.anim) && u.anim === r.uAnim && r.bt >= r.bd && u.speed < 0.05 && time - u.lastShot > 0.5 && time - u.lastHit > 0.6 && Math.abs(x - r.cx) + Math.abs(y - r.cy) + Math.abs(z - r.cz) + Math.abs(yawI - r.cw) + Math.abs(aimI - r.ca) < 0.004) { D.set(r.row!, o); r.mframe = fr; }
    else { let yaw = yawI; let anim = dead ? Anim.Dead : u.anim; C.drop = 0;
      if (role === 'mortar') { if (anim === Anim.MortarFire) C.drop = time - u.lastShot < u.animTime + 0.05 ? 0 : clamp((u.animTime - (1 - a) * TICK) / 0.68, 0, 1); else if (anim === Anim.CrouchIdle && u.status === 'shelling') anim = Anim.MortarFire; } // sim: MortarFire yalnız atıştan önceki 0.7 sn; arada havan kurulu kalır
      // girdiler
      C.anim = anim; C.stance = u.stance; C.role = role; C.t = Math.max(0, u.animTime - (1 - a) * TICK); C.time = time; C.seed = u.seed; C.speed = u.speed; C.supp = dead ? 0 : u.suppression; C.hitT = dead ? 99 : time - u.lastHit; C.shotT = time - u.lastShot; C.reload = WEAPON[u.weapon]?.reload ?? 2.5; C.still = dead;
      const laT = time - r.launchT; C.tube = false;
      if (role === 'at' && !dead) { const tg = u.target >= 0 ? ctx.sim.unit(u.target) : undefined; C.tube = u.weapon === 'rpg' || u.weapon === 'atgm' || laT < 1.4 || (u.rockets > 0 && (tg ? tg.kind === 'vehicle' && time - u.lastShot > 1.5 : anim === Anim.CrouchAim)); /* hedefsiz çömelik nişan: binaya roket */ if (C.tube) C.shotT = laT; }
      if (anim === Anim.MortarFire) C.shotT = Math.min(C.shotT < -0.06 ? 99 : C.shotT, laT < -0.06 ? 99 : laT);
      C.heavyPack = role === 'rifle' || role === 'marksman' ? (u.faction === 'rebel' ? 0 : 0.5) : 1;
      // hareket yönü (yerel) → adım yönü; yan ve geri yürüyüşte ayak kaymaz
      if (anim === Anim.Drag || anim === Anim.Dragged || anim === Anim.Heal) { const pid = anim === Anim.Drag ? u.dragging : anim === Anim.Dragged ? u.draggedBy : u.target, o2 = pid >= 0 ? ctx.sim.unit(pid) : undefined; C.dist = 0.95; if (o2) { const ox = lerp(o2.px, o2.x, a) - x, oz = lerp(o2.pz, o2.z, a) - z, d = Math.hypot(ox, oz); if (d > 0.15 && d < 3) { C.dist = d; yaw = Math.atan2(oz, ox) + (anim === Anim.Dragged ? Math.PI : 0); } } }
      let ay = angDiff(yaw, aimI); const lim = anim === Anim.ProneAim ? 0.28 : anim === Anim.LeanL || anim === Anim.LeanR ? 0.7 : anim === Anim.Aim || anim === Anim.CrouchAim || anim === Anim.BlindFire ? 1.1 : 1.0, ca = clamp(ay, -lim, lim);
      if (anim === Anim.Aim || anim === Anim.CrouchAim || anim === Anim.ProneAim || anim === Anim.LeanL || anim === Anim.LeanR || anim === Anim.BlindFire) yaw += ay - ca; else if (Math.abs(ay) > 2.2) ay = 0; C.ay = clamp(ay, -lim, lim); C.ap = clamp(u.aimPitch, -0.75, 0.9); if (anim === Anim.ProneAim) C.ap = clamp(C.ap, -0.15, 0.4);
      if (dead) { const k = clamp((time - r.deadAt) / (FALL * 0.8), 0, 1); yaw = lerpAngle(r.yaw0, r.deadYaw, r.lying0 ? 1 : k * (2 - k)); C.deathV = r.variant; C.mirror = r.mirror; }
      const cy = Math.cos(yaw), sy = Math.sin(yaw), vx = (u.x - u.px) / TICK, vz = (u.z - u.pz) / TICK, vl = Math.hypot(vx, vz);
      C.pull = vl; if (vl > 0.15) { const k = snap ? 1 : Math.min(1, dt * 10), lx = (vx * cy + vz * sy) / vl, lz = (-vx * sy + vz * cy) / vl; let ax = lerp(r.mdx, lx, k), az = lerp(r.mdz, lz, k), l = Math.hypot(ax, az); if (l < 0.05) { ax = lx; az = lz; l = 1; } r.mdx = ax / l; r.mdz = az / l; } C.mdx = r.mdx; C.mdz = r.mdz;
      if (dt > 0) r.phase = (r.phase + dt * u.speed / cycleLen(anim, u.speed)) % 1; C.phase = r.phase;
      const out = C.shotT < 1.3 || C.t < 0.7 ? 1 : 0; r.lean += (out - r.lean) * (snap ? 1 : 1 - Math.exp(-dt * 9)); C.lean = r.lean;
      // zemin çerçevesi
      this.rx = x; this.ry = y; this.rz = z; this.rc = cy; this.rsn = sy; ground.on = onTerrain;
      // durum geçişi
      if (snap) { r.bt = 9; r.anim = anim; } else if (anim !== r.anim) { r.from.set(r.last); r.bt = 0; const wasProne = r.lying; r.anim = anim; const toProne = anim === Anim.ProneIdle || anim === Anim.ProneAim || anim === Anim.Crawl || (anim === Anim.Reload && u.stance === Stance.Prone); r.bd = anim === Anim.Dead ? (r.lying0 ? 0.4 : FALL) : anim === Anim.Downed ? 0.5 : wasProne !== toProne ? 0.36 : anim === Anim.LeanL || anim === Anim.LeanR || anim === Anim.Aim ? 0.15 : 0.19; }
      evaluate(); const tool = O.tool; r.lying = O.lying;
      // harmanlama: kemik dönüşleri nlerp, serbest konumlar lerp
      const F = r.from, L = r.last;
      if (r.bt < r.bd) {
        r.bt += dt; let k = clamp(r.bt / r.bd, 0, 1); const falling = dead && !r.lying0; k = falling ? Math.pow(k, 1.9) : k * k * (3 - 2 * k);
        for (let b = 0; b < NB; b++) { if (b === B.tool || b === B.prop) continue; const i = b * 4, s = F[i] * Q[i] + F[i + 1] * Q[i + 1] + F[i + 2] * Q[i + 2] + F[i + 3] * Q[i + 3] < 0 ? -1 : 1; const qx = lerp(F[i] * s, Q[i], k), qy = lerp(F[i + 1] * s, Q[i + 1], k), qz = lerp(F[i + 2] * s, Q[i + 2], k), qw = lerp(F[i + 3] * s, Q[i + 3], k), l = Math.hypot(qx, qy, qz, qw) || 1; Q[i] = qx / l; Q[i + 1] = qy / l; Q[i + 2] = qz / l; Q[i + 3] = qw / l; }
        for (let j = 0; j < 3; j++) { const b = FREE[j] * 3, i = NB * 4 + j * 3; P[b] = lerp(F[i], P[b], k); P[b + 1] = lerp(F[i + 1], P[b + 1], k); P[b + 2] = lerp(F[i + 2], P[b + 2], k); }
        if (falling) P[1] -= 0.12 * Math.sin(Math.PI * Math.min(1, k * 1.3)); fkAll();
      }
      for (let i = 0; i < NB * 4; i++) L[i] = Q[i]; for (let j = 0; j < 5; j++) { const b = FREE[j] * 3, i = NB * 4 + j * 3; L[i] = P[b]; L[i + 1] = P[b + 1]; L[i + 2] = P[b + 2]; }
      // yatanlar zemine uyar
      let tx = 0, tz = 0, gy = 0; r.gx = r.gz = 0; if (onTerrain) { const t = ctx.sim.terrain, h0 = t.heightAt(x + cy * 0.75, z + sy * 0.75), h1 = t.heightAt(x - cy * 0.75, z - sy * 0.75), h2 = t.heightAt(x - sy * 0.4, z + cy * 0.4), h3 = t.heightAt(x + sy * 0.4, z - cy * 0.4), f = clamp((h0 - h1) / 1.5, -0.8, 0.8), s = clamp((h2 - h3) / 0.8, -0.8, 0.8); r.gx = f * cy - s * sy; r.gz = f * sy + s * cy; if (O.lying) { tx = -r.gx; tz = -r.gz; gy = this.lift && this.lift(x, z) > 0.05 ? 0 : clamp((h0 + h1) / 2 - y, -0.25, 0.35) * 0.6; } }
      const kn = snap ? 1 : 1 - Math.exp(-dt * 9); r.nx += (tx - r.nx) * kn; r.nz += (tz - r.nz) * kn;
      this.write(o, x, y + gy, z, yaw, r); r.yaw = yaw; r.tool = tool; { const q = snap ? 1 : 1 - Math.exp(-dt * 7); r.bL += (O.blobL - r.bL) * q; r.bW += (O.blobW - r.bW) * q; r.bX += (O.blobX - r.bX) * q; }
      const k = o + NB * 8; let bits = O.bits; if (role === 'at' && !dead && (laT < 4 || u.rockets <= 0)) bits |= Bit.NoRocket;
      D[k] = r.head + r.bodyV * 8; D[k + 1] = tool; D[k + 2] = bits; D[k + 3] = u.veterancy; D[k + 4] = r.tr; D[k + 5] = r.tg; D[k + 6] = r.tb; D[k + 8] = r.pr; D[k + 9] = r.pg; D[k + 10] = r.pb; D[k + 11] = r.tone;
      // namlu
      const mw = (b: number, lx: number, ly: number) => { const q = o + b * 8, qx = D[q], qy = D[q + 1], qz = D[q + 2], qw = D[q + 3], ux = 2 * -(qz * ly), uy = 2 * qz * lx, uz = 2 * (qx * ly - qy * lx); r.mx = lx + qw * ux + qy * uz - qz * uy + D[q + 4]; r.my = ly + qw * uy + qz * ux - qx * uz + D[q + 5]; r.mz = qw * uz + qx * uy - qy * ux + D[q + 6]; };
      r.mort = false; if (anim === Anim.MortarFire) { const mx = MORTAR_MUZZLE[0], my = MORTAR_MUZZLE[1], mz = MORTAR_MUZZLE[2]; r.mx = x + mx * cy - mz * sy; r.my = y + my; r.mz = z + mx * sy + mz * cy; r.mort = true; }
      else if (C.tube) mw(B.launcher, LAUNCH_MX, 0); else { const w = WSPEC[role]; mw(B.weapon, w.mx, w.my); }
      r.mframe = fr;
      if (!r.row) r.row = new Float32Array(ROW); const rw = r.row; for (let i = 0; i < ROW; i++) rw[i] = D[o + i]; r.rowAt = dead && time - r.deadAt <= FALL + 1 ? -1 : time; r.uAnim = u.anim; r.cx = x; r.cy = y; r.cz = z; r.cw = yawI; r.ca = aimI;
    }
    if (r.tool && !dead) this.tools.slots.array[this.tools.n++] = slot;
    if (r.mort && !dead && this.nm < MAX_MORTAR) { this.rx = x; this.ry = y; this.rz = z; this.rc = Math.cos(r.yaw); this.rsn = Math.sin(r.yaw); const g = onTerrain ? clamp(ground.fn(0.55, -0.2), -0.3, 0.3) : 0; this.m4.makeRotationY(-r.yaw).setPosition(x, y + g, z); this.mortars.setMatrixAt(this.nm++, this.m4); }
    D[o + NB * 8 + 7] = fade; if (fade > 0) { const sk = fade * fade * 0.3; for (let b = 0; b < NB; b++) D[o + b * 8 + 5] -= sk; }
    r.frame = fr; look.slots.array[look.n++] = slot; this.used++;
    // temas gölgesi
    const bl = this.blob, i = bl.c++ * 4, cb = Math.cos(r.yaw), sb = Math.sin(r.yaw), bp = bl.p.array as Float32Array, bs = bl.s.array as Float32Array, bn = bl.n.array as Float32Array; bp[i] = x + cb * r.bX; bp[i + 1] = y; bp[i + 2] = z + sb * r.bX; bp[i + 3] = r.yaw; bs[i] = r.bL * 1.35; bs[i + 1] = r.bW * 1.5; bs[i + 2] = 0.62 * (1 - fade);
    bs[i + 3] = dead ? Math.min(1, (time - r.deadAt - 0.4) * 0.25) * (1 - fade) * 0.8 : u.downed ? 0.55 * Math.min(1, u.animTime * 0.3) : 0; if (bs[i + 3] < 0) bs[i + 3] = 0; bn[i / 2] = r.gx; bn[i / 2 + 1] = r.gz;
  }

  /** Model uzayı Q/P → dünya; satıra (dördey, konum - q·bind) yaz. */
  private write(o: number, x: number, y: number, z: number, yaw: number, r: RS): void {
    const D = this.data; let nx = r.nx, nz = r.nz; const nl = Math.hypot(nx, 1, nz); nx /= nl; nz /= nl; const ny = 1 / nl; let tx = nz, tz = -nx, tw = 1 + ny; const tl = Math.hypot(tx, tz, tw); tx /= tl; tz /= tl; tw /= tl;
    const yy = Math.sin(-yaw / 2), yw = Math.cos(yaw / 2), rx = tx * yw - tz * yy, ry = tw * yy, rz = tz * yw + tx * yy, rw = tw * yw; // eğim · yaw
    for (let b = 0; b < NB; b++) {
      const i = b * 4, j = b * 3, w = o + b * 8, ax = Q[i], ay = Q[i + 1], az = Q[i + 2], aw = Q[i + 3];
      const qx = rw * ax + rx * aw + ry * az - rz * ay, qy = rw * ay - rx * az + ry * aw + rz * ax, qz = rw * az + rx * ay - ry * ax + rz * aw, qw = rw * aw - rx * ax - ry * ay - rz * az;
      const px = P[j], py = P[j + 1], pz = P[j + 2], ux = 2 * (ry * pz - rz * py), uy = 2 * (rz * px - rx * pz), uz = 2 * (rx * py - ry * px), gx = px + rw * ux + ry * uz - rz * uy + x, gy = py + rw * uy + rz * ux - rx * uz + y, gz = pz + rw * uz + rx * uy - ry * ux + z;
      const bx = BIND[j], by = BIND[j + 1], bz = BIND[j + 2], vx = 2 * (qy * bz - qz * by), vy = 2 * (qz * bx - qx * bz), vz = 2 * (qx * by - qy * bx);
      D[w] = qx; D[w + 1] = qy; D[w + 2] = qz; D[w + 3] = qw; D[w + 4] = gx - (bx + qw * vx + qy * vz - qz * vy); D[w + 5] = gy - (by + qw * vy + qz * vx - qx * vz); D[w + 6] = gz - (bz + qw * vz + qx * vy - qy * vx); D[w + 7] = 0;
    }
  }

  /** Tezgâh/istatistik */
  get stats(): { drawn: number; corpses: number } { return { drawn: this.used, corpses: this.corpses.length }; }

  dispose(): void {
    for (const l of this.looks.values()) l.geo.dispose(); this.looks.clear(); this.tools?.geo.dispose(); this.blob?.geo.dispose(); (this.blob?.mesh.material as THREE.Material | undefined)?.dispose(); this.mortars?.geometry.dispose(); (this.mortars?.material as THREE.Material | undefined)?.dispose(); this.mortars?.dispose();
    this.mat?.dispose(); this.depth?.dispose(); this.tex?.dispose(); this.rs.clear(); this.corpses.length = 0; this.scene?.remove(this.group); this.group.clear();
  }
}
