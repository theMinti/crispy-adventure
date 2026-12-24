// Kaynaktaki bütün { tr, en } / tx(tr, en) / P(tr, en) metinlerini çıkarır.
//   npx tsx tools/i18n.mjs        → Ukraynaca sözlükte eksik ve artık anahtarları yazar (eksik varsa çıkış kodu 1)
//   npx tsx tools/i18n.mjs --all  → bütün anahtarlar
import { parseSync } from 'rolldown/utils'; import fs from 'node:fs'; import path from 'node:path';
const files = []; (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { if (f.name !== 'dev') walk(p); } else if (p.endsWith('.ts') && !p.endsWith('uk.ts')) files.push(p); } })('src');
const out = new Map();
/** Düğümün üretebileceği metin kalıpları: koşullar açılır, ${…} → {n} */
function forms(n) {
  if (!n) return []; if (n.type === 'Literal') return typeof n.value === 'string' ? [n.value] : []; if (n.type === 'ConditionalExpression') return [...forms(n.consequent), ...forms(n.alternate)]; if (n.type === 'ParenthesizedExpression' || n.type === 'TSAsExpression' || n.type === 'TSNonNullExpression') return forms(n.expression); if (n.type === 'LogicalExpression') return [...forms(n.left), ...forms(n.right)];
  if (n.type === 'TemplateLiteral') { let s = ''; n.quasis.forEach((q, i) => { s += q.value.cooked; if (i < n.expressions.length) s += `{${i}}`; }); return [s]; } return [];
}
const add = (en, tr, f) => { for (const [i, e] of forms(en).entries()) { if (!/[A-Za-z]{2}/.test(e.replace(/\{\d\}/g, '')) || /^(en|en-GB|min|pointercancel|#[0-9a-f]+|M-?\d.*Z)$/.test(e)) continue; if (!out.has(e)) out.set(e, { tr: forms(tr)[i] ?? '', f }); } };
function walk(n, f) { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { n.forEach(x => walk(x, f)); return; }
  if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && (['tx', 'P', 'U', 'T'].includes(n.callee.name) || n.callee.name === 'out' && /rivals/.test(f)) && n.arguments.length >= 2) add(n.arguments[1], n.arguments[0], f);
  if (n.type === 'CallExpression' && n.callee.name === 'I' && /ingredients\.ts/.test(f)) add(n.arguments[2], n.arguments[1], f);
  if (n.type === 'ObjectExpression') { const g = k => n.properties.find(p => p.type === 'Property' && (p.key.name ?? p.key.value) === k)?.value, a = g('tr'), b = g('en'); if (a && b) { if (b.type === 'ArrayExpression') b.elements.forEach((e, i) => add(e, a.elements?.[i], f)); else add(b, a, f); } }
  // çift dizileri: ['türkçe', 'english'] — yalnız sonra tx(a[0], a[1]) ile yazılan dosyalarda
  if (n.type === 'ArrayExpression' && /mix\.ts|cook\.ts|customers\.ts|misc\.ts|bars\.ts|gear\.ts|oven\.ts|rest\.ts|shape\.ts|ticket\.ts|recipes\.ts|street/.test(f)) { const e = n.elements; if (e.length === 2 && e.every(x => x && (x.type === 'Literal' && typeof x.value === 'string' || x.type === 'TemplateLiteral'))) add(e[1], e[0], f); if (e.length === 4 && e[0]?.type === 'Literal' && typeof e[0].value === 'number' && e[3]?.type === 'Literal' && typeof e[3].value === 'string') add(e[3], e[2], f); }
  for (const k in n) if (k !== 'type' && k !== 'start' && k !== 'end') walk(n[k], f); }
for (const f of files) { const r = parseSync(f, fs.readFileSync(f, 'utf8')); if (r.errors?.length) console.error(f, r.errors[0]); walk(r.program, f); }
if (process.argv.includes('--all')) { let last = ''; for (const [e, { tr, f }] of out) { if (f !== last) console.log('## ' + (last = f)); console.log(JSON.stringify(e) + (process.argv.includes('--tr') ? '  // ' + tr : '')); } console.log(out.size); process.exit(0); }
const { UK } = await import('../src/core/uk.ts'); const miss = [...out].filter(([e]) => !(e in UK)), extra = Object.keys(UK).filter(k => !out.has(k)); for (const [e, { tr, f }] of miss) console.log(f, JSON.stringify(e), '|', tr); if (process.argv.includes('--extra')) console.log('FAZLA', extra); console.log(`${out.size} metin, ${miss.length} eksik, ${extra.length} serbest anahtar`); process.exit(miss.length ? 1 : 0);
