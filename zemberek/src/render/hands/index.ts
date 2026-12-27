// Şefin elleri, baget, baget izi ve dev kurma anahtarı. Sözleşme: RenderModule. Ek malzeme/ışık istemez; ≤ 11 çizim çağrısı.
import * as THREE from 'three';
import type { FrameCtx, GameEvent, RenderModule, ZoneId } from '../../core/types';
import { EYE, PLAY, ZONES, ZONE_IDS } from '../../core/layout';
import { toyMaterial } from '../shared/stage';
import { mirrorHand, unpackHand } from './handMesh';
import HAND from './handData';
import { GRIP, POSES, type Pose } from './poses';
import { HandRig } from './rig';
import { GEARS, batonGeometry, gearGeometry, keyGeometry, keyPlateGeometry, sleeveGeometry } from './props';
import { BatonTrail } from './trail';

const V = THREE.Vector3, Q = THREE.Quaternion, D = Math.PI / 180;
const S = 1.16;                       // el ölçeği
const LEN = 0.40;                     // kavramadan uca (m)
const RAY = 0.8;                      // sol el: göz→oyun düzlemi ışınının bu oranında (ekranda tam x,y'de görünür)
const KEY = { x: 0, y: -0.06, z: 0.02, s: 1.1 };
/** 'wind' amount 1 = anahtarın tam tur sayısı (oyun: 3 fare dairesi = 1) */
const WIND_TURNS = 3;
/** nüans şeridi (cues SWELL.x = -0.92) hemen sağında kalsın */
const NUANCE_X = -1.24;
const HOLD = 48 * D;                  // eller kulbu bu aralıkta tutar, sonra bırakıp geri kavrar
const FINGER_RATE = [0.85, 1, 0.95, 0.88, 0.8];
const _a = new V(), _b = new V(), _c = new V(), _d = new V(), _u = new V(), _f = new V(), _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _q = new Q(), _q2 = new Q(), _z = new V(0, 0, -1), _s1 = new V(1, 1, 1), _col = new THREE.Color(), _e = new THREE.Euler();
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const damp = (r: number, dt: number) => 1 - Math.exp(-r * dt);
const fin = (v: number, d = 0) => Number.isFinite(v) ? v : d;
const gripP = new V(...GRIP.p), gripD = new V(...GRIP.d).normalize();
/** parmak yönü F ve el sırtı U → dönüş (el uzayı X sağ, Y sırt, Z geri) */
function basis(out: THREE.Quaternion, f: THREE.Vector3, u: THREE.Vector3): THREE.Quaternion { _c.copy(f).negate().normalize(); _d.copy(u).cross(_c).normalize(); _a.copy(_c).cross(_d); return out.setFromRotationMatrix(_m.makeBasis(_d, _a, _c)); }
/** b ekseni + yukarı → çerçeve */
function frame(out: THREE.Matrix4, b: THREE.Vector3, up: THREE.Vector3): THREE.Matrix4 { _d.copy(b).cross(up).normalize(); _a.copy(_d).cross(b); return out.makeBasis(b, _a, _d); }

