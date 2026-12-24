// Kullanım: node tools/shot.mjs <url-yolu> <çıktı.png> [genişlik=1280] [yükseklik=720] [bekleme_ms=0] [js=çekimden önce sayfada çalışacak ifade]
// Ortak vite sunucusu 5300'de (yoksa başlatılır ve açık kalır). Aynı anda en çok 2 çekim (kilit dosyası), sırası gelince çeker. Konsol hatalarını yazar.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import { openSync, closeSync, unlinkSync, statSync, mkdirSync } from 'node:fs'; import { tmpdir } from 'node:os';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = createRequire('/opt/node22/lib/node_modules/')('playwright'); }
const [, , path, out, w = '1280', h = '720', wait = '0', js = ''] = process.argv; const base = 'http://127.0.0.1:5300';
const up = async () => { try { return (await fetch(base + '/dev/example.html')).status < 500; } catch { return false; } };
if (!(await up())) { spawn('npx', ['vite', '--port', '5300', '--strictPort'], { stdio: 'ignore', detached: true, cwd: new URL('..', import.meta.url).pathname }).unref(); for (let i = 0; i < 100 && !(await up()); i++) await new Promise(r => setTimeout(r, 200)); }
const D = tmpdir() + '/si-shot'; mkdirSync(D, { recursive: true }); let lock; for (; !lock;) { for (const k of [0, 1]) { const f = `${D}/${k}`; try { closeSync(openSync(f, 'wx')); lock = f; break; } catch { try { if (Date.now() - statSync(f).mtimeMs > 240000) unlinkSync(f); } catch { } } } if (!lock) await new Promise(r => setTimeout(r, 400 + Math.random() * 400)); }
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let code = 0;
try {
  const p = await b.newPage({ viewport: { width: +w, height: +h } }); p.setDefaultTimeout(180000); p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|favicon|ERR_|Failed to load/.test(m.text())) console.log(`[${m.type()}]`, m.text().slice(0, 1500)); }); p.on('pageerror', e => { console.log('[pageerror]', e.stack?.slice(0, 1500)); code = 1; });
  const t = Date.now(); await p.goto(base + path, { waitUntil: 'domcontentloaded' }); await p.waitForFunction('window.__ready===true', null, { timeout: 180000 }); if (js) console.log('js →', JSON.stringify(await p.evaluate(js))); if (+wait) await p.waitForTimeout(+wait);
  await p.screenshot({ path: out, timeout: 180000 }); console.log('ok', out, Date.now() - t + 'ms', await p.evaluate('window.__info?JSON.stringify({calls:window.__info.calls,tris:window.__info.triangles}):""'));
} catch (e) { console.log('FAIL', e.message); code = 1; } finally { await b.close(); try { unlinkSync(lock); } catch { } } process.exit(code);
