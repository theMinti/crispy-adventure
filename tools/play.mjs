// Gerçek oyunu açar, senaryo çalıştırır, kare kare çeker.
// Kullanım: node tools/play.mjs <çıktı-öneki> '<JSON adımlar>' [w] [h]
// Adım: {"start":{mode,map,faction,enemies,difficulty}} | {"wait":ms} | {"js":"..."} | {"shot":"ad"} | {"ff":saniye} | {"run":kare} | {"key":"b"} | {"click":[x,y,"left|right"]}
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = createRequire('/opt/node22/lib/node_modules/')('playwright'); }
const [, , pre, steps, w = '1280', h = '720', base = 'http://127.0.0.1:5200'] = process.argv;
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } }); p.setDefaultTimeout(240000); const seen = new Map();
const log = s => { const n = (seen.get(s) ?? 0) + 1; seen.set(s, n); if (n === 1) console.log(s); };
p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|favicon|fonts\.g/.test(m.text())) log(`[${m.type()}] ` + m.text().slice(0, 900)); }); p.on('pageerror', e => log('[pageerror] ' + e.stack?.slice(0, 900)));
// Yazılımsal GPU'da döngü çekirdekleri doldurmasın: kareler seyrek akar (window.__raf ms), {"run":n} n kareyi elle ve sabit 1/30 sn ile ilerletir.
await p.mouse.move(+w / 2, +h / 2); await p.addInitScript(() => { window.__raf = 1500; window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), window.__raf); window.cancelAnimationFrame = clearTimeout; });
const T = Date.now(); let code = 0;
try {
  await p.goto(base + '/'); await p.waitForFunction(`window.__ready===true||/başlatılamadı/.test(document.getElementById('boot')?.textContent??'')`); if (!await p.evaluate('window.__ready===true')) throw new Error('oyun açılmadı'); console.log('açılış', Date.now() - T, 'ms'); await p.evaluate(q => window.game.updateSettings({ quality: q }), process.env.Q ?? 'high');
  for (const s of JSON.parse(steps)) {
    if (s.start) await p.evaluate(async c => { await window.game.startMatch({ mode: 'skirmish', map: 'steppe', faction: 'west', enemies: ['east'], difficulty: 'normal', attacker: true, seed: 3, ...c }); }, s.start), await p.waitForFunction(`window.game.state==='playing'`), console.log('maç hazır', Date.now() - T, 'ms');
    if (s.wait) await p.waitForTimeout(s.wait); if (s.js) { const r = await p.evaluate(s.js); if (r !== undefined && r !== null) console.log('js →', JSON.stringify(r).slice(0, 1500)); }
    if (s.ff) await p.evaluate(n => { const s = window.game.sim; for (let i = 0; i < n * 20; i++) { s.step(); if (i < n * 20 - 40) s.events.length = 0; } }, s.ff);
    if (s.run) await p.evaluate(n => { for (let i = 0; i < n; i++) window.game.frame(1 / 30); }, s.run);
    if (s.key) await p.keyboard.press(s.key); if (s.move) await p.mouse.move(...s.move); if (s.click) await p.mouse.click(s.click[0], s.click[1], { button: s.click[2] ?? 'left' });
    if (s.shot) { await p.screenshot({ path: `shots/${pre}-${s.shot}.png` }); console.log('çekildi', s.shot, Date.now() - T, 'ms'); }
  }
} catch (e) { console.log('FAIL', e.message.slice(0, 1500)); code = 1; } for (const [k, n] of seen) if (n > 1) console.log(`×${n}`, k.slice(0, 90)); await b.close(); process.exit(code);
