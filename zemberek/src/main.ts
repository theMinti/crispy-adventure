import * as THREE from 'three';
import { Orchestra } from './audio/orchestra'; import { Sfx } from './audio/sfx'; import { UI } from './ui'; import { Input } from './input';
import { Hall } from './render/hall'; import { Musicians } from './render/musicians'; import { buildInstrument } from './render/instruments'; import { Hands } from './render/hands'; import { Cues } from './render/cues'; import { Scenery } from './render/scenery'; import { Audience } from './render/audience'; import { StageLight, Post } from './render/light';
import { FOV } from './core/layout'; import type { PieceId } from './core/types'; import { Game, type Mode } from './game/game';

const q = new URLSearchParams(location.search);
async function boot() {
  const canvas = document.getElementById('sahne') as HTMLCanvasElement, root = document.getElementById('arayuz')!;
  const audio = new AudioContext({ latencyHint: 'interactive' }); const master = audio.createGain(); const lim = audio.createDynamicsCompressor(); lim.threshold.value = -3; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.15; master.connect(lim).connect(audio.destination);
  const orch = new Orchestra(audio), sfx = new Sfx(audio); 
  // sakin yerler dizüstü hoparlöründe de duyulsun: atağı bozmayan yavaş, yumuşak kompresör (nüans farkı korunur)
  const glue = audio.createDynamicsCompressor(); glue.threshold.value = -40; glue.knee.value = 20; glue.ratio.value = 1.9; glue.attack.value = 0.04; glue.release.value = 0.6; orch.out.connect(glue).connect(master);
  sfx.out.connect(master);
  let game: Game | null = null; let input!: Input;
  const ui = new UI(root, {
    onEnter: () => { void audio.resume(); game!.toTitle(); },
    onStart: (id, d, mode) => run(id, d, mode), onPreview: id => game?.preview(id), onPause: () => game?.pause(), onResume: () => game?.resume(), onRestart: () => game?.restart(), onQuit: () => { if (ui.screen === 'title' || ui.screen === 'program') game?.toTitle(); else game?.toProgram(game.ctx.piece?.id); }, onNext: () => game?.next(), onLearn: () => run('mozart', 0, 'ders'),
    onSettings: s => { orch.setVolume(s.volume); sfx.setVolume(s.sfx); input.mirror = s.mirror; if (game) { post.setQuality(s.quality); resize(); } },
    onCamera: async (on, pr) => { if (on) { await input.enableCamera(pr); ui.cameraView(input.cameraVideo); } else { input.disableCamera(); ui.cameraView(null); } },
  }, sfx);
  const run = (id: PieceId, d: 0 | 1 | 2, mode: Mode) => { void audio.resume(); game!.start(id, d, mode).catch(e => { console.error(e); game!.toProgram(id); ui.banner('Eser açılamadı', String(e?.message ?? e), 5); }); };
  ui.boot(0.05, 'Salon aydınlatılıyor');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x061417); const camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, 0.05, 120);
  input = new Input(canvas, camera);
  input.onCameraLost = m => { ui.cameraView(null); ui.banner('Kamera kapandı', m, 4); };
  const light = new StageLight(), hall = new Hall(), scenery = new Scenery(), musicians = new Musicians(buildInstrument), audience = new Audience(), hands = new Hands(), cues = new Cues();
  const mods = [light, hall, scenery, musicians, audience, hands, cues]; const names = ['Avize yakılıyor', 'Salon kuruluyor', 'Dekorlar asılıyor', 'Müzisyenler yağlanıyor', 'Seyirci yerleşiyor', 'Eldivenler ütüleniyor', 'Bageti arıyoruz'];
  for (let i = 0; i < mods.length; i++) { ui.boot(0.1 + 0.6 * i / mods.length, names[i]); await new Promise(r => setTimeout(r)); await mods[i].init(scene, renderer); }
  const post = new Post(renderer, scene, camera, ui.settings.quality);
  const resize = () => { const w = innerWidth, h = innerHeight; const pr = Math.min(devicePixelRatio, ui.settings.quality === 'high' ? 1.5 : 1); renderer.setPixelRatio(pr); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); post.setSize(w, h, pr); }; addEventListener('resize', resize); resize();
  ui.boot(0.75, 'Sesler akort ediliyor'); await sfx.init(p => ui.boot(0.75 + 0.15 * p, 'Sesler akort ediliyor')); orch.setVolume(ui.settings.volume); sfx.setVolume(ui.settings.sfx); input.mirror = ui.settings.mirror;
  game = new Game({ orch, sfx, ui, input, cues, scenery, audience, musicians, modules: mods, camera });
  ui.boot(0.93, 'Perde hazırlanıyor'); game.update(1 / 60, innerWidth, innerHeight); try { await renderer.compileAsync(scene, camera); } catch { /* sürücü desteklemiyorsa ilk karede derlenir */ }
  post.render(game.ctx);
  if (q.has('bot')) { game.bot = true; game.nofail = q.get('bot') !== 'fail'; }
  let last = performance.now(), slow = 0, frames = 0; const stats = { fps: 60, calls: 0, tris: 0 };
  renderer.setAnimationLoop(t => {
    const raw = (t - last) / 1000; last = t; const dt = Math.min(0.1, Math.max(0.001, raw)); renderer.info.reset(); game!.update(dt, innerWidth, innerHeight); post.render(game!.ctx); stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles; stats.fps += (1 / Math.max(raw, 1e-3) - stats.fps) * 0.05;
    // zayıf aygıt: ilk oyun saniyelerinde sürekli yavaşsa bir kez düşük niteliğe in
    if (game!.ctx.phase === 'play' && document.visibilityState === 'visible' && !q.has('bot')) { frames++; if (raw > 0.03) slow++; if (frames === 240) { if (slow > 140 && ui.settings.quality === 'high') { ui.settings.quality = 'low'; post.setQuality('low'); resize(); ui.banner('Daha akıcı görüntüye geçildi', undefined, 2); } frames = slow = 0; } }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) game!.pause(); }); addEventListener('blur', () => { if (!q.has('bot')) game!.pause(); });
  Object.assign(window, { __game: game, __stats: stats, __audio: audio, __ready: true }); ui.boot(1, 'Hazır');
}
boot().catch(e => { console.error(e); const r = document.getElementById('arayuz'); if (r) { const p = document.createElement('p'); p.className = 'acilis-hata'; p.textContent = 'Oyun başlatılamadı. Tarayıcının WebGL 2 desteği açık olmalı. Ayrıntı: ' + (e?.message ?? e); r.replaceChildren(p); } });
