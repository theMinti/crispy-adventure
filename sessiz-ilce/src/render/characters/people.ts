// Kişi satırı: poz + görünüş parametreleri → kemik dokusu. Kıyafet renkleri ve zombi gardırobu.
import * as THREE from 'three';
import type { Look, Player, Wound, Zombie } from '../../core/types';
import { hash } from '../../core/rng';
import { ITEMS } from '../../data/items';
import { BASE, GORE, TEX_W, TINT } from './material';
import { CL } from './mesh';
import { COAT, HAT, ZBIT } from './outfit';
import { BIND, D, NB, P, Q, V, rot } from './rig';

export const ROW = TEX_W * 4;
export interface Shape { fem: number; gt: number; gl: number; belly: number; scale: number; neck: number }
/** Ölçüleri pozlayıcıya bildir (omuz/kalça noktaları kabukla aynı yerde kalsın) */
export function useShape(h: Shape): void { D.sho = h.gt * (1 - 0.15 * h.fem); D.hip = h.gt * (1 + 0.09 * h.fem); D.neck = h.neck; }
export function playerShape(l: Look): Shape { const f = l.male ? 0 : 1, b = l.build; return { fem: f, gt: 1 + b * 0.09, gl: 1 + b * 0.13, belly: Math.max(0, b - 0.35) * 0.5, scale: f ? 0.945 : 1, neck: 0 }; }
/** Q,P → satır (dördey + bağlama ötelemesi) */
export function writeBones(a: Float32Array): void { for (let b = 0; b < NB; b++) { const i = b * 4, j = b * 3, o = b * 8; rot(b, BIND[j], BIND[j + 1], BIND[j + 2]); a[o] = Q[i]; a[o + 1] = Q[i + 1]; a[o + 2] = Q[i + 2]; a[o + 3] = Q[i + 3]; a[o + 4] = P[j] - V[0]; a[o + 5] = P[j + 1] - V[1]; a[o + 6] = P[j + 2] - V[2]; } }
const O0 = BASE * 4;
export function writeRoot(a: Float32Array, x: number, y: number, z: number, yaw: number, seen: number): void { a[O0] = x; a[O0 + 1] = y; a[O0 + 2] = z; a[O0 + 3] = yaw; a[O0 + 5] = seen; }
const put = (a: Float32Array, t: number, x: number, y: number, z: number, w: number) => { const o = (BASE + t) * 4; a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = w; };
const C = new THREE.Color(), H = { h: 0, s: 0, l: 0 };
export function tint(a: Float32Array, cls: number, hex: number, blood = 0, k = 1): void { C.setHex(hex); const o = (TINT + cls) * 4; a[o] = C.r * k; a[o + 1] = C.g * k; a[o + 2] = C.b * k; a[o + 3] = blood; }
const SKIN = [0xe3b795, 0xd19f79, 0xb98560, 0x936244, 0x6a4430].map(h => new THREE.Color(h));
export function skinTint(a: Float32Array, t: number, blood: number): void { const u = Math.min(3.999, Math.max(0, t) * 4), i = Math.floor(u); C.copy(SKIN[i]).lerp(SKIN[i + 1], u - i); const o = (TINT + CL.skin) * 4; a[o] = C.r; a[o + 1] = C.g; a[o + 2] = C.b; a[o + 3] = blood; }

