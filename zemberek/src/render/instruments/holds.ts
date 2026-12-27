// Tutuş verisi: 16 bölüm için çatı + el noktaları + hareket. Geometri dosyaları AYNI çatıları kullanır; sayı değişecekse yalnız burada değişsin.
// Eksenler (müzisyen yereli): +Z ileri (şefe), +X figürün solu, +Y yukarı.
import * as THREE from 'three';
import type { InstrumentModel, V3 } from '../../core/instruments';
import { BODY } from '../../core/layout';
import type { SectionId } from '../../core/types';
import { add, at, axis, frame } from './curves';

export interface Hold { m: THREE.Matrix4; left: V3; right: V3; motion: InstrumentModel['motion']; head?: V3; /** dizlerin yarı açıklığı (m); verilmezse serbest */ kneeX?: number }
/** ağız noktası (oturan figür) */
export const MOUTH: V3 = [0, BODY.sit.headY - 0.052, 0.118];

/**
 * Yaylı çatısı: köken gövdenin kuyruk ucu, Y sapa doğru, Z kapaktan dışarı, X tiz tel tarafı.
 * d = elin tele uzaklığı: d0 ± travel/2.  right = contact - dir*d0  (yani el(s) = right + dir * s * travel/2, s∈[-1,1])
 */
function bowed(m: THREE.Matrix4, sgn: 1 | -1, cy: number, cz: number, d0: number, travel: number, slope: number, lh: V3, head?: V3, kneeX?: number): Hold {
  const contact = at(m, 0, cy, cz); const X = new THREE.Vector3(...axis(m, 0, sgn)), Z = new THREE.Vector3(...axis(m, 2)), Y = new THREE.Vector3(...axis(m, 1));
  const D = X.addScaledVector(Y, -slope).normalize(); void Z; const dir: V3 = [D.x, D.y, D.z];
  return { m, left: at(m, ...lh), right: add(contact, dir, -d0), motion: { kind: 'bow', contact, dir, travel }, head, kneeX };
}
const viol = (k: number): Hold => {
  const Y = new THREE.Vector3(0.5, 0.03, 0.866).normalize(), up = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3().crossVectors(Y, up), t = 0.36;
  const m = frame([0.055, 1.088, 0.078], [Y.x, Y.y, Y.z], [X.x * Math.sin(t), Math.cos(t), X.z * Math.sin(t)]);
  return bowed(m, -1, 0.194 * k, 0.047 * k, 0.30, 0.36, 0, [-0.03, 0.44 * (k > 1 ? 1.04 : 1), -0.035], [0.1, 0.32, -0.17]);
};
const wind = (m: THREE.Matrix4, l: V3, r: V3, sway: number, head?: V3): Hold => { const left = at(m, ...l), right = at(m, ...r); return { m, left, right, motion: { kind: 'wind', sway, keys: [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2, (left[2] + right[2]) / 2] }, head }; };

export const SCALE = { vln: 1, vla: 1.13, vc: 0.9, cb: 0.855 };
/** Timpani: [açı (° , + figürün solu), yarıçap] */
export const TIMP_R = 0.66, TIMP_Y = 0.83;
export const TIMPS: [number, number][] = [[77, 0.31], [21.5, 0.285], [-29, 0.26], [-75, 0.235]];
const D = Math.PI / 180;

