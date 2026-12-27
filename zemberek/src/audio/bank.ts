// Örnek bankaları: public/samples/manifest.json + banka başına tek MP3 (VSCO-2 CE, CC0). Bütün örnekler tek uzun AudioBuffer içinde durur, ofsetle çalınır.
export interface Sample { t: number; d: number; a: number; n?: number; g: number; k: 'sus' | 'stac' | 'pizz' | 'trem'; l: number; i?: string; ls?: number; le?: number; }
export type Kind = Sample['k'];
interface Manifest { mark: number; banks: Record<string, { file: string; rate: number; bytes: number; s: Sample[] }>; }
/** katman → köke göre sıralı gruplar */
export interface Group { n: number; rr: Sample[]; }
export interface Bank { name: string; buf: AudioBuffer; off: number; kinds: Map<string, Group[][]>; }
const BASE = import.meta.env.BASE_URL + 'samples/';
let manifest: Promise<Manifest> | null = null; const cache = new Map<string, Promise<Bank>>();
const get = async (u: string) => { for (let k = 0; ; k++) try { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return r; } catch (e) { if (k >= 2) throw e; await new Promise(f => setTimeout(f, 300 * (k + 1))); } };
export const kindKey = (k: Kind, inst = '') => inst ? inst + '/' + k : k;

async function loadBank(m: Manifest, name: string): Promise<Bank> {
  const b = m.banks[name]; const raw = await (await get(BASE + b.file)).arrayBuffer();
  const buf = await new OfflineAudioContext(1, 1, b.rate).decodeAudioData(raw);
  // kodlayıcı + çözücü gecikmesi: 0.100 sn'deki işaret darbesini bul
  const x = buf.getChannelData(0), n = Math.min(x.length, Math.floor(b.rate * .19)); let p = 0, v = 0; for (let i = 0; i < n; i++) { const a = Math.abs(x[i]); if (a > v) { v = a; p = i; } }
  const off = v > .2 ? p / b.rate - m.mark : 0; const kinds = new Map<string, Group[][]>();
  for (const s of b.s) { const k = kindKey(s.k, s.i); let L = kinds.get(k); if (!L) kinds.set(k, L = []); while (L.length <= s.l) L.push([]); const G = L[s.l], r = s.n ?? 60; const g = G.find(g => Math.abs(g.n - r) < .6); if (g) g.rr.push(s); else G.push({ n: r, rr: [s] }); }
  for (const L of kinds.values()) { for (const G of L) G.sort((a, b) => a.n - b.n); for (let i = L.length - 1; i >= 0; i--) if (!L[i].length) L.splice(i, 1); }
  return { name, buf, off, kinds };
}
/** Gerekli bankaları yükler; `keep` dışındakileri bellekten atar. */
export async function loadBanks(names: string[], onProgress?: (p: number) => void): Promise<Map<string, Bank>> {
  const m = await (manifest ??= get(BASE + 'manifest.json').then(r => r.json() as Promise<Manifest>).catch(e => { manifest = null; throw e; }));
  names = [...new Set(names)].filter(n => m.banks[n]); for (const k of [...cache.keys()]) if (!names.includes(k)) cache.delete(k);
  const total = names.reduce((s, n) => s + m.banks[n].bytes, 0) || 1; let done = 0; const out = new Map<string, Bank>(), todo = [...names];
  const worker = async () => { for (let n = todo.shift(); n; n = todo.shift()) { let p = cache.get(n); if (!p) { p = loadBank(m, n); cache.set(n, p); p.catch(() => cache.delete(n!)); } out.set(n, await p); done += m.banks[n].bytes; onProgress?.(done / total); } };
  await Promise.all([worker(), worker(), worker(), worker()]); return out;
}
