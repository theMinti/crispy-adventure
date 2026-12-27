// Oyuncu pozları: hareket tabanı (dur/yürü/koş/eğil, her yöne) + silaha göre duruş + bütün Act türleri.
import type { Act } from '../../core/types';
import type { Feet } from './motion';
import { ANK, B, P, V, at, eulRel, fk, setP } from './rig';
import { G, K, PI, TAU, arm, carry, cl, cos, fingers, foot, frameAt, fr, gait, grip, haftGrip, hold, mix, n1, onChest, placeW, reach, reset, restHands, s, sin, solveBody, ss, wrist } from './pose';

export type Held = 'none' | 'rifle' | 'pistol' | 'one' | 'two' | 'spear' | 'tool';
export const enum Hp { none, mag, shell, can, bottle, book, roll, hammer, needle }
export const I = {
  act: 'none' as Act, t: 0, dur: 1, seed: 0, time: 0, held: 'none' as Held, pump: false, single: false, lx: 0.25, ly: 0, lz: 0, magx: 0.09, magy: -0.12, len: 0.8, leftItem: false,
  phase: 0, speed: 0, mdx: 1, mdz: 0, mv: 0, run: 0, crouch: 0, aim: 0, tw: 0 /*bakış - kök*/, limp: 0, tired: 0, shot: 9, seat: 0, bed: 0, still: false, hurt: 0, turn: 0,
  /** ivmeden yatma: öne, sağa; dönüşte gövde gecikmesi */ lf: 0, ls: 0, lag: 0, dt: 0, feet: null as Feet | null,
};
/** Çıktı: aksesuar, el eşyası gizli mi, sırtta mı */
export const O = { prop: Hp.none as Hp, propHand: -1, hide: false, y: 0, hem: 0 };

export const stride = (v: number, run: number, crouch: number) => mix(mix(0.56 + 0.42 * v, 0.95 + 0.36 * v, run), 0.42 + 0.42 * v, crouch);

