// Menülerin saf mantığı: kural kodu, karakter puanı, etki özeti, ad üreteci. DOM yok.
import type { Look, SandboxOpts, SkillId, T2 } from '../../core/types';
import { OPTIONS, PRESETS, defaults, type OptDef } from '../../data/sandbox';
import { OCCS, SKILLS, START_POINTS, TRAITS, type Mods, type StatKey } from '../../data/skills';
import { Rng } from '../../core/rng';

// ---- kural seti ----
export const presetOpts = (id: string): SandboxOpts => ({ ...defaults(), ...(PRESETS.find(p => p.id === id)?.o ?? {}) });
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
export const diffs = (o: SandboxOpts, base: SandboxOpts): string[] => OPTIONS.filter(d => !near(o[d.k] ?? d.def, base[d.k])).map(d => d.k);
export const matchPreset = (o: SandboxOpts): string | null => PRESETS.find(p => !diffs(o, presetOpts(p.id)).length)?.id ?? null;
const lo = (d: OptDef) => d.min ?? 0, st = (d: OptDef) => d.step ?? 1, hi = (d: OptDef) => d.sel ? d.sel.length - 1 : d.bool ? 1 : d.max ?? 1;
const steps = (d: OptDef) => Math.round((hi(d) - lo(d)) / st(d));
const A = '0123456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
const sum = (s: string): string => { let x = 0x811c9dc5; for (const c of s + OPTIONS.map(o => o.k).join()) x = Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0; return A[x % A.length] + A[(x >>> 9) % A.length]; };
/** Yalnız varsayılandan sapanlar yazılır: her parça = seçenek harfi + adım sayısı (36'lık); sondaki iki harf sağlama. */
export function encodeRules(o: SandboxOpts): string {
  const body = OPTIONS.flatMap((d, i) => { const v = o[d.k] ?? d.def; return near(v, d.def) ? [] : [A[i] + Math.round((v - lo(d)) / st(d)).toString(36)]; }).join('-') || '0';
  return `KRC-${body}.${sum(body)}`;
}
export function decodeRules(code: string): SandboxOpts | null {
  const m = /KRC-([0-9A-Za-z-]+)\.([0-9A-Za-z]{2})/.exec(code.replace(/\s+/g, '')); if (!m || sum(m[1]) !== m[2]) return null;
  const o = defaults(); if (m[1] === '0') return o;
  for (const p of m[1].split('-')) { const d = OPTIONS[A.indexOf(p[0])], n = parseInt(p.slice(1), 36); if (!d || !(n >= 0) || n > steps(d)) return null; o[d.k] = +(lo(d) + n * st(d)).toFixed(4); }
  return o;
}

