import { h } from './dom';
const FILES = import.meta.glob('/docs/credits/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const NAMES: Record<string, string> = { ui: 'Arayüz', hall: 'Salon', salon: 'Salon', musicians: 'Müzisyenler', figures: 'Müzisyenler', instruments: 'Çalgılar', lights: 'Işık', light: 'Işık', post: 'Görüntü işleme', fx: 'Efektler', decor: 'Dekor', dekor: 'Dekor', audio: 'Orkestra sesi', orchestra: 'Orkestra sesi', samples: 'Ses örnekleri', sfx: 'Ses efektleri', pieces: 'Eserler', scores: 'Eserler', music: 'Eserler', input: 'El ve baget takibi', baton: 'Baget', hands: 'Eller', markers: 'İşaretler', cues: 'İşaretler', 'pieces-a': 'Eserler', 'pieces-b': 'Eserler', scenery: 'Dekor', audience: 'Seyirci', models: 'Modeller', game: 'Oyun', podium: 'Kürsü' };
interface Row { ne: string; kaynak: string; yazar: string; lisans: string; }
const plain = (s: string) => s.replace(/\\\|/g, '|').replace(/\*\*|`/g, '').trim();
export function parseCredits(md: string): Row[] {
  const out: Row[] = []; let col: Record<string, number> | null = null;
  for (const l of md.split(/\r?\n/)) { const t = l.trim(); if (!t.startsWith('|')) { if (!t) col = null; continue; } const c = t.replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(plain); if (c.every(x => /^:?-*:?$/.test(x))) continue;
    if (/^ne$/i.test(c[0])) { col = {}; c.forEach((x, i) => { const k = x.toLocaleLowerCase('tr'); if (k.startsWith('kaynak')) col!.kaynak = i; else if (k.startsWith('yazar')) col!.yazar = i; else if (k.startsWith('lisans')) col!.lisans = i; }); continue; }
    if (c[0]) out.push({ ne: c[0], kaynak: c[col?.kaynak ?? 1] ?? '', yazar: c[col?.yazar ?? 2] ?? '', lisans: c[col?.lisans ?? 3] ?? '' }); }
  return out;
}
/** Yalnız http(s) adresleri bağlantı olur; gerisi düz metindir. */
function source(s: string): Node[] {
  const out: Node[] = []; let at = 0; const re = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|https?:\/\/[^\s)<>,]+/g;
  for (let m; (m = re.exec(s));) { if (m.index > at) out.push(document.createTextNode(s.slice(at, m.index))); const url = m[2] ?? m[0]; let host = url; try { const u = new URL(url); host = u.hostname.replace(/^www\./, '') + (u.pathname.length > 1 ? u.pathname.replace(/\/$/, '') : ''); } catch { /* ham yaz */ } out.push(h('a', '', { href: url, target: '_blank', rel: 'noopener noreferrer' }, m[1] ?? (host.length > 46 ? host.slice(0, 44) + '…' : host))); at = m.index + m[0].length; }
  if (at < s.length) out.push(document.createTextNode(s.slice(at))); return out;
}
export function creditsBody(): HTMLElement {
  const box = h('div', 'kunye', null, h('p', 'kunye-bas', null, 'Tasarım, kod ve sahne: Claude Opus 5.6 ile yapıldı. Ticari değildir.'));
  const groups = new Map<string, HTMLElement>();
  for (const [path, md] of Object.entries(FILES).sort(([a], [b]) => a.localeCompare(b))) { const key = path.split('/').pop()!.replace(/\.md$/, ''), rows = parseCredits(md); if (!rows.length) continue; const title = NAMES[key.toLowerCase()] ?? key.charAt(0).toLocaleUpperCase('tr') + key.slice(1);
    let ul = groups.get(title); if (!ul) { ul = h('ul', ''); groups.set(title, ul); box.append(h('section', '', null, h('h2', '', null, title), ul)); }
    for (const r of rows) ul.append(h('li', '', null, h('strong', '', null, r.ne), h('span', '', null, r.yazar && r.yazar !== '-' && r.yazar !== '—' ? r.yazar : ''), h('span', 'kaynak', null, ...source(r.kaynak)), h('span', 'lisans', null, r.lisans))); }
  return box;
}
