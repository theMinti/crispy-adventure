// Prosedürel poz sistemi: her Anim için gövde/ayak/silah/el hedefleri; IK elleri silaha, ayakları zemine kilitler.
import { Anim, Stance, type Role } from '../../core/types';
import { B, P, Q, V, at, eul, eulRel, fk, ik, ikError, rot, FARM, SHIN, THIGH, UARM } from './rig';

/** Silah ölçüleri (silah yereli: başlangıç = kabza, +X namlu). Model kurucu da bunları kullanır. */
export interface WSpec { lx: number; ly: number; mx: number; my: number; stock: number; heavy: number; kick: number }
const RIFLE: WSpec = { lx: 0.25, ly: 0.02, mx: 0.68, my: 0.085, stock: 0.31, heavy: 0, kick: 0.036 };
const SMG: WSpec = { lx: 0.2, ly: 0.01, mx: 0.42, my: 0.075, stock: 0.25, heavy: 0, kick: 0.022 };
export const WSPEC: Record<Role, WSpec> = {
  rifle: RIFLE, at: RIFLE, medic: RIFLE, engineer: RIFLE, droneop: SMG, mortar: SMG,
  mg: { lx: 0.27, ly: 0.01, mx: 0.9, my: 0.09, stock: 0.34, heavy: 1, kick: 0.03 },
  marksman: { lx: 0.29, ly: 0.02, mx: 1.04, my: 0.085, stock: 0.34, heavy: 0.5, kick: 0.075 },
};
export const LAUNCH_MX = 0.86;                       // omuz tüpünün ağzı (tüp yereli)
export const MORTAR = { x: 0.48, z: -0.2, elev: 1.25, len: 1.12, base: 0.06 }; // asker yereli
export const MORTAR_MUZZLE = [MORTAR.x + Math.cos(MORTAR.elev) * MORTAR.len, MORTAR.base + Math.sin(MORTAR.elev) * MORTAR.len, MORTAR.z] as const;

export const enum Tool { None, Mag, Grenade, Shovel, Hammer, Bag, Pad, Strap, Ctrl, Shell, Ammo, BoxMag, Stake }
export const enum Bit { MagOut = 1, NoMortar = 2, NoShovel = 4, NoRocket = 8, Goggles = 16, Bipod = 32 }

/** Poz girdisi (renderer doldurur). */
export const C = {
  anim: Anim.Idle as Anim, stance: Stance.Stand as Stance, role: 'rifle' as Role, t: 0, time: 0, seed: 0, phase: 0, speed: 0, mdx: 1, mdz: 0,
  ay: 0, ap: 0, shotT: 99, hitT: 99, supp: 0, lean: 0, reload: 2.5, tube: false /* omuz silahı kullanımda */, dist: 1 /* drag/heal eşine uzaklık */,
  deathV: 0, mirror: 1, drop: 0 /* havan: mermi bırakma ilerlemesi 0..1 */, fromLying: false, heavyPack: 0, still: false, pull: 0 /* gerçek hız m/s (sürüklenen için u.speed=0) */,
};
/** Model xz noktasındaki zeminin birim tabanına göre yüksekliği; renderer atar. */
export const ground = { on: false, fn: (_x: number, _z: number): number => 0 };
/** Poz çıktısı. */
export const O = { tool: 0 as Tool, bits: 0, lying: false, blobX: 0, blobL: 0.42, blobW: 0.34, maxErr: 0 };

const s = {
  px: 0, py: 0.93, pz: 0, pyw: 0, ppt: 0, prl: 0, syw: 0, spt: 0, srl: 0, cyw: 0, cpt: 0, crl: 0, hyw: 0, hpt: 0, hrl: 0, habs: false,
  rx: 0, ry: 0.09, rz: 0.13, ryw: 0.2, rpt: 0, rrl: 0, lx: 0, ly: 0.09, lz: -0.13, lyw: -0.2, lpt: 0, lrl: 0,
  rkx: 1, rky: 0, rkz: 0.2, lkx: 1, lky: 0, lkz: -0.2,
};
/** varsayılan duruş (karede yüzlerce kez: açık atama Object.assign'dan ucuz) */
function reset(): void { s.px = s.pz = s.pyw = s.ppt = s.prl = s.syw = s.spt = s.srl = s.cyw = s.cpt = s.crl = s.hyw = s.hpt = s.hrl = s.rx = s.rpt = s.rrl = s.lx = s.lpt = s.lrl = s.rky = s.lky = 0; s.py = 0.93; s.habs = false; s.ry = s.ly = 0.09; s.rz = 0.13; s.ryw = s.rkz = 0.2; s.lz = -0.13; s.lyw = s.lkz = -0.2; s.rkx = s.lkx = 1; }
const sin = Math.sin, cos = Math.cos, PI = Math.PI, TAU = PI * 2;
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
const ss = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const fr = (v: number) => v - Math.floor(v);
const n1 = (t: number, k: number) => sin(t * 1.0 + k * 17.1) * 0.5 + sin(t * 2.17 + k * 41.7) * 0.3 + sin(t * 3.71 + k * 7.3) * 0.2; // yumuşak gürültü ±1
/** [t0,v0,t1,v1,...] anahtar kareler, yumuşak geçiş */
function K(t: number, a: readonly number[]): number {
  const n = a.length; if (t <= a[0]) return a[1];
  for (let i = 2; i < n; i += 2) if (t < a[i]) { const u = (t - a[i - 2]) / (a[i] - a[i - 2]); return a[i - 1] + (a[i + 1] - a[i - 1]) * u * u * (3 - 2 * u); }
  return a[n - 1];
}

