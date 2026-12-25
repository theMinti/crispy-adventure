// Formdaki krokiler: ses yarıçapı (mahalle planı üstünde) ve savurma alanı. Ölçekli SVG; eski/yeni durum üst üste.
import type { GunState } from '../../core/types';
import { gunStat, meleeStat } from '../../data/weapons';
import { num } from './logic';

const W = 244, H = 122, S = .6; // px/m
let seed = 11; const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const CX = W / 2, CY = H / 2;
const dead = Array.from({ length: 40 }, () => { const a = rnd() * 6.283, r = 8 + Math.pow(rnd(), .7) * 112; return [CX + Math.cos(a) * r * 1.35 * S, CY + Math.sin(a) * r * .85 * S] as const; }).map(([x, y]) => [Math.max(4, Math.min(W - 4, x)), Math.max(4, Math.min(H - 4, y))] as const);
const plan = (() => { let s = ''; for (let bx = -1; bx < 6; bx++) for (let by = 0; by < 3; by++) { const x0 = 8 + bx * 47 + by * 5, y0 = 5 + by * 40; for (let i = 0; i < 4; i++) { const w = 9 + rnd() * 6, h = 8 + rnd() * 5; if (rnd() < .88) s += `<rect x="${(x0 + (i % 2) * 19 + rnd() * 3).toFixed(1)}" y="${(y0 + (i >> 1) * 15 + rnd() * 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}"/>`; } } return `<g fill="rgba(72,82,74,.17)" stroke="rgba(72,82,74,.4)" stroke-width=".6">${s}</g>`; })();
const heard = (r: number) => dead.filter(d => Math.hypot(d[0] - CX, d[1] - CY) <= r * S).length;

export function noiseSketch(g: GunState, next: GunState | null, l: 0 | 1): string {
  const a = gunStat(g).noise, b = next ? gunStat(next).noise : a, less = b < a, col = 'var(--stamp)', nc = less ? 'var(--ok)' : 'var(--bad)', diff = Math.abs(a - b) > .5, now = diff ? b : a, n = heard(now);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${l ? 'Heard within' : 'Duyulma yarıçapı'} ${num(now, 0, l)} m">${plan}
${diff ? `<circle cx="${CX}" cy="${CY}" r="${a * S}" fill="none" stroke="${col}" stroke-width="1" stroke-dasharray="3 3" opacity=".75"/>` : ''}<circle cx="${CX}" cy="${CY}" r="${now * S}" fill="${diff && less ? 'rgba(47,106,69,.16)' : 'rgba(154,43,34,.14)'}" stroke="${diff ? nc : col}" stroke-width="1.6"/>
${dead.map(d => { const h = Math.hypot(d[0] - CX, d[1] - CY) <= now * S; return `<circle cx="${d[0].toFixed(1)}" cy="${d[1].toFixed(1)}" r="2" fill="${h ? 'var(--ink)' : 'none'}" stroke="${h ? 'none' : 'var(--ink-3)'}" stroke-width=".8"/>`; }).join('')}
<path d="M${CX - 4} ${CY}h8M${CX} ${CY - 4}v8" stroke="var(--tape-blue)" stroke-width="2"/><path d="M8 ${H - 7}h${(25 * S).toFixed(1)}m0 -3v6m-${(25 * S).toFixed(1)} -6v6" stroke="var(--ink)" fill="none"/><text x="${12 + 25 * S}" y="${H - 4}" font-size="9" fill="var(--ink)">25 m</text></svg>
<p class="bn-cap">${l ? `${n} of the ${dead.length} dead on this sketch would hear it.` : `Krokideki ${dead.length} ölünün ${n} tanesi duyar.`}</p>`;
}
export function swingSketch(g: GunState, next: GunState | null, l: 0 | 1): string {
  const cy = H - 14, k = 44, f = (q: GunState) => { const m = meleeStat(q); return { r: m.reach * k, a: (m.type === 'spear' ? 30 : 80) * Math.PI / 360 }; }, sec = (s: { r: number; a: number }) => `M${CX} ${cy}L${(CX - Math.sin(s.a) * s.r).toFixed(1)} ${(cy - Math.cos(s.a) * s.r).toFixed(1)}A${s.r} ${s.r} 0 0 1 ${(CX + Math.sin(s.a) * s.r).toFixed(1)} ${(cy - Math.cos(s.a) * s.r).toFixed(1)}Z`;
  const a = f(g), b = next ? f(next) : a, diff = Math.abs(a.r - b.r) > .5 || a.a !== b.a, body = (x: number, y: number, c: string) => `<ellipse cx="${x}" cy="${y}" rx="11" ry="6.5" fill="${c}"/><circle cx="${x}" cy="${y}" r="5" fill="${c}" stroke="var(--paper)" stroke-width="1"/>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${l ? 'Swing area' : 'Savurma alanı'}">${[1, 2].map(m => `<path d="M${CX - m * k} ${cy}A${m * k} ${m * k} 0 0 1 ${CX + m * k} ${cy}" fill="none" stroke="var(--rule)" stroke-dasharray="2 3"/><text x="${CX + m * k + 3}" y="${cy + 3}" font-size="9" fill="var(--ink-2)">${m} m</text>`).join('')}
${diff ? `<path d="${sec(a)}" fill="none" stroke="var(--stamp)" stroke-dasharray="3 3"/>` : ''}<path d="${sec(b)}" fill="rgba(154,43,34,.16)" stroke="var(--stamp)" stroke-width="1.5"/>${body(CX - 26, cy - 52, 'var(--ink-3)')}${body(CX + 6, cy - 66, 'var(--ink-3)')}${body(CX + 44, cy - 44, 'var(--ink-3)')}${body(CX, cy, 'var(--tape-blue)')}</svg>`;
}
