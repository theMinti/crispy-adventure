// Kullanım: node tools/samples/render.mjs <eser> <saniye> <çıktı.wav> [json seçenek]
// Örn: node tools/samples/render.mjs bes 40 /tmp/bes.wav '{"from":100,"only":["vln1"],"tempo":1.1}'   (yanına .json: nota anları, konum, istatistik)
import { createRequire } from 'node:module'; import { readFileSync, writeFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url'; const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = createRequire('/opt/node22/lib/node_modules/')('playwright'); }
const [, , piece = 'test', secs = '20', out = 'out.wav', opt = '{}'] = process.argv; const base = process.env.BASE ?? 'http://127.0.0.1:5200';
const b = await pw.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); let code = 0;
try {
  const p = await b.newPage(); p.setDefaultTimeout(600000); p.on('pageerror', e => { console.log('[pageerror]', e.stack?.slice(0, 1200)); code = 1; }); p.on('console', m => { if (m.type() === 'error' && !/favicon|fonts/.test(m.text())) console.log('[error]', m.text().slice(0, 600)); });
  // public/ diskten verilir: vite, açıldıktan sonra eklenen public dosyalarını (izleme kapalı) görmez
  await p.route(/\/(samples|pieces)\//, r => { const f = new URL(r.request().url()).pathname; try { r.fulfill({ body: readFileSync(fileURLToPath(new URL('../../public' + f, import.meta.url))), contentType: f.endsWith('json') ? 'application/json' : 'audio/mpeg' }); } catch { r.fulfill({ status: 404 }); } });
  await p.goto(base + '/dev/audio.html'); await p.waitForFunction('window.__ready===true'); const r = await p.evaluate(([a, s, o]) => window.renderPiece(a, s, o), [piece, +secs, JSON.parse(opt)]);
  const pcm = Buffer.from(r.pcm, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(r.sr, 24); h.writeUInt32LE(r.sr * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  writeFileSync(out, Buffer.concat([h, pcm])); writeFileSync(out.replace(/\.wav$/, '') + '.json', JSON.stringify({ info: r.info, notes: r.notes, pos: r.pos })); console.log(JSON.stringify(r.info));
} catch (e) { console.log('FAIL', e.message); code = 1; } finally { await b.close(); } process.exit(code);
