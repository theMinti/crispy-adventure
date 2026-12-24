// node tools/shot.mjs <yol> <çıktı.png> [w=960] [h=600] [bekleme_ms=0] [js: çekimden önce sayfada çalışacak ifade]
// Tek ortak vite sunucusu (5210) kullanılır, yoksa başlatır ve açık bırakır. Aynı anda en çok 3 çekim (kilit klasörü): sıra beklenir.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import { mkdirSync, rmdirSync, statSync, utimesSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname } from 'node:path';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = createRequire('/opt/node22/lib/node_modules/')('playwright'); }
const [, , path, out, w = '960', h = '600', wait = '0', js = ''] = process.argv, base = 'http://127.0.0.1:5210', sleep = ms => new Promise(r => setTimeout(r, ms)); mkdirSync(dirname(out), { recursive: true });
let lock; for (;;) { for (let i = 0; i < 3 && !lock; i++) { const p = `${tmpdir()}/pat-shot-${i}`; try { mkdirSync(p); lock = p; } catch { try { if (Date.now() - statSync(p).mtimeMs > 240000) rmdirSync(p); } catch {} } } if (lock) break; await sleep(400 + Math.random() * 400); }
const beat = setInterval(() => { try { utimesSync(lock, new Date(), new Date()); } catch {} }, 20000); const free = () => { clearInterval(beat); try { rmdirSync(lock); } catch {} }; process.on('exit', free); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1));
const up = async () => { try { return (await fetch(base + '/dev/example.html')).status < 500; } catch { return false; } };
if (!(await up())) { spawn('npx', ['vite', '--port', '5210', '--strictPort'], { stdio: 'ignore', detached: true }).unref(); for (let i = 0; i < 100 && !(await up()); i++) await sleep(200); }
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let code = 0;
try {
  const p = await b.newPage({ viewport: { width: +w, height: +h } }); p.setDefaultTimeout(180000); p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|favicon/.test(m.text())) console.log(`[${m.type()}]`, m.text().slice(0, 1500)); }); p.on('pageerror', e => { console.log('[pageerror]', e.stack?.slice(0, 1500)); code = 1; });
  const t = Date.now(); await p.goto(base + path); await p.waitForFunction('window.__ready===true', null, { timeout: 180000 }); if (js) await p.evaluate(js); if (+wait) await p.waitForTimeout(+wait); await p.screenshot({ path: out, timeout: 180000 });
  console.log('ok', out, Date.now() - t + 'ms', await p.evaluate('window.__info?JSON.stringify({calls:window.__info.calls,tris:window.__info.triangles}):""'));
} catch (e) { console.log('FAIL', e.message); code = 1; } finally { await b.close(); } process.exit(code);
