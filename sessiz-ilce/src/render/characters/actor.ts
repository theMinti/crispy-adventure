// Oyuncu canlandırıcısı: sim durumundan poz girdisi, geçiş harmanı, eldeki eşya matrisleri. Hem oyun hem portre kullanır.
import * as THREE from 'three';
import type { Act, ItemInst, Player, World } from '../../core/types';
import { angDiff, clamp } from '../../core/math';
import { B, P, PALM_Y, PALM_Z, Q, V, at, eulRel } from './rig';
import { SNAP, blendFrom, haftGrip, onChest, regrip, save } from './pose';
import { Hp, I, O, evalPlayer, stride } from './posePlayer';
import { buildHeld, buildProps, heldClass, heldKey, isPump, isSingle, loadWeapons, type HeldModel } from './held';
import { useShape, writeBones, type Shape } from './people';

const LEG: Record<string, number> = { rLeg: 1, rFoot: 1, lLeg: -1, lFoot: -1 }, FAST = new Set<Act>(['swing', 'stab', 'shove', 'hit', 'throw', 'stomp', 'shoot']), KEEP = new Set<Act>(['swing', 'stab', 'shove', 'stomp', 'throw', 'reload', 'rack', 'hit', 'none', 'shoot', 'chop']);
const GROUND = new Set<Act>(['sleep', 'sit', 'dead', 'fall', 'build', 'vault', 'climb']);
const _q = new THREE.Quaternion(), _y = new THREE.Quaternion(), _v = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
export class PlayerActor {
  readonly root = new THREE.Group(); yaw = 0; x = 0; z = 0; y = 0; lie = 0; private lx = NaN; private lz = 0; private sp = 0; private mv = 0; private run = 0; private cr = 0; private aim = 0; private ph = 0; private back = false; private mdx = 1; private mdz = 0;
  private snap = new Float32Array(SNAP); private act: Act = 'none'; private actSeed = 0; private bl = 1; private blT = 0.14; private first = true; private kA = ''; shot = 9; turning = false; private r?: HeldModel; private l?: HeldModel; private rk = ' '; private lk = ' '; private readonly props = buildProps(); private bed = 0; private seat = 0; private t0 = 0;
  constructor(private portrait = false) { for (const k in this.props) this.root.add(this.props[k]); void loadWeapons(); }
  private swap(it: ItemInst | undefined, old: HeldModel | undefined, key: string): HeldModel | undefined { if (old) this.root.remove(old.group); if (!key || !it) return undefined; const h = buildHeld(it); h.group.traverse(o => { o.frustumCulled = false; }); h.group.matrixAutoUpdate = false; this.root.add(h.group); return h; }
  /** Yakındaki yatak/koltuk yüksekliği */
  private support(w: World | undefined, act: Act, x: number, z: number): void { this.bed = this.seat = 0; if (!w) return; let d0 = 1.9; for (const p of w.props) { if (!p || p.removed) continue; const d = Math.abs(p.x - x) + Math.abs(p.z - z); if (d > d0) continue; if (act === 'sleep') { const h = /^(bed|bed2|cellbunk|hospbed)$/.test(p.kind) ? 0.52 : p.kind === 'sofa' ? 0.42 : p.kind === 'b_bed' ? 0.2 : 0; if (h) { this.bed = h; d0 = d; } } else if (/chair|stool|sofa|bench|^bed/.test(p.kind)) { this.seat = p.kind.startsWith('bed') ? 0.52 : 0.44; d0 = d; } } }
  /** a: kemik satırı. aimYaw: bakış yönü (dünya) */
  update(p: Player, shape: Shape, a: Float32Array, x: number, z: number, aimYaw: number, dt: number, alpha: number, world?: World): void {
    const first = this.first; if (first) { this.yaw = aimYaw; this.first = false; this.lx = x; this.lz = z; } let vx = 0, vz = 0; if (dt > 0) { vx = (x - this.lx) / dt; vz = (z - this.lz) / dt; const v = Math.hypot(vx, vz); if (v > 14) { vx = vz = 0; } } this.lx = x; this.lz = z; this.x = x; this.z = z; const v = Math.hypot(vx, vz), e = (k: number) => 1 - Math.exp(-dt * k);
    this.sp += (v - this.sp) * e(14); const act = p.dead ? 'dead' : p.act, still = GROUND.has(act); this.mv += ((v > 0.25 && !still ? 1 : 0) - this.mv) * e(11); this.run += ((this.sp > 3 ? 1 : this.sp > 2.5 ? (this.sp - 2.5) * 2 : 0) - this.run) * e(9); this.cr += ((p.crouch && !still ? 1 : 0) - this.cr) * e(10); const wantAim = p.aiming || act === 'shoot' || (this.shot < 0.5); this.aim += ((wantAim ? 1 : 0) - this.aim) * e(13);
    // kök yönü: bacaklar harekete, gövde nişana
    let tgt = aimYaw, rate = 9; this.turning = false; if (v > 0.25 && !still) { const md = Math.atan2(vz, vx), rel = angDiff(aimYaw, md); if (this.back ? Math.abs(rel) < 1.45 : Math.abs(rel) > 1.85) this.back = !this.back; const r2 = this.back ? angDiff(Math.PI, rel) : rel; tgt = aimYaw + clamp(r2, -0.95, 0.95); const m = md - this.yaw, k = e(12); this.mdx += (Math.cos(m) - this.mdx) * k; this.mdz += (Math.sin(m) - this.mdz) * k; rate = 11; }
    else if (!still && !this.portrait) { const d = angDiff(this.yaw, aimYaw), lim = this.aim > 0.5 ? 0.5 : 0.85; if (Math.abs(d) < lim && !this.t0) tgt = this.yaw; else { this.t0 = Math.abs(d) > 0.08 ? 1 : 0; this.turning = true; rate = 7; } } else if (still) rate = 5; if (v > 0.25) this.t0 = 0;
    const dy = angDiff(this.yaw, tgt) * (first ? 1 : e(rate)); this.yaw += dy; I.turn = dt > 0 ? clamp(dy / dt, -4, 4) : 0; const st = stride(this.sp, this.run, this.cr); this.ph += this.sp * dt / st * (this.mv > 0.02 ? 1 : 0);
    let limp = 0; for (const w of p.wounds) { const s = LEG[w.part]; if (s && (w.sev > 0.35 || w.kind === 'fracture')) limp += s * w.sev * (w.kind === 'fracture' ? 1.4 : 0.9); }
    const rk = heldKey(p.right), lk = p.left && p.left.uid !== p.right?.uid ? heldKey(p.left) : ''; if (rk !== this.rk) { this.r = this.swap(p.right, this.r, rk); this.rk = rk; this.begin('eşya', 0.18); } if (lk !== this.lk) { this.l = this.swap(p.left, this.l, lk); this.lk = lk; }
    if (act !== this.act || p.actSeed !== this.actSeed) { const n = act === 'shoot' && this.act === 'none' || act === 'none' && this.act === 'shoot'; if (!n) { this.begin(act, FAST.has(act) ? 0.07 : act === 'dead' ? 0.12 : 0.2); if (act === 'sleep' || act === 'sit') this.support(world, act, x, z); } this.act = act; this.actSeed = p.actSeed; }
    I.act = act; I.dur = p.actDur || 1; I.t = act === 'dead' ? (p.act === 'dead' ? p.actT : 1) : clamp(p.actT + (alpha - 1) / 30 / I.dur, 0, 1); I.seed = p.actSeed % 1 || (p.actSeed * 0.618) % 1; I.time += dt; I.held = heldClass(p.right); I.pump = isPump(p.right); I.single = isSingle(p.right); I.leftItem = !!lk; const h = this.r; if (h) { I.lx = h.left.x; I.ly = h.left.y; I.lz = h.left.z; I.magx = h.mag[0]; I.magy = h.mag[1]; I.len = h.length; }
    I.phase = this.ph; I.speed = this.sp; I.mdx = this.mdx; I.mdz = this.mdz; I.mv = this.mv; I.run = this.run; I.crouch = this.cr; I.aim = this.aim; I.tw = still ? 0 : clamp(angDiff(this.yaw, aimYaw), -1.5, 1.5); I.limp = clamp(limp, -1, 1); I.tired = clamp((55 - p.endurance) / 45, 0, 1); this.shot += dt; I.shot = this.shot; I.seat = this.seat; I.bed = this.bed;
    useShape(shape); evalPlayer(); if (this.bl < 1) { this.bl = Math.min(1, this.bl + dt / this.blT); const k = this.bl * this.bl * (3 - 2 * this.bl); blendFrom(this.snap, k); regrip(); } this.y = O.y; this.lie = act === 'dead' || act === 'sleep' ? 1 : 0; writeBones(a); this.cur();
    // eşya matrisleri
    const s = shape.scale; this.root.position.set(x, this.y, z); this.root.quaternion.setFromAxisAngle(UP, -this.yaw); this.root.scale.setScalar(s);
    const longish = I.held === 'rifle', back = O.hide && longish && act !== 'sleep' && act !== 'dead' && act !== 'fall'; if (back) onChest(-0.17, 0.0, 0.05, 1.45, 1.15, 0); if (h) { h.group.visible = (!O.hide || back) && I.held !== 'none' && (KEEP.has(act) || !O.hide || back); this.place(h.group, B.weapon); }
    if (this.l) { const vis = this.l.group.visible = !O.hide && O.prop === Hp.none; if (vis) { at(B.lHand, 0.0, PALM_Y, PALM_Z); const px = V[0], py = V[1], pz = V[2]; const it = heldClass(p.left); if (it === 'tool') { eulRel(B.weapon, B.chest, I.tw * 0, 0, 0); _q.setFromAxisAngle(UP, -I.tw); _y.setFromAxisAngle(_v.set(0, 0, 1), -0.12); _q.multiply(_y); } else { const g = haftGrip(0.4), o = B.lHand * 4; _q.set(Q[o], Q[o + 1], Q[o + 2], Q[o + 3]).multiply(_y.set(g[0], g[1], g[2], g[3])); } this.l.group.matrix.compose(_v.set(px, py, pz), _q, ONE); } }
    for (const k in this.props) { const m = this.props[k], on = O.prop === +k; m.visible = on; if (!on) continue; const H = O.propHand > 0 ? B.rHand : B.lHand; at(H, 0.0, PALM_Y - 0.01, PALM_Z * (O.propHand > 0 ? -1 : 1)); m.position.set(V[0], V[1], V[2]); const o = H * 4; m.quaternion.set(Q[o], Q[o + 1], Q[o + 2], Q[o + 3]); if (+k === Hp.can || +k === Hp.bottle || +k === Hp.mag) m.quaternion.setFromEuler(new THREE.Euler(0, 0, +k === Hp.bottle ? 1.9 * Math.min(1, Math.max(0, I.t * 5 - 0.2)) * (I.t < 0.85 ? 1 : 0) : 0)); if (+k === Hp.book) { at(B.rHand, 0, PALM_Y, -PALM_Z); const ax = V[0], ay = V[1], az = V[2]; at(B.lHand, 0, PALM_Y, PALM_Z); m.position.set((ax + V[0]) / 2 + 0.03, (Math.min(ay, V[1])) + 0.05, (az + V[2]) / 2); m.quaternion.setFromEuler(new THREE.Euler(0, -I.tw, -0.65)); } if (+k === Hp.hammer) { const g = haftGrip(0.25); m.quaternion.multiply(_y.set(g[0], g[1], g[2], g[3])); } }
    this.root.updateMatrixWorld(true);
  }
  private cur(): void { if (this.bl >= 1) save(this.last); else save(this.last); } private last = new Float32Array(SNAP);
  private begin(k: string, t: number): void { this.kA = k; this.snap.set(this.last); if (this.last[3] === 0 && this.last[7] === 0) return; this.bl = 0; this.blT = t; }
  private place(g: THREE.Object3D, b: number): void { const o = b * 4, i = b * 3; g.matrix.compose(_v.set(P[i], P[i + 1], P[i + 2]), _q.set(Q[o], Q[o + 1], Q[o + 2], Q[o + 3]), ONE); }
  muzzle(out: THREE.Vector3): boolean { const h = this.r; if (!h || !h.group.visible || heldClassIsGun(h) === false) return false; out.copy(h.muzzle).applyMatrix4(h.group.matrixWorld); return true; }
  refresh(): void { this.rk = this.lk = ' '; }
  dispose(): void { for (const k in this.props) this.props[k].geometry.dispose(); }
}
const heldClassIsGun = (h: HeldModel): boolean => I.held === 'rifle' || I.held === 'pistol' ? !!h : false;