/** Gövde + bacaklar. Baskı ve isabet irkilmesi burada eklenir. */
function body(): void {
  const lying = O.lying;
  if (!lying && C.supp > 0.6) { const k = (C.supp - 0.6) / 0.4 * 0.6 + 0.4; s.py -= 0.05 * k; s.cpt -= 0.16 * k; s.hpt -= 0.2 * k; s.crl += 0.022 * k * sin(C.time * 31 + C.seed * 9); s.hyw += 0.05 * k * sin(C.time * 23 + C.seed * 5); s.pz += 0.006 * k * sin(C.time * 27); }
  if (C.hitT >= 0 && C.hitT < 0.5) { const k = Math.exp(-C.hitT * 8) * ss(0, 0.03, C.hitT + 0.01), d = fr(C.seed * 13.7 + Math.floor(C.time - C.hitT) * 0.37) < 0.5 ? -1 : 1; s.cyw += 0.45 * k * d; s.crl += 0.2 * k * d; s.cpt -= 0.28 * k; s.hpt -= 0.2 * k; if (!lying) s.py -= 0.06 * k; }
  let gR = 0, gL = 0;
  if (ground.on && !lying) { gR = clamp(ground.fn(s.rx, s.rz), -0.45, 0.45); gL = clamp(ground.fn(s.lx, s.lz), -0.45, 0.45); s.py += Math.min(gR, gL); }
  P[0] = s.px; P[1] = s.py; P[2] = s.pz; eul(B.pelvis, s.pyw, s.ppt, s.prl);
  eulRel(B.spine, B.pelvis, s.syw, s.spt, s.srl); fk(B.spine); eulRel(B.chest, B.spine, s.cyw, s.cpt, s.crl); fk(B.chest);
  if (s.habs) eul(B.head, s.hyw, s.hpt, s.hrl); else eulRel(B.head, B.chest, s.hyw, s.hpt, s.hrl);
  fk(B.head); fk(B.rArm); fk(B.lArm); fk(B.rThigh); fk(B.lThigh);
  ik(B.rThigh, B.rShin, s.rx, s.ry + gR, s.rz, THIGH, SHIN, s.rkx, s.rky, s.rkz, false); if (!C.still) O.maxErr = Math.max(O.maxErr, ikError); fk(B.rFoot); eul(B.rFoot, s.ryw, s.rpt, s.rrl);
  ik(B.lThigh, B.lShin, s.lx, s.ly + gL, s.lz, THIGH, SHIN, s.lkx, s.lky, s.lkz, false); if (!C.still) O.maxErr = Math.max(O.maxErr, ikError); fk(B.lFoot); eul(B.lFoot, s.lyw, s.lpt, s.lrl);
}
const hand = { err: 0, r: 0, l: 0 };
function rHand(x: number, y: number, z: number, px = -0.35, py = -0.8, pz = 0.5): void { ik(B.rArm, B.rFore, x, y, z, UARM, FARM, px, py, pz, true); hand.r = ikError; hand.err = Math.max(hand.err, ikError); }
function lHand(x: number, y: number, z: number, px = -0.1, py = -0.95, pz = -0.4): void { ik(B.lArm, B.lFore, x, y, z, UARM, FARM, px, py, pz, true); hand.l = ikError; hand.err = Math.max(hand.err, ikError); }
export const handErr = hand;
function put(b: number): void { const i = b * 3; P[i] = V[0]; P[i + 1] = V[1]; P[i + 2] = V[2]; }
function setP(b: number, x: number, y: number, z: number): void { const i = b * 3; P[i] = x; P[i + 1] = y; P[i + 2] = z; }
/** kemiği göğüs yerelinde tut */
function onChest(b: number, x: number, y: number, z: number, yaw: number, pitch: number, roll: number): void { at(B.chest, x, y, z); put(b); eulRel(b, B.chest, yaw, pitch, roll); }
function rGrip(px?: number, py?: number, pz?: number): void { at(B.weapon, -0.01, -0.03, 0.01); rHand(V[0], V[1], V[2], px, py, pz); }
function lGrip(px?: number, py?: number, pz?: number): void { const w = WSPEC[C.role]; at(B.weapon, w.lx, w.ly, -0.015); lHand(V[0], V[1], V[2], px, py, pz); }

function recoil(): number { return C.shotT >= 0 && C.shotT < 0.6 ? Math.exp(-C.shotT * 15) : 0; }
/** Dipçiği sağ omuza oturt; ay/ap yönüne nişan. dy: dirsek dayama düzeltmesi */
function shoulderWeapon(ay: number, ap: number, roll = 0, dy = 0): void {
  const w = WSPEC[C.role], k = recoil() * w.kick, j = k * (fr(C.time * 7.3 + C.seed) - 0.5);
  at(B.chest, 0.08, 0.2, 0.125); const x = V[0], y = V[1] + dy, z = V[2];
  eul(B.weapon, ay + j * 1.2, ap + k * 1.6, roll); rot(B.weapon, w.stock - k, -w.my + 0.01, 0); V[0] += x; V[1] += y; V[2] += z; put(B.weapon);
}
/** Tüpü sağ omuza oturt. */
function shoulderTube(ay: number, ap: number, dy = 0): void {
  const k = C.shotT >= 0 && C.shotT < 0.8 ? Math.exp(-C.shotT * 7) : 0; at(B.chest, 0.0, 0.33, 0.17); const x = V[0], y = V[1] + dy, z = V[2];
  eul(B.launcher, ay, ap + k * 0.1, 0); rot(B.launcher, 0.02 - k * 0.05, 0, 0); V[0] += x; V[1] += y; V[2] += z; put(B.launcher);
}
const slungRifle = () => onChest(B.weapon, -0.2, 0.06, -0.05, 1.45, 1.1, 0);
const slungTube = () => onChest(B.launcher, -0.24, 0.08, 0, 1.5, 1.05, 0);
/** iki elle omuz tüpü */
function tubeHands(): void { at(B.launcher, 0.13, -0.12, 0); rHand(V[0], V[1], V[2], -0.2, -1, 0.4); at(B.launcher, 0.31, -0.11, -0.02); lHand(V[0], V[1], V[2], 0, -1, -0.3); }

type Hold = 'low' | 'port' | 'cradle' | 'hip' | 'ready';
/** Silahı göğüs önünde tut (tanksavarcı tüpünü omzunda taşır, tüfek sırtta). */
function hold(h: Hold, bob = 0): void {
  const w = WSPEC[C.role];
  if (C.role === 'at') { // tüp sağ omuzda, sol kol serbest (yürüyüşle sallanır)
    onChest(B.launcher, -0.02, 0.33, 0.19, -0.04, 0.16 + bob * 0.3, 0); slungRifle();
    at(B.launcher, 0.31, -0.06, 0); rHand(V[0], V[1], V[2], 0.1, -1, 0.5);
    const sw = h === 'port' ? sin(C.phase * TAU) * 0.3 : C.speed > 0.2 ? sin(C.phase * TAU) * 0.2 : 0.04;
    at(B.chest, 0.08 + sw, h === 'port' ? -0.16 + Math.abs(sw) * 0.3 : -0.32 + Math.abs(sw) * 0.2, -0.27); lHand(V[0], V[1], V[2], -1, -0.2, -0.2); return;
  }
  slungTube();
  if (h === 'low') onChest(B.weapon, 0.2, -0.05 - w.heavy * 0.05, 0.15, -0.55, -0.5 + bob, 0.15);
  else if (h === 'port') onChest(B.weapon, 0.24, -0.08, 0.13, -0.85 + bob, 0.5 - w.heavy * 0.35, -0.15);
  else if (h === 'cradle') onChest(B.weapon, 0.2, -0.02, 0.16, -1.05, 0.12 + bob, 0.1);
  else if (h === 'hip') onChest(B.weapon, 0.18, -0.13, 0.19, -0.3, -0.12 + bob, 0);
  else onChest(B.weapon, 0.24, 0.02, 0.13, -0.38, -0.2 + bob, 0.05);
  rGrip(); lGrip();
}