function legs(): void {
  const { mv, run, crouch: c, mdx, mdz } = I, side = Math.abs(mdz) * (1 - Math.abs(mdx) * 0.6), br = sin(I.time * mix(1.7, 3.4, I.tired) + 1) * mix(0.006, 0.018, I.tired);
  // durağan duruş: silahla sol ayak önde, ağırlık yavaşça yer değiştirir
  const gun = I.held === 'rifle' || I.held === 'pistol' || I.held === 'spear' || I.held === 'two', st = gun ? mix(0.09, 0.16, Math.max(I.aim, c)) : 0.035, sway = n1(I.time * 0.45, 1.3) * 0.016 * (1 - mv) * (1 - I.aim * 0.6), y0 = mix(0.905, 0.6, c);
  const L = stride(I.speed, run, c), ph = I.phase, duty = mix(mix(0.63, 0.37, run), 0.68, c); gait(ph, L, duty, mix(mix(0.075, 0.2, run), 0.07, c), mix(0.75, 1.0, run) * (1 - 0.5 * c), mix(0.32, 0.12, run), mix(0.0, -0.06, run), mix(0.085, 0.055, run) + 0.04 * c + side * 0.03, run, mdx, mdz, I.limp);
  // dururken ayaklar yere çivili; gövde dönünce ya da itilince adım atıp toparlanırlar
  const F = I.feet; let rx = -st - 0.16 * c, rz = 0.13 + 0.03 * c, rw = 0.38 + 0.1 * c, ry = 0, lx = st + 0.08 * c, lz = -0.12 - 0.03 * c, lw = -0.12 - 0.1 * c, ly = 0; if (F) { if (mv < 0.98) { F.stand(rx, rz, rw, lx, lz, lw, mv > 0.6 ? 0 : I.dt, cl(Math.abs(I.turn) * 0.3)); const a = F.out[0], b = F.out[1]; rx = a.x; rz = a.z; ry = a.y; rw = a.w; lx = b.x; lz = b.z; ly = b.y; lw = b.w; s.pz -= F.shift * 0.03 * (1 - mv); } }
  s.rx = mix(rx, foot.rx, mv); s.ry = mix(ANK + ry, foot.ry, mv); s.rz = mix(rz, foot.rz, mv); s.rpt = foot.rpt * mv; s.lx = mix(lx, foot.lx, mv); s.ly = mix(ANK + ly, foot.ly, mv); s.lz = mix(lz, foot.lz, mv); s.lpt = foot.lpt * mv; s.ryw = mix(rw, 0.1, mv); s.lyw = mix(lw, -0.1, mv);
  if (F && mv > 0.6) { F.capture(0, s.rx, s.rz, s.ry - ANK, s.ryw); F.capture(1, s.lx, s.lz, s.ly - ANK, s.lyw); }
  if (c > 0.02) { const h = c * (1 - mv); s.rpt = mix(s.rpt, -0.6, h); s.ry += 0.075 * h; }
  s.rkz = 0.2 + 0.35 * c; s.lkz = -0.2 - 0.35 * c;
  const bob = mix(-cos(2 * TAU * ph) * 0.017, cos(2 * TAU * (ph - 0.43)) * 0.036, run) * mv, lame = I.limp ? Math.max(0, cos(TAU * (ph - (I.limp > 0 ? 0.28 : 0.78)))) * Math.abs(I.limp) : 0;
  s.py = y0 - 0.028 * mv * (1 - run) - mix(0, 0.05, run) * mv + bob + br * 0.4 - lame * 0.045 * mv; s.pz += sway + sin(TAU * ph) * mix(0.02, 0.01, run) * mv; s.px = mix(-0.01, 0.0, mv) - 0.07 * c;
  const hip = cos(TAU * ph) * mix(0.12, 0.2, run) * mv * mdx; s.pyw = -hip; s.prl = sin(TAU * ph) * 0.035 * mv + sway * 0.8 + lame * 0.09 * Math.sign(I.limp) * mv; s.ppt = -0.04 * mv - 0.1 * run - 0.16 * c;
  s.syw = hip * 0.7; s.cyw = hip * 0.9; s.spt = -0.02 - 0.09 * run * mdx - 0.16 * c - 0.09 * I.tired; s.cpt = -0.02 - 0.1 * run - 0.15 * c - 0.1 * I.tired + br * 1.6; s.crl = -s.prl * 0.7; s.srl = -s.prl * 0.4;
  // bakış yönü: burulma omurgaya dağılır
  const tw = I.tw; s.pyw += tw * 0.22; s.syw += tw * 0.3; s.cyw += tw * 0.48; s.habs = true; s.hyw = tw + (1 - I.aim) * (1 - run) * n1(I.time * 0.33, 4.1) * 0.16 * (1 - mv * 0.6); s.hpt = -0.03 - 0.06 * run + br - 0.12 * I.tired; s.hrl = 0; s.hemx = 0.12 * run * mv + 0.05 * mv; s.hemz = sin(TAU * ph) * 0.05 * mv;
  // ağırlık: kalkarken öne, fren yaparken geriye, dönüşte içe yatar; üst gövde dönüşü bir an geriden izler
  const lf = I.lf, ls = I.ls, lg = I.lag * (1 - I.aim * 0.8); s.px += lf * 0.3; s.py -= Math.abs(lf) * 0.12 + Math.abs(ls) * 0.06; s.ppt -= lf * 0.45; s.spt -= lf * 0.3; s.cpt -= lf * 0.25 * (1 - I.aim * 0.7); s.pz += ls * 0.3; s.prl += ls * 0.55; s.srl += ls * 0.2; s.crl += ls * 0.15; s.syw -= lg * 0.4; s.cyw -= lg * 0.6; s.hemx -= lf * 0.9; s.hemz -= ls * 0.9 + lg * 0.4;
}
const sw = (o = 0) => cos(TAU * (I.phase + o)) * I.mv;
/** Serbest kol sallanışı */
function swing(sd: number, k = 1): void { const f = -sw(sd > 0 ? 0 : 0.5) * k * Math.max(0.35, Math.abs(I.mdx)), r = I.run * I.mv; arm(sd, mix(0.06 + f * 0.42, 0.05 + f * 0.85, r) + 0.12 * I.crouch - I.lf * 0.7, mix(0.1, 0.17, r) + Math.abs(I.ls) * 0.35 + Math.abs(I.lf) * 0.25, -0.12 - 0.25 * r, mix(0.24 + Math.max(0, f) * 0.35, 1.55 + f * 0.3, r) + 0.3 * I.crouch); wrist(sd, 0.05, 0, 0.1, mix(0.45, 1.25, r)); }
const kick = () => I.shot < 0.7 ? Math.exp(-I.shot * 13) : 0;
const el = () => I.t * Math.max(0.05, I.dur);
/** Uzun namlu tutuşu. a: nişan ağırlığı */
function rifleHands(roll = 0): void { grip(1, 0, 0, 0, G.gun, -0.25, -0.8, 0.62); grip(-1, I.lx, I.ly, I.lz, I.pump ? G.pumpL : G.guardL, 0, -1, -0.32, 0.95); void roll; }
function rifle(): void {
  const a = I.aim, k = kick(), r = I.run * I.mv, b = sw(0.25) * 0.02 * (1 - a), n = n1(I.time * 1.1, 2) * 0.006; const c = I.crouch * 0.03;
  placeW(I.tw, mix(mix(0.21, 0.2, r), 0.31, a) - k * 0.045, mix(mix(-0.02, 0.03, r), 0.232 + c, a) + b + n, mix(mix(0.1, 0.12, r), 0.062, a), mix(mix(-0.5, -0.95, r), 0, a) + b, mix(mix(-0.52, 0.42, r), 0.0, a) + k * 0.1 + b * 1.5, mix(0.12, 0, a)); rifleHands();
}
function pistol(): void {
  const a = I.aim, k = kick(), r = I.run * I.mv; if (r > 0.5 && a < 0.5) { swing(-1); swing(1); carry(1, 0, 0, 0, G.gun); return; }
  const b = sw(0.25) * 0.015; placeW(I.tw, mix(0.27, 0.46, a) - k * 0.05, mix(-0.04, 0.235, a) + b + k * 0.03, mix(0.05, 0.015, a), mix(-0.25, 0, a), mix(-0.95, 0, a) + k * 0.32, 0); grip(1, 0, 0, 0, G.gun, -0.2, -0.75, 0.75);
  if (I.leftItem) torch(); else grip(-1, 0.012, -0.022, -0.012, G.pistolL, -0.1, -0.8, -0.75, 1.3);
}
/** sol elde fener: omuz hizasında, bakış yönünde */
function torch(): void { frameAt(I.tw, 0.24, 0.1, -0.2); reach(-1, V[0], V[1], V[2], -0.3, -0.9, -0.5, 0.1, 1.35); }
function oneHand(): void {
  const a = I.aim, r = I.run * I.mv, f = -sw(0) * 0.3; if (a < 0.5 || I.held === 'tool') { swing(1, 0.8); if (I.held !== 'tool' || I.crouch > 0.3) { arm(1, 0.12 + f * (1 + r) + 0.2 * I.crouch, 0.16, -0.05, 0.75 + r * 0.6 + 0.2 * I.crouch); wrist(1, 0, 0.1, 0, 1.25); } } else { arm(1, 0.75, 0.5, 0.15, 1.95); wrist(1, 0, 0.1, 0, 1.25); }
  carry(1, 0, 0, 0, haftGrip(mix(0.55, 0.15, a))); if (I.leftItem) torch(); else if (a > 0.5) { frameAt(I.tw, 0.33, 0.08, -0.13); reach(-1, V[0], V[1], V[2], -0.2, -0.9, -0.5, 0.2, 0.5); } else swing(-1);
}
function twoHandsAt(f: number, u: number, r: number, yaw: number, pitch: number, roll: number): void { placeW(I.tw, f, u, r, yaw, pitch, roll); const c = I.lx < 0; grip(1, 0, 0, 0, G.haft, -0.3, -0.7, 0.6, 1.3); grip(-1, I.lx, I.ly, I.lz, G.haftL, c ? -0.3 : 0, -0.9, -0.45, 1.3); }
function two(): void { const a = I.aim, r = I.run * I.mv, b = sw(0.25) * 0.03; twoHandsAt(mix(0.2, 0.2, a), mix(-0.2, 0.04, a) + b, mix(0.06, 0.16, a), mix(-1.25, 0.9, a), mix(0.42 + 0.3 * r, 1.05, a) + b, 0); }
function spear(): void { const a = I.aim, b = sw(0.25) * 0.02; twoHandsAt(mix(0.06, 0.02, a), mix(-0.2, -0.02, a) + b, 0.2, mix(-0.35, 0, a), mix(0.42, 0.02, a) + b, 0); }
function upper(): void { switch (I.held) { case 'rifle': rifle(); break; case 'pistol': pistol(); break; case 'one': case 'tool': oneHand(); break; case 'two': two(); break; case 'spear': spear(); break; default: if (I.aim > 0.5) { for (const d of [1, -1]) { frameAt(I.tw, d > 0 ? 0.27 : 0.36, 0.13, 0.12 * d); reach(d, V[0], V[1], V[2], -0.2, -0.9, 0.5 * d, 0.1, 1.5); } } else { swing(1); if (I.leftItem) torch(); else swing(-1); } } }
/** uzun namluda gövde yan döner */
function bladed(): void { const a = I.aim; if (I.held === 'rifle') { s.syw += 0.12 + 0.12 * a; s.cyw += 0.2 + 0.2 * a; s.hrl = 0.16 * a; s.hpt -= 0.06 * a; s.cpt -= 0.05 * a; } else if (I.held === 'two' || I.held === 'spear') { s.cyw += 0.22 + 0.2 * a; s.syw += 0.15 * a; s.py -= 0.03 * a; } else if (I.held === 'one') { s.cyw += 0.25 * a; s.py -= 0.025 * a; } else if (I.held === 'pistol') s.cpt -= 0.05 * a; const k = kick(); s.cpt += k * 0.07; s.cyw += k * 0.05; }
/** iki el gövde önünde iş yapar. h: yükseklik, amp: hareket */
function busy(f: number, u: number, w: number, amp: number, hz: number, curl = 0.7): void { for (const d of [1, -1]) { const q = I.time * hz + (d > 0 ? 0 : 2.1); frameAt(I.tw, f + sin(q) * amp, u + sin(q * 1.7 + d) * amp * 0.7, w * d + cos(q * 1.3) * amp * 0.6); reach(d, V[0], V[1], V[2], -0.25, -0.8, 0.6 * d, 0.2, curl + 0.25 * sin(q * 2)); } }
function kneel(): void { s.py = 0.5; s.px = -0.04; s.rx = -0.38; s.ry = 0.13; s.rz = 0.13; s.rpt = -1.1; s.ryw = 0.1; s.rkx = 0.6; s.rky = -1; s.rkz = 0.25; s.lx = 0.31; s.ly = ANK; s.lz = -0.15; s.lpt = 0; s.lyw = -0.05; s.lkx = 1; s.lky = 0.5; s.lkz = -0.2; }
function squat(k: number): void { s.py = mix(s.py, 0.42, k); s.px -= 0.06 * k; s.rx = mix(s.rx, -0.16, k); s.ry = mix(s.ry, 0.16, k); s.rpt = mix(s.rpt, -0.6, k); s.lx = mix(s.lx, 0.16, k); s.rz += 0.04 * k; s.lz -= 0.04 * k; s.rkz = mix(s.rkz, 0.55, k); s.lkz = mix(s.lkz, -0.5, k); s.ppt -= 0.22 * k; s.spt -= 0.22 * k; s.cpt -= 0.2 * k; }
/** kafa eğik: ellerine bakar */
function lookDown(k = 1): void { s.habs = false; s.hyw *= 1 - k; s.hpt = -0.42 * k; }
function lie(side: number): void { s.habs = false; s.px = 0; s.py = 0.13; s.ppt = PI / 2 - 0.04; s.spt = 0.03; s.cpt = 0.08; s.hpt = 0.1; s.rx = 0.82; s.ry = 0.08; s.rz = 0.14; s.rpt = 1.2; s.ryw = 0.35; s.lx = 0.62; s.ly = 0.09; s.lz = -0.13; s.lpt = 1.1; s.lkx = 0; s.lky = 1; s.lkz = -0.8 * side; s.rkx = 0; s.rky = 1; s.rkz = 0.3; s.hrl = 0.25 * side; }

