// Başsız ses testi: node src/audio/test.mjs [port=5200] [ad,ad…|bank|mix]
// Ortak vite sunucusunun çalışıyor olması gerekir (npm run dev -- --port 5200); bu betik sunucu başlatmaz ve kapatmaz.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = createRequire('/opt/node22/lib/node_modules/')('playwright'); }
const [, , port = '5200', only = ''] = process.argv, base = `http://127.0.0.1:${port}`; try { await fetch(base + '/dev/audio.html'); } catch { console.log(`FAIL ${base} adresinde vite yok. Ortak sunucu açıkken yeniden deneyin.`); process.exit(2); }
const b = await pw.chromium.launch(); let bad = 0; const doBank = only !== 'mix', doMix = !only || only === 'mix', list = only && only !== 'bank' && only !== 'mix' ? only.split(',') : undefined, pad = (s, n) => String(s).padStart(n); try {
  const p = await b.newPage(); p.setDefaultTimeout(300000); p.on('console', m => { if (!/\[vite\]/.test(m.text())) { console.log('[' + m.type() + ']', m.text()); if (m.type() === 'error') bad++; } }); p.on('pageerror', e => { console.log('[pageerror]', e.stack); bad++; });
  await p.goto(base + '/dev/audio.html?bank'); await p.waitForFunction('window.__ready===true');
  if (doBank) {
  const r = await p.evaluate(n => window.__measure(n), list);
  console.log('ad'.padEnd(20), ' v   süre  etkin  tepe   RMS   dB(rms)  ağırlık  <160Hz  >3kHz      DC  dikiş');
  const warn = []; for (const m of r.m) {
    const w = []; if (m.nan) w.push('NaN'); if (m.clip) w.push('KIRPMA'); if (m.peak < 0.3 || m.rms < 0.004) w.push('SESSİZ'); if (Math.abs(m.dc) > 0.004) w.push('DC'); if (m.seam > 9) w.push('DİKİŞ'); if (w.length) warn.push(`${m.name}#${m.v}: ${w}`);
    if (m.v === 0 || w.length) console.log(m.name.padEnd(20), pad(m.v, 2), pad(m.dur.toFixed(2), 6), pad(m.eff.toFixed(2), 6), pad(m.peak.toFixed(2), 5), pad(m.rms.toFixed(3), 6), pad((20 * Math.log10(m.rms)).toFixed(1), 7), pad(m.centroid.toFixed(0), 8), pad((m.low * 100).toFixed(0) + '%', 6), pad((m.high * 100).toFixed(0) + '%', 6), pad(m.dc.toFixed(5), 9), m.seam ? pad(m.seam.toFixed(1), 5) : '', w.join(' '));
  }
  const dot = (a, c) => a.fp.reduce((s, x, i) => s + x * c.fp[i], 0), first = r.m.filter(m => m.v === 0 && !m.name.startsWith('v_')), sim = []; for (let i = 0; i < first.length; i++) for (let j = i + 1; j < first.length; j++) { const s = dot(first[i], first[j]) * (Math.abs(Math.log2(first[i].dur / first[j].dur)) < 0.4 ? 1 : 0); if (s > 0.95) sim.push([s, first[i].name, first[j].name]); }
  console.log('\nçok benzeyen çiftler:', sim.sort((a, c) => c[0] - a[0]).slice(0, 25).map(s => `${s[1]}~${s[2]} ${s[0].toFixed(3)}`).join(', ') || 'yok');
  const same = []; for (const n of new Set(r.m.map(m => m.name))) { const g = r.m.filter(m => m.name === n); for (let i = 1; i < g.length; i++) if (Math.abs(g[i].rms - g[0].rms) < 1e-6) same.push(n); } console.log('birbirinin aynı varyant:', same.join(', ') || 'yok');
  console.log(`\n${r.stats.count} tampon, ${r.stats.seconds.toFixed(1)} sn ses, ${(r.stats.bytes / 1e6).toFixed(1)} MB, üretim ${r.ms.toFixed(0)} ms, başarısız ${r.stats.failed}`); console.log('uyarılar:', warn.join(' | ') || 'yok'); bad += warn.length;
    if (!list) { const o = await p.evaluate(() => window.__boot()); console.log(`silah bankası tek başına: ${o.only.toFixed(0)} ms (${o.onlySec.toFixed(1)} sn ses)`); console.log(`maç açılışı: silahların ilk varyantı ${o.first.toFixed(0)} ms, tüm silah varyantları ${o.full.toFixed(0)} ms, bütün banka ${o.all.toFixed(0)} ms (${o.n} tampon, ${o.mb.toFixed(0)} MB); startMatch eşzamanlı ${o.sync.toFixed(1)} ms, ana iş parçacığı en uzun takılma ${o.block.toFixed(0)} ms`); }
  }
  if (doMix) {
    console.log('\nkarışım      tepe   RMS dB   ağırlık  <160  >3k   L−R dB  son¼ dB  sıçrama  ilk ses  kaynak  kare ms  müzik'); const S = {};
    for (const n of await p.evaluate(() => window.__scenes)) { const m = S[n] = await p.evaluate(n => window.__mix(n), n), w = []; if (m.nan) w.push('NaN'); if (m.clip || m.peak > 0.985) w.push('KIRPMA'); if (Math.abs(m.dc) > 0.003) w.push('DC'); if (m.maxVoices > 48) w.push('48+ KAYNAK'); if (m.peak < 0.02) w.push('SESSİZ'); bad += w.length;
      console.log(n.padEnd(11), pad(m.peak.toFixed(3), 6), pad((20 * Math.log10(m.rms)).toFixed(1), 7), pad(m.centroid.toFixed(0), 9), pad((m.low * 100).toFixed(0) + '%', 6), pad((m.high * 100).toFixed(0) + '%', 5), pad(m.lr.toFixed(1), 7), pad(m.tail.toFixed(0), 8), pad(m.jump.toFixed(2), 8), pad(m.onset.toFixed(2), 8), pad(m.maxVoices, 7), pad(m.jsMs.toFixed(2), 8), '', m.states.join(' '), w.join(' ')); if (process.env.SEC) console.log('   sn RMS:', m.sec.join(' ')); }
    const ok = (c, t) => { console.log(c ? 'geçti ' : 'KALDI ', t); if (!c) bad++; }; ok(S.left.lr > 3 && S.right.lr < -3, `yön: sol ${S.left.lr.toFixed(1)} dB, sağ ${S.right.lr.toFixed(1)} dB`); ok(S.distant.centroid < S.near.centroid * 0.7 && S.distant.rms < S.near.rms * 0.7, 'uzaklık: uzak patlama daha koyu ve daha kısık'); ok(S.distant.onset > S.near.onset + 0.1, `gecikme: ${S.near.onset.toFixed(2)} → ${S.distant.onset.toFixed(2)} sn`); ok(S.paused.tail < -60, `duraklatınca dünya susuyor (${S.paused.tail.toFixed(0)} dB)`); ok(/combat/.test(S.auto.states.join()) && /combat@.*tension@/.test(S.auto.states.join()), `kendiliğinden müzik geçişi: ${S.auto.states.join(' → ')}`);
  }
} catch (e) { console.log('FAIL', e.message); bad++; } finally { await b.close(); } console.log(bad ? `\n${bad} sorun` : '\nTEMİZ'); process.exit(bad ? 1 : 0);
