// Oyunu başsız tarayıcıda sürer. node tools/play.mjs <senaryo.mjs> — senaryo: export default async ({ page, shot, ev }) => {}
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = createRequire('/opt/node22/lib/node_modules/')('playwright'); }
const base = process.env.URL ?? 'http://127.0.0.1:5300/?elle', [W, H] = (process.env.SIZE ?? '1280x720').split('x').map(Number); const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await b.newPage({ viewport: { width: W, height: H }, locale: 'tr-TR' }); page.setDefaultTimeout(150000); const seen = new Set(); const log = t => { if (!seen.has(t)) { seen.add(t); console.log(t); } }; page.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|favicon|ERR_/.test(m.text())) log(`[${m.type()}] ${m.text().slice(0, 700)}`); }); page.on('pageerror', e => log('[sayfa] ' + e.stack?.slice(0, 700)));
  const t = Date.now(); await page.goto(base); await page.waitForFunction('window.__ready===true'); console.log('hazır', Date.now() - t, 'ms', JSON.stringify(await page.evaluate('loadTimes')));
  const ev = (f, ...a) => page.evaluate(f, ...a), shot = async n => { await page.screenshot({ path: `shots/${n}.png`, timeout: 150000 }); console.log('→', n); }; const s = (await import(pathToFileURL(resolve(process.argv[2])).href)).default; await s({ page, shot, ev });
} catch (e) { console.log('HATA', e.message.slice(0, 900)); process.exitCode = 1; } finally { await b.close(); }