export function evalPlayer(): void {
  reset(); O.prop = Hp.none; O.propHand = -1; O.hide = false; O.y = 0; const { act, t } = I; legs();
  switch (act) {
    case 'swing': case 'chop': {
      const u = act === 'chop' ? fr(el() / 0.95 + 0.02) : t, m = I.held, alt = act === 'swing' && fr(I.seed * 7.31) > 0.5; s.lx += 0.1 * ss(0.2, 0.5, u) * (1 - I.mv); s.py -= 0.05 * K(u, [0, 0, 0.3, 0.3, 0.5, 1, 1, 0]);
      if (m === 'two' || m === 'spear' || m === 'rifle' || (act === 'chop' && m !== 'one')) {
        const over = act === 'chop' ? false : alt || m === 'spear', w = K(u, [0, 0.4, 0.28, 0.95, 0.5, -0.35, 0.66, -0.7, 1, 0.3]); s.syw += w * 0.4; s.cyw += w * 0.6; s.cpt += K(u, [0, 0, 0.28, 0.16, 0.5, -0.34, 1, 0]); s.spt += K(u, [0, 0, 0.28, 0.08, 0.5, -0.2, 1, 0]); solveBody();
        if (m === 'rifle') { placeW(I.tw, K(u, [0, 0.2, 0.3, 0.05, 0.5, 0.4, 1, 0.2]), K(u, [0, -0.02, 0.3, 0.12, 0.5, 0.2, 1, -0.02]), 0.06, K(u, [0, -0.5, 0.3, -1.1, 0.5, -2.0, 0.7, -1.7, 1, -0.5]), K(u, [0, -0.5, 0.3, 0.75, 0.5, 0.5, 1, -0.5]), 0); rifleHands(); }
        else if (over) twoHandsAt(K(u, [0, 0.2, 0.3, 0.02, 0.5, 0.42, 0.62, 0.38, 1, 0.2]), K(u, [0, 0, 0.3, 0.36, 0.5, -0.04, 0.62, -0.2, 1, 0]), 0.05, K(u, [0, 0.6, 0.3, 0.15, 0.5, 0, 1, 0.6]), K(u, [0, 1.05, 0.3, 2.35, 0.5, -0.1, 0.62, -0.55, 1, 1.05]), 0);
        else twoHandsAt(K(u, [0, 0.2, 0.28, 0.06, 0.48, 0.42, 0.64, 0.24, 1, 0.2]), K(u, [0, 0, 0.28, 0.16, 0.48, 0.02, 0.64, -0.08, 1, 0]), K(u, [0, 0.16, 0.28, 0.24, 0.48, 0.02, 0.64, -0.18, 1, 0.16]), K(u, [0, 0.9, 0.28, 2.3, 0.48, 0, 0.64, -1.6, 1, 0.9]), K(u, [0, 1.05, 0.28, 0.65, 0.48, -0.05, 0.64, -0.25, 1, 1.05]), K(u, [0, 0, 0.28, 1.2, 0.64, 1.4, 1, 0]));
      } else {
        const d = alt ? -1 : 1, w = K(u, [0, 0.25, 0.28, 0.6 * d, 0.48, -0.25 * d, 0.64, -0.65 * d, 1, 0.1]); s.syw += w * 0.4; s.cyw += w * 0.6; s.cpt += K(u, [0, 0, 0.28, 0.1, 0.5, -0.26, 1, 0]); solveBody();
        if (alt && m !== 'none') arm(1, K(u, [0, 0.6, 0.28, 1.1, 0.48, 1.35, 0.64, 1.1, 1, 0.6]), K(u, [0, 0.4, 0.28, -0.85, 0.48, 0.05, 0.64, 1.0, 1, 0.4]), 0, K(u, [0, 1.6, 0.28, 1.7, 0.48, 0.2, 0.64, 0.5, 1, 1.6]));
        else arm(1, K(u, [0, 0.6, 0.28, m === 'none' ? 0.3 : 1.75, 0.48, 1.4, 0.64, 0.85, 1, 0.6]), K(u, [0, 0.4, 0.28, 0.85, 0.48, 0.0, 0.64, -0.55, 1, 0.4]), K(u, [0, 0, 0.28, 0.3, 0.5, 0, 1, 0]), K(u, [0, 1.6, 0.28, 2.0, 0.48, 0.15, 0.64, 0.6, 1, 1.6])); wrist(1, 0, 0.1, 0, 1.35);
        if (m !== 'none') carry(1, 0, 0, 0, haftGrip(K(u, [0, 0.3, 0.28, 0.0, 0.5, 1.0, 0.66, 1.1, 1, 0.4]))); frameAt(I.tw, 0.26, 0.05, -0.16); reach(-1, V[0], V[1], V[2], -0.3, -0.9, -0.5, 0.1, 1.2);
      } return;
    }
    case 'stab': {
      const f = K(t, [0, 0, 0.26, -0.7, 0.45, 1, 0.6, 0.85, 1, 0]); s.px += 0.07 * f; s.lx += 0.14 * Math.max(0, f) * (1 - I.mv); s.cyw += 0.3 - 0.5 * f * 0.6; s.syw += 0.1 - 0.15 * f; s.cpt -= 0.12 * Math.max(0, f); s.py -= 0.04 * Math.max(0, f); solveBody();
      if (I.held === 'spear' || I.held === 'two') twoHandsAt(0.02 + 0.3 * f, 0.02 + 0.06 * f, 0.17 - 0.06 * Math.max(0, f), 0, 0.02 + 0.03 * f, 0); else if (I.held === 'rifle') { placeW(I.tw, 0.2 + 0.2 * f, 0.1 + 0.04 * f, 0.1, 0, 0.0, 0); rifleHands(); }
      else { arm(1, mix(0.1, 1.35, cl((f + 0.7) / 1.7)), 0.12, 0, mix(1.9, 0.12, cl((f + 0.7) / 1.7))); wrist(1, 0, 0, 0, 1.35); carry(1, 0, 0, 0, haftGrip(mix(0.5, 1.45, cl((f + 0.7) / 1.7)))); frameAt(I.tw, 0.24, 0.06, -0.16); reach(-1, V[0], V[1], V[2], -0.3, -0.9, -0.5, 0, 1.2); } return;
    }
    case 'shove': { const f = K(t, [0, 0, 0.22, -0.35, 0.42, 1, 0.58, 0.9, 1, 0]); s.px += 0.09 * f; s.lx += 0.2 * Math.max(0, f) * (1 - I.mv); s.cpt -= 0.2 * f; s.spt -= 0.12 * f; s.py -= 0.05 * Math.max(0, f); solveBody(); if (I.held === 'rifle' || I.held === 'two' || I.held === 'spear') { placeW(I.tw, 0.27 + 0.2 * f, 0.06 + 0.06 * f, 0.16, -1.45, 0.12, 0); grip(1, 0, 0, 0, I.held === 'rifle' ? G.gun : G.haft, 0, -0.8, 0.7); grip(-1, I.lx, I.ly, I.lz, I.held === 'rifle' ? G.guardL : G.haftL, 0, -0.8, -0.6); } else { for (const d of [1, -1]) { frameAt(I.tw, 0.3 + 0.19 * f, 0.13, 0.11 * d); reach(d, V[0], V[1], V[2], -0.1, -0.8, 0.7 * d, -1.15 * cl(f + 0.4), 0.1); if (d > 0 && I.held !== 'none') { fingers(1, 1.2); carry(1, 0, 0, 0, I.held === 'pistol' ? G.gun : haftGrip(0.2)); } } } return; }
    case 'stomp': { const h = K(t, [0, 0, 0.32, 1, 0.5, 0, 0.62, 0, 1, 0]), d = K(t, [0, 0, 0.32, 0.1, 0.5, 1, 0.7, 0.8, 1, 0]); s.rx = mix(s.rx, 0.3, Math.max(h, d)); s.ry = ANK + 0.05 * d + 0.5 * h; s.rz = 0.1; s.rpt = 0.15 * h; s.lx = -0.02; s.py -= 0.06 * d; s.cpt -= 0.18 + 0.14 * d; s.hpt -= 0.55; s.prl -= 0.08 * h; I.aim = 0; bladed(); solveBody(); upper(); return; }
    case 'reload': {
      I.aim = 0; const long = I.held === 'rifle', p = el(), feed = I.single, u = t; s.hpt -= 0.42; s.hyw += long ? 0.05 : 0; bladed(); solveBody(); if (!long && I.held !== 'pistol') { busy(0.27, -0.08, 0.05, 0.02, 7, 1.0); O.hide = true; O.prop = Hp.mag; return; }
      const jolt = feed ? 0 : 0.03 * Math.exp(-(((u - 0.62) / 0.04) ** 2)); if (long) placeW(I.tw, 0.17, 0.05 + jolt, 0.1, -0.42, 0.34, feed ? 0.9 : -0.42); else placeW(I.tw, 0.27, 0.08 + jolt, 0.07, -0.3, 0.42, -0.3); grip(1, 0, 0, 0, G.gun, -0.25, -0.75, 0.7);
      const mx = long ? I.magx : 0, my = long ? I.magy : -0.1; at(B.weapon, mx, my - 0.03, 0); const ax = V[0], ay = V[1], az = V[2]; at(B.pelvis, 0.12, 0.04, -0.17); const bx = V[0], by = V[1], bz = V[2]; let k: number; // 0 yuvada, 1 kemerde
      if (feed) { k = 0.5 + 0.5 * cos(p / 0.55 * TAU); O.prop = Hp.shell; } else { k = K(u, [0, 0, 0.12, 0, 0.32, 1, 0.42, 1, 0.6, 0, 0.72, 0]); if (u > 0.05 && u < 0.7) O.prop = Hp.mag; }
      const back = feed ? 0 : ss(0.72, 0.9, u); if (back > 0.99) { if (long) grip(-1, I.lx, I.ly, I.lz, I.pump ? G.pumpL : G.guardL, 0, -1, -0.3, 0.95); else grip(-1, 0.012, -0.022, -0.012, G.pistolL, -0.1, -0.8, -0.75, 1.3); return; } let x = mix(ax, bx, k), y = mix(ay, by, k) - 0.07 * sin(PI * k), z = mix(az, bz, k) - 0.05 * sin(PI * k); if (back > 0) { at(B.weapon, I.lx, I.ly - 0.04, I.lz - 0.03); x = mix(x, V[0], back); y = mix(y, V[1], back); z = mix(z, V[2], back); } reach(-1, x - 0.05, y - 0.03, z - 0.03, -0.2, -0.8, -0.7, 0.3, 0.95); return;
    }
    case 'rack': {
      const k = K(t, [0, 0, 0.35, 1, 0.55, 1, 0.85, 0, 1, 0]); I.aim = Math.max(I.aim, 0.35); bladed(); s.hpt -= 0.15 * (1 - I.aim); solveBody(); if (I.held === 'pistol') { placeW(I.tw, 0.3, 0.14, 0.04, -0.35, 0.12, -0.25); grip(1, 0, 0, 0, G.gun, -0.2, -0.75, 0.75); at(B.weapon, 0.05 - 0.05 * k, 0.09, -0.02); reach(-1, V[0] - 0.02, V[1] + 0.02, V[2] - 0.06, -0.2, -0.6, -0.8, 0.5, 1.1); return; } if (I.held !== 'rifle') { upper(); return; }
      rifle(); if (I.pump) { grip(-1, I.lx - 0.09 * k, I.ly, I.lz, G.pumpL, 0, -1, -0.3, 0.95); return; } hold.attach = false; at(B.weapon, 0.03 - 0.075 * k, 0.055 + 0.02 * k, 0.06); reach(1, V[0] - 0.05, V[1] + 0.01, V[2] + 0.055, -0.2, -0.6, 0.8, 0.3, 1.2); return;
    }
    case 'search': case 'craft': { const q = act === 'search'; O.hide = true; if (q) { s.cpt -= 0.3; s.spt -= 0.2; s.py -= 0.09; s.px -= 0.06; s.cyw += 0.14 * sin(I.time * 2.1); } else { s.cpt -= 0.08; } lookDown(q ? 0.7 : 1); solveBody(); if (q) busy(0.36, -0.13, 0.13, 0.075, 5.2, 0.5); else busy(0.27, -0.13, 0.055, 0.03, 6.5, 1.0); return; }
    case 'eat': case 'drink': { O.hide = true; O.prop = act === 'eat' ? Hp.can : Hp.bottle; const p = el(), b = act === 'eat' ? 0.5 - 0.5 * cos(p * 4.4) : ss(0.05, 0.25, t) * (1 - ss(0.82, 1, t)); O.propHand = act === 'eat' ? -1 : 1; if (act === 'drink') { s.hpt += 0.38 * b; s.cpt += 0.06 * b; } else { s.hpt -= 0.18 * (1 - b); s.jaw = 0.22 * b + 0.06 * sin(p * 13) * (1 - b); } solveBody(); at(B.head, 0.13, 0.02, 0.012); const mx = V[0], my = V[1], mz = V[2]; frameAt(I.tw, 0.27, -0.03, 0.1); if (act === 'eat') { reach(1, mix(V[0], mx + 0.02, b), mix(V[1], my - 0.09, b), mix(V[2], mz + 0.05, b), -0.2, -0.75, 0.7, 0.5, 1.15); frameAt(I.tw, 0.25, 0.04, -0.09); reach(-1, V[0], V[1], V[2], -0.3, -0.9, -0.5, 0.35, 0.8); } else { reach(1, mix(V[0], mx + 0.045, b), mix(V[1], my - 0.035, b), mix(V[2], mz + 0.055, b), -0.1, -0.6, 0.85, 0.1, 1.05); swing(-1); } return; }
    case 'bandage': { O.hide = true; O.prop = Hp.roll; O.propHand = 1; lookDown(0.9); s.hyw = -0.25; s.cpt -= 0.1; solveBody(); arm(-1, 0.75, -0.05, 0.2, 1.35); wrist(-1, 0, 0, 0, 0.9); at(B.lFore, 0, -0.13, 0); const q = el() * 6.5; reach(1, V[0] + 0.055 * cos(q), V[1] + 0.03 + 0.055 * sin(q), V[2] + 0.075, -0.2, -0.7, 0.75, 0.5, 1.1); return; }
    case 'read': { O.hide = true; O.prop = Hp.book; lookDown(0.85); solveBody(); const f = ss(0.86, 0.93, fr(el() / 4)) * (1 - ss(0.96, 1, fr(el() / 4))); for (const d of [1, -1]) { frameAt(I.tw, 0.27, -0.02 + (d > 0 ? 0.05 * f : 0), 0.105 * d - (d > 0 ? 0.1 * f : 0)); reach(d, V[0], V[1], V[2], -0.3, -0.9, 0.5 * d, 0.2, 0.75, -0.9); } return; }
    case 'vault': case 'climb': {
      const c = act === 'climb', h = K(t, c ? [0, 0, 0.3, 0.52, 0.6, 0.55, 1, 0] : [0, 0, 0.25, 0.42, 0.5, 0.5, 1, 0]), k = K(t, [0, 0, 0.25, 1, 0.68, 1, 1, 0]); O.y = h; I.aim = 0; s.py = mix(0.9, 0.66, k); s.ppt = -0.3 * k; s.spt = -0.3 * k; s.cpt = -0.2 * k; s.hpt = -0.1; s.prl = c ? 0 : 0.3 * k;
      const a = ss(0.1, 0.35, t) * (1 - ss(0.72, 1, t)), b = ss(0.32, 0.58, t) * (1 - ss(0.85, 1, t)); s.rx = mix(0.05, mix(-0.35, 0.42, ss(0.3, 0.75, t)), a); s.ry = Math.max(ANK - h * (1 - a), mix(ANK, 0.36, a)); s.rz = c ? 0.12 : mix(0.12, 0.42, k); s.lx = mix(0.0, mix(-0.42, 0.3, ss(0.5, 0.9, t)), Math.max(b, ss(0, 0.3, t) * (1 - ss(0.8, 1, t)))); s.ly = mix(ANK, 0.3, b); s.lz = c ? -0.12 : mix(-0.12, 0.18, b); s.rpt = -0.4 * a; s.lpt = -0.5 * b; solveBody();
      const pl = K(t, [0, 0, 0.18, 1, 0.55, 1, 0.75, 0]); for (const d of [1, -1]) if (c || d < 0) { frameAt(I.tw, mix(0.25, mix(0.4, -0.05, ss(0.15, 0.7, t)), pl), mix(-0.2, -0.42, pl), 0.2 * d); reach(d, V[0], V[1], V[2], -0.5, -0.3, 0.8 * d, -1.0 * pl, 0.2); } if (!c) arm(1, 0.5, 0.7, 0, 0.8), wrist(1, 0, 0, 0, 0.9); if (I.held === 'rifle') onChest(-0.18, 0.02, 0.03, 1.5, 1.1, 0); else O.hide = c; if (!c && I.held !== 'none' && I.held !== 'rifle') carry(1, 0, 0, 0, I.held === 'pistol' ? G.gun : haftGrip(0.4)); return;
    }
    case 'build': { O.hide = true; O.prop = Hp.hammer; O.propHand = 1; const u = fr(el() / 0.6 + 0.35), h = K(u, [0, 0, 0.45, 1, 0.62, 0, 0.7, 0.06, 1, 0]); kneel(); lookDown(0.7); s.cpt = -0.2 - 0.08 * (1 - h); s.cyw = 0.2 * h; solveBody(); arm(1, mix(0.75, 1.5, h), 0.16, 0, mix(0.9, 1.9, h)); wrist(1, 0, mix(-0.2, 0.3, h), 0, 1.3); frameAt(I.tw, 0.4, -0.27, -0.08); reach(-1, V[0], V[1], V[2], -0.3, -0.6, -0.8, 0.2, 0.7); return; }
    case 'throw': { const w = K(t, [0, 0, 0.36, 1, 0.55, -0.7, 1, 0]); s.syw += w * 0.4; s.cyw += w * 0.65; s.cpt += K(t, [0, 0, 0.36, 0.2, 0.56, -0.35, 1, 0]); s.lx += 0.16 * ss(0.2, 0.5, t) * (1 - ss(0.8, 1, t)); solveBody(); arm(1, K(t, [0, 0.4, 0.36, 1.9, 0.52, 2.3, 0.62, 1.1, 1, 0.3]), K(t, [0, 0.2, 0.36, 0.8, 0.52, 0.2, 0.7, -0.3, 1, 0.1]), 0, K(t, [0, 1, 0.36, 1.9, 0.54, 0.15, 1, 0.5])); wrist(1, 0, 0, 0, t < 0.5 ? 1.0 : 0.15); O.hide = t > 0.5; carry(1, 0, 0, 0, haftGrip(0.3)); frameAt(I.tw, mix(0.25, 0.42, Math.max(0, w)), 0.14, -0.16); reach(-1, V[0], V[1], V[2], -0.2, -0.9, -0.5, 0, 0.3); return; }
    case 'sleep': { O.hide = true; O.y = I.bed; lie(1); s.cpt += 0.012 * sin(I.time * 1.2); solveBody(); at(B.spine, 0.17, 0.02, 0.03); reach(1, V[0], V[1], V[2], -0.2, 0, 0.9, 0.3, 0.45); arm(-1, 0.1, 0.35, 0, 0.35); wrist(-1, 0.1, 0, 0, 0.5); return; }
    case 'sit': {
      O.hide = I.held !== 'rifle'; const br = sin(I.time * 1.5) * 0.012; if (I.seat > 0) { s.px = -0.05; s.py = I.seat + 0.1; s.ppt = 0.06; s.spt = -0.12; s.cpt = -0.16 + br; s.rx = 0.42; s.lx = 0.4; s.rz = 0.16; s.lz = -0.15; s.ry = s.ly = ANK; s.rpt = s.lpt = 0; s.rkz = 0.3; s.lkz = -0.3; } else { s.py = 0.13; s.px = -0.08; s.ppt = 0.18; s.spt = -0.25; s.cpt = -0.22 + br; s.rx = 0.5; s.ry = ANK; s.rz = 0.15; s.rpt = 0; s.lx = 0.42; s.ly = 0.07; s.lz = 0.02; s.lpt = 0.4; s.lyw = -0.9; s.rkx = 0.4; s.rky = 1; s.lkx = 0.3; s.lky = 0.25; s.lkz = -1; } s.hpt = -0.16 + n1(I.time * 0.3, 2) * 0.06; solveBody(); at(B.rShin, 0.05, 0.03, 0.0); reach(1, V[0] - 0.02, V[1] + 0.07, V[2], -0.4, -0.5, 0.7, 0.35, 0.5); at(B.lShin, 0.05, 0.03, 0); reach(-1, V[0] - 0.05, V[1] + 0.08, V[2], -0.4, -0.5, -0.7, 0.35, 0.5); if (I.held === 'rifle') onChest(-0.18, 0.02, 0.03, 1.5, 1.1, 0); return;
    }
    case 'hit': { const k = K(t, [0, 0, 0.18, 1, 1, 0]), d = I.seed > 0.5 ? 1 : -1; s.cyw += 0.4 * k * d; s.cpt -= 0.3 * k; s.crl += 0.2 * k * d; s.hpt -= 0.3 * k; s.py -= 0.07 * k; s.px -= 0.05 * k; bladed(); solveBody(); upper(); return; }
    case 'fall': { // öne kapaklan, ellerle karşıla, kalk
      const d = ss(0, 0.3, t) * (1 - ss(0.62, 1, t)), up = ss(0.55, 0.8, t); s.habs = false; s.ppt = -1.42 * d; s.py = mix(s.py, 0.17 + 0.2 * up, d); s.px = mix(0, -0.1, d); s.spt = 0.1 * d; s.cpt = 0.22 * d; s.hpt = 0.35 * d; s.rx = mix(s.rx, -0.8 + 0.55 * up, d); s.ry = mix(s.ry, 0.08, d); s.rpt = -2.3 * d * (1 - up * 0.5); s.lx = mix(s.lx, -0.86 + 1.0 * up * 0.5, d); s.ly = mix(s.ly, 0.08, d); s.lpt = -2.4 * d * (1 - up * 0.6); s.rky = -d; s.lky = -d * (1 - up); solveBody(); for (const e of [1, -1]) reach(e, mix(0.2, 0.62, d), mix(0.95, 0.06, d), 0.27 * e, -0.3, 0.4 * d - 0.5 * (1 - d), 0.8 * e, -1.2 * d, 0.1); O.hide = true; return; }
    case 'dead': { O.hide = true; deadPlayer(t); return; }
    case 'pickup': { O.hide = I.held === 'two' || I.held === 'spear'; I.aim = 0; const k = ss(0, 0.45, t) * (1 - ss(0.6, 1, t)); squat(k); s.hpt -= 0.5 * k; solveBody(); swing(1); frameAt(I.tw, 0.3, -0.05, 0.12); const ax = V[0], ay = V[1], az = V[2]; reach(1, mix(ax, 0.34, k), mix(ay, 0.12, k), mix(az, 0.1, k), -0.4, -0.3, 0.8, 0.2, mix(0.3, 1.1, ss(0.45, 0.55, t))); at(B.lShin, 0.04, 0.02, 0); const lx = V[0], ly = V[1], lz = V[2]; frameAt(I.tw, 0.15, -0.3, -0.24); reach(-1, mix(V[0], lx - 0.03, k), mix(V[1], ly + 0.08, k), mix(V[2], lz, k), -0.5, -0.4, -0.7, 0.2, 0.6); if (I.held === 'rifle') onChest(-0.18, 0.02, 0.03, 1.5, 1.1, 0); else if (!O.hide && I.held !== 'none') O.hide = true; return; }
    default: bladed(); solveBody(); upper(); // none, shoot
  }
  void setP; void P; void eulRel; void fk;
}
/** Ölüm: dizler çözülür, yana döner, sırtüstü/yan yatar */
function deadPlayer(t: number): void {
  const a = ss(0, 0.35, t), b = ss(0.28, 0.75, t); s.habs = false; s.py = mix(mix(0.9, 0.45, a), 0.13, b); s.px = mix(0, -0.25, b); s.ppt = mix(-0.25 * a, PI / 2 - 0.05, b); s.prl = 0.3 * b * (1 - b) * 2; s.spt = mix(-0.2 * a, 0.02, b); s.cpt = mix(-0.25 * a, 0.03, b); s.hpt = mix(-0.4 * a, 0.1, b); s.hrl = 0.45 * b; s.hyw = 0.4 * b; s.jaw = 0.16 * b;
  s.rx = mix(-0.12, 0.52, b); s.ry = mix(ANK + 0.06 * a, 0.08, b); s.rz = 0.2; s.rpt = mix(-0.6 * a, 1.15, b); s.ryw = 0.5; s.lx = mix(0.1, 0.4, b); s.ly = ANK; s.lz = mix(-0.14, -0.3, b); s.lpt = 1.0 * b; s.lkx = mix(1, 0, b); s.lky = b * 0.6; s.lkz = -1; s.rkx = mix(1, 0, b); s.rky = b; s.rkz = 0.5; solveBody();
  arm(1, mix(0.3, 0.2, b), mix(0.2, 1.1, b), 0.6 * b, mix(0.8, 0.5, b)); wrist(1, 0.2, 0, 0, 0.55); arm(-1, mix(0.3, 0.6, b), mix(0.2, 0.3, b), 0.5 * b, mix(0.8, 1.5, b)); wrist(-1, 0.25, 0, 0, 0.6); restHands(ss(0.6, 1, t));
}
