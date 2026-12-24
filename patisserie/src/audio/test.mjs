// Başsız ses denetimi: node src/audio/test.mjs   (ortak vite 5210'da açık olmalı; yoksa tools/shot.mjs bir kez çalıştırılınca açılır)
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = createRequire('/opt/node22/lib/node_modules/')('playwright'); }
const base = process.env.BASE ?? 'http://127.0.0.1:5210', pad = (s, n) => String(s).padStart(n), what = process.argv[2] ?? 'all', bad = [], b = await pw.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const flag = (n, w) => { if (w.length) bad.push(n + ': ' + w.join(',')); return w.join(' '); };
try {
  const p = await b.newPage(); p.setDefaultTimeout(300000); p.on('console', m => { if (!/\[vite\]|favicon/.test(m.text()) && ['error', 'warning'].includes(m.type())) { console.log(`[${m.type()}]`, m.text()); if (!/404/.test(m.text())) bad.push(m.text()); } }); p.on('pageerror', e => { console.log('[pageerror]', e.stack); bad.push(e.message); });
  await p.goto(base + '/dev/audio.html'); await p.waitForFunction('window.__ready===true');
  const row = (n, m, w) => console.log(n.padEnd(22), pad(m.dur.toFixed(2), 6), pad(m.peak.toFixed(3), 6), pad(m.lv.toFixed(1), 6), pad(m.cen.toFixed(0), 6), pad((m.low * 100).toFixed(0), 4), pad((m.high * 100).toFixed(0), 4), pad(m.ms?.toFixed(0) ?? '', 5), w);
  const head = () => console.log('ad'.padEnd(22), '  süre   tepe    dB  ağırl <150 >4k%    ms');
  if (what === 'all' || what === 'sfx') { head(); for (const m of await p.evaluate(() => window.__sfx())) { const w = []; if (m.nan) w.push('NaN'); if (m.peak > 0.9) w.push('KIRPMA'); if (m.peak < 0.004) w.push('SESSİZ'); if (Math.abs(m.dc) > 0.002) w.push('DC'); if (Math.abs(m.lv - m.want) > 2.5) w.push(`DÜZEY(${m.want})`); if (m.k === 'loop' && m.seam > 1) w.push('DİKİŞ'); if (m.k === 'one' && (m.dur < 0.02 || m.dur > 5)) w.push('SÜRE'); const n = `${m.id}/${m.k}#${m.v}`, f = flag(n, w); if (m.v === 0 || f) row(n, m, f); } }
  if (what === 'all' || what === 'notes') { head(); for (const m of await p.evaluate(() => window.__notes())) { const w = []; if (m.nan) w.push('NaN'); if (m.peak > 0.9) w.push('KIRPMA'); if (m.peak < 0.01) w.push('SESSİZ'); row(m.id, m, flag(m.id, w)); } }
  if (what === 'all' || what === 'mix') {
    for (const wk of [true, false]) { const s = await p.evaluate(w => window.__bank(w), wk); console.log(`banka (${s.mode}): müzik ${s.music} ms, tümü ${s.all} ms, ${s.count} tampon, ${s.mb.toFixed(1)} MB, hata ${s.failed.length}`); if (s.failed.length) bad.push(...s.failed); }
    head(); for (const l of [['oven-ding'], ['door-bell'], ['cash'], ['hello'], ['mumble'], ['click'], ['hover'], ['pour-powder'], ['pour-liquid'], ['egg-crack'], ['level-up'], ['mixer'], ['rain'], ['ambience-shop']]) { const m = await p.evaluate(l => window.__mix(l, 1), l); row('karışım ' + l, m, flag('karışım ' + l, [...(m.nan ? ['NaN'] : []), ...(m.peak > 0.93 ? ['KIRPMA'] : [])])); }
    const m = await p.evaluate(() => window.__mix(['cash', 'coins', 'door-bell', 'oven-ding', 'level-up', 'hello', 'happy', 'stamp', 'tray', 'egg-crack', 'mixer', 'knead', 'success', 'pour-liquid'], 0.05, 1)); row('yığın (tam ses)', m, flag('yığın', m.peak > 0.93 ? ['KIRPMA'] : []));
  }
  if (what === 'all' || what === 'music') { head(); for (const mood of ['title', 'morning', 'busy', 'evening', 'night']) { const m = await p.evaluate(m => window.__music(m, 60), mood), w = []; if (m.nan) w.push('NaN'); if (m.peak > 0.9) w.push('KIRPMA'); const e = m.env.slice(2); if (Math.min(...e) < -58) w.push('BOŞLUK'); if (Math.max(...e) > -14) w.push('YÜKSEK'); row(mood, m, flag(mood, w)); console.log('   ', m.bars.length, 'ölçü; sn dB:', m.env.map(x => x.toFixed(0)).join(' ')); } }
  if (what === 'all' || what === 'live') { console.log('canlı:', JSON.stringify(await p.evaluate(() => window.__live()))); }
} catch (e) { console.log('FAIL', e.message); bad.push(e.message); } finally { await b.close(); }
console.log(bad.length ? `\n${bad.length} sorun\n` + bad.join('\n') : '\nTEMİZ'); process.exit(bad.length ? 1 : 0);