const WP: Record<string, [number, number, number, number]> = { head: [0.1, 1.655, 0.045, 0.028], torso: [0.13, 1.2, 0.06, 0.05], lArm: [0.04, 1.27, -0.22, 0.04], rArm: [0.04, 1.27, 0.22, 0.04], lHand: [0, 0.83, -0.2, 0.026], rHand: [0, 0.83, 0.2, 0.026], lLeg: [0.07, 0.66, -0.12, 0.05], rLeg: [0.07, 0.66, 0.12, 0.05], lFoot: [0.08, 0.1, -0.1, 0.03], rFoot: [0.08, 0.1, 0.1, 0.03] };
const CAMO = new Set(['jacket_camo', 'camo_pants', 'helmet_mil', 'vest_tactical']), SLOT_CL: [keyof Player['worn'], number][] = [['torso', CL.top], ['legs', CL.pant], ['jacket', CL.jacket], ['vest', CL.vest], ['head', CL.hat], ['feet', CL.shoe], ['hands', CL.glove], ['back', CL.pack], ['face', CL.face]];
const NOW: readonly Wound[] = [];
/** Oyuncu görünüşü; ucuz, her karede çağrılabilir */
export function dressRow(a: Float32Array, look: Look, worn: Player['worn'], sh: Shape, o: { wounds?: readonly Wound[]; hp?: number; blink?: number; wetBlood?: number } = {}): void {
  put(a, 1, sh.scale, 1, 0, 0); put(a, 2, sh.fem, sh.gt, sh.gl, sh.belly); const hurt = 1 - (o.hp ?? 100) / 100; put(a, 3, 0, 11, hurt * 0.4, 0.12 + hurt * 0.2); put(a, 4, 0, 0, 0, 0); put(a, 5, 0, o.blink ?? 1, look.beard === 1 ? 1 : look.beard > 1 ? 0.6 : look.male ? 0.12 : 0, 1); put(a, 6, 0, 0, 0, 0); put(a, 7, 0, 0, 0, 0); let n = 0;
  for (const w of o.wounds ?? NOW) if (n < 2 && w.sev > 0.25 && w.kind !== 'fracture' && !(w.bandage > 0)) { const p = WP[w.part]; put(a, 6 + n++, p[0], p[1], p[2], p[3] * (0.6 + 0.6 * w.sev)); }
  skinTint(a, look.skin, hurt * 0.55); tint(a, CL.hair, look.hairCol); for (const [s, c] of SLOT_CL) { const it = worn[s]; const col = (it && ITEMS[it.id]?.wear?.color) ?? 0x6b655a, bl = (it?.blood ?? 0) * 0.9; tint(a, c, col, it && CAMO.has(it.id) ? -1 - bl : bl, 1 - 0.25 * (it?.dirty ?? 0)); }
}