export function holdOf(s: SectionId, variant: number): Hold {
  switch (s) {
    case 'vla': return viol(SCALE.vla);
    case 'vc': { const k = SCALE.vc; return bowed(frame([-0.005, 0.32, 0.405], [0.12, 0.955, -0.27], [0, 0, 1]), 1, 0.405 * k, 0.108 * k, 0.32, 0.29, 0.1, [0.035, 0.8, -0.02], [0.05, -0.08, 0.06], 0.265); }
    case 'cb': { const k = SCALE.cb; return bowed(frame([0.215, 0.42, 0.375], [0.03, 0.975, -0.17], [-0.5, 0, 0.86]), 1, 0.6 * k, 0.176 * k, 0.4, 0.28, 0.2, [0.03, 1.12, -0.03], [0.08, -0.05, 0.05]); }
    // tahta üflemeliler: köken ağız, Y uca doğru
    case 'fl': return wind(frame([0, MOUTH[1], MOUTH[2] + 0.012], [-0.985, -0.1, 0.14], [0, 1, 0]), [-0.03, 0.13, -0.035], [0.035, 0.36, -0.045], 0.05, [0.02, -0.12, -0.08]);
    case 'ob': return wind(frame(MOUTH, [0, -0.74, 0.67], [0, 0.67, 0.74]), [-0.035, 0.22, -0.02], [0.035, 0.42, -0.02], 0.05, [0.04, 0, 0]);
    case 'cl': return wind(frame(MOUTH, [0, -0.83, 0.56], [0, 0.56, 0.83]), [-0.035, 0.24, -0.02], [0.035, 0.44, -0.02], 0.05, [0.04, 0, 0]);
    // fagot: köken çizmenin dibi (sağ kalça yanı), Y sol omuz üstüne
    case 'bn': return wind(frame([-0.27, 0.4, 0.225], [0.42, 0.905, 0.0], [0, 0, 1]), [0.045, 0.66, -0.0], [-0.05, 0.34, 0.0], 0.04, [0.02, 0.05, 0]);
    // korno: köken halka merkezi, Z halkanın önü
    case 'hn': { const m = frame([0.02, 0.9, 0.285], [0, 1, 0.12], [0.3, 0, 0.95]); return { m, left: at(m, 0.1, 0.02, 0.05), right: [-0.29, 0.845, 0.1], motion: { kind: 'wind', sway: 0.03, keys: at(m, 0.05, 0.06, 0.05) }, head: [0.03, 0.05, 0] }; }
    case 'tp': return wind(frame(MOUTH, [0, -0.07, 1], [0, 1, 0]), [-0.05, 0.2, -0.035], [0.05, 0.2, 0.0], 0.04);
    // trombon: köken ağız, Y kulis boyunca ileri
    case 'tb': { const m = frame(MOUTH, [-0.03, -0.12, 1], [0, 1, 0]); return { m, left: at(m, -0.035, 0.1, -0.045), right: at(m, 0.01, 0.13, -0.045), motion: { kind: 'slide', axis: axis(m, 1), travel: 0.26 } }; }
    case 'tu': { const m = frame([0.02, 0.83, 0.275], [0, 1, -0.04], [0, 0, 1]); return { m, left: at(m, 0.2, -0.06, 0.03), right: at(m, -0.075, 0.06, 0.1), motion: { kind: 'wind', sway: 0.025, keys: at(m, -0.04, 0.05, 0.09) }, head: [0, 0, 0.03], kneeX: 0.2 }; }
    case 'timp': return { m: new THREE.Matrix4(), left: [0.2, 1.06, 0.26], right: [-0.2, 1.06, 0.26], motion: { kind: 'strike', lift: 0.22, points: TIMPS.map(([a, r]): V3 => [Math.sin(a * D) * (TIMP_R - r * 0.62), TIMP_Y + 0.004, Math.cos(a * D) * (TIMP_R - r * 0.62)]) }, head: [0.16, 0, 0] };
    case 'perc': return variant % 2 === 0
      // 0: büyük davul, 1: asma zil, 2: üçgen
      ? { m: new THREE.Matrix4(), left: [0.22, 1.08, 0.24], right: [-0.2, 1.08, 0.1], motion: { kind: 'strike', lift: 0.18, points: [[-0.36, 0.86, 0.272], [0.33, 1.09, 0.3], [0.07, 1.19, 0.47]] }, head: [0.08, 0, 0] }
      // 0: trampet, 1-3: glockenspiel (pes→tiz), 4: çan boruları
      : { m: new THREE.Matrix4(), left: [0.2, 1.08, 0.2], right: [-0.18, 1.08, 0.2], motion: { kind: 'strike', lift: 0.14, points: [[-0.2, 0.884, 0.4], [0.36, 0.925, 0.4], [0.22, 0.925, 0.4], [0.08, 0.925, 0.4], [0.6, 1.3, 0.2]] }, head: [0.14, 0, 0] };
    // arp: Y yukarı, Z düzlemin sol yanı, X oyuncuya doğru (sütun -X'te); düzlem öne-sola döner ki şef silueti görsün. a,b tel düzleminde; el = left/right + (b-a)*s
    case 'harp': { const m = frame([0, 0, 0.36], [0, 1, 0], [0.82, 0, -0.57]); return { m, left: at(m, 0.02, 0.98, 0.05), right: at(m, 0.05, 1.08, -0.05), motion: { kind: 'pluck', a: at(m, 0.07, 1.13, 0), b: at(m, -0.09, 0.94, 0) }, head: [0.05, 0.3, 0], kneeX: 0.26 }; }
    default: return viol(SCALE.vln);
  }
}