class Arm {
  readonly pos = new V(); readonly rot = new Q(); readonly armRot = new Q(); readonly cur: Pose = POSES.rest.slice();
  constructor(readonly rig: HandRig, readonly side: number) { }
  /** hedef poza parmak parmak yaklaş; w ile ikinci poza karış */
  shape(dt: number, rate: number, a: Pose, b: Pose, w: number): void { for (let i = 0; i < 25; i++) { const t = a[i] + (b[i] - a[i]) * w; this.cur[i] += (t - this.cur[i]) * damp(rate * FINGER_RATE[(i / 5) | 0], dt); } }
  finish(time: number, still: boolean): void {
    // dirsek: ekranın alt köşesine doğru, bilekten fazla kırılmadan
    const sx = this.side, p = this.pos; _b.set(sx * (0.56 + 0.42 * Math.max(-0.5, sx * p.x)), 0.70 + 0.30 * (p.y - 1.5), -0.62).sub(p).normalize();
    _c.set(0, 0, 1).applyQuaternion(this.rot); const ang = _c.angleTo(_b), mx = 58 * D; if (ang > mx) { _b.lerp(_c, 1 - mx / ang).normalize(); }
    _u.set(0, 1, 0).applyQuaternion(this.rot); _d.copy(_u).cross(_b).normalize(); _a.copy(_b).cross(_d); this.armRot.setFromRotationMatrix(_m.makeBasis(_d, _a, _b));
    let save0 = 0, save1 = 0, save2 = 0, save3 = 0; const c = this.cur, k = still ? 0 : 1.3; if (k) { save0 = c[5]; save1 = c[10]; save2 = c[15]; save3 = c[20]; c[5] += Math.sin(time * 1.1) * k; c[10] += Math.sin(time * 1.1 - 0.5) * k; c[15] += Math.sin(time * 1.1 - 1) * k; c[20] += Math.sin(time * 1.1 - 1.5) * k * 1.3; }
    this.rig.pose(p, this.rot, this.armRot, S, c); if (k) { c[5] = save0; c[10] = save1; c[15] = save2; c[20] = save3; }
  }
}

export class Hands implements RenderModule {
  readonly group = new THREE.Group();
  private R!: Arm; private L!: Arm; private sleeves!: THREE.InstancedMesh; private gears!: THREE.InstancedMesh; private baton!: THREE.Mesh; private key!: THREE.Mesh; private plate!: THREE.Mesh; private trail = new BatonTrail(); private renderer!: THREE.WebGLRenderer; private bend = { value: new V() };
  private tip = new V(); private lag = new V(); private lagV = new V(); private ptip = new V(); private vel = new V(); private seen = false;
  private vis = 0; private wk = 0; private kv = 0; private keyA = 0; private keyT = 0; private idle = 9; private lp = new V(-1.1, -1.2, 0); private lpt = new V(); private lF = new V(0.3, 0.1, -0.9); private roll = 40; private up = 0;
  private cueT = 9; private cueZone: ZoneId = 'tiz'; private cutT = 9; private beatK = 0; private tier = new V(); private zoneHold = 0; private zoneCol = new THREE.Color(0xffb765); private pl = 0;
  private gp = new V(); private gq = new Q(); private hw = 2.6; private size = new THREE.Vector2();

