// Üç dilli metin. Türkçe ve İngilizce kaynakta yan yana durur; Ukraynaca, İngilizce metinle aranan sözlükten gelir (uk.ts).
import { UK } from './uk';
export type Lang = 'tr' | 'en' | 'uk';
export interface L { tr: string; en: string }
export const LANGS: [Lang, string][] = [['tr', 'Türkçe'], ['uk', 'Українська'], ['en', 'English']];
let lang: Lang = 'tr'; const subs = new Set<() => void>();
export const setLang = (l: Lang) => { if (l === lang) return; lang = l; if (typeof document !== 'undefined') document.documentElement.lang = l; subs.forEach(f => f()); };
export const getLang = (): Lang => lang;
/** Dil değişince çağrılır (tuvale çizilen yazılar için) */
export const onLang = (f: () => void) => { subs.add(f); return () => subs.delete(f); };

// ── Ukraynaca ──
/** 1 день, 2 дні, 5 днів */
export const ukForm = (n: number, one: string, few: string, many: string) => { const a = Math.abs(n); if (a % 1) return few; const d = a % 10, h = a % 100; return d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many; };
interface Pat { re: RegExp; ids: number[]; to: string; n: number }
const pats: Pat[] = Object.entries(UK).filter(([k]) => /\{\d\}/.test(k)).map(([k, to]) => { const ids: number[] = []; const re = k.split(/(\{\d\})/).map(p => { const m = p.match(/^\{(\d)\}$/); if (m) { ids.push(+m[1]); return '(.+?)'; } return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join(''); return { re: new RegExp(`^${re}$`, 's'), ids, to, n: k.replace(/\{\d\}/g, '').length }; }).sort((a, b) => b.n - a.n);
const LOW: Record<string, string> = {}; for (const [k, v] of Object.entries(UK)) LOW[k.toLowerCase()] ??= v; const cache = new Map<string, string>();
/** Kalıbın içindeki değer: sayıysa olduğu gibi, bilinen bir metinse çevrilir, liste ise parça parça */
const hole = (s: string, d: number): string => { if (!/[A-Za-z]/.test(s)) return s; const x = find(s, d + 1); if (x !== null) return x; const c = s.match(/^(\d+) × (.+)$/s); if (c) return `${c[1]} × ${hole(c[2], d + 1)}`; for (const [sep, to] of [[' and ', ' і '], [', ', ', ']]) if (s.includes(sep)) return s.split(sep).map(p => hole(p, d + 1)).join(to); return s; };
function find(s: string, d = 0): string | null {
  const e = UK[s]; if (e !== undefined) return e; if (d > 5) return null; const l = LOW[s.toLowerCase()]; if (l !== undefined && !/\{\d/.test(l)) return s[0] === s[0].toLowerCase() ? l[0].toLocaleLowerCase('uk') + l.slice(1) : l;
  for (const p of pats) { const m = p.re.exec(s); if (!m) continue; const raw: Record<number, string> = {}; p.ids.forEach((id, i) => { raw[id] = m[i + 1]; }); return p.to.replace(/\{(\d)(?:\|([^|}]*)\|([^|}]*)\|([^}]*))?\}/g, (_, i, a, b, c) => (a === undefined ? hole(raw[i], d) : ukForm(parseFloat(raw[i].replace(/\s/g, '').replace(',', '.')), a, b, c))); } return null;
}
export const uk = (en: string): string => { let v = cache.get(en); if (v === undefined) { v = find(en) ?? en; if (cache.size > 6000) cache.clear(); cache.set(en, v); } return v; };

/** tx({tr,en}) ya da tx('türkçe','english') */
export const tx = (a: L | string, b?: string): string => { const o = typeof a === 'string' ? { tr: a, en: b ?? a } : a; return lang === 'tr' ? o.tr : lang === 'en' ? o.en : o.tr === o.en && !UK[o.en] ? o.en : uk(o.en); };
export const locale = () => ({ tr: 'tr-TR', en: 'en-GB', uk: 'uk-UA' })[lang];
export const num = (x: number, d = 0) => x.toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d });
const G = () => (lang === 'uk' ? 'г' : 'g');
export const grams = (g: number) => (g >= 1000 ? `${num(g / 1000, g % 1000 ? 2 : 0)} ${lang === 'uk' ? 'кг' : 'kg'}` : `${num(g, g < 10 && g % 1 ? 1 : 0)} ${G()}`);
/** Süre: 95 -> "1 sa 35 dk" */
export const mins = (m: number) => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; const [H, M] = { tr: ['sa', 'dk'], en: ['h', 'min'], uk: ['год', 'хв'] }[lang]; return h ? (r ? `${h} ${H} ${r} ${M}` : `${h} ${H}`) : `${r} ${M}`; };
export const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.floor(m) % 60).padStart(2, '0')}`;