/** Adım döngüsü uzunluğu (m) — renderer faz ilerletirken aynısını kullanır: faz += v·dt / L → basan ayak zeminde kaymaz. */
export function cycleLen(a: Anim, v: number): number {
  switch (a) {
    case Anim.Run: return 0.9 + 0.34 * v;
    case Anim.CrouchWalk: case Anim.CrouchAim: case Anim.CrouchIdle: return 0.42 + 0.32 * v;
    case Anim.Crawl: return 0.72; case Anim.Drag: return 0.42 + 0.34 * v;
    default: return 0.5 + 0.38 * v;
  }
}
const g = { yr: 0, yl: 0 };
/** Adım: duty = yerde kalma oranı. Basma süresince ayak gövdeye göre tam -hızla geri gider. */
function gait(L: number, duty: number, lift: number, heel: number, toe: number, bias: number, wid: number, run: boolean): void {
  const dx = C.mdx, dz = C.mdz, back = dx < -0.3 ? -1 : 1;
  for (let i = 0; i < 2; i++) {
    const ph = fr(C.phase + i * 0.5), half = L * duty * 0.5; let al: number, y = 0, pt: number;
    if (ph < duty) { const u = ph / duty; al = mix(half, -half, u) + bias; const b = back > 0 ? u : 1 - u; pt = b > 0.55 ? -heel * ss(0.55, 1, b) : toe * (1 - ss(0, 0.2, b)); }
    else { const u = (ph - duty) / (1 - duty), e = u * u * (3 - 2 * u); al = mix(-half, half, e) + bias; y = lift * sin(PI * Math.pow(u, run ? 0.72 : 0.85)); const b = back > 0 ? u : 1 - u; pt = mix(-heel, toe, ss(0.1, 0.9, b)) - (run ? 0.7 * sin(PI * Math.min(1, u * 1.25)) : 0); }
    const up = pt < 0 ? 0.15 * sin(-pt) : 0.06 * sin(pt), fw = pt < 0 ? 0.15 * (1 - cos(pt)) : 0; // topuk kalkınca bilek burun etrafında döner
    const x = dx * al + fw, z = dz * al + (i ? -wid : wid);
    if (i) { s.lx = x; s.lz = z; s.ly = 0.09 + y + up; s.lpt = pt; s.lyw = -0.06; } else { s.rx = x; s.rz = z; s.ry = 0.09 + y + up; s.rpt = pt; s.ryw = 0.06; }
  }
}
const breath = () => sin(C.time * 1.9 + C.seed * 30) * 0.012;

/** Nişan gövdesi: sol omuz önde; bel dönüşü kalça-omurga-göğüse dağılır. */
function aimTorso(lean: number, pel: number, blade = 0.5): void {
  const ay = C.ay, p = ay * 0.3 + pel; s.pyw = p; const r = ay + blade - p; s.syw = r * 0.4; s.cyw = r * 0.6; s.spt = lean * 0.45 + C.ap * 0.15; s.cpt = lean * 0.55 + C.ap * 0.3 + breath();
  const k = recoil() * WSPEC[C.role].kick; s.cpt += k * 0.9; s.cyw += k * 0.7;
  s.habs = true; s.hyw = ay; s.hpt = C.ap - 0.04 + k; s.hrl = C.tube ? -0.16 : 0.2;
}
function aimHands(dy = 0, roll = 0): void {
  if (C.tube) { shoulderTube(C.ay, C.ap, dy); slungRifle(); tubeHands(); return; }
  slungTube(); shoulderWeapon(C.ay, C.ap, roll, dy); rGrip(-0.25, -0.75, 0.6); lGrip(0, -1, -0.25);
}
function kneelLegs(): void { // sağ diz yerde, sol ayak önde
  s.py = 0.47; s.px = -0.02; s.rx = -0.4; s.ry = 0.14; s.rz = 0.15; s.rpt = -1.15; s.ryw = 0.1; s.rkx = 0.5; s.rky = -1; s.rkz = 0.25;
  s.lx = 0.32; s.ly = 0.09; s.lz = -0.15; s.lyw = -0.05; s.lkx = 1; s.lky = 0.6; s.lkz = -0.25;
}
function squatLegs(py: number): void { // çömelme: ayaklar önlü arkalı, sağ topuk havada
  s.py = py; s.px = -0.08; s.rx = -0.22; s.ry = 0.17; s.rz = 0.16; s.rpt = -0.55; s.ryw = 0.3; s.rkx = 1; s.rky = -0.1; s.rkz = 0.45;
  s.lx = 0.2; s.lz = -0.16; s.lyw = -0.12; s.lkx = 1; s.lky = 0.2; s.lkz = -0.35;
}
function proneBody(chest = 0.3): void {
  O.lying = true; O.blobL = 0.95; O.blobW = 0.36; O.blobX = -0.1; s.px = -0.2; s.py = 0.15; s.ppt = -1.52; s.spt = 0.12; s.cpt = chest; s.habs = true; s.hpt = 0.02;
  s.rx = -1.0; s.ry = 0.082; s.rz = 0.24; s.rpt = -2.86; s.ryw = -0.5; s.lx = -0.98; s.ly = 0.082; s.lz = -0.26; s.lpt = -2.86; s.lyw = 0.55; s.rkx = 0; s.rky = -1; s.rkz = 0.7; s.lkx = 0; s.lky = -1; s.lkz = -0.7;
}
function supineBody(): void {
  O.lying = true; O.blobL = 0.95; O.blobW = 0.36; O.blobX = 0; s.px = 0; s.py = 0.13 + C.heavyPack * 0.07; s.ppt = 1.54;
  s.rx = 0.82; s.ry = 0.085; s.rz = 0.15; s.rpt = 1.25; s.ryw = 0.5; s.lx = 0.82; s.ly = 0.085; s.lz = -0.15; s.lpt = 1.25; s.lyw = -0.5; s.rkx = 0; s.rky = 1; s.rkz = 0.35; s.lkx = 0; s.lky = 1; s.lkz = -0.35;
}
function dropWeapon(x: number, z: number, yaw: number): void { setP(B.weapon, x, 0.045, z); eul(B.weapon, yaw, 0, PI / 2 * 0.97); }
function dropTube(x: number, z: number, yaw: number): void { setP(B.launcher, x, 0.09, z); eul(B.launcher, yaw, 0, 0.4); }
/** yerdeki alet işlerinde silah sırtta, tüp (varsa) de sırtta */
function slungAll(): void { onChest(B.weapon, C.role === 'at' ? -0.2 : -0.17, 0.02, -0.02, C.role === 'at' ? 1.75 : 1.5, 1.15, 0); slungTube(); }

function moveOrAimUpper(): boolean { return C.shotT >= 0 && C.shotT < 0.9; }

