// Kitap, dergi, harita. Beceri kitabı: sırt+kapak rengi ve simge beceriye, şerit ve numara cilde göre.
import { Pen, dark, light } from './pen'; import { C, Draw } from './kit'; import { TOOL } from './tools'; import { gear, round } from './material';
const S = (d: string, c = C.cream): Draw => p => p.d(d, c);
const mini = (dr: Draw, s: number, x = 0, y = 0, r = 0): Draw => p => p.at(x, y, dr, r, s);
const BK: Record<string, [string, Draw]> = {
  carpentry: ['#7d5a34', mini(TOOL.saw, .34, -15, 8, -30)], metalwork: ['#5c6a70', p => { S('M-17 -8H6Q10 -14 18 -14V-4Q8 -2 6 4L12 12V16H-12V12L-6 4Q-16 2 -17 -8Z')(p); }], electrical: ['#8f7a24', S('M4 -18L-12 3H-2L-6 18L12 -5H1Z')], gunsmith: ['#3f4a44', p => { p.at(0, 0, gear, 0, .55); p.l('M-22 0H-9M9 0H22M0 -22V-9M0 9V22', 2.2, C.cream); }],
  farming: ['#55703f', S('M-1.500 18V-2C-14 -2 -17 -10 -17 -16C-6 -16 -1 -10 0 -4C1 -12 6 -18 17 -18C17 -8 12 -1 1.500 0V18Z')], cooking: ['#96502c', S('M-13 -4H13V11Q13 16 8 16H-8Q-13 16 -13 11ZM-20 -2H-14V2H-20ZM14 -2H20V2H14ZM-15 -9H15V-6H-15ZM-3 -14H3V-10H-3Z')], firstaid: ['#a39f8c', S('M-6 -17H6V-6H17V6H6V17H-6V6H-17V-6H-6Z', '#8f2f28')], tailoring: ['#74435a', p => { p.t('M-14 14L12 -14', 2.6, C.cream, { out: false, sh: 0, ln: .5 }); p.l('M12 -14C24 -10 8 4 16 8C24 12 14 20 4 14C-4 8 -10 20 -16 18', 1.5, C.cream); }], mechanics: ['#46566b', mini(TOOL.wrench, .34, -13, 11, -42)], aiming: ['#6b3a30', p => { p.t('E0 0 13 13', 3, C.cream, { out: false, sh: 0, ln: .5 }); p.d('E0 0 3.500 3.500', C.cream); p.l('M-20 0H-9M9 0H20M0 -20V-9M0 9V20', 2.2, C.cream); }],
};
const ROM = ['', 'M0 -4V4', 'M-2 -4V4M2 -4V4', 'M-4 -4V4M0 -4V4M4 -4V4'];
export function skillBook(p: Pen, skill: string, vol: number) {
  const [c, pic] = BK[skill] ?? ['#6e6a58', S('M-10 -10H10V10H-10Z')]; const th = 7 + vol * 2.5; // kalınlık da ciltle artar
  p.f(`M22 92L${22 + th} ${92 + 5}H${84 + th * .4}V14L80 8Z`, '#e4dcc4', { sh: 0 }); p.l(`M26 ${94.5}H82M83 12V92M85 13V94`, .7, '#96907a'); p.f('M10 12Q10 5 18 5H80V90H18Q10 90 10 96Z', c, { sh: .08 }); p.d('M10 12Q10 5 18 5H24V90H18Q10 90 10 96Z', dark(c, .32)); p.l('M24 5V90', 1); p.l('R29 10 46 75 0', .8, light(c, .5));
  p.at(52, 36, pic, 0, 1.12); p.f('R36 62 32 17 1', C.cream, { out: false, sh: 0 }); p.at(52, 70.5, q => { q.l(ROM[vol], 2.6); q.l(`M${-3 - vol * 2} -4.500H${3 + vol * 2}M${-3 - vol * 2} 4.500H${3 + vol * 2}`, 1.2); }); for (let i = 0; i < vol; i++) p.d(`R11 ${20 + i * 9} 13 4 0`, C.yellow);
}
const mag = (c: string, pic: Draw, t = C.cream): Draw => p => { p.f('M16 10L80 6L86 88L22 94Z', '#e4dcc4', { sh: 0 }); p.f('M12 8L78 6L82 88L16 92Z', c, { sh: .06 }); p.at(12, 8, q => { q.d('R7 7 53 13 0', t); q.l('M12 13.500H54', 3.4); q.at(34, 50, pic); q.l('M10 74H42M10 79H34', 1.4, t); }, -2.5); };
export const BOOKS: Record<string, Draw> = {
  mag_reload: mag('#6d7454', p => { p.at(-13, 20, q => round(q, '762x51'), -12, .62); p.at(2, 20, q => round(q, '45'), 0, .95); p.at(17, 20, q => round(q, '12ga'), 10, .72); }),
  mag_molotov: p => { p.f('M14 10L82 6L88 90L18 94Z', '#b3a98c', { sh: .06 }); p.l('M14 10L30 30L18 94M82 6L70 26', .6, '#7d745c'); p.d('M24 18L74 15L75 28L25 31Z', '#1d2320'); p.l('M30 24L68 22', 2.6, '#b3a98c'); p.f('M46 84L44 62Q44 56 48 54V44H56V54Q61 56 61 62L62 84Z', '#1d2320', { out: false, sh: 0 }); p.d('M48 44Q42 36 52 28Q64 36 57 44Z', '#a1392f'); p.l('M24 40L36 78M80 38L70 76', 3, '#a1392f'); },
  mag_generator: mag('#a1392f', p => { p.l('M-18 16V-14H18V16', 2.6); p.f('R-14 -8 28 20 1', C.cream, { out: false, sh: 0 }); p.d('M3 -7L-7 4H0L-3 11L8 0H1Z', '#1d2320'); }),
  mag_herbs: mag('#6b7f56', p => { p.l('M0 20Q-2 0 2 -18', 2.4, C.cream); p.d('M0 12Q-16 12 -18 0Q-4 -2 0 12ZM0 6Q14 6 17 -6Q3 -8 0 6ZM0 -4Q-12 -4 -14 -14Q-2 -14 0 -4ZM2 -8Q12 -10 12 -20Q2 -20 2 -8Z', C.cream); }),
  map: p => { p.f('M4 22L28 12V80L4 92Z', '#d8d0b0', { sh: 0 }); p.f('M28 12L52 24V92L28 80Z', '#c2ba99', { sh: 0 }); p.f('M52 24L74 12V80L52 92Z', '#d8d0b0', { sh: 0 }); p.f('M74 12L96 22V90L74 80Z', '#c2ba99', { sh: 0 }); p.d('M4 60L28 44L40 52V86L28 80L4 92ZM74 12L96 22V46L74 40Z', '#7d9160', .8); p.l('M4 40L28 34L52 52L74 44L96 62', 2.4, '#5d86a0'); p.l('M12 88L20 60L46 40L60 30L62 18', 1.4, '#8a4a2c'); p.l('M58 60l10 12M69 59l-12 14', 3, '#9a2b22'); p.d('R32 28 5 5 0R42 32 4 6 0R34 62 6 5 0R80 66 6 6 0', '#48524a'); p.l('M28 12V80M52 24V92M74 12V80', .9); },
};
export const JUNK: Record<string, Draw> = { watch: p => { p.f('M36 30L38 2H62L64 30Z', C.leather); p.f('M36 70L38 98H62L64 70Z', C.leather); p.l('M50 78h.1M50 85h.1M50 92h.1', 2.6); p.f('E50 50 27 27', C.steel); p.f('E50 50 20 20', C.cream, { out: false, sh: .1 }); p.f('R76 46 6 8 1', C.steel); p.l('M50 33v4M50 63v4M33 50h4M63 50h4', 1.6); p.l('M50 50V38M50 50L59 54', 2.2); } };

