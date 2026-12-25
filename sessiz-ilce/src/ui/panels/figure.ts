// Önden görünüş vücut şeması (bu proje için çizildi). Kişinin sağı, bakana göre soldadır.
import type { BodyPart } from '../../core/types';
const NS = 'http://www.w3.org/2000/svg';
// Yalnız kişinin sol yanı (x > 100) çizilir, diğeri aynalanır.
const HEAD = 'M100 9C115 9 124 21 123 37C122 51 116 61 109 67L109 77C105 81 95 81 91 77L91 67C84 61 78 51 77 37C76 21 85 9 100 9Z';
const TORSO = 'M91 77C95 81 105 81 109 77C116 83 129 86 139 91C143 108 139 130 135 147C133 163 135 180 138 198L139 213L100 224L61 213L62 198C65 180 67 163 65 147C61 130 57 108 61 91C71 86 84 83 91 77Z';
const HALF: Record<string, string> = {
  Arm: 'M139 91C150 94 156 103 158 117C160 134 166 149 169 165C172 181 174 195 176 209L163 213C158 200 153 187 149 172C146 157 141 146 137 134C141 117 142 104 139 91Z',
  Hand: 'M163 213L176 209C182 216 187 225 185 236C184 246 179 253 174 251C169 249 167 240 165 233L160 229C158 225 161 220 163 213Z',
  Leg: 'M139 213C143 239 141 267 136 291C139 311 136 338 129 367L113 367C111 341 108 318 110 295C107 270 103 246 100 224Z',
  Foot: 'M129 367L113 367C112 374 109 381 111 389C115 396 137 397 141 391C142 383 132 377 129 367Z',
};
const mirror = (d: string) => d.replace(/([MLC]?)((?:-?[\d.]+ -?[\d.]+ ?)+)/g, (_, c, n) => c + n.trim().split(/ /).map((v: string, i: number) => i % 2 ? v : String(200 - +v)).join(' '));
/** Kas ve eklem çizgileri */
const LINES = 'M88 36C91 34 94 34 96 36M104 36C106 34 109 34 112 36M100 38L98 48L102 49M94 57C98 59 102 59 106 57M74 97C82 101 91 99 98 94M126 97C118 101 109 99 102 94M100 96L100 168M75 126C84 133 93 133 99 128M125 126C116 133 107 133 101 128M84 152C94 156 106 156 116 152M80 206C86 213 93 218 100 224M120 206C114 213 107 218 100 224M121 292C125 289 130 289 134 292M79 292C75 289 70 289 66 292M152 160C156 157 161 157 165 160M48 160C44 157 39 157 35 160';
export const CENTER: Record<BodyPart, [number, number]> = { head: [100, 34], torso: [100, 138], lArm: [155, 145], rArm: [45, 145], lHand: [174, 230], rHand: [26, 230], lLeg: [122, 290], rLeg: [78, 290], lFoot: [125, 384], rFoot: [75, 384] };
const PATHS: Record<BodyPart, string> = { head: HEAD, torso: TORSO, lArm: HALF.Arm, rArm: mirror(HALF.Arm), lHand: HALF.Hand, rHand: mirror(HALF.Hand), lLeg: HALF.Leg, rLeg: mirror(HALF.Leg), lFoot: HALF.Foot, rFoot: mirror(HALF.Foot) };
export const PARTS_ORDER: BodyPart[] = ['head', 'torso', 'rArm', 'lArm', 'rHand', 'lHand', 'rLeg', 'lLeg', 'rFoot', 'lFoot'];
export const svg = (tag: string, at: Record<string, string | number>, ...kids: (Node | string)[]): SVGElement => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, String(at[k])); e.append(...kids); return e; };
export interface Figure { el: SVGElement; part: Record<BodyPart, SVGPathElement>; over: SVGElement }
export function figure(cls: string, box = '0 0 200 402'): Figure {
  const el = svg('svg', { viewBox: box, class: cls }), part = {} as Figure['part'];
  for (const k of PARTS_ORDER) { const p = svg('path', { d: PATHS[k], 'data-part': k, class: 'pn-bp' }) as SVGPathElement; part[k] = p; el.append(p); }
  el.append(svg('path', { d: LINES, class: 'pn-bl' })); const over = svg('g', { class: 'pn-bo' }); el.append(over); return { el, part, over };
}
