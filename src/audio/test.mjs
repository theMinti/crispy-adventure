// Başsız ses testi: node src/audio/test.mjs [port=5209] [ad,ad…]   (bankayı üretir, ölçer, tablo ve uyarı basar)
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = createRequire('/opt/node22/lib/node_modules/')('playwright'); }
const [, , port = '5209', only = ''] = process.argv, base = `http://127.0.0.1:${port}`, up = async () => { try { return (await fetch(base + '/')).status < 500; } catch { return false; } };
let srv; if (!(await up())) { srv = spawn('npx', ['vite', '--port', port, '--strictPort'], { stdio: 'ignore', detached: true }); for (let i = 0; i < 100 && !(await up()); i++) await new Promise(r => setTimeout(r, 200)); }
const b = await pw.chromium.launch(); let bad = 0; try {
  const p = await b.newPage(); p.on('console', m => console.log('[' + m.type() + ']', m.text())); p.on('pageerror', e => { console.log('[pageerror]', e.stack); bad++; });
  await p.goto(base + '/dev/audio.html?bank'); await p.waitForFunction('window.__ready===true');
  const r = await p.evaluate(n => window.__measure(n), only ? only.split(',') : undefined), pad = (s, n) => String(s).padStart(n);
  console.log('ad'.padEnd(20), ' v   süre  etkin  tepe   RMS   dB(rms)  ağırlık  <160Hz  >3kHz      DC  dikiş');
  const warn = []; for (const m of r.m) {
    const w = []; if (m.nan) w.push('NaN'); if (m.clip) w.push('KIRPMA'); if (m.peak < 0.3 || m.rms < 0.004) w.push('SESSİZ'); if (Math.abs(m.dc) > 0.004) w.push('DC'); if (m.seam > 9) w.push('DİKİŞ'); if (w.length) warn.push(`${m.name}#${m.v}: ${w}`);
    if (m.v === 0 || w.length) console.log(m.name.padEnd(20), pad(m.v, 2), pad(m.dur.toFixed(2), 6), pad(m.eff.toFixed(2), 6), pad(m.peak.toFixed(2), 5), pad(m.rms.toFixed(3), 6), pad((20 * Math.log10(m.rms)).toFixed(1), 7), pad(m.centroid.toFixed(0), 8), pad((m.low * 100).toFixed(0) + '%', 6), pad((m.high * 100).toFixed(0) + '%', 6), pad(m.dc.toFixed(5), 9), m.seam ? pad(m.seam.toFixed(1), 5) : '', w.join(' '));
  }
  const dot = (a, c) => a.fp.reduce((s, x, i) => s + x * c.fp[i], 0), first = r.m.filter(m => m.v === 0 && !m.name.startsWith('v_')), sim = []; for (let i = 0; i < first.length; i++) for (let j = i + 1; j < first.length; j++) { const s = dot(first[i], first[j]) * (Math.abs(Math.log2(first[i].dur / first[j].dur)) < 0.4 ? 1 : 0); if (s > 0.95) sim.push([s, first[i].name, first[j].name]); }
  console.log('\nçok benzeyen çiftler:', sim.sort((a, c) => c[0] - a[0]).slice(0, 25).map(s => `${s[1]}~${s[2]} ${s[0].toFixed(3)}`).join(', ') || 'yok');
  const same = []; for (const n of new Set(r.m.map(m => m.name))) { const g = r.m.filter(m => m.name === n); for (let i = 1; i < g.length; i++) if (Math.abs(g[i].rms - g[0].rms) < 1e-6) same.push(n); } console.log('birbirinin aynı varyant:', same.join(', ') || 'yok');
  console.log(`\n${r.stats.count} tampon, ${r.stats.seconds.toFixed(1)} sn ses, ${(r.stats.bytes / 1e6).toFixed(1)} MB, üretim ${r.ms.toFixed(0)} ms, başarısız ${r.stats.failed}`); console.log('uyarılar:', warn.join(' | ') || 'yok'); bad += warn.length;
} catch (e) { console.log('FAIL', e.message); bad++; } finally { await b.close(); if (srv) try { process.kill(-srv.pid); } catch { } } process.exit(bad ? 1 : 0);
