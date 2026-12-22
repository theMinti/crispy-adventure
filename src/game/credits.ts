const files = import.meta.glob('../../docs/credits/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
/** docs/credits/*.md tablolarını künye HTML'ine çevirir. */
export function creditsHtml(): string {
  const rows: string[] = []; for (const f of Object.values(files)) { let lic = false; for (const raw of f.split('\n')) { const l = raw.replace(/\\\|/g, '¦'); if (!/^\|/.test(l)) { lic = false; continue; } if (/^\|\s*:?-/.test(l)) continue; const c = l.split('|').slice(1, -1).map(s => s.trim().replace(/¦/g, '|')); if (/^ne$/i.test(c[0])) { lic = /lisans/i.test(l); continue; } if (!lic || c.length < 4) continue; const u = c[1].match(/https?:\/\/[^\s)|>]+/)?.[0]; const t = (s: string) => esc(s.replace(/`|\*\*/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')); rows.push(`<tr><td>${t(c[0])}</td><td>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${t(c[2] || u)}</a>` : t(c[2] || c[1])}</td><td>${t(c[3])}</td></tr>`); } }
  return `<table><tbody>${rows.join('')}</tbody></table><p><a href="./licenses/third-party.txt" target="_blank" rel="noopener">Lisans metinleri</a></p>`;
}