  init(scene: THREE.Scene, renderer: THREE.WebGLRenderer): void {
    this.renderer = renderer; const right = unpackHand(HAND), left = mirrorHand(right); this.R = new Arm(new HandRig(right, false), 1); this.L = new Arm(new HandRig(left, true), -1);
    this.R.cur.set(POSES.baton);
    const mat = toyMaterial(); const inst = (g: THREE.BufferGeometry, n: number) => { const m = new THREE.InstancedMesh(g, mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.receiveShadow = true; return m; };
    this.sleeves = inst(sleeveGeometry(), 2); this.gears = inst(gearGeometry(), 4);
    const bl = LEN / S; this.baton = new THREE.Mesh(batonGeometry(bl), toyMaterial({ key: 'hands-baton', hook: s => { s.uniforms.uBend = this.bend; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uBend;').replace('#include <begin_vertex>', `#include <begin_vertex>\nfloat bt=clamp(-position.z/${bl.toFixed(4)},0.,1.);transformed+=uBend*(bt*bt*(1.-bt)*4.);`); } }));
    this.key = new THREE.Mesh(keyGeometry(), mat); this.plate = new THREE.Mesh(keyPlateGeometry(), mat);
    for (const m of [this.baton, this.key, this.plate]) m.frustumCulled = false; this.key.castShadow = true; this.key.receiveShadow = this.plate.receiveShadow = true;
    this.group.add(this.R.rig.mesh, this.L.rig.mesh, this.sleeves, this.gears, this.baton, this.key, this.plate, this.trail.group); this.group.visible = false; scene.add(this.group);
  }

  onEvent(e: GameEvent, ctx: FrameCtx): void {
    if (e.k === 'wind') { this.keyT += fin(e.amount) * WIND_TURNS * Math.PI * 2; this.idle = 0; return; }
    if (e.k === 'phase') { this.cueT = this.cutT = 9; if (e.phase === 'wind') { this.keyA = this.keyT = 0; this.idle = 9; } return; }
    if (e.k !== 'judge') return; const good = e.grade === 'parlak' ? 1 : e.grade === 'iyi' ? 0.6 : 0, calm = ctx.reducedMotion ? 0.4 : 1;
    if (e.what === 'beat' && good) {
      this.beatK = good; _col.set(good === 1 ? 0xffe2a8 : 0xd9efe2); this.trail.hit((good === 1 ? 1.15 : 0.6) * calm, _col);
      const n = Math.round((good === 1 ? 9 : 4) * (1 + this.tier.x * 0.7 + this.tier.y * 0.5) * calm * (ctx.quality === 'low' ? 0.5 : 1)); this.trail.burst(this.tip.x, this.tip.y, this.tip.z, n, 0.8 + 0.3 * good); if (this.tier.z > 0.5 && good === 1) this.trail.burst(this.tip.x, this.tip.y, this.tip.z, 2, 0.7, 2);
    } else if (e.what === 'cue' && e.zone && ZONES[e.zone]) { this.cueT = 0; this.cueZone = e.zone; if (good) { this.zoneHold = 1.1; this.zoneCol.set(ZONES[e.zone].color); } }
    else if (e.what === 'cut') { this.cutT = 0; if (good) { _col.set(0xffe2a8); this.trail.hit(0.9 * calm, _col); } }
  }

  update(ctx: FrameCtx): void {
    const dt = Math.min(0.05, Math.max(0, fin(ctx.dt))), ph = ctx.phase, t = ctx.time; const show = ph === 'play' || ph === 'wind' || ph === 'tune' || ph === 'broken';
    this.vis += ((show ? 1 : 0) - this.vis) * damp(show ? 6 : 5, dt); if (!show && this.vis < 0.004) this.vis = 0; if (show && this.vis > 0.997) this.vis = 1;
    this.group.visible = this.vis > 0; if (!this.group.visible) { this.seen = false; return; }
    const drop = Math.pow(1 - this.vis, 1.3) * 1.15, asp = ctx.camera?.aspect || 1.78; this.hw = 1.49 * asp;
    const wind = ph === 'wind'; this.wk += ((wind ? 1 : 0) - this.wk) * damp(7, dt); if (Math.abs(this.wk - (wind ? 1 : 0)) < 0.002) this.wk = wind ? 1 : 0;
    this.cueT += dt; this.cutT += dt; this.idle += dt; this.beatK *= Math.exp(-dt * 9); this.zoneHold = Math.max(0, this.zoneHold - dt);
    this.updateKey(ctx, dt, drop); this.updateRight(ctx, dt, drop); this.updateLeft(ctx, dt, drop);
    // kollar + dişliler
    let gi = 0; for (let i = 0; i < 2; i++) {
      const A = i ? this.L : this.R; A.finish(t + i * 1.7, ctx.reducedMotion); _m.compose(A.pos, A.armRot, _s1.setScalar(S)); this.sleeves.setMatrixAt(i, _m); const turn = (ctx.beat + this.beatK * 0.15) * 0.42 * A.side + (this.keyA * this.wk) * 0.8;
      for (const g of GEARS) { _q.setFromEuler(_e.set(0.065, turn * g[4] + g[5], 0, 'XYZ')); _n.compose(_a.set(g[0] * A.side, g[1], g[2]), _q, _b.set(g[3], 1, g[3])); this.gears.setMatrixAt(gi++, _n.premultiply(_m)); }
    } _s1.setScalar(1); this.sleeves.instanceMatrix.needsUpdate = this.gears.instanceMatrix.needsUpdate = true;
    this.updateTrail(ctx, dt);
  }

  private updateRight(ctx: FrameCtx, dt: number, drop: number): void {
    const r = ctx.input.right, x = fin(r.x), y = fin(r.y); const tip = this.tip.set(PLAY.cx + x * PLAY.s, PLAY.cy + y * PLAY.s - drop, PLAY.cz);
    if (!this.seen) { this.ptip.copy(tip); this.vel.set(0, 0, 0); this.lag.set(0, 0, 0); this.lagV.set(0, 0, 0); this.seen = true; }
    if (dt > 0) { _a.copy(tip).sub(this.ptip).divideScalar(dt).clampLength(0, 4); this.vel.lerp(_a, damp(26, dt)); this.ptip.copy(tip); }
    // yaylı gecikme: el hız yönünde önden gider, uç arkadan savrulur
    const n = 3, h = dt / n; for (let i = 0; i < n; i++) { _a.copy(this.vel).multiplyScalar(-0.155).clampLength(0, 0.42).sub(this.lag).multiplyScalar(560).addScaledVector(this.lagV, -22); this.lagV.addScaledVector(_a, h); this.lag.addScaledVector(this.lagV, h); } this.lag.clampLength(0, 0.6);
    const dir = _f.set(-0.34 + 0.13 * Math.max(-1.6, Math.min(1.6, x)), 0.44 - 0.10 * y, -0.84).add(this.lag); dir.z = Math.min(dir.z, -0.35); dir.normalize();
    // bagetin doğrultusunu tutuş eksenine oturt
    _u.set(0.34 + 0.35 * this.lag.x, 0.86, 0.36); const Mw = frame(_n, dir, _u); _u.set(0, 1, 0); const Mh = frame(_m, gripD, _u).transpose(); const A = this.R;
    A.rot.setFromRotationMatrix(Mw.multiply(Mh)); _b.copy(gripP).multiplyScalar(S).applyQuaternion(A.rot); A.pos.copy(tip).addScaledVector(dir, -LEN).sub(_b);
    const b = this.baton, bs = 1 - ss(0.25, 0.75, this.wk); b.visible = bs > 0.01; if (b.visible) { b.position.copy(tip).addScaledVector(dir, -LEN); b.quaternion.setFromUnitVectors(_z, dir); b.scale.setScalar(S * bs); _q.copy(b.quaternion).invert(); this.bend.value.copy(this.lagV).multiplyScalar(ctx.reducedMotion ? 0 : 0.0032).applyQuaternion(_q).clampLength(0, 0.028); this.bend.value.z = 0; }
    if (this.wk > 0) { const o = this.keyHand(1); A.pos.lerp(this.gp, this.wk); A.rot.slerp(this.gq, this.wk); A.shape(dt, 16, this.wk > 0.35 ? POSES.key : POSES.baton, POSES.open, this.wk > 0.35 ? Math.max(o, 1 - ss(0.35, 0.95, this.wk)) : 0); }
    else A.shape(dt, 14, POSES.baton, POSES.rest, 0);
  }

  /** Anahtardaki el: gp/gq hedefini yazar, bırakma miktarını (0 tutuyor .. 1 açık) döndürür. Tümüyle anahtar açısından türetilir. */
  private keyHand(side: number): number {
    const P = Math.PI; let c = -this.keyA % P; if (c > P / 2) c -= P; if (c < -P / 2) c += P;       // saat yönü: açı azalır
    let phi = c, rel = 0; if (c < -HOLD || c > HOLD) { const u = c < 0 ? (-c - HOLD) / (P - 2 * HOLD) : 1 - (c - HOLD) / (P - 2 * HOLD); rel = Math.sin(u * P); phi = -HOLD + 2 * HOLD * ss(0.08, 0.92, u); }
    const ks = KEY.s * PLAY.s / 0.62, kx = PLAY.cx + KEY.x, ky = PLAY.cy + KEY.y, kz = PLAY.cz + KEY.z; const a = side > 0 ? phi : phi + P, ca = Math.cos(a), sa = Math.sin(a);
    // el sırtı dışarı (radyal), parmaklar ileri; kulbun kenarı baş parmakla parmaklar arasında
    _u.set(ca, sa, 0.10); _f.set(-side * 0.10 - ca * 0.10, 0.30 - sa * 0.10, -0.92); basis(this.gq, _f, _u);
    const out = 0.262 * ks + rel * 0.075; _b.set(-0.006 * side, -0.031, -0.088).multiplyScalar(S).applyQuaternion(this.gq); this.gp.set(kx + ca * out, ky + sa * out, kz + rel * 0.075).sub(_b); this.gp.y -= (1 - this.kv) * 0.5; return rel;
  }

  private updateKey(ctx: FrameCtx, dt: number, drop: number): void {
    const wind = ctx.phase === 'wind'; this.kv += ((wind ? 1 : 0) - this.kv) * damp(wind ? 6.5 : 9, dt); const k = this.kv; const on = k > 0.01; this.key.visible = this.plate.visible = on;
    // boşta: eller bırakma aralığında takılmasın, bir sonraki kavrayışa süzülsün
    if (this.idle > 0.35 && wind) { const P = Math.PI, m = ((this.keyT + P / 2) % P + P) % P - P / 2; if (m > HOLD - 0.02 || m < -HOLD) this.keyT += dt * 2.6; }
    this.keyA += (this.keyT - this.keyA) * damp(15, dt); if (!on) return;
    const s = KEY.s * PLAY.s / 0.62 * (0.7 + 0.3 * ss(0, 1, k)), y = PLAY.cy + KEY.y - (1 - k) * 0.75 - drop; this.key.position.set(PLAY.cx + KEY.x, y, PLAY.cz + KEY.z); this.key.scale.setScalar(s); this.key.rotation.z = -this.keyA; this.plate.position.copy(this.key.position); this.plate.scale.setScalar(s);
  }

  private updateLeft(ctx: FrameCtx, dt: number, drop: number): void {
    const l = ctx.input.left, A = this.L, lift = Math.min(1, Math.max(0, fin(l.lift))), act = l.active && ctx.phase !== 'broken'; let pose: Pose = POSES.rest, pose2: Pose = POSES.rest, w = 0, rate = 9, roll = 42; const T = this.lpt, F = _f;
    const rx = -Math.min(1.25, this.hw * 0.62);
    if (act) {
      T.set(Math.max(-this.hw * 0.92, Math.min(this.hw * 0.92, NUANCE_X + (fin(l.x, -0.95) + 0.95) * 0.5)), fin(l.y, -0.55), 0); const at = fin(ctx.attention?.tiz); if (at > 0.05 && T.y > -0.2) T.y += (-0.2 - T.y) * Math.min(1, at * 1.3); const d = dt > 0 ? (lift - this.pl) / dt : 0; this.up += (Math.max(-1, Math.min(1, d * 1.6)) - this.up) * damp(5, dt);
      // yükselirken avuç yukarı açılır; alçakta ya da inerken avuç aşağı (sus)
      const o = ss(0.10, 0.62, lift * 0.85 + this.up * 0.5 + 0.10); pose = POSES.palmDown; pose2 = POSES.palmUp; w = o; roll = 10 + 152 * o; F.set(0.24 - 0.10 * o, 0.36 + 0.16 * o + 0.22 * lift, -0.86);
      if (l.fist) { pose = pose2 = POSES.fist; roll = -14; rate = 18; F.set(0.34, 0.52, -0.78); }
    } else { T.set(rx, ctx.phase === 'broken' ? -1.32 : -1.16, 0); F.set(0.34, 0.12, -0.9); if (ctx.phase === 'broken') F.y = -0.35; }
    this.pl = lift;
    if (this.cutT < 0.75) { const c = this.cutT; pose = POSES.gather; pose2 = POSES.fist; w = ss(0.0, 0.07, c); rate = 34; roll = -14; F.set(0.34, 0.52, -0.78); T.y = Math.max(T.y, -0.5) + 0.16 * Math.sin(Math.min(1, c / 0.22) * Math.PI) - 0.10 * ss(0.12, 0.3, c); }
    else if (this.cueT < 0.47) {
      const z = ZONES[this.cueZone], k = ss(0, 0.07, this.cueT); T.y = Math.max(T.y, -0.62); T.x += Math.max(-0.45, Math.min(0.45, (z.x - T.x) * 0.3)) * k; T.y += Math.max(-0.3, Math.min(0.38, (z.y - T.y) * 0.32)) * k;
      this.world(z.x, z.y, 2.4, _a); this.world(T.x, T.y, RAY, _b); F.copy(_a).sub(_b).normalize(); F.y += 0.10; pose = pose2 = POSES.point; roll = 24; rate = 30;
    }
    const fast = this.cueT < 0.47 || this.cutT < 0.4; this.lp.lerp(T, damp(fast ? 24 : 13, dt)); F.normalize(); this.lF.lerp(F, damp(fast ? 26 : 9, dt)).normalize(); this.roll += (roll - this.roll) * damp(fast ? 22 : 7.5, dt);
    // roll: 0 avuç aşağı, 90 baş parmak yukarı, 180 avuç yukarı
    _d.copy(this.lF).cross(_u.set(0, 1, 0)).normalize(); const up = _b.copy(_d).cross(this.lF), ro = this.roll * D; _u.copy(up).multiplyScalar(Math.cos(ro)).addScaledVector(_d, -Math.sin(ro)); _b.copy(this.lF); basis(A.rot, _b, _u);
    this.world(this.lp.x, this.lp.y, RAY, A.pos); A.pos.addScaledVector(this.lF, -0.085 * S); A.pos.y -= drop;
    if (this.wk > 0) { const o = this.keyHand(-1); A.pos.lerp(this.gp, this.wk); A.rot.slerp(this.gq, this.wk); if (this.wk > 0.35) { pose = POSES.key; pose2 = POSES.open; w = Math.max(o, 1 - ss(0.35, 0.95, this.wk)); rate = 16; } }
    A.shape(dt, rate, pose, pose2, w);
  }
  /** oyun düzlemi noktasını göz ışını boyunca k oranında ver */
  private world(x: number, y: number, k: number, out: THREE.Vector3): void { out.set(EYE.x + (PLAY.cx + x * PLAY.s - EYE.x) * k, EYE.y + (PLAY.cy + y * PLAY.s - EYE.y) * k, EYE.z + (PLAY.cz - EYE.z) * k); }

  private updateTrail(ctx: FrameCtx, dt: number): void {
    const u = this.trail.uni, c = fin(ctx.combo), k = damp(4, dt); this.tier.x += ((c >= 10 ? 1 : 0) - this.tier.x) * k; this.tier.y += ((c >= 25 ? 1 : 0) - this.tier.y) * k; this.tier.z += ((c >= 50 ? 1 : 0) - this.tier.z) * k; u.uTier.value.copy(this.tier);
    const play = ctx.phase === 'play' ? 1 : ctx.phase === 'tune' ? 0.6 : 0; u.uAlpha.value += (play * this.vis * (1 - this.wk) - u.uAlpha.value) * damp(8, dt); u.uLow.value = ctx.quality === 'low' ? 1 : 0; this.renderer.getDrawingBufferSize(this.size); u.uPx.value = this.size.y;
    // bölge rengi: yaklaşan giriş ya da az önce verilen giriş; yoksa ılık pirinç
    let best = 0; _col.set(0xffa95c); if (this.zoneHold > 0) { best = Math.min(1, this.zoneHold * 2); _col.lerp(this.zoneCol, best); } else for (const z of ZONE_IDS) { const a = fin(ctx.attention?.[z]); if (a > best) { best = a; } } if (this.zoneHold <= 0 && best > 0.05) for (const z of ZONE_IDS) if (ctx.attention[z] === best) { _col.lerp(this.tmpC.set(ZONES[z].color), Math.min(1, best * 1.2)); break; }
    u.uZone.value.lerp(_col, damp(6, dt));
    this.trail.group.visible = u.uAlpha.value > 0.004; const life = 0.42 + 0.13 * this.tier.x + 0.15 * this.tier.y + 0.15 * this.tier.z, q = ctx.quality === 'low' ? 0.4 : 1;
    this.trail.update(this.tip.x, this.tip.y, this.tip.z, dt, life, (0.35 + 0.8 * this.tier.x + 0.7 * this.tier.y + 0.6 * this.tier.z) * q * (ctx.reducedMotion ? 0.4 : 1), this.tier.z > 0.5);
  }
  private tmpC = new THREE.Color();

  dispose(): void { this.trail.dispose(); this.group.traverse(o => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); }); this.group.removeFromParent(); }
}