function deadPose(): void {
  const v = C.deathV & 3, m = C.mirror, sd = C.seed;
  s.habs = false;
  if (v === 0) { // sırtüstü, kollar açık
    supineBody(); s.px = -0.12; s.cyw = 0.12 * m; s.hyw = 0.55 * m; s.hpt = 0.1; s.rx = 0.66; s.rz = 0.26; s.lx = 0.62; s.lz = -0.3; s.ryw = 0.9; s.lyw = -0.9; body();
    rHand(-0.62 - sd * 0.12, 0.06, 0.6, 0, 0.2, 1); lHand(-0.34, 0.06, -0.72, 0.2, 0.1, -1); dropWeapon(-0.5, 0.95, 1.9 + sd); dropTube(-0.2, -0.95, 2.7);
  } else if (v === 1) { // yüzüstü
    proneBody(0.06); s.habs = false; s.px = 0.12; s.py = 0.13; s.ppt = -1.56; s.spt = 0; s.hyw = 1.0 * m; s.hpt = 0.05; s.rx = -0.7; s.rz = 0.16; s.lx = -0.5; s.lz = -0.42; s.lkz = -1; s.lky = 0; body();
    rHand(0.98, 0.06, 0.38, 0, 0, 1); lHand(0.18, 0.06, -0.52, 0, 0.1, -1); dropWeapon(0.8, -0.18, -0.6 - sd); dropTube(0.1, 0.75, 0.35);
  } else if (v === 2) { // yan yatmış, kıvrık (sağ yan, baş +Z)
    O.lying = true; O.blobL = 0.5; O.blobW = 0.75; O.blobX = 0.12; s.px = 0; s.py = 0.19; s.pz = -0.1; s.prl = 1.5; s.spt = -0.22; s.srl = -0.14; s.cpt = -0.3; s.crl = -0.06; s.hpt = -0.3; s.hrl = 0.15;
    s.rx = 0.3; s.ry = 0.1; s.rz = -0.68; s.lx = 0.42; s.ly = 0.13; s.lz = -0.5; s.rrl = s.lrl = 1.45; s.ryw = s.lyw = 0.2; s.rpt = s.lpt = -0.5; s.rkx = s.lkx = 1; s.rky = s.lky = 0; s.rkz = 0.2; s.lkz = 0.5; body();
    rHand(0.56, 0.07, 0.3, 0.6, 0.6, 0.4); lHand(0.44, 0.08, 0.05, 0.8, 0.5, -0.4); dropWeapon(0.85, 0.35, 2.2 + sd); dropTube(-0.55, 0.2, 1.4);
  } else { // sırtüstü, bir diz kırık, kol başın üstünde
    supineBody(); s.px = -0.1; s.prl = 0.16 * m; s.cyw = -0.2; s.hyw = -0.7; s.rx = 0.42; s.rz = 0.34; s.rpt = 0.1; s.ryw = 0.6; s.rky = 1; s.rkz = 0.9; s.lx = 0.7; s.lz = -0.18; body();
    rHand(-0.95, 0.07, 0.28, 0, 0.3, 1); at(B.chest, 0.16, -0.02, -0.02); lHand(V[0], V[1], V[2], 0.2, 0.4, -1); dropWeapon(-0.35, 0.72, 0.5 + sd); dropTube(-0.5, -0.8, 0.3);
  }
}

