// Modüler yakın dövüş: sap + başlık + bağ + sargı + ağırlık. Sap +X boyunca, dip x=0.
import { PARTS } from '../../data/weapons'; import type { GunState } from '../../core/types';
import { Pen, dark, light } from './pen'; import { C, dots } from './kit'; import { gear, BARB } from './material'; import { HEAD_AXE } from './tools';
const S = C.steel, INK = '#22282a';
interface Haft { len: number; h: number /*baş tarafındaki yarı kalınlık*/; gx: number /*sargı başlangıcı*/; draw: (p: Pen) => void }
export const HAFT: Record<string, Haft> = {
  m_short: { len: 84, h: 4.6, gx: 4, draw: p => { p.f('M-3 -6.500Q-9 0 -3 7.500Q10 4 30 5.500Q58 6 84 4.600V-4.600Q58 -6 30 -4.500Q10 -4 -3 -6.500Z', C.wood); p.l('M6 0Q40 -2 80 1M30 2.500H60', .8, '#5b3c1d'); } },
  m_long: { len: 158, h: 4, gx: 30, draw: p => { p.f('R-4 -4 162 8 3', C.wood); p.l('M4 0Q60 -2 150 1M30 2H70M90 -1.500H130', .8, '#5b3c1d'); } },
  m_bat: { len: 118, h: 9, gx: 4, draw: p => { p.f('M-4 -7Q-8 0 -4 7Q0 7 2 3.500Q40 4.500 66 8.500Q96 11.500 116 9Q124 0 116 -9Q96 -11.500 66 -8.500Q40 -4.500 2 -3.500Q0 -7 -4 -7Z', '#b98d58'); p.l('M50 0Q80 -4 114 -1M56 4Q84 7 112 5', .8, '#6b4a26'); p.f('E94 0 9 4.500', '#8a3a2c', { out: false, sh: 0, ln: .6 }); } },
  m_pipe: { len: 116, h: 6, gx: 6, draw: p => { p.f('R-2 -6 116 12 0', '#7d8582'); p.f('R-6 -8.500 11 17 1', '#6c7472'); p.f('E114 0 3 6', '#a9b0ab', { sh: 0 }); p.d('E114 0 1.700 4', INK); p.d('M50 -6q7 5 13 0ZM74 6q6 -6 12 0Z', C.rust); } },
};
const eye = (p: Pen) => p.f('E0 0 5 6.500', INK, { out: false, sh: 0 });
/** Başlık: 0,0 = sapın ucu; loose ise sap deliği görünür */
export const HEADS: Record<string, (p: Pen, loose: boolean) => void> = {
  mh_hammer: (p, l) => { p.f('M-14 -13H4V13H-14Z', S); p.f('M-17 12H7V25H-17Z', '#767d7b'); p.f('M-14 -13C-16 -24 -24 -32 -36 -36C-20 -37 2 -30 4 -13Z', S); p.l('M-10 -24Q-16 -30 -26 -33', 1); if (l) p.at(-5, 0, eye); },
  mh_hatchet: (p, l) => { p.at(-6, 0, q => { q.f('M-10 -12H8V8C12 20 18 26 20 34Q0 42 -18 34C-12 26 -10 18 -10 8Z', '#7d8582'); q.f('M20 34Q0 42 -18 34L-16 29Q0 36 18 29Z', '#c9cec7', { out: false, sh: 0 }); if (l) eye(q); }); },
  mh_axe: (p, l) => { p.at(-10, 0, q => { HEAD_AXE(q, 0, 1.25); if (l) eye(q); }); },
  mh_sledge: (p, l) => { p.f('M-26 -30L-2 -30L0 -23V23L-2 30H-26L-28 23V-23Z', '#737b79'); p.l('M-28 -20H0M-28 20H0', .9); if (l) p.at(-14, 0, eye); },
  mh_knife: p => { p.f('M-8 -4H8V-9L46 -9Q58 -4 62 6Q36 10 8 7V4H-8Z', '#c0c6c1'); p.l('M10 3Q36 6 58 5', .8); },
  mh_machete: p => { p.f('M-10 -4H6V-8L58 -12Q82 -16 88 -4Q84 13 62 14Q30 8 6 7V4H-10Z', '#a3aba7'); p.l('M10 3Q36 5 62 10Q78 9 84 0', .9); },
  mh_nails: (p, l) => { if (l) p.f('R-52 -8 60 16 3', '#b98d58'); for (let i = 0; i < 5; i++) { const x = -46 + i * 11.500; p.at(x, 0, q => { q.t('M0 -21V21', 2.6, '#a9b0ab'); q.f('M-1.300 -20L0 -26L1.300 -20Z', '#a9b0ab', { sh: 0 }); }, i % 2 ? 14 : -10); p.f(`E${x + 5} ${i % 2 ? -3 : 3} 2.600 2.600`, S, { out: false, sh: 0 }); } },
  mh_sawblade: p => { let d = ''; for (let i = 0; i < 18; i++) { const a = i * .349; d += `${i ? 'L' : 'M'}${(Math.cos(a) * 30).toFixed(1)} ${(Math.sin(a) * 30).toFixed(1)}L${(Math.cos(a + .1) * 37).toFixed(1)} ${(Math.sin(a + .1) * 37).toFixed(1)}`; } p.at(8, 0, q => { q.f(d + 'Z', '#a9b0ab', { sh: .1 }); q.l('E0 0 22 22M20 -14L26 -18M-20 14L-26 18', 1); q.f('E0 0 6 6', INK, { out: false, sh: 0 }); q.f('E0 0 3 3', C.brass, { out: false, sh: 0 }); }); },
  mh_barbed: (p, l) => { if (l) { p.at(-20, 0, q => { q.t('E0 0 28 22', 3, S); q.at(0, 0, r => r.t('E0 0 26 20', 3, '#7c6050'), 24); for (let i = 0; i < 8; i++) BARBt(q, Math.cos(i * .785) * 28, Math.sin(i * .785) * 22, i * 50); }); return; } let d = 'M-56 9'; for (let i = 0; i < 6; i++) d += `L${-48 + i * 10} ${i % 2 ? 11 : -11}`; p.t(d, 2.4, S); for (let i = 0; i < 6; i++) BARBt(p, -48 + i * 10, i % 2 ? 12 : -12, i * 40); for (let i = 0; i < 5; i++) BARBt(p, -43 + i * 10, 0, i * 30); },
  mh_fork: p => { p.f('R-14 -6 20 12 1', C.gun); p.t('M6 0V-18Q8 -20 12 -20H54M6 0V18Q8 20 12 20H54M6 -7H58M6 7H58', 3.8, C.gun); },
  mh_gear: p => p.at(0, 0, gear, 0, 1.05), mh_glass: p => { p.f('M-10 -6L6 -12L24 -8L56 2L30 8L18 14L-8 8Z', '#a9c4bd', { sh: .12 }); p.l('M6 -12L18 14M24 -8L18 14M24 -8L30 8', .8, '#5f7d77'); p.d('M8 -9L22 -6L16 6Z', '#e2ece4'); },
  mh_shears: p => { p.f('M-10 -4H10L20 -9L64 -3L62 0L20 4H-10Z', '#b5bcb8'); p.f('M-10 5H10L20 2L56 7L54 10L20 15L8 10H-10Z', '#949c98'); p.f('E10 3 5 5', C.brass, { out: false }); },
};
const BARBt = (p: Pen, x: number, y: number, r: number) => p.at(x, y, q => q.t('M-6 -5L6 5M-5 6L5 -6', 1.9, '#8a918e'), r);
void BARB;
const AXIAL = new Set(['mh_knife', 'mh_machete', 'mh_fork', 'mh_glass', 'mh_shears']);
/** Bağ: merkez 0,0; h sapın yarı kalınlığı, w bağ boyu */
const BINDS: Record<string, (p: Pen, h: number, w: number) => void> = {
  mb_tape: (p, h, w) => { p.f(`R${-w / 2} ${-h} ${w} ${2 * h} 2`, '#a8aea7'); p.l(`M${-w * .25} ${-h}L${-w * .15} ${h}M${w * .05} ${-h}L${w * .15} ${h}M${w * .3} ${-h}L${w * .38} ${h}`, 1); p.f(`M${w * .1} ${h}l9 4l2 -5Z`, '#a8aea7', { sh: 0 }); },
  mb_rope: (p, h, w) => { p.f(`R${-w / 2} ${-h} ${w} ${2 * h} 3`, C.rope); let d = ''; for (let i = 0; i < 6; i++) d += `M${(-w / 2 + (i + .2) * w / 6).toFixed(1)} ${h}l${(w / 9).toFixed(1)} ${-2 * h}`; p.l(d, 1.3, '#5d4c28'); p.t(`M${w * .2} ${h}q4 8 12 7M${w * .1} ${h}q-2 9 5 13`, 2.6, C.rope); },
  mb_wire: (p, h, w) => { let d = ''; for (let i = 0; i < 6; i++) d += `M${(-w / 2 + (i + .3) * w / 6).toFixed(1)} ${h}l${(w / 14).toFixed(1)} ${-2 * h}`; p.t(d, w * .085, '#b8743f'); p.t(`M${w * .1} ${-h}l5 -6l3 2l-4 5`, 1.6, '#b8743f'); },
  mb_leather: (p, h, w) => { p.f(`R${-w / 2} ${-h} ${w} ${2 * h} 2`, '#a9764a'); p.l(`M${-w / 2} ${-h}L${w / 2} ${h}M${w / 2} ${-h}L${-w / 2} ${h}M0 ${-h}L${w / 2} ${h * .1}M0 ${h}L${-w / 2} ${-h * .1}M0 ${-h}L${-w / 2} ${h * .1}M0 ${h}L${w / 2} ${-h * .1}`, 1.2, '#4f301b'); p.t(`M${-w * .1} ${h}q-3 8 -10 9M0 ${h}q3 8 1 12`, 2.4, '#a9764a'); },
  mb_weld: (p, h, w) => { for (const y of [-h, h]) for (let i = 0; i < 6; i++) p.f(`E${(-w / 2 + (i + .5) * w / 6).toFixed(1)} ${y} ${(w / 9).toFixed(1)} 3`, i % 2 ? '#8f9692' : '#6c7472', { sh: .3 }); p.d(`R${-w / 2} ${-h * .5} ${w} ${h} 0`, '#3a4a58', .4); p.d(`E${w * .3} ${-h} 2 1.600`, C.orange); },
};
const WRAP: Record<string, string> = { mw_cloth: C.cloth, mw_leather: '#7d5232', mw_rubber: '#3a3e3f' };
const wrap = (p: Pen, id: string, x: number, h: number, w = 30) => { const c = WRAP[id]; p.f(`R${x} ${-h} ${w} ${2 * h} 2`, c); let d = ''; for (let i = 0; i < 5; i++) d += `M${x + (i + .4) * w / 5} ${h}l${w / 7} ${-2 * h}`; p.l(d.replace(/(\.\d\d)\d+/g, '$1'), 1.1, id === 'mw_rubber' ? '#8a918e' : dark(c, .5)); if (id === 'mw_cloth') p.f(`M${x + w} ${h * .4}l9 5l-2 5l-8 -5Z`, c, { sh: 0 }); };
const link = (p: Pen, x: number, y: number, r: number, s = 1) => p.at(x, y, q => q.t('R-6 -3.600 12 7.200 3.600', 2.7, S), r, s);
const weights: Record<string, (p: Pen, x: number, h: number) => void> = {
  mg_lead: (p, x, h) => { p.f(`R${x - 9} ${-h - 3.5} 18 ${2 * h + 7} 2`, C.lead); p.f(`E${x - 4} ${-h * .3} 2 2E${x + 4} ${-h * .3} 2 2`, INK, { out: false, sh: 0 }); p.l(`M${x - 9} ${h * .4}h18`, 1); },
  mg_chain: (p, x, h) => { for (let i = 0; i < 3; i++) link(p, x - 9 + i * 9, 0, 78, h / 6 + .4); for (let i = 0; i < 4; i++) link(p, x + 11 + (i % 2), h + 7 + i * 9, 90 + (i % 2 ? 16 : -10), .95); },
  mg_hollow: (p, x, h) => { p.f(`R${x - 34} ${-h * .45} 9 ${h * .9} 3R${x - 20} ${-h * .45} 9 ${h * .9} 3R${x - 6} ${-h * .45} 9 ${h * .9} 3`, INK, { out: false, sh: 0 }); },
};
export function drawMelee(p: Pen, s: GunState): boolean {
  const H = HAFT[s.plat]; if (!H) return false; const id = (k: string) => s.parts[k]?.id; const head = id('head'), bind = id('bind'), ax = !!head && AXIAL.has(head), behind = head && ax; const hx = H.len - (ax ? 4 : head === 'mh_gear' || head === 'mh_sawblade' ? 10 : s.plat === 'm_short' || s.plat === 'm_long' ? -6 : 6);
  const dh = () => { if (head && HEADS[head]) { const k = s.plat === 'm_long' && ['mh_axe', 'mh_sledge'].includes(head) ? 1.05 : 1; p.at(hx, 0, q => HEADS[head](q, false), 0, k); } };
  if (behind) dh(); H.draw(p); if (!behind) dh(); if (id('wrap')) wrap(p, id('wrap')!, H.gx, s.plat === 'm_pipe' ? 7.600 : 6.500); if (id('weight')) weights[id('weight')!]?.(p, H.len - (head && !ax ? 38 : 40), H.h);
  if (bind && BINDS[bind]) { if (ax || head === 'mh_nails' || head === 'mh_barbed' || !head) BINDS[bind](p, 0, 0), 0; p.at(ax ? H.len - 9 : head ? hx - 5 : H.len - 24, 0, q => { if (ax || head === 'mh_nails' || head === 'mh_barbed' || !head) BINDS[bind](q, H.h + 2.500, 20); else q.at(-13, 0, r => BINDS[bind](r, H.h + 2, 13)); }); }
  return true;
}
/** Yakın dövüş ekleri tek başına */
export function drawMeleePart(p: Pen, id: string): boolean {
  const d = PARTS[id]; if (!d) return false; if (HEADS[id]) { HEADS[id](p, true); return true; }
  if (BINDS[id]) { if (id === 'mb_weld') { p.f('R-46 -9 92 18 1', '#7d8582'); p.f('R-9 -46 18 38 1', '#8a918e'); p.at(0, -9, q => { for (let i = 0; i < 6; i++) q.f(`E${-15 + i * 6} 0 5 4`, i % 2 ? '#a9b0ab' : '#767d7b', { sh: .3 }); }); p.d('M16 -22l5 -9l1 8l8 -5l-5 8l9 0l-8 4Z', C.orange); return true; } p.at(0, 0, q => q.f('R-46 -7 92 14 3', C.wood), -40); p.at(0, 0, q => q.f('R-46 -7 92 14 3', C.pale), 34); p.at(0, 0, q => BINDS[id](q, 15, 34), -4); return true; }
  if (id === 'mw_cloth') { p.f('M10 18Q40 20 58 8L62 22Q38 36 6 34Z', C.cloth); p.f('E0 0 34 34', C.cloth, { sh: .12 }); p.l('E0 0 25 25E0 0 16 16E0 0 7 7M44 16l4 12M52 13l4 11', 1, '#8a856f'); return true; }
  if (id === 'mw_leather') { p.f('M4 20Q36 28 60 14L62 24Q38 42 2 34Z', '#7d5232'); p.f('E0 0 34 34', '#7d5232', { sh: .12 }); p.l('E0 0 27 27E0 0 20 20E0 0 13 13E0 0 6 6', 1.3, '#3b2414'); p.l('M34 26l3 0M42 24l3 -1M50 20l3 -1', 1.6, C.pale); return true; }
  if (id === 'mw_rubber') { p.t('E0 0 34 26', 15, '#4a4f50'); p.f('M18 -30L26 -42L32 -38L26 -26Z', C.brass); p.l('M-34 -8q4 8 0 16M-12 -26q4 4 2 8M10 26q-2 -4 0 -9', 1, '#8a918e'); p.f('R-10 17 22 16 2', C.red); return true; }
  if (id === 'mg_lead') { for (const x of [-22, 22]) p.at(x, 0, q => { q.f('M-17 -30H17V30H-17Z', C.lead); q.f('M-17 -30Q0 -12 17 -30Z', dark(C.lead), { sh: 0 }); q.f('E-8 4 3 3E8 4 3 3', INK, { out: false, sh: 0 }); }, x > 0 ? 8 : -6); return true; }
  if (id === 'mg_chain') { for (const [x, y, r] of [[-30, -20, 30], [-19, -13, 40], [-9, -4, 45], [2, 3, 20], [14, 4, -10], [25, -1, -35], [32, -11, -75], [-34, 12, 80], [-28, 22, 40], [-16, 26, 5], [-3, 26, -5], [9, 23, -12], [21, 20, -5], [32, 23, 25]]) link(p, x, y, r, 1.1); return true; }
  if (id === 'mg_hollow') { p.at(0, 0, q => { q.f('R-52 -10 104 20 4', C.pale); q.f('R-38 -5 16 10 5R-14 -5 16 10 5R10 -5 16 10 5', INK, { out: false, sh: 0 }); q.f('E52 0 4 10', '#d8ba88', { sh: 0 }); q.f('E52 0 2 5', INK, { out: false, sh: 0 }); q.l('M32 -3H46', .8, '#6b4a26'); }, -36); p.d('M8 34q6 -8 12 0ZM24 30q5 -8 9 0Z', C.pale); return true; }
  return false;
}
void dots; void light;
