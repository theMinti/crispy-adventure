// Oyunu uçtan uca oynatır. Kullanım: node tools/play.mjs <eser> <zorluk> <mod> <kare zamanları q,q,..|sn listesi> <önek> [genişlik] [yükseklik] [ek sorgu]
import { createRequire } from 'node:module'; const pw = createRequire('/opt/node22/lib/node_modules/')('playwright');
const [, , id = 'mozart', d = '1', mode = 'konser', shots = '4,10,20', pre = 'oyun', w = '1280', h = '720', extra = 'bot'] = process.argv;
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } }); p.setDefaultTimeout(120000); let errs = 0;
p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|favicon|fonts\.g|ERR_/.test(m.text()) && errs++ < 12) console.log(`[${m.type()}]`, m.text().slice(0, 500)); }); p.on('pageerror', e => { if (errs++ < 12) console.log('[pageerror]', e.stack?.slice(0, 700)); });
const t0 = Date.now(); await p.goto(`${process.env.BASE ?? 'http://127.0.0.1:5200'}/?${extra}`); await p.waitForFunction('window.__ready===true'); console.log('açılış', Date.now() - t0, 'ms');
const st = () => p.evaluate('JSON.stringify({...__game.state,stats:__stats,q:+__game.state.q.toFixed(2)})');
await p.screenshot({ path: `shots/${pre}-acilis.png` }); await p.evaluate('__audio.resume();__game.toTitle()'); await p.waitForTimeout(3500); await p.screenshot({ path: `shots/${pre}-baslik.png` });
await p.evaluate(`__game.toProgram('${id}');__game.preview('${id}')`); await p.waitForTimeout(3000); await p.screenshot({ path: `shots/${pre}-program.png` });
await p.evaluate(`__game.start('${id}',${d},'${mode}')`); const t1 = Date.now(); if (process.env.JS) { await p.waitForFunction('__game.ctx.piece'); await p.evaluate(process.env.JS); }
for (const s of shots.split(',').map(Number)) { await p.waitForTimeout(Math.max(0, s * 1000 - (Date.now() - t1))); await p.screenshot({ path: `shots/${pre}-${s}.png` }); console.log(s + ' sn', await st()); }
await b.close();