/** C → Q, P, O. Kare başına asker başına bir kez. */
export function evaluate(): void {
  reset(); O.tool = 0; O.bits = 0; O.lying = false; O.blobX = 0; O.blobL = 0.42; O.blobW = 0.34; O.maxErr = 0; hand.err = 0;
  const { t, time, seed, phase, speed } = C, br = breath(), w = WSPEC[C.role], cyc = phase * TAU, S = C.stance;
  setP(B.tool, 0, 0, 0); eul(B.tool, 0, 0, 0); setP(B.prop, 0.5, -0.4, 0); eul(B.prop, 0, 0, 0);
  switch (C.anim) {
    default:
    case Anim.Idle: {
      const v = Math.floor(seed * 2.99), sh = sin(time * 0.4 + seed * 40);
      s.py = 0.938 - 0.012 * sh * sh; s.pz = 0.03 * sh; s.prl = 0.05 * sh; s.srl = -0.04 * sh; s.rx = -0.05; s.rz = 0.15; s.ryw = 0.4; s.lx = 0.08; s.lz = -0.14; s.lyw = -0.2;
      s.pyw = 0.1 + C.ay * 0.2; s.syw = C.ay * 0.2; s.cyw = C.ay * 0.25; s.spt = -0.04; s.cpt = -0.05 + br; s.hyw = clamp(C.ay * 0.35 + 0.55 * n1(time * 0.45, seed), -1.1, 1.1); s.hpt = 0.02 + 0.08 * n1(time * 0.6, seed + 3); body();
      hold(w.heavy === 1 ? 'hip' : v === 0 ? 'low' : v === 1 ? 'cradle' : 'ready', br); break;
    }
    case Anim.Walk: {
      const L = cycleLen(Anim.Walk, speed); gait(L, 0.58, 0.09, 0.62, 0.22, -0.02, 0.095, false);
      s.py = 0.9 - 0.022 * cos(2 * cyc); s.pz = -0.025 * sin(cyc + 0.6); s.pyw = -0.1 * cos(cyc) * C.mdx; s.prl = 0.04 * sin(cyc + 0.6); s.spt = -0.07; s.cpt = -0.07 + br; s.cyw = 0.18 * cos(cyc) * C.mdx + C.ay * 0.45; s.syw = C.ay * 0.2; s.hyw = C.ay * 0.3 + 0.35 * n1(time * 0.5, seed); s.hpt = 0.06;
      if (moveOrAimUpper()) { aimTorso(-0.2, 0.1); body(); aimHands(); } else { body(); hold(w.heavy === 1 ? 'hip' : seed < 0.5 ? 'low' : 'ready', 0.04 * sin(2 * cyc)); }
      break;
    }
    case Anim.Run: {
      const L = cycleLen(Anim.Run, speed); gait(L, 0.36, 0.26, 0.95, 0.18, -0.1, 0.075, true);
      s.py = 0.885 + 0.032 * cos(2 * cyc - 0.9); s.pyw = -0.2 * cos(cyc) * C.mdx; s.prl = 0.05 * sin(cyc + 0.4); s.ppt = -0.16; s.spt = -0.14; s.cpt = -0.17 + 0.03 * sin(2 * cyc); s.cyw = 0.36 * cos(cyc) * C.mdx + C.ay * 0.3; s.syw = C.ay * 0.15; s.hpt = 0.36; s.hyw = -0.2 * cos(cyc) + C.ay * 0.3;
      if (moveOrAimUpper()) { aimTorso(-0.36, 0.05); body(); aimHands(); } else { body(); hold('port', 0.1 * sin(cyc)); }
      break;
    }
    case Anim.CrouchIdle: {
      squatLegs(0.5 + 0.004 * sin(time * 1.3)); s.ppt = -0.1; s.pyw = 0.1; s.spt = -0.16; s.cpt = -0.16 + br; s.syw = C.ay * 0.3; s.cyw = C.ay * 0.3; s.hpt = 0.3; s.hyw = C.ay * 0.3 + 0.5 * n1(time * 0.5, seed); body(); hold(seed < 0.5 ? 'low' : 'ready', br); break;
    }
    case Anim.CrouchWalk: {
      const L = cycleLen(Anim.CrouchWalk, speed); gait(L, 0.6, 0.1, 0.6, 0.12, 0.02, 0.12, false); s.lkz = -0.35; s.rkz = 0.35;
      s.py = 0.66 - 0.018 * cos(2 * cyc); s.px = -0.08; s.pyw = -0.1 * cos(cyc) * C.mdx; s.ppt = -0.26; s.spt = -0.2; s.cpt = -0.18; s.cyw = 0.12 * cos(cyc) + C.ay * 0.4; s.syw = C.ay * 0.2; s.hpt = 0.55; s.hyw = C.ay * 0.3;
      if (moveOrAimUpper()) { aimTorso(-0.4, 0.05); s.ppt = -0.15; body(); aimHands(); } else { body(); hold('ready', 0.03 * sin(2 * cyc)); }
      break;
    }
    case Anim.ProneIdle: {
      proneBody(0.34); s.hyw = C.ay * 0.6 + 0.4 * n1(time * 0.4, seed); s.hpt = 0; s.cpt += br; s.pyw = C.ay * 0.15; body();
      if (C.role === 'at') { setP(B.launcher, 0.45, 0.1, 0.32); eul(B.launcher, 0.05, 0.03, 0); slungRifle(); rHand(0.62, 0.07, 0.24, 0, -1, 0.6); lHand(0.6, 0.06, -0.16, 0, -1, -0.6); }
      else { slungTube(); setP(B.weapon, 0.42, 0.12, 0.06); eul(B.weapon, -0.22, 0.02, 0.25); rGrip(0, -1, 0.8); lGrip(0, -1, -0.8); }
      break;
    }
    case Anim.Crawl: {
      const a = sin(cyc), b = cos(cyc); proneBody(0.26); s.py = 0.16 + 0.012 * Math.abs(b); s.pyw = 0.13 * a; s.prl = 0.13 * a; s.syw = -0.16 * a; s.cyw = -0.12 * a; s.hyw = 0; s.hpt = 0.08;
      s.rx = -0.78 - 0.2 * a; s.rz = 0.36 - 0.08 * a; s.rky = -0.15; s.rkz = 1; s.rkx = 0.3; s.lx = -0.78 + 0.2 * a; s.lz = -0.36 - 0.08 * a; s.lky = -0.15; s.lkz = -1; s.lkx = 0.3; body();
      const rf = 0.62 + 0.16 * a, lf = 0.62 - 0.16 * a, ru = 0.05 + 0.05 * Math.max(0, b), lu = 0.05 + 0.05 * Math.max(0, -b);
      if (C.role === 'at') { slungAll(); rHand(rf, ru, 0.26, 0, -0.6, 1); } else { slungTube(); setP(B.weapon, rf - 0.06, 0.1 + ru * 0.6, 0.2); eul(B.weapon, -0.5, 0.05, 0.5); rGrip(0, -0.6, 1); }
      lHand(lf, lu, -0.26, 0, -0.6, -1); break;
    }
    case Anim.Aim: {
      if (speed > 0.25) { gait(cycleLen(Anim.Walk, speed), 0.6, 0.07, 0.5, 0.1, 0, 0.11, false); s.py = 0.875 - 0.015 * cos(2 * cyc); }
      else { s.py = 0.893; s.rx = -0.2; s.rz = 0.17; s.ryw = 0.75; s.lx = 0.19; s.lz = -0.13; s.lyw = 0.05; s.rkz = 0.6; s.lkz = -0.1; }
      aimTorso(-0.2, 0.2); body(); aimHands(); break;
    }
    case Anim.CrouchAim: {
      if (speed > 0.25) { gait(cycleLen(Anim.CrouchWalk, speed), 0.62, 0.08, 0.5, 0.1, 0, 0.12, false); s.py = 0.66; s.px = -0.05; } else kneelLegs();
      aimTorso(-0.24, 0.15); body(); aimHands(); break;
    }
    case Anim.ProneAim: {
      proneBody(0.34); const a = C.ay * 0.5; s.pyw = a * 0.7; s.syw = a * 0.3; s.cyw = a * 0.4; s.hyw = C.ay; s.hpt = C.ap; s.hrl = 0.16; s.cpt += recoil() * w.kick * 0.5 + br * 0.5; O.bits |= Bit.Bipod; body();
      if (C.tube) { shoulderTube(C.ay, C.ap + 0.06, 0.04); slungRifle(); tubeHands(); }
      else { slungTube(); shoulderWeapon(C.ay, C.ap, 0, 0.03); rGrip(0, -1, 0.7); lGrip(0, -1, -0.5); }
      break;
    }
    case Anim.LeanL: case Anim.LeanR: {
      const d = C.anim === Anim.LeanR ? 1 : -1, e = C.lean, low = S !== Stance.Stand;
      if (low) { s.py = mix(0.56, 0.5, e); s.rx = -0.18; s.lx = 0.2; s.ry = 0.13; s.rpt = -0.4; } else { s.py = mix(0.9, 0.85, e); s.rx = -0.12; s.lx = 0.14; }
      s.rz = 0.15 + (d > 0 ? 0.36 * e : -0.02 * e); s.lz = -0.15 - (d < 0 ? 0.4 * e : -0.02 * e); s.rkz = 0.6; s.lkz = -0.6; s.ryw = 0.35; s.lyw = -0.25;
      // gövde sağ omuz geride dönük olduğundan sola yatış daha büyük açı ister; sola eğilirken silah da köşeyi geçmeli
      const lf = d < 0; s.pz = (lf ? -0.36 : 0.24) * e; aimTorso(mix(-0.1, lf ? -0.34 : -0.2, e), 0.15, lf ? mix(0.5, 0.28, e) : 0.5); s.prl = (lf ? -0.26 : 0.18) * e; s.srl = (lf ? -0.26 : 0.2) * e; s.crl = (lf ? -0.3 : 0.24) * e; s.hrl = lf ? mix(0.12, -0.42, e) : 0.32 * e + 0.12; 
      if (e < 0.98) { s.hpt -= 0.14 * (1 - e); s.cpt -= 0.08 * (1 - e); } body();
      if (C.tube) aimHands(); else { // geri çekilince silah göğse, namlu yukarı
        slungTube(); shoulderWeapon(C.ay, C.ap, d * 0.2 * e); const o = B.weapon * 3, wx = P[o], wy = P[o + 1], wz = P[o + 2], qo = B.weapon * 4, a = Q[qo], b = Q[qo + 1], c = Q[qo + 2], q3 = Q[qo + 3];
        onChest(B.weapon, 0.22, -0.02, 0.12, -0.5, 0.95, 0); const k = ss(0.1, 0.9, e), sg = a * Q[qo] + b * Q[qo + 1] + c * Q[qo + 2] + q3 * Q[qo + 3] < 0 ? -1 : 1;
        P[o] = mix(P[o], wx, k); P[o + 1] = mix(P[o + 1], wy, k); P[o + 2] = mix(P[o + 2], wz, k);
        const nx = mix(Q[qo] * sg, a, k), ny = mix(Q[qo + 1] * sg, b, k), nz = mix(Q[qo + 2] * sg, c, k), nw = mix(Q[qo + 3] * sg, q3, k), l = Math.hypot(nx, ny, nz, nw); Q[qo] = nx / l; Q[qo + 1] = ny / l; Q[qo + 2] = nz / l; Q[qo + 3] = nw / l;
        rGrip(-0.25, -0.75, 0.6); lGrip(0, -1, -0.25);
      }
      break;
    }
    case Anim.Reload: {
      const u = fr(t / Math.max(0.8, C.reload)), prone = S === Stance.Prone, mg = C.role === 'mg';
      if (prone) proneBody(0.32); else if (S === Stance.Crouch) kneelLegs(); else { s.py = 0.88; s.rx = -0.14; s.rz = 0.16; s.ryw = 0.5; s.lx = 0.14; s.lz = -0.14; }
      if (!prone) { s.spt = -0.12; s.cpt = -0.16 + br; s.cyw = 0.2; s.hpt = -0.32 + 0.3 * ss(0.8, 1, u); s.hyw = -0.15; } else { s.hpt = -0.25; s.hyw = -0.1; }
      body(); if (C.role === 'at' && C.tube) { // roket doldurma: tüp dizde, sol el roketi öne sürer
        slungRifle(); const x = K(u, [0, 0.1, 0.3, 0.1, 0.5, 0.35, 0.8, 0.12, 1, 0.12]); onChest(B.launcher, 0.18, prone ? 0.02 : -0.12, 0.2, -0.35, 0.35, 0); at(B.launcher, 0.1, -0.11, 0); rHand(V[0], V[1], V[2]);
        O.bits |= u < 0.55 ? Bit.NoRocket : 0; at(B.launcher, 0.35 + x, 0.02 + (u < 0.3 ? -0.2 * (1 - ss(0.1, 0.3, u)) : 0), -0.04); lHand(V[0], V[1], V[2]); break;
      }
      slungTube(); const tilt = K(u, [0, 0, 0.12, 1, 0.7, 1, 0.85, 0]);
      onChest(B.weapon, prone ? 0.3 : 0.24, prone ? 0.16 : 0.03, 0.12, -0.32, prone ? 1.35 : 0.3 * tilt, 0.45 * tilt); rGrip(-0.2, -0.8, prone ? 1 : 0.6);
      // sol el: el kundağı → şarjör → kemer → şarjör yuvası → vur → el kundağı
      const mx = mg ? 0.12 : 0.09, my = mg ? -0.06 : -0.13; at(B.weapon, mx, my, -0.02); const ax = V[0], ay = V[1], az = V[2]; at(B.weapon, w.lx, w.ly, -0.015); const bx = V[0], by = V[1], bz = V[2];
      if (prone) at(B.chest, 0.1, 0.0, -0.32); else at(B.pelvis, 0.2, 0.08, -0.14); const cx = V[0], cy = V[1], cz = V[2];
      const kh = K(u, [0, 1, 0.12, 0, 0.75, 0, 0.9, 1]), kp = K(u, [0.16, 0, 0.36, 1, 0.42, 1, 0.62, 0]), pull = K(u, [0.12, 0, 0.18, -0.06, 0.24, 0, 0.6, -0.05, 0.66, 0]);
      let hx = mix(ax, cx, kp), hy = mix(ay, cy, kp) + pull, hz = mix(az, cz, kp); hx = mix(hx, bx, kh); hy = mix(hy, by, kh); hz = mix(hz, bz, kh); lHand(hx, hy, hz, -0.1, -0.7, -0.8);
      if (u > 0.13 && u < 0.64) { O.bits |= Bit.MagOut; if (u < 0.3 || u > 0.4) { O.tool = mg ? Tool.BoxMag : Tool.Mag; setP(B.tool, hx, hy + 0.03, hz); eulRel(B.tool, B.weapon, 0, 0, 0); } }
      break;
    }
    case Anim.Throw: {
      // sim bombayı t=1.05'te bırakır: gerilme 0.1–0.6, savurma 0.8–1.03
      const k1 = ss(0.05, 0.55, t), k2 = ss(0.8, 1.03, t), k3 = ss(1.3, 1.7, t), low = S !== Stance.Stand, live = 1 - k3;
      if (S === Stance.Prone) { kneelLegs(); s.py = 0.44; } else if (low) kneelLegs(); else { s.py = 0.88 - 0.05 * k2 * live; s.px = mix(-0.08 * k1, 0.12, k2) * live; s.rx = -0.26; s.rz = 0.17; s.ryw = 0.8; s.rpt = -0.6 * k2 * live; s.ry = 0.09 + 0.085 * k2 * live; s.lx = 0.26; s.lz = -0.14; s.lyw = 0; }
      const y = (0.75 * k1 - 1.25 * k2) * live + 0.1; s.pyw = y * 0.3 + C.ay * 0.3; s.syw = y * 0.3 + C.ay * 0.3; s.cyw = y * 0.5 + C.ay * 0.3; s.spt = (0.12 * k1 - 0.34 * k2) * live - 0.05; s.cpt = (0.14 * k1 - 0.36 * k2) * live - 0.05; s.crl = -0.12 * k1 * (1 - k2); s.habs = true; s.hyw = C.ay; s.hpt = 0.12 * k1 * live; body();
      onChest(B.weapon, 0.2, -0.24, -0.2, -0.1, -0.7, 0.3); slungTube(); at(B.weapon, 0.12, 0.0, 0); lHand(V[0], V[1], V[2], -0.6, -0.4, -0.6);
      at(B.chest, 0.24, 0.02, 0.18); const ax = V[0], ay = V[1], az = V[2]; at(B.chest, -0.3, 0.5, 0.36); const bx = V[0], by = V[1], bz = V[2]; at(B.chest, 0.52, 0.32, 0.2); const cx = V[0], cy = V[1], cz = V[2];
      const hx = mix(mix(mix(ax, bx, k1), cx, k2), ax, k3), hy = mix(mix(mix(ay, by, k1), cy, k2) + 0.16 * sin(PI * k2), ay, k3), hz = mix(mix(mix(az, bz, k1), cz, k2), az, k3); rHand(hx, hy, hz, -0.6, 0.1 - 0.6 * k3, 0.7);
      if (t < 1.0) { O.tool = Tool.Grenade; rot(B.rFore, 0, -0.06, 0); setP(B.tool, hx + V[0], hy + V[1], hz + V[2]); eulRel(B.tool, B.rFore, 0, 0, 0); } break;
    }
    case Anim.Dig: {
      const u = fr(t / 1.5 + seed), sd = 1; O.tool = Tool.Shovel; O.bits |= Bit.NoShovel;
      const pit = K(u, [0, -0.75, 0.2, -1.12, 0.32, -1.2, 0.5, -0.3, 0.68, 0.32, 0.8, 0.25, 1, -0.75]), yw = K(u, [0, 0.1, 0.45, 0.1, 0.7, 1.15, 0.8, 1.15, 1, 0.1]) * sd, sy = K(u, [0, 0.92, 0.2, 0.6, 0.32, 0.56, 0.5, 0.7, 0.68, 0.98, 1, 0.92]), sx = K(u, [0, 0.4, 0.25, 0.44, 0.5, 0.4, 0.7, 0.3, 1, 0.4]), ln = K(u, [0, -0.42, 0.25, -0.85, 0.35, -0.88, 0.55, -0.62, 0.72, -0.3, 1, -0.42]);
      s.py = K(u, [0, 0.86, 0.28, 0.76, 0.5, 0.77, 0.72, 0.88, 1, 0.86]); s.px = -0.1; s.rx = -0.22; s.rz = 0.18; s.ryw = 0.5; s.lx = 0.22; s.lz = -0.17; s.ppt = ln * 0.3; s.spt = ln * 0.38; s.cpt = ln * 0.32; s.pyw = yw * 0.2; s.syw = yw * 0.3; s.cyw = yw * 0.35; s.hpt = -0.1 + ln * 0.05; body(); slungAll();
      setP(B.tool, sx, sy, 0.05 + yw * 0.12); eul(B.tool, yw, pit, 0); if (u > 0.3 && u < 0.7) { at(B.tool, 0.4, 0.05, 0); put(B.prop); } else { const f = u - 0.7; at(B.tool, 0.45 + 2 * Math.max(0, f), 0.05, 0); put(B.prop); P[B.prop * 3 + 1] -= 9 * Math.max(0, f) * Math.max(0, f) + (f > 0 ? 0 : 1); } eul(B.prop, yw, 0, 0); at(B.tool, -0.36, 0, 0); rHand(V[0], V[1], V[2], -0.7, -0.1, 0.8); at(B.tool, 0.02, 0, 0); lHand(V[0], V[1], V[2], -0.3, -0.7, -0.6); break;
    }
    case Anim.Build: {
      if (seed < 0.5) { // çekiç: diz çök, kazığa vur
        const u = fr(t / 0.72 + seed * 3), up = K(u, [0, 0, 0.45, 1, 0.55, 1, 0.72, 0, 1, 0]); kneelLegs(); s.py = 0.46; s.ppt = -0.08; s.spt = -0.24; s.cpt = -0.26 + 0.12 * up; s.cyw = 0.25 * up - 0.1; s.hpt = -0.2; body(); slungAll(); O.tool = Tool.Hammer;
        const hx = mix(0.5, 0.28, up), hy = mix(0.52, 1.18, up), hz = mix(0.04, 0.24, up); rHand(hx, hy, hz, -0.5, -0.3, 0.8); setP(B.tool, hx, hy, hz); eul(B.tool, 0, mix(0.02, 1.75, up), 0); setP(B.prop, 0.76, 0, 0.04); lHand(0.55, 0.3, -0.12, 0, -0.8, -0.6);
      } else { // kum torbası: yandan al, öne diz, yumrukla
        const u = fr(t / 2.3 + seed * 3), tk = K(u, [0, 1, 0.12, 1, 0.42, 0, 0.92, 0, 1, 1]), hi = sin(PI * ss(0.1, 0.45, u)), pat = u > 0.52 && u < 0.88 ? Math.abs(sin((u - 0.52) / 0.36 * PI * 2)) : 0;
        s.py = 0.54 - 0.09 * tk * (1 - hi) + 0.12 * hi; s.px = -0.14 + 0.05 * tk; s.rx = -0.18; s.rz = 0.2; s.lx = 0.16; s.lz = -0.18; s.rkz = 0.5; s.lkz = -0.5; s.pyw = 0.35 * tk; s.syw = 0.14 * tk; s.cyw = 0.1 * tk; const ln = -0.98 - 0.12 * tk + 0.42 * hi; s.ppt = ln * 0.36; s.spt = ln * 0.34; s.cpt = ln * 0.3; s.hpt = 0.1; body(); slungAll();
        const bx = mix(0.52, 0.36, tk), by = mix(0.26, 0.2, tk) + 0.4 * hi, bz = mix(0, 0.26, tk), hold = u < 0.5 || u > 0.94, sink = hold ? 0 : ss(0.86, 0.935, u) * 0.42; setP(B.tool, bx, by, bz); eul(B.tool, 0.8 * tk, 0, 0); O.tool = Tool.Bag;
        const o = hold ? 0.02 : 0.1 + 0.16 * pat; at(B.tool, -0.03, o, 0.17); rHand(V[0], V[1], V[2], -0.5, 0, 0.9); at(B.tool, -0.03, hold ? 0.02 : 0.1 + 0.16 * (1 - pat) * (u < 0.88 ? 1 : 0), -0.17); lHand(V[0], V[1], V[2], -0.5, 0, -0.9);
        if (sink > 0) setP(B.tool, 0.52, 0.26 - sink, 0);
      }
      break;
    }
    case Anim.Heal: {
      const p = Math.max(0, sin(time * 5.2 + seed * 9)), d = clamp(C.dist - 0.1, 0.42, 0.58); O.tool = Tool.Pad; kneelLegs(); s.py = 0.44 - 0.015 * p; s.lx = 0.22; s.lz = -0.24; s.lkz = -0.7; s.ppt = -0.18; s.spt = -0.34 - 0.03 * p; s.cpt = -0.34 - 0.04 * p; s.hpt = 0.02; s.hyw = 0.2 * n1(time * 0.5, seed); body(); slungAll();
      const y = 0.3 - 0.035 * p; setP(B.tool, d, y - 0.05, 0.02); rHand(d - 0.02, y + 0.02, 0.05, -0.4, 0.1, 1); lHand(d + 0.02, y, -0.04, -0.4, 0.1, -1); break;
    }
    case Anim.Drag: {
      const v = Math.max(speed, 0.05); gait(cycleLen(Anim.Drag, v), 0.62, 0.07, 0.35, 0.3, -0.1, 0.13, false); const hv = sin(2 * cyc);
      s.py = 0.72 + 0.015 * hv; s.px = -0.2; s.ppt = -0.18; s.spt = -0.3; s.cpt = -0.32 + 0.05 * hv; s.cyw = -0.35; s.pyw = -0.1; s.prl = 0.05 * sin(cyc); s.hpt = 0.35; s.hyw = 0.55 * n1(time * 0.6, seed); body();
      // sağ el kayışta, sol elde silah
      const d = clamp(C.dist - 0.62, 0.34, 0.58); rHand(d, 0.52 + 0.02 * hv, 0.04, -0.3, -0.2, 0.9); O.tool = Tool.Strap; setP(B.tool, d + 0.02, 0.5 + 0.02 * hv, 0.04); eul(B.tool, 0, -0.95, 0);
      onChest(B.weapon, 0.14, -0.3, -0.3, -0.35, -0.02, 0); slungTube(); at(B.weapon, -0.01, -0.03, 0); lHand(V[0], V[1], V[2], -0.7, -0.1, -0.6); break;
    }
    case Anim.Dragged: {
      const j = C.pull > 0.1 ? sin(time * 9 + seed * 5) : 0; supineBody(); s.py = 0.16; s.ppt = 1.36; s.spt = -0.12; s.cpt = -0.16 + 0.02 * j; s.hpt = -0.1 + 0.05 * j; s.hyw = 0.3 * n1(time * 1.3, seed); s.prl = 0.05 * j; s.rx = 0.8; s.lx = 0.81; s.rz = 0.13; s.lz = -0.12; s.ryw = 0.7; s.lyw = -0.6; body();
      at(B.chest, 0.17, -0.12, 0.05); setP(B.weapon, V[0], V[1] + 0.02, V[2]); eul(B.weapon, 0.35, 0.05, 1.2); slungTube(); at(B.weapon, 0.05, 0, 0); rHand(V[0], V[1] + 0.03, V[2], 0.2, 0.3, 1);
      at(B.chest, 0.02, -0.2, -0.42); lHand(V[0], 0.06, V[2], -0.2, 0, -1); break;
    }
    case Anim.Downed: {
      const q = time * 1.5 + seed * 50, kn = 0.5 + 0.5 * sin(q * 0.8), a = n1(q * 0.9, seed), call = ss(0.72, 0.8, fr(time / 4.6 + seed)) * (1 - ss(0.94, 1, fr(time / 4.6 + seed)));
      supineBody(); s.prl = 0.2 * a; s.ppt = 1.5; s.spt = -0.1 - 0.1 * kn; s.cpt = -0.12; s.cyw = 0.2 * a; s.hyw = 0.5 * n1(q * 0.7, seed + 2); s.hpt = -0.12 - 0.15 * call; s.rx = 0.46 + 0.26 * (1 - kn); s.rpt = 0.15 + 0.7 * (1 - kn); s.ryw = 0.25; s.ry = 0.09; s.lx = 0.78 - 0.14 * kn * (0.5 + 0.5 * a); s.lpt = 1.1 - 0.4 * kn; body();
      at(B.spine, 0.16, 0.02, 0.05); rHand(V[0], V[1], V[2], 0.1, 0.3, 1); at(B.chest, 0.05, -0.05, -0.5); const gx = V[0], gz = V[2]; at(B.chest, 0.56, 0.1 + 0.05 * sin(time * 9), -0.18); lHand(mix(gx, V[0], call), mix(0.06, V[1], call), mix(gz, V[2], call), 0.1, 0.3, -1);
      dropWeapon(0.1, 0.62, 0.3 + seed); dropTube(-0.3, -0.85, 2.9); break;
    }
    case Anim.Dead: deadPose(); break;
    case Anim.Operate: {
      const q = n1(time * 1.1, seed), r = n1(time * 2.3, seed + 5); squatLegs(0.4); s.px = -0.12; s.ry = 0.17; s.rx = -0.16; s.lx = 0.26; s.ppt = 0.02; s.spt = -0.14; s.cpt = -0.18 + br; s.hpt = 0.12 + 0.1 * q; s.hyw = 0.22 * r; s.hrl = 0.14 * q; s.pyw = 0.05; O.bits |= Bit.Goggles; O.tool = Tool.Ctrl; body(); slungAll();
      onChest(B.tool, 0.36, -0.1, 0, 0, 0.45 + 0.05 * r, 0.04 * q); at(B.tool, -0.02, -0.01, 0.12); rHand(V[0], V[1], V[2], -0.2, -0.9, 0.7); at(B.tool, -0.02, -0.01, -0.12); lHand(V[0], V[1], V[2], -0.2, -0.9, -0.7); break;
    }
    case Anim.MortarFire: {
      // lastShot'tan sonra: eğil+kulak kapat → yerdeki mermiyi al → ağzın üstünde beklet; drop 0→1: mermi namluya kayar, el çekilir (sim MortarFire'ı atıştan 0.7 sn önce açar)
      const q = C.shotT >= 0 ? C.shotT : 0, dr = C.drop, away = ss(0.55, 0.95, dr), gr = ss(0.65, 1.1, q) * (1 - ss(1.3, 1.9, q)) * (1 - ss(0, 0.3, dr)); O.bits |= Bit.NoMortar;
      const dk = Math.max(q < 90 ? 1 - ss(0.45, 0.8, q) : 0, away); s.py = 0.78 - 0.2 * dk - 0.3 * gr; const rc = (1 - dk) * (1 - gr); s.px = -0.1 - 0.05 * dk + 0.16 * rc; s.rx = -0.2; s.rz = 0.2; s.ryw = 0.4; s.lx = 0.14; s.lz = -0.1; s.rkz = 0.5; s.pyw = 0.1 - 0.2 * (1 - gr) + 0.05 * gr; s.ppt = -0.14; s.spt = -0.16 - 0.16 * dk - 0.24 * gr - 0.12 * rc; s.cpt = -0.14 - 0.14 * dk - 0.24 * gr - 0.12 * rc; s.syw = -0.2 * (1 - dk) * (1 - gr) - 0.06 * gr; s.cyw = -0.25 * (1 - dk) * (1 - gr) - 0.08 * gr; s.hpt = -0.1 - 0.3 * dk; body(); slungAll();
      at(B.head, 0.03, 0.14, 0.14); const ex = V[0], ey = V[1], ez = V[2], sl = ss(0.25, 0.6, dr) * 0.34, hx0 = MORTAR_MUZZLE[0] - 0.02, hy0 = MORTAR_MUZZLE[1] + 0.14, hz0 = MORTAR_MUZZLE[2] + 0.02;
      let hx = mix(hx0, 0.4, gr), hy = mix(hy0, 0.2, gr), hz = mix(hz0, 0.34, gr); const has = q > 1.1 && dr < 0.62; hx = mix(hx, ex, dk); hy = mix(hy, ey, dk); hz = mix(hz, ez, dk); rHand(hx, hy - sl * 0.2 * (1 - dk), hz, -0.3, -0.3, 0.9);
      if (has) { O.tool = Tool.Shell; setP(B.tool, (sl > 0 ? hx0 + 0.02 : hx) - cos(MORTAR.elev) * sl, (sl > 0 ? hy0 : hy) - 0.02 - sin(MORTAR.elev) * sl, sl > 0 ? MORTAR.z : hz); eul(B.tool, 0, mix(MORTAR.elev, 0.1, gr), 0); }
      at(B.head, 0.03, 0.14, -0.14); const m = MORTAR, k = 0.62; lHand(mix(m.x + cos(m.elev) * m.len * k - 0.05, V[0], dk), mix(m.base + sin(m.elev) * m.len * k, V[1], dk), mix(m.z + 0.05, V[2], dk), -0.2, -0.6, -0.8); break;
    }
    case Anim.Pickup: {
      const u = clamp(t / 0.95, 0, 1), dn = K(u, [0, 0, 0.4, 1, 0.58, 1, 1, 0.12]), gt = u > 0.5; s.py = mix(0.9, 0.45, dn); s.px = -0.06 * dn; s.rx = -0.2; s.rz = 0.15; s.rpt = -0.5 * dn; s.ry = 0.09 + 0.07 * dn; s.lx = 0.24; s.lz = -0.15; const ln = -0.1 - 0.95 * dn; s.ppt = ln * 0.32; s.spt = ln * 0.34; s.cpt = ln * 0.34; s.cyw = -0.25 * dn; s.hpt = -0.05; body();
      onChest(B.weapon, 0.2, -0.2, -0.22, 0.1, -0.35 + 0.5 * dn, 0.2); slungTube(); at(B.weapon, 0.14, 0, 0); lHand(V[0], V[1], V[2], -0.6, -0.4, -0.6);
      at(B.pelvis, 0.28, 0.1, 0.16); const hx = mix(V[0], 0.43, dn), hy = mix(V[1], 0.13, dn), hz = mix(V[2], 0.1, dn); rHand(hx, hy, hz, -0.6, -0.2, 0.6); O.tool = Tool.Ammo; if (gt) setP(B.tool, hx, hy - 0.05, hz); else setP(B.tool, 0.43, 0.08, 0.1); eul(B.tool, 0.3 * (1 - ss(0.5, 1, u)), 0, 0); break;
    }
    case Anim.BlindFire: {
      const st = S === Stance.Stand, e = C.lean, k = recoil() * w.kick, wy = st ? 1.7 : 1.2; if (st) { s.py = 0.83; s.rx = -0.16; s.lx = 0.2; s.rz = 0.17; s.lz = -0.17; s.ppt = -0.12; } else { squatLegs(0.42); s.ppt = -0.08; }
      s.spt = -0.2; s.cpt = -0.2; s.hpt = -0.55; s.hyw = -0.25; s.hrl = -0.12; body(); slungTube();
      eul(B.weapon, C.ay * 0.6 + 0.04 * n1(time * 7, seed) * 1.5, -0.04 + k * 3, 0.2); const x = mix(0.3, 0.36, e) - k, y = mix(st ? 1.35 : 0.95, wy, e) + k * 0.5; setP(B.weapon, x, y, 0.1); rGrip(-0.5, -0.2, 0.9); at(B.weapon, Math.min(w.lx, 0.2), w.ly, -0.015); lHand(V[0], V[1], V[2], -0.2, -0.3, -0.9); break;
    }
  }
}