// ---------- zombi gardırobu ----------
const TOPS = [0x6f7f8c, 0x8c4238, 0x3e5a4a, 0xa59a80, 0x35415c, 0x7c6a8a, 0xb08a4a, 0x55585a, 0x9aa7a0, 0x6d2f3a, 0x40606e, 0xb9b2a2], PANTS = [0x2f3a4e, 0x3c3a36, 0x5a5040, 0x26282c, 0x4b5562, 0x6b5a44, 0x39424a], COATS = [0x3a3530, 0x4a4238, 0x2c3442, 0x5a4636, 0x46503e, 0x6e6250], SHOES = [0x1e1a17, 0x3a2a1e, 0x4a4a4a, 0x7a7468], YAZ = [0xc9b8a0, 0x8f3038, 0x4d6b57, 0xd4cdb8, 0x6b5478], SKIRT = [0x5a3b46, 0x3b4a45, 0x4a4238, 0x35405a, 0x70604a];
export function zombieRow(a: Float32Array, z: Zombie, kd: { shape: Shape; bits: number }): void {
  const h = (i: number) => hash(z.seed, i, 33), pk = (l: number[], i: number) => l[Math.floor(h(i) * l.length) % l.length], male = z.kind === 'brute' ? true : z.look.male, f = male ? 0 : 1, k = z.kind, L = z.look; let coat = 0, hat = 0, leg = 0, bits = 0, top = pk(TOPS, 1), pant = pk(PANTS, 2), jk = pk(COATS, 3), hc = 0x4a463e, vest = 0x8a8474, back = 0x355070, sh = pk(SHOES, 4), camo = false; const on = (b: number, p = 1, i = 50 + b) => { if (h(i) < p) bits |= 1 << b; };
  switch (z.outfit) {
    case 1: if (f) { leg = h(5) < 0.7 ? 2 : 1; hat = h(6) < 0.8 ? HAT.yazma : 0; coat = h(7) < 0.6 ? COAT.yelek : 0; hc = pk(YAZ, 8); pant = pk(SKIRT, 9); } else { hat = h(6) < 0.65 ? HAT.cap : 0; coat = h(7) < 0.45 ? COAT.yelek : h(7) < 0.75 ? COAT.civil : 0; leg = h(5) < 0.25 ? 2 : 0; hc = 0x4c453a; pant = 0x4a4336; } on(ZBIT.longS, 0.85); break;
    case 2: top = 0xb5b8b4; on(ZBIT.longS, 0.8); on(ZBIT.apron, 0.6); if (h(5) < 0.35) coat = COAT.yelek; if (h(6) < 0.3) hat = HAT.cap; vest = h(9) < 0.5 ? 0xb8b2a4 : 0x2f4238; break;
    case 3: coat = COAT.gend; on(ZBIT.longS); hat = h(6) < 0.6 ? HAT.gend : 0; top = 0x5a5f48; pant = 0x4c5340; jk = 0x525a45; hc = 0x475039; sh = 0x15130f; bits |= 1 << ZBIT.belt; camo = true; break;
    case 4: coat = COAT.lab; on(ZBIT.longS); on(ZBIT.tie, male ? 0.5 : 0); jk = 0xc8ccc6; top = h(1) < 0.5 ? 0x5f8f92 : 0x9fb0bc; if (f && h(5) < 0.4) leg = 1; break;
    case 5: coat = h(5) < 0.65 ? COAT.hivis : 0; hat = h(6) < 0.45 ? HAT.hard : h(6) < 0.6 ? HAT.cap : 0; on(ZBIT.longS, 0.7); top = 0x3f4f63; pant = 0x34435a; jk = h(7) < 0.5 ? 0xc46a1e : 0xb8bb2a; hc = h(8) < 0.5 ? 0xc9a227 : 0xc7c4b8; sh = 0x3a2a1e; break;
    case 6: on(ZBIT.longS, 0.5); on(ZBIT.pack, 0.7); top = h(5) < 0.5 ? 0x9db2c4 : pk(TOPS, 1); if (h(5) < 0.5) on(ZBIT.tie, 0.7); pant = 0x3a3f4a; back = [0x355070, 0x7a2f35, 0x3f5b3a, 0x2b2b30][Math.floor(h(9) * 4)]; if (f && h(6) < 0.5) leg = 1; if (h(7) < 0.25) coat = COAT.civil; break;
    case 7: coat = COAT.fire; on(ZBIT.longS); hat = h(6) < 0.55 ? HAT.fire : 0; jk = 0x4a4028; pant = 0x4a4028; hc = h(8) < 0.5 ? 0x8a1f18 : 0xc4b23a; sh = 0x15130f; break;
    default: if (f && h(5) < 0.35) { leg = 1; pant = pk(SKIRT, 9); } if (h(6) < 0.12) hat = f ? HAT.yazma : h(8) < 0.5 ? HAT.beanie : HAT.cap; if (hat) hc = pk(YAZ, 8); if (h(7) < 0.32) coat = COAT.civil; on(ZBIT.longS, 0.55);
  }
  if (coat === COAT.civil || coat === COAT.lab || coat === COAT.gend || coat === COAT.fire) bits |= (1 << ZBIT.coatS) | (1 << ZBIT.longS); if (!coat && !leg) on(ZBIT.longTop, k === 'brute' ? 1 : 0.35); if (!(bits & (1 << ZBIT.longTop))) on(ZBIT.belt, 0.5); on(ZBIT.shoe, 0.86); if (male && L.beard >= 3) bits |= 1 << ZBIT.beard; if (k === 'brute' || k === 'sprinter' || k === 'screamer') { if (coat !== COAT.gend && coat !== COAT.fire && coat !== COAT.hivis) { coat = 0; bits &= ~(1 << ZBIT.coatS); } hat = hat === HAT.yazma ? hat : 0; } if (hat === HAT.gend) hat = HAT.gend;
  const rotK = k === 'screamer' ? 0.95 : k === 'sprinter' ? 0.6 : 0.65 + 0.35 * h(20), bl = 0.35 + 0.6 * h(21), b = (i: number) => Math.max(0, h(i) - 0.35) * 0.9 * bl, s = kd.shape;
  put(a, 1, s.scale, 0, z.burn, 0); put(a, 2, s.fem, s.gt, s.gl, s.belly); put(a, 3, rotK, h(22) * 50, bl, 0.55 + 0.45 * h(23)); put(a, 4, hat === HAT.yazma ? 0 : hat && hat !== HAT.cap && !f ? 1 : L.hair % 8, hat, coat, bits); put(a, 5, leg, 0.75 + 0.35 * h(24), male ? 0.35 * (L.beard > 0 ? 1.6 : 1) : 0, 0);
  for (let i = 0; i < 2; i++) { const u = h(25 + i), sd = h(27 + i) < 0.5 ? 1 : -1; if (u < 0.3) put(a, 6 + i, 0.085, 1.58 + 0.07 * h(29 + i), 0.045 * sd, 0.022 + 0.016 * h(31 + i)); else if (u < 0.55) put(a, 6 + i, 0.06, 1.44, 0.06 * sd, 0.045); else if (u < 0.78) put(a, 6 + i, 0.13, 1.08 + 0.2 * h(29 + i), 0.08 * sd, 0.05 + 0.04 * h(31 + i)); else put(a, 6 + i, 0.03, 1.0 + 0.3 * h(29 + i), 0.21 * sd, 0.05); }
  const g = (hx: number) => { C.setHex(hx).getHSL(H, THREE.SRGBColorSpace); return C.setHSL(H.h, H.s * 0.34, Math.min(0.5, H.l * 0.74), THREE.SRGBColorSpace).getHex(); }; sh = g(sh); pant = g(pant); jk = g(jk); vest = g(vest); hc = g(hc); back = g(back); skinTint(a, L.skin, bl * 0.35); tint(a, CL.hair, L.hairCol, bl * 0.25, 0.85); tint(a, CL.top, g(top), b(40), 0.8); tint(a, CL.pant, pant, camo ? -1 - b(41) : b(41) * 0.7, 0.85); tint(a, CL.jacket, jk, camo ? -1 - b(42) : b(42), 0.85); tint(a, CL.vest, vest, 0.2 + b(43), 0.85); tint(a, CL.hat, hc, camo ? -1 : b(44) * 0.6, 0.85); tint(a, CL.shoe, sh, 0, 0.9); tint(a, CL.glove, 0x444444); tint(a, CL.pack, back, b(45) * 0.5, 0.8); tint(a, CL.face, 0x888888); setGore(a, z.gore | kd.bits, z.burn);
}
export function setGore(a: Float32Array, bits: number, burn: number): void { const o = (BASE + 1) * 4; a[o + 2] = burn; a[o + 3] = bits; }
export function zombieShape(z: Zombie): { shape: Shape; bits: number } {
  const h = (i: number) => hash(z.seed, i, 57), k = z.kind, f = z.look.male || k === 'brute' ? 0 : 1, b = z.look.build; const s: Shape = { fem: f, gt: 0.95 + b * 0.08, gl: 0.92 + b * 0.1, belly: Math.max(0, b - 0.2) * 0.75, scale: (f ? 0.93 : 0.985) + (h(1) - 0.5) * 0.09, neck: 0 };
  if (k === 'brute') { s.gt = 1.34; s.gl = 1.48; s.belly = 0.5; s.scale = 1.17 + 0.06 * h(2); } else if (k === 'sprinter') { s.gt = 0.88; s.gl = 0.8; s.belly = 0; } else if (k === 'screamer') { s.gt = 0.84; s.gl = 0.72; s.neck = 0.075; s.belly = 0; s.scale *= 1.06; } else if (k === 'shambler') s.gl *= 0.94;
  return { shape: s, bits: k === 'crawler' ? h(3) < 0.4 ? GORE.rShin | GORE.lShin : h(3) < 0.7 ? GORE.rShin : h(3) < 0.9 ? GORE.lShin : 0 : k !== 'brute' && h(4) < 0.1 ? h(5) < 0.5 ? GORE.lArm : GORE.rArm : 0 };
}
