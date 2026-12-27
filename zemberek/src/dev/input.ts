// Girdi tezgâhı: yol, eller, hedefler ve olaylar. ?of=4&bpm=90 kalıp kılavuzunu yürütür; ?cam kamerayı kendiliğinden açar.
import * as THREE from 'three';
import { batonPath, EYE, FOV, LOOK, PATTERNS, playToWorld, ZONES, ZONE_IDS } from '../core/layout';
import type { Gesture } from '../core/types';
import { Input, nearestOnPath } from '../input';
import { STRIDE } from '../input/protocol';
const Q = new URLSearchParams(location.search), of = +(Q.get('of') ?? 4), bpm = +(Q.get('bpm') ?? 80);
const cv = document.getElementById('c') as HTMLCanvasElement, g = cv.getContext('2d')!, msg = document.getElementById('msg')!;
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 100); camera.position.set(EYE.x, EYE.y, EYE.z); camera.lookAt(LOOK.x, LOOK.y, LOOK.z);
const fit = () => { const d = Math.min(2, devicePixelRatio); cv.width = innerWidth * d; cv.height = innerHeight * d; g.setTransform(d, 0, 0, d, 0, 0); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); }; fit(); addEventListener('resize', fit);
const input = new Input(cv, camera); const log: { g: Gesture; at: number; dt: number }[] = []; const T0 = performance.now() / 1000;
input.onGesture(e => { log.push({ g: { ...e }, at: performance.now() / 1000, dt: performance.now() / 1000 - e.t }); if (log.length > 400) log.shift(); }); input.onCameraLost = m => { msg.textContent = m; };
const camBtn = document.getElementById('cam')!; const toggle = async () => { if (input.cameraVideo) { input.disableCamera(); camBtn.textContent = 'Kamerayı aç'; msg.textContent = ''; return; } try { await input.enableCamera((p, l) => { msg.textContent = `${l} %${Math.round(p * 100)}`; }); camBtn.textContent = 'Kamerayı kapat'; msg.textContent = `Kamera hazır (${input.cam.delegate || '?'})`; } catch (e) { msg.textContent = (e as Error).message; console.error((e as Error).message, (e as Error).cause); } };
camBtn.onclick = () => { camBtn.blur(); void toggle(); }; document.getElementById('mir')!.onclick = e => { (e.target as HTMLElement).blur(); input.mirror = !input.mirror; };
const w = { x: 0, y: 0, z: 0 }, v = new THREE.Vector3(); const at = (x: number, y: number): [number, number] => { playToWorld(x, y, w); v.set(w.x, w.y, w.z).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
const dot = (x: number, y: number, r: number, c: string, fill = true) => { g.beginPath(); g.arc(x, y, r, 0, 7); if (fill) { g.fillStyle = c; g.fill(); } else { g.strokeStyle = c; g.stroke(); } };
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0'), NAME = { ictus: 'vuruş', cue: 'giriş', cut: 'kesiş', pause: 'dur' }; const BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]];
let last = performance.now(), maxGap = 0; const near = { d: 0, t: 0, vx: 0, vy: 0 };
function draw(nowMs: number) {
  const dt = (nowMs - last) / 1000; last = nowMs; maxGap = Math.max(maxGap * 0.98, dt); input.update(dt); const now = performance.now() / 1000, f = input.frame, P = input.path;
  g.clearRect(0, 0, innerWidth, innerHeight); g.lineWidth = 1.5; g.font = '16px "Alegreya Sans",sans-serif'; g.textAlign = 'center';
  for (const z of ZONE_IDS) { const Z = ZONES[z], [x, y] = at(Z.x, Z.y), hit = log.findLast(e => e.g.k === 'cue' && e.g.zone === z), a = hit ? Math.max(0, 1 - (now - hit.at) / 0.6) : 0; g.globalAlpha = 0.25 + 0.75 * a; dot(x, y, 34 + 12 * a, hex(Z.color)); g.globalAlpha = 1; if (input.hands.pointing === z && input.cam.on) dot(x, y, 50, hex(Z.color), false); g.fillStyle = '#f1e6d0'; g.fillText(`${Z.key}  ${Z.name}`, x, y + 62); }
  g.strokeStyle = '#2b6d70'; g.beginPath(); for (let u = 0; u <= of; u += 0.02) { const [x, y] = at(...batonPath(of, u)); if (u) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke();
  const beat = (now - T0) * bpm / 60; for (const [i, p] of PATTERNS[of].entries()) { const [x, y] = at(p[0], p[1]); dot(x, y, 14 * (1 + 1.5 * (1 - (((beat - i) % of + of) % of) / of)), '#9fc9bd', false); }
  { const [x, y] = at(...batonPath(of, beat)); dot(x, y, 5, '#9fc9bd'); }
  g.lineCap = 'round'; const c = P.t.length; for (let k = 1; k < P.n; k++) { const i = (P.head - 1 - k + c) % c, j = (i + 1) % c, age = now - P.t[i]; if (age > 0.7) break; const [x0, y0] = at(P.x[i], P.y[i]), [x1, y1] = at(P.x[j], P.y[j]); g.strokeStyle = `rgba(241,230,208,${1 - age / 0.7})`; g.lineWidth = 5 * (1 - age / 0.7) + 1; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); dot(x0, y0, 2, '#c9963e'); }
  g.lineWidth = 2; for (const e of log) if (e.g.k === 'ictus' && now - e.at < 1.2) { const [x, y] = at(e.g.x, e.g.y), a = 1 - (now - e.at) / 1.2; g.globalAlpha = a; dot(x, y, 10 + 40 * e.g.force, '#ff6f59', false); g.strokeStyle = '#ff6f59'; g.beginPath(); g.moveTo(x, y); g.lineTo(x - e.g.dx * 40, y + e.g.dy * 40); g.stroke(); g.globalAlpha = 1; }
  const [rx, ry] = at(f.right.x, f.right.y), [lx, ly] = at(f.left.x, f.left.y); if (f.right.active) { dot(rx, ry, 9, '#f1e6d0'); g.strokeStyle = '#ffc94d'; g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx + f.right.vx * 25, ry - f.right.vy * 25); g.stroke(); } if (f.left.active) { g.lineWidth = 4; dot(lx, ly, f.left.fist ? 12 : 22, '#b692ff', f.left.fist); }
  g.fillStyle = '#0f3b40'; g.fillRect(20, 90, 14, innerHeight - 200); g.fillStyle = '#b692ff'; g.fillRect(20, 90 + (innerHeight - 200) * (1 - f.left.lift), 14, (innerHeight - 200) * f.left.lift);
  g.textAlign = 'left'; g.fillStyle = '#f1e6d0'; nearestOnPath(P, now - 0.25, now, PATTERNS[of][0][0], PATTERNS[of][0][1], near);
  g.fillText(`Kaynak: ${f.source}, lift ${f.left.lift.toFixed(2)}, hız ${Math.hypot(f.right.vx, f.right.vy).toFixed(1)}, yol ${P.n} örnek, ilk hedefe uzaklık ${near.d < 9 ? near.d.toFixed(2) : 'yok'}`, 20, 32);
  if (input.cam.on) g.fillText(`Kamera: ${input.cam.n} el, ${input.cam.fps.toFixed(0)} kare/sn, işlem ${input.cam.inferMs.toFixed(0)} ms (${input.cam.delegate}), gecikme ${(input.latency * 1000).toFixed(0)} ms, uyum %${Math.round(input.hands.calibration * 100)}, en uzun kare ${(maxGap * 1000).toFixed(0)} ms`, 20, 56);
  log.slice(-9).reverse().forEach((e, i) => { const x = innerWidth - 340, y = 32 + i * 22; g.globalAlpha = 1 - i / 10; g.fillText(`${(e.g.t - T0).toFixed(2)} sn  ${NAME[e.g.k]}${e.g.k === 'cue' ? ' ' + ZONES[e.g.zone].name : e.g.k === 'ictus' ? ` kuvvet ${e.g.force.toFixed(2)}, ${(e.dt * 1000).toFixed(0)} ms sonra` : ''}`, x, y); g.globalAlpha = 1; });
  const V = input.cameraVideo; if (V && V.videoWidth) { const W = 320, H = W * V.videoHeight / V.videoWidth, X = innerWidth - W - 16, Y = innerHeight - H - 16; g.save(); g.translate(X, Y); if (input.mirror) { g.translate(W, 0); g.scale(-1, 1); } g.drawImage(V, 0, 0, W, H); const D = input.cam.data; if (D) for (let h = 0; h < input.cam.n; h++) { const o = h * STRIDE; g.strokeStyle = (D[o] > 0.5) === input.mirror ? '#f1e6d0' : '#b692ff'; g.lineWidth = 2; for (const b of BONES) { g.beginPath(); b.forEach((i, k) => { const x = D[o + 2 + i * 2] * W, y = D[o + 3 + i * 2] * H; if (k) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); } } g.restore(); }
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw); if (Q.has('cam')) void toggle(); Object.assign(window, { __input: input, __log: log, __at: at, __ready: true });
