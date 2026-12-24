import type { L } from '../core/i18n'; import type { Rival } from '../core/types';
// Sokağın öbür dükkânları. price: sokak ortalamasına oran; quality/look/service 0..1.
const T = (tr: string, en: string): L => ({ tr, en });
export interface RivalSpec { id: string; name: L; motto: L; strong: L; weak: L; color: string; color2: string; start: Pick<Rival, 'price' | 'quality' | 'look' | 'service' | 'rep'> }
export const RIVALS: RivalSpec[] = [
  { id: 'kose', name: T('Tereyağlı Köşe', 'Butter Corner'), motto: T('Dedemin tarifi, annemin eli.', 'Grandpa’s recipe, mum’s hands.'), strong: T('Sadık müşterisi çok', 'Many loyal regulars'), weak: T('Süslemeye uğraşmaz', 'Does not bother with decoration'), color: '#2f5a78', color2: '#fdf7ea', start: { price: 0.94, quality: 0.68, look: 0.5, service: 0.7, rep: 3.8 } },
  { id: 'perle', name: T('Maison Perle', 'Maison Perle'), motto: T('Her dilim bir mücevher.', 'Every slice a jewel.'), strong: T('Lezzet ve sunum çok iyi', 'Excellent taste and looks'), weak: T('Pahalı', 'Expensive'), color: '#7a2f52', color2: '#fbe9ee', start: { price: 1.3, quality: 0.84, look: 0.86, service: 0.6, rep: 4.3 } },
  { id: 'hop', name: T('Hop Fırın', 'Hop Bakery'), motto: T('Hop aldın, hop yedin!', 'Hop in, hop out!'), strong: T('Ucuz ve hızlı', 'Cheap and fast'), weak: T('Ürünler fabrikadan gelir', 'Products arrive from a factory'), color: '#e0762a', color2: '#fff3dc', start: { price: 0.76, quality: 0.47, look: 0.42, service: 0.94, rep: 3.3 } },
];
export const RIVAL = Object.fromEntries(RIVALS.map(r => [r.id, r])) as Record<string, RivalSpec>;
export const freshRivals = (): Rival[] => RIVALS.map(r => ({ id: r.id, ...r.start, hype: 0, cups: 0, today: 0 }));
