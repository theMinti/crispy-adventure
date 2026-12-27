// Orkestra motoru tezgâhı. Tarayıcıda elle dinleme + tools/samples/render.mjs için window.renderPiece (OfflineAudioContext).
import { Orchestra } from '../audio/orchestra'; import { SECTIONS, type PieceData, type SectionId } from '../core/types';
type Raw = PieceData & { parts: { section: SectionId; inst?: string; n: number[] }[] };
/** küçük sınama parçası: her çalgı kendi yerinde, aralıklı notalar (perde/atak ölçümü) */
function testPiece(which: string): Raw {
  const parts: Raw['parts'] = []; let q = 1; const add = (section: SectionId, midi: number[], arts: number[], inst?: string) => { const n: number[] = []; for (const a of arts) for (const m of midi) for (const v of [50, 105]) { n.push(q, a === 0 || a === 3 ? 1.2 : .4, m, v, a); q += 2; } parts.push({ section, inst, n }); };
  const all = which === 'test'; const T: [SectionId, number[], number[], string?][] = [['vln1', [57, 74, 84, 93], [0, 1, 2, 3]], ['vla', [50, 67], [0, 1, 2, 3]], ['vc', [38, 55, 69], [0, 1, 2, 3]], ['cb', [29, 38, 47], [0, 1, 2, 3]], ['fl', [67, 79, 90], [0, 1]], ['fl', [86, 100], [0, 1], 'piccolo'], ['ob', [64, 79], [0, 1]], ['cl', [55, 72, 84], [0, 1]], ['bn', [40, 57], [0, 1]], ['hn', [48, 58, 67, 72], [0, 1]], ['tp', [60, 69, 79], [0, 1]], ['tb', [46, 57], [0, 1]], ['tu', [36, 45], [0, 1]], ['timp', [43, 50], [0, 3]], ['harp', [48, 72], [2]], ['perc', [60], [1, 3], 'snare'], ['perc', [60], [1], 'bassdrum'], ['perc', [60], [1], 'cymbal'], ['perc', [60], [1, 3], 'triangle'], ['perc', [60], [1, 3], 'tambourine']];
  for (const t of T) if (all || which === 'test-' + t[0]) add(...t);
  return { id: 'mozart', title: 'Sınama', composer: '', work: '', year: 0, license: '', source: '', credit: '', length: q + 1, meters: [[0, 4, 1]], tempos: [[0, 120]], dyn: [[0, .6]], entries: [], swells: [], holds: [], cuts: [], marks: [], parts };
}
const load = async (id: string): Promise<Raw> => id.startsWith('test') ? testPiece(id) : (await fetch(`/pieces/${id}.json`)).json();
interface Opt { from?: number; only?: SectionId[]; tempo?: number; dyn?: number; spring?: [number, number][]; slop?: [number, number][]; tempos?: [number, number][]; holds?: boolean; sr?: number; }
async function renderPiece(id: string, secs: number, o: Opt = {}) {
  const sr = o.sr ?? 48000, ctx = new OfflineAudioContext(2, Math.ceil(secs * sr), sr), orch = new Orchestra(ctx), piece = await load(id); if (o.only) piece.parts = piece.parts.filter(p => o.only!.includes(p.section)); orch.out.connect(ctx.destination); const t0 = performance.now(); await orch.load(piece); const tLoad = performance.now() - t0;
  const notes: { t: number; s: string; midi: number; vel: number; dur: number; art: number }[] = [], pos: [number, number][] = []; let maxV = 0, viol = 0, last = -1e9, pumpMs = 0; const act: Record<string, number> = {}; const holds = (piece.holds ?? []).filter(h => h.q >= (o.from ?? 0)).map(h => ({ ...h, at: -1 }));
  orch.onNote((s, midi, vel, dur, art) => notes.push({ t: ctx.currentTime, s, midi, vel, dur, art })); if (o.tempo) orch.setTempoScale(o.tempo); if (o.dyn !== undefined) orch.setDynamics(o.dyn); orch.start(o.from ?? 0, .5); if (holds[0] && o.holds !== false) orch.hold(holds[0].q);
  const step = 1024 / sr, ev = (L: [number, number][] | undefined, t: number, f: (v: number) => void) => { while (L?.length && L[0][0] <= t) f(L.shift()![1]); };
  const tick = () => { const t = ctx.currentTime, a = performance.now(); ev(o.spring, t, v => orch.setSpring(v)); ev(o.slop, t, v => orch.setSlop(v)); ev(o.tempos, t, v => orch.setTempoScale(v)); orch.update(); pumpMs += performance.now() - a; const p = orch.position(); if (p < last - 1e-9) viol++; last = p; if (pos.length < t * 20) pos.push([t, p]); maxV = Math.max(maxV, orch.stats.voices); for (const s of SECTIONS) act[s] = Math.max(act[s] ?? 0, orch.activity(s));
    const h = holds[0]; if (h && o.holds !== false && p >= h.q - 1e-3) { if (h.at < 0) h.at = t; else if (t - h.at > h.min) { orch.release(); holds.shift(); if (holds[0]) orch.hold(holds[0].q); } } };
  for (let t = step; t < secs - step; t += step) void ctx.suspend(t).then(() => { tick(); void ctx.resume(); });
  const t1 = performance.now(), buf = await ctx.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1), pcm = new Int16Array(L.length * 2); let clip = 0; for (let i = 0; i < L.length; i++) { if (Math.abs(L[i]) >= .9999 || Math.abs(R[i]) >= .9999) clip++; pcm[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; pcm[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
  const u = new Uint8Array(pcm.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
  // hedef anlar: partisyondan (tempo sabitse doğrulama için)
  return { sr, pcm: btoa(s), info: { loadMs: Math.round(tLoad), renderMs: Math.round(performance.now() - t1), pumpMs: Math.round(pumpMs), maxVoices: maxV, positionViolations: viol, clipped: clip, notes: notes.length, activity: act }, notes, pos };
}
Object.assign(window, { renderPiece });

// ---- elle deneme arayüzü ----
document.body.style.cssText = 'font:16px "Alegreya Sans",system-ui;background:#10201f;color:#f1e6cf;margin:24px;max-width:900px';
const el = <K extends keyof HTMLElementTagNameMap>(t: K, text = '', p: HTMLElement = document.body) => { const e = document.createElement(t); e.textContent = text; p.appendChild(e); return e; };
el('h1', 'Orkestra ses motoru'); const row = el('p'), info = el('pre'); let orch: Orchestra | null = null, ctx: AudioContext | null = null;
for (const id of ['test', 'mozart', 'carmen', 'nese', 'grieg', 'yedi', 'dvorak', 'bes']) el('button', id, row).onclick = async () => { ctx ??= new AudioContext(); await ctx.resume(); if (!orch) { orch = new Orchestra(ctx); orch.out.connect(ctx.destination); (window as unknown as { orch: Orchestra }).orch = orch; } const p = await load(id); await orch.load(p, x => { info.textContent = `yükleniyor ${Math.round(x * 100)}`; }); orch.start(0, .5); };
const ctl = el('p'); const slider = (name: string, a: number, b: number, v: number, f: (x: number) => void) => { const l = el('label', name + ' ', ctl), i = el('input', '', l); i.type = 'range'; i.min = String(a); i.max = String(b); i.step = '.01'; i.value = String(v); i.oninput = () => f(+i.value); };
slider('tempo', .5, 1.6, 1, v => orch?.setTempoScale(v)); slider('gürlük', 0, 1.5, 1, v => orch?.setDynamics(v)); slider('zemberek', 0, 1, 1, v => orch?.setSpring(v)); slider('dağınıklık', 0, 1, 0, v => orch?.setSlop(v));
el('button', 'duraklat', ctl).onclick = () => orch?.pause(); el('button', 'sürdür', ctl).onclick = () => orch?.resume(); el('button', 'tut', ctl).onclick = () => orch?.hold(orch.position() + .1); el('button', 'bırak', ctl).onclick = () => orch?.release();
const loop = () => { if (orch) { orch.update(); info.textContent = `q ${orch.position().toFixed(2)}  ses ${orch.stats.voices}  enerji ${orch.energy.all.toFixed(2)} / ${orch.energy.low.toFixed(2)} / ${orch.energy.high.toFixed(2)}\n` + SECTIONS.map(s => s.padEnd(5) + '█'.repeat(Math.round(orch!.activity(s) * 30))).join('\n'); } requestAnimationFrame(loop); }; loop(); (window as unknown as { __ready: boolean }).__ready = true;