// ---- karakter ----
export interface Draft { name: string; named: boolean; look: Look; occ: string; traits: string[] }
export const points = (d: Draft, o: SandboxOpts): number => START_POINTS + (o.freePts ?? 0) + (OCCS.find(x => x.id === d.occ)?.pts ?? 0) + d.traits.reduce((s, t) => s + (TRAITS.find(x => x.id === t)?.pts ?? 0), 0);
/** Seçili özelliklerden bununla çakışan (yoksa null) */
export const clash = (d: Draft, id: string): string | null => d.traits.find(t => t !== id && (TRAITS.find(x => x.id === t)?.not?.includes(id) || TRAITS.find(x => x.id === id)?.not?.includes(t))) ?? null;
export function totals(d: Draft): { skills: [SkillId, number][]; mods: [StatKey, number][] } {
  const src = [OCCS.find(x => x.id === d.occ), ...d.traits.map(t => TRAITS.find(x => x.id === t))], sk = new Map<SkillId, number>(), md = new Map<StatKey, number>();
  for (const s of src) { for (const k in s?.skills ?? {}) sk.set(k as SkillId, (sk.get(k as SkillId) ?? 0) + s!.skills![k as SkillId]!); const m: Mods = s?.mods ?? {}; for (const k in m) md.set(k as StatKey, (md.get(k as StatKey) ?? 0) + m[k as StatKey]!); }
  return { skills: SKILLS.filter(s => sk.has(s.id)).map(s => [s.id, sk.get(s.id)!]), mods: [...md].filter(([, v]) => Math.abs(v) > .001) };
}
/** Azı iyi olan etkiler (özet tablosunda renk için) */
const LESS = new Set<StatKey>(['end_cost', 'gun_spread', 'gun_recoil', 'jam', 'gun_wear', 'noise', 'visibility', 'hunger', 'thirst', 'fatigue', 'panic', 'stress', 'pain', 'bleed', 'infect', 'zinfect', 'fall']);
export const isGood = (k: StatKey, v: number): boolean => LESS.has(k) ? v < 0 : v > 0;
export const STAT_N: Record<StatKey, T2> = {
  melee_dmg: ['Yakın dövüş hasarı', 'Melee damage'], melee_speed: ['Vuruş hızı', 'Swing speed'], melee_reach: ['Vuruş menzili', 'Melee reach'], blade_dmg: ['Kesici hasarı', 'Blade damage'], blunt_dmg: ['Künt hasarı', 'Blunt damage'], axe_dmg: ['Balta hasarı', 'Axe damage'], spear_dmg: ['Mızrak hasarı', 'Spear damage'], crit: ['Kritik vuruş', 'Critical hits'], knock: ['Savurma', 'Knockback'], end_cost: ['Efor bedeli', 'Exertion'], end_regen: ['Toparlanma', 'Recovery'], speed: ['Yürüme hızı', 'Walk speed'], run_speed: ['Koşu hızı', 'Run speed'], carry: ['Taşıma', 'Carry weight'], gun_spread: ['Atış dağılımı', 'Shot spread'], gun_recoil: ['Geri tepme', 'Recoil'], gun_dmg_head: ['Kafa hasarı', 'Headshot damage'], aim_speed: ['Nişan hızı', 'Aim speed'], reload_speed: ['Doldurma hızı', 'Reload speed'], jam: ['Tutukluk', 'Jams'], gun_wear: ['Silah aşınması', 'Gun wear'], gun_ergo: ['Silah ergonomisi', 'Gun ergonomics'], noise: ['Çıkardığın ses', 'Your noise'], visibility: ['Görünürlük', 'Visibility'], loot: ['Ganimet', 'Loot'], search_speed: ['Arama hızı', 'Search speed'], craft_speed: ['Üretim hızı', 'Craft speed'], material_save: ['Malzeme tasarrufu', 'Material saving'], build_hp: ['Yapı sağlamlığı', 'Build strength'], hunger: ['Acıkma', 'Hunger'], thirst: ['Susama', 'Thirst'], fatigue: ['Yorgunluk', 'Fatigue'], sleep: ['Uyku verimi', 'Sleep quality'], panic: ['Panik', 'Panic'], stress: ['Stres', 'Stress'], mood: ['Moral', 'Mood'], pain: ['Ağrı', 'Pain'], heal: ['İyileşme', 'Healing'], bleed: ['Kanama', 'Bleeding'], infect: ['Yara enfeksiyonu', 'Wound infection'], zinfect: ['Zombi enfeksiyonu', 'Zombie infection'], cook: ['Yemek doyumu', 'Meal nourishment'], crop: ['Hasat', 'Crop yield'], forage: ['Toplama', 'Foraging'], xp: ['Deneyim', 'Experience'], dur: ['Silah ömrü', 'Weapon durability'], warm: ['Isı', 'Warmth'], sight: ['Görüş', 'Sight'], read_speed: ['Okuma hızı', 'Reading speed'], fall: ['Düşme', 'Falls'], stealth_dmg: ['Gizli vuruş', 'Stealth damage'], armor: ['Zırh', 'Armour'],
};
export const GROUP_N: Record<string, T2> = { zombie: ['Zombiler', 'Zombies'], player: ['Karakter', 'Character'], loot: ['Yağma', 'Loot'], world: ['İlçe', 'District'], env: ['Hava', 'Weather'] };

// ---- ad ve görünüş ----
const MALE = 'Hasan Murat Yusuf Orhan Cemal İlker Serkan Tahir Ümit Şükrü Rıza Halil Koray Nuri Sinan Veysel Emre Kadir Doğan Zeki Tuncay Barış'.split(' ');
const FEMALE = 'Ayşe Nermin Elif Zeliha Gülay Songül Hatice Şengül Meryem İpek Nuray Döndü Sevgi Leyla Aysun Fidan Hülya Özlem Bahar Nazlı Çiğdem Reyhan'.split(' ');
const LAST = 'Karaca Aydın Çetin Tunç Koçak Güneş Şahin Akın Özdemir Sarı Uğur Taşkın Erdem Yalçın Toprak Çınar Işık Dağlı Öksüz Kavak Soylu Gündoğdu Keskin Duman Özbek Pınar'.split(' ');
export const SKINS = [0, .2, .4, .6, .8, 1];
export const HAIR_COLS = [0x17110d, 0x2a1c12, 0x4a2f1c, 0x7a5230, 0x7c3a1e, 0x8f8a80];
const rng = new Rng((Date.now() ^ (Math.random() * 1e9)) >>> 0);
export const randomName = (male: boolean): string => `${rng.pick(male ? MALE : FEMALE)} ${rng.pick(LAST)}`;
export const randomLook = (male = rng.ok(.5)): Look => ({ male, skin: rng.pick(SKINS), hair: rng.i(0, 7), hairCol: rng.pick(HAIR_COLS), beard: male ? rng.i(0, 4) : 0, build: Math.round(rng.r(-1, 1) * 2) / 2 });
export const randomSeed = (): number => rng.i(1000, 999999);
