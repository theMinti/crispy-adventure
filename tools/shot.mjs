// Kullanım: node tools/shot.mjs <url-yolu> <çıktı.png> [genişlik=1280] [yükseklik=720] [port=5173] [bekleme_ms=0]
// Örn: node tools/shot.mjs "/dev/infantry.html?still&dist=20" shots/inf.png 1280 720 5181
// Tek ortak vite sunucusu kullanılır (5200): Vite 8 aynı projede ikinci sunucuyu kilitler. Port argümanı yalnızca o portta sunucu varsa geçerlidir,
// yoksa 5200'e düşer; o da yoksa başlatılır ve AÇIK bırakılır (diğerleri de kullanıyor olabilir). Konsol hatalarını yazdırır.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = createRequire('/opt/node22/lib/node_modules/')('playwright'); }
const [, , path, out, w = '1280', h = '720', port = '5173', wait = '0'] = process.argv; let base = `http://127.0.0.1:${port}`;
const up = async () => { try { return (await fetch(base + '/')).status < 500; } catch { return false; } };
if (!(await up())) { base = 'http://127.0.0.1:5200'; if (!(await up())) { spawn('npx', ['vite', '--port', '5200', '--strictPort'], { stdio: 'ignore', detached: true }).unref(); for (let i = 0; i < 100 && !(await up()); i++) await new Promise(r => setTimeout(r, 200)); } }
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let code = 0; try {
  const p = await b.newPage({ viewport: { width: +w, height: +h } }); p.setDefaultTimeout(180000);
  p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|favicon/.test(m.text())) console.log(`[${m.type()}]`, m.text().slice(0, 1500)); }); p.on('pageerror', e => { console.log('[pageerror]', e.stack?.slice(0, 1500)); code = 1; });
  const t = Date.now(); await p.goto(base + path); await p.waitForFunction('window.__ready===true', null, { timeout: 180000 }); if (+wait) await p.waitForTimeout(+wait);
  await p.screenshot({ path: out, timeout: 180000 }); const i = await p.evaluate('window.__info?JSON.stringify({calls:window.__info.calls,tris:window.__info.triangles}):""'); console.log('ok', out, Date.now() - t + 'ms', i);
} catch (e) { console.log('FAIL', e.message); code = 1; } finally { await b.close(); } process.exit(code);
