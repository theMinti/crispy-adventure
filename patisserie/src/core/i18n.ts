// İki dilli metin: { tr, en }. Arayüzde her metin bundan geçer.
export type Lang = 'tr' | 'en';
export interface L { tr: string; en: string }
let lang: Lang = 'tr';
export const setLang = (l: Lang) => { lang = l; };
export const getLang = (): Lang => lang;
/** tx({tr,en}) ya da tx('türkçe','english') */
export const tx = (a: L | string, b?: string): string => typeof a === 'string' ? (lang === 'tr' ? a : b ?? a) : a[lang];
export const locale = () => (lang === 'tr' ? 'tr-TR' : 'en-GB');
export const num = (x: number, d = 0) => x.toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d });
export const grams = (g: number) => (g >= 1000 ? `${num(g / 1000, g % 1000 ? 2 : 0)} kg` : `${num(g, g < 10 && g % 1 ? 1 : 0)} g`);
/** Süre: 95 -> "1 sa 35 dk" */
export const mins = (m: number) => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; const H = lang === 'tr' ? 'sa' : 'h', M = lang === 'tr' ? 'dk' : 'min'; return h ? (r ? `${h} ${H} ${r} ${M}` : `${h} ${H}`) : `${r} ${M}`; };
export const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.floor(m) % 60).padStart(2, '0')}`;
