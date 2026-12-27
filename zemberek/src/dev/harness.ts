// Ortak deneme tezgâhı. SÖZLEŞME. URL: ?still (tek kare) &t=ön ilerleme sn &cam=x,y,z &look=x,y,z &fov= &phase=play|bow|... &piece=dvorak &spring=0.2 &low
import * as THREE from 'three';
import { SECTIONS, type FrameCtx, type GameEvent, type PieceData, type PieceId, type RenderModule, type SectionId } from '../core/types';
import { EYE, FOV, LOOK, PATTERNS, batonPath, ZONE_IDS } from '../core/layout';
import { updateU } from '../render/shared/stage';
export interface HarnessOpts { modules: RenderModule[]; /** varsayılan ışıkları kapat */ noLights?: boolean; onFrame?: (c: FrameCtx, scene: THREE.Scene) => void; /** kendi çizimin (ör. post) */ render?: (r: THREE.WebGLRenderer, s: THREE.Scene, c: FrameCtx) => void; }
export const q = new URLSearchParams(location.search);
const n = (k: string, d: number) => q.has(k) ? +q.get(k)! : d; const v3 = (k: string, d: number[]) => new THREE.Vector3(...(q.get(k)?.split(',').map(Number) ?? d) as [number, number, number]);
export async function harness(o: HarnessOpts) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(1); renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.2; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  document.body.style.cssText = 'margin:0;background:#000;overflow:hidden'; document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0a1416); const camera = new THREE.PerspectiveCamera(n('fov', FOV), innerWidth / innerHeight, 0.05, 120); camera.position.copy(v3('cam', [EYE.x, EYE.y, EYE.z])); camera.lookAt(v3('look', [LOOK.x, LOOK.y, LOOK.z]));
  if (!o.noLights) { scene.add(new THREE.HemisphereLight(0xbfd8d8, 0x4a2c1a, 1.0)); const s = new THREE.SpotLight(0xffe0b0, 900, 40, 0.75, 0.6, 2); s.position.set(3, 13, 3); s.target.position.set(0, 0, -5); s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.bias = -0.0004; scene.add(s, s.target); const r = new THREE.DirectionalLight(0x7fc0c8, 0.7); r.position.set(-6, 6, -10); scene.add(r); }
  const all = <T,>(ks: readonly string[], v: T) => Object.fromEntries(ks.map(k => [k, v])) as Record<string, T>;
  const hand = () => ({ active: true, x: 0, y: 0, vx: 0, vy: 0 }); const bpm = n('bpm', 96); const of = n('of', 4);
  const piece: PieceData = { id: (q.get('piece') ?? 'dvorak') as PieceId, title: 'Deneme', composer: '', work: '', year: 1893, license: '', source: '', credit: '', length: 400, meters: [[0, of, 1]], tempos: [[0, bpm]], dyn: [[0, .6]], entries: [], swells: [], holds: [], cuts: [], marks: [{ q: 0, name: 'Giriş' }], parts: [] };
  const ctx: FrameCtx = { time: 0, dt: 0, phase: (q.get('phase') ?? 'play') as FrameCtx['phase'], phaseTime: 0, piece, q: 0, beat: 0, bpm, energy: { all: .5, low: .5, high: .4 }, activity: all(SECTIONS, .5) as Record<SectionId, number>, level: all(SECTIONS, 1) as Record<SectionId, number>, attention: all(ZONE_IDS, 0) as FrameCtx['attention'], spring: n('spring', .8), dyn: .6, combo: 12, input: { source: 'fare', right: hand(), left: { ...hand(), x: -.9, y: -.2, lift: .3, fist: false } }, camera, quality: q.has('low') ? 'low' : 'high', reducedMotion: false };
  for (const m of o.modules) await m.init(scene, renderer);
  const emit = (e: GameEvent) => { for (const m of o.modules) m.onEvent?.(e, ctx); }; emit({ k: 'phase', phase: ctx.phase, piece: piece.id });
  let lastBeat = -1;
  const frame = (dt: number) => {
    ctx.dt = dt; ctx.time += dt; ctx.phaseTime += dt; ctx.beat = ctx.q = ctx.time * bpm / 60; const f = ctx.beat % 1; ctx.energy.all = .35 + .4 * Math.exp(-f * 4) + .15 * Math.sin(ctx.time * .7); ctx.energy.low = .3 + .5 * Math.exp(-f * 6); ctx.energy.high = .4 + .2 * Math.sin(ctx.time * 3);
    SECTIONS.forEach((s, i) => { ctx.activity[s] = Math.max(0, .5 + .5 * Math.sin(ctx.time * 1.3 + i * 1.7)); }); ZONE_IDS.forEach((z, i) => { ctx.attention[z] = Math.max(0, Math.sin(ctx.time * .8 + i * 1.6) * 1.6 - .6); });
    const [x, y] = batonPath(of, ctx.beat); const r = ctx.input.right; r.vx = dt ? (x - r.x) / dt : 0; r.vy = dt ? (y - r.y) / dt : 0; r.x = x; r.y = y; ctx.input.left.lift = .5 + .5 * Math.sin(ctx.time * .6);
    if (Math.floor(ctx.beat) !== lastBeat) { lastBeat = Math.floor(ctx.beat); const P = PATTERNS[of][lastBeat % of]; const dur = 60 / bpm * .9; SECTIONS.forEach((s, i) => { if ((lastBeat + i) % 2 === 0 || i < 5) emit({ k: 'note', section: s, midi: 55 + i, vel: 90, dur, art: i < 5 && lastBeat % 8 > 5 ? 2 : 0 }); }); emit({ k: 'judge', what: 'beat', grade: (['parlak', 'parlak', 'iyi', 'daginik', 'kacti'] as const)[lastBeat % 5], x: P[0], y: P[1], combo: lastBeat, early: false }); }
    updateU(ctx); for (const m of o.modules) m.update(ctx); o.onFrame?.(ctx, scene);
  };
  const draw = () => o.render ? o.render(renderer, scene, ctx) : renderer.render(scene, camera);
  const pre = n('t', 1); for (let t = 0; t < pre; t += 1 / 30) frame(1 / 30); draw(); (window as any).__ready = true; (window as any).__info = renderer.info.render;
  if (!q.has('still')) { let last = performance.now(); renderer.setAnimationLoop(now => { frame(Math.min(.05, (now - last) / 1000)); last = now; draw(); }); }
  return { scene, renderer, ctx, camera };
}
