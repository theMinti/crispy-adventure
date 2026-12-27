// Yapay şef yok: derlenmiş oyunu alt klasörden, gerçek düğme tıklamaları ve işaretçi/klavye olaylarıyla oynar.
// node tools/human.mjs [fare|dokunma] [sn] — önce `npm run build`
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const pw = createRequire('/opt/node22/lib/node_modules/')('playwright'), kind = process.argv[2] ?? 'fare', secs = +(process.argv[3] ?? 26);
const M = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm' }; let miss = [];
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]).replace(/^\/oyunlar\/zemberek\//, '') || 'index.html', f = path.join('dist', u); if (!q.url.startsWith('/oyunlar/zemberek/') || !fs.existsSync(f)) { miss.push(q.url); r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': M[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const touch = kind === 'dokunma';
const p = await b.newPage({ viewport: touch ? { width: 480, height: 270 } : { width: 480, height: 270 }, hasTouch: touch }); p.setDefaultTimeout(40000);
p.on('pageerror', e => console.log('[pageerror]', e.stack?.slice(0, 500))); p.on('console', m => { if (m.type() === 'error' && !/ERR_|fonts/.test(m.text())) console.log('[error]', m.text().slice(0, 300)); });
await p.goto(`http://127.0.0.1:${srv.address().port}/oyunlar/zemberek/`); await p.waitForFunction('window.__ready===true');
const tap = async n => { const l = p.getByRole('button', { name: n, exact: false }).first(); await l.waitFor(); await l.evaluate(e => e.click()); console.log('düğme:', n); };
await tap('Sahneye çık'); await tap('Konsere başla'); await p.waitForFunction("__game.ui?.screen==='program'||document.body.innerText.includes('Bu gecenin')"); await p.waitForTimeout(800);
await p.evaluate(() => { const b = [...document.querySelectorAll('button')].filter(x => /Konsere başla/.test(x.textContent) && x.offsetParent); b[b.length - 1].click(); });
await p.waitForFunction("__game.ctx.phase==='wind'"); console.log('kurma');
await p.evaluate(touch => {
  const g = __game, cv = document.querySelector('canvas'), I = g.p.input, K = { tiz: 'KeyA', tahta: 'KeyS', bakir: 'KeyD', pes: 'KeyF' }; let last = performance.now(), down = false; const done = new Set();
  const px = (x, y) => { const v = g.ctx.camera.position.clone().set(x * 0.62, 1.8 + y * 0.62, -1.5).project(g.ctx.camera), r = cv.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height + (touch ? Math.min(70, cv.clientHeight * .09) : 0)]; };
  const fire = (type, t, x, y, id = 1) => { const e = new PointerEvent(type, { clientX: x, clientY: y, pointerId: id, pointerType: touch ? 'touch' : 'mouse', button: type === 'pointermove' ? -1 : 0, bubbles: true }); Object.defineProperty(e, 'timeStamp', { value: t }); cv.dispatchEvent(e); };
  const key = (c, on) => dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: c, bubbles: true }));
  setInterval(() => { const T = performance.now(), ph = g.ctx.phase, o = {}; if (ph !== 'play' && ph !== 'wind') { last = T; return; }
    for (let t = Math.max(last + 8, T - 900); t <= T; t += 8) { last = t; let x, y; if (ph === 'wind') { x = Math.cos(t / 130) * .55; y = -Math.sin(t / 130) * .55; } else { const rate = g.ctx.bpm / 60; g.botPath(g.p.orch.position() - (T - t) / 1000 * rate, o); x = o.x + Math.sin(t / 90) * .03; y = o.y; }
      const [a, b] = px(x, y); if (touch && !down) { down = true; fire('pointerdown', t, Math.max(a, innerWidth * .56), b); } else fire('pointermove', t, a, b); }
    if (ph === 'play') for (const e of g.chart) if ((e.k === 'cue' || e.k === 'cut') && !done.has(e) && g.p.orch.timeAt(e.q) * 1000 <= T) { done.add(e); if (e.k === 'cut') { if (!touch) fire('pointerdown', T, ...px(0, 0)); } else if (!touch) { key(K[e.zone], true); key(K[e.zone], false); } }
  }, 8);
}, touch);
await p.waitForFunction("__game.ctx.phase==='play'"); console.log('çalıyor'); await p.waitForTimeout(secs * 1000); const s = await p.evaluate('__game.state'); console.log(JSON.stringify({ puan: s.score, q: s.q, seri: s.combo, zemberek: s.spring, sayim: s.counts, kaynak: undefined, stat: s.stat })); await p.screenshot({ path: `shots/human-${kind}.png` });
if (!touch) { await p.keyboard.press('Escape'); await p.waitForTimeout(600); const q1 = await p.evaluate('__game.p.orch.position()'); await p.waitForTimeout(1200); const q2 = await p.evaluate('__game.p.orch.position()'); console.log('ara:', await p.evaluate('__game.paused'), 'konum sabit:', Math.abs(q2 - q1) < 0.02); await tap('Devam et'); await p.waitForTimeout(1500); console.log('devam:', !(await p.evaluate('__game.paused')), 'ilerledi:', (await p.evaluate('__game.p.orch.position()')) > q2); }
console.log('bulunamayan dosya:', miss.length ? miss : 'yok'); await b.close(); srv.close();
