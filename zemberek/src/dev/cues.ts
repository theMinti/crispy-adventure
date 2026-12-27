// İşaret tezgâhı. ?m=44|34|22|1|karma  &bpm=  &strip=başlangıç,adım,adet,sütun (film şeridi)  &auto=parlak|karisik|yok  &busy=0  &src=kamera
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { harness, q as Q } from './harness';
import { PATTERNS, RISERS, SEATS, ZONES } from '../core/layout';
import type { ChartEvent, FrameCtx, Grade, RenderModule } from '../core/types';
import { GeoBuilder } from '../render/shared/geo';
import { PAL, toyMaterial } from '../render/shared/stage';
import { CUT, Cues, HOLD, SWELL } from '../render/cues';

const mode = Q.get('m') ?? '44', auto = Q.get('auto') ?? 'karisik', bpm = +(Q.get('bpm') ?? (mode === '1' ? 132 : 96)), ahead = +(Q.get('ahead') ?? 1.9 * bpm / 60);
const chart: ChartEvent[] = []; const beat = (q: number, i: number, of: number) => { const p = PATTERNS[of][i]; chart.push({ k: 'beat', q, i, of, x: p[0], y: p[1], dx: p[2], dy: p[3], strong: i === 0 }); };
const OF = mode === '34' ? 3 : mode === '22' ? 2 : mode === '1' ? 1 : 4; if (mode !== 'karma') for (let b = 0; b < 200; b++) beat(b + 2, b % OF, OF);
else { let q = 2; for (const of of [4, 3, 2, 1, 1, 4, 3, 2]) for (let i = 0; i < of; i++) beat(q++, i, of); }
if (mode === '44') {
  chart.push({ k: 'cue', q: 6, zone: 'tiz', sections: ['vln1', 'vln2'], w: 3 }, { k: 'cue', q: 8, zone: 'bakir', sections: ['hn', 'tp'], w: 2 }, { k: 'cue', q: 9, zone: 'tahta', sections: ['fl', 'ob'], w: 1 }, { k: 'cue', q: 10, zone: 'pes', sections: ['vc', 'cb'], w: 2 },
    { k: 'swell', q: 12, q1: 18, up: true, v0: .05, v1: .95 }, { k: 'swell', q: 21, q1: 26, up: false, v0: .95, v1: .05 }, { k: 'hold', q: 30, min: 1.2, max: 3 }, { k: 'cut', q: 38 });
}
chart.sort((a, b) => a.q - b.q);
const cues = new Cues(); let tq = 0, held = 0, combo = 20; const done = new Set<ChartEvent>(); const log: string[] = [];
const driver: RenderModule = {
  async init(s, r) { cues.init(s, r); cues.setChart(chart, ahead); await Promise.race([document.fonts.load('700 72px "Alegreya Sans"', 'Parlakİ').catch(() => 0), new Promise(r => setTimeout(r, 4000))]); await new Promise(r => setTimeout(r, 60)); },
  update(c: FrameCtx) {
    let nq = tq + c.dt * bpm / 60; const h = chart.find(e => e.k === 'hold' && !done.has(e) && nq >= e.q); if (h && h.k === 'hold') { nq = h.q; held += c.dt; if (held > 1.9) judge(h, 'parlak', false, c); } tq = nq; c.q = c.beat = tq; c.bpm = bpm; if (Q.has('src')) c.input.source = Q.get('src') as 'kamera';
    const sw = chart.find(e => e.k === 'swell' && tq >= e.q - 1 && tq < e.q1); if (sw && sw.k === 'swell') { const f = Math.max(0, Math.min(1, (tq - sw.q) / (sw.q1 - sw.q))); c.input.left.lift = sw.v0 + (sw.v1 - sw.v0) * f + (sw.up ? .06 : .3 * Math.sin(tq * 2)); }
    if (auto !== 'yok') chart.forEach((e, i) => { if (e.k === 'hold' || done.has(e)) return; const g: Grade = auto === 'karisik' ? (['parlak', 'iyi', 'daginik', 'kacti', 'parlak'] as const)[i % 5] : auto as Grade; const lateSec = g === 'kacti' ? .25 : g === 'daginik' ? .15 : g === 'iyi' ? .08 : .0; if (tq >= (e.k === 'swell' ? e.q1 : e.q) + lateSec * bpm / 60) judge(e, g, false, c); });
    cues.update(c);
  },
};
function judge(e: ChartEvent, grade: Grade, early: boolean, c: FrameCtx) { done.add(e); if (grade !== 'kacti') combo++; const [x, y] = e.k === 'beat' ? [e.x, e.y] : e.k === 'cue' ? [ZONES[e.zone].x, ZONES[e.zone].y] : e.k === 'swell' ? [SWELL.x, 0] : e.k === 'hold' ? [HOLD.x, HOLD.y] : [CUT.x, CUT.y]; log.push(e.k + '@' + tq.toFixed(2)); cues.onEvent({ k: 'judge', what: e.k, grade, x, y, zone: e.k === 'cue' ? e.zone : undefined, combo, early }, c); }
/** kalabalık, ışıklı fon: okunurluk en kötü durumda sınansın */
const busy: RenderModule = {
  init(s) {
    const g = new GeoBuilder().set({ rough: .55 }).cyl(.16, .2, .5, 12, 0, .75, 0, { c: PAL.petrol, paint: 2, smooth: true }).ball(.115, 2, 0, 1.24, 0, { c: PAL.ivory, paint: 3, smooth: true }).box(.05, .4, .1, .1, 1., .16, { c: PAL.maple }).cyl(.15, .15, .4, 10, 0, .2, 0, { c: PAL.walnut }).build();
    const m = new THREE.InstancedMesh(g, toyMaterial(), SEATS.length), o = new THREE.Object3D(); SEATS.forEach((p, i) => { o.position.set(p.x, p.y, p.z); o.rotation.y = p.ry; o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); s.add(m);
    const wood = new THREE.MeshStandardMaterial({ color: PAL.maple, roughness: .5 }); const f = new THREE.Mesh(new THREE.CircleGeometry(13, 48), wood); f.rotation.x = -Math.PI / 2; s.add(f);
    for (const [r0, r1, a0, a1, y] of RISERS) { const D = Math.PI / 180, r = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 32, 1, Math.PI / 2 - a1 * D, (a1 - a0) * D), wood); r.rotation.x = -Math.PI / 2; r.position.y = y; s.add(r); }
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const x = cv.getContext('2d')!; const gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#1d5a66'); gr.addColorStop(.55, '#ffb46a'); gr.addColorStop(1, '#a04a3a'); x.fillStyle = gr; x.fillRect(0, 0, 512, 256); for (let i = 0; i < 40; i++) { x.fillStyle = ['#ffe9b0', '#ff7a5a', '#63d6b5', '#fff'][i % 4]; x.beginPath(); x.arc((i * 137) % 512, (i * 71) % 256, 4 + i % 7, 0, 7); x.fill(); }
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; const b = new THREE.Mesh(new THREE.PlaneGeometry(19, 8.6), new THREE.MeshBasicMaterial({ map: tx })); b.position.set(0, 5.2, -13); s.add(b);
  }, update() { },
};
let comp: EffectComposer | null = null;
const draw = (r: THREE.WebGLRenderer, s: THREE.Scene, c: FrameCtx) => {
  if (!comp) { comp = new EffectComposer(r, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 })); comp.addPass(new RenderPass(s, c.camera)); comp.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), +(Q.get('bloom') ?? .35), .5, 1)); comp.addPass(new OutputPass()); }
  comp.render();
};
// film şeridi: ardışık anlar tek görüntüde
const st = Q.get('strip')?.split(',').map(Number); let k = 0, sheet: CanvasRenderingContext2D | null = null, R: THREE.WebGLRenderer | null = null;
const spy: RenderModule = { init(_, r) { R = r; r.info.autoReset = false; }, update() { } };
const H = await harness({
  modules: Q.get('busy') === '0' ? [spy, driver] : [spy, busy, driver], render: (r, s, c) => { r.info.reset(); draw(r, s, c); if (sheet) { const e = r.domElement; e.style.display = 'none'; sheet.canvas.style.cssText = 'position:fixed;left:0;top:0'; document.body.appendChild(sheet.canvas); } },
  onFrame(c, s) {
    if (!st) return; const [t0, dt, n, cols] = st; if (k >= n || c.time + 1e-4 < t0 + k * dt) return; const W = innerWidth, Hh = innerHeight, cw = Math.floor(W / cols), chh = Math.floor(Hh / Math.ceil(n / cols)); if (!sheet) { const cv = document.createElement('canvas'); cv.width = W; cv.height = Hh; sheet = cv.getContext('2d')!; }
    draw(R!, s, c); const [sx, sy, sw] = (Q.get('crop') ?? '0,0,1').split(',').map(Number); const w = W * sw, h = w * chh / cw; sheet.drawImage(R!.domElement, sx * W, sy * Hh, w, h, (k % cols) * cw, Math.floor(k / cols) * chh, cw - 2, chh - 2); sheet.fillStyle = '#fff'; sheet.font = '13px sans-serif'; sheet.fillText(`q ${c.q.toFixed(2)}`, (k % cols) * cw + 6, Math.floor(k / cols) * chh + 16); k++;
  },
});
(window as any).__cues = { cues, H, log };
