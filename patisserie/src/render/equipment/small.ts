// Dijital terazi, soğutma arabası, döner tabla.
import * as THREE from 'three';
import { RACK } from '../../core/layout';
import type { RackModel, ScaleModel, TurntableModel } from '../contracts';
import { rbox, roundProfile } from '../shared/geo';
import { Screen } from './display';
import { bent, Kit, slot, turn, wire } from './kit';
import { marble, SURF as S, uber } from './materials';
export function createScale(): ScaleModel {
  const group = new THREE.Group(), k = new Kit(), Z0 = -0.12, Z1 = 0.19; // plaka merkezi (0,0): kâse buraya oturur
  const sh = new THREE.Shape(); const prof = roundProfile([[Z0, 0.006], [Z0, 0.034], [0.105, 0.034], [Z1, 0.014], [Z1, 0.004], [0, 0.004]], 0.007, 5); prof.forEach(([z, y], i) => (i ? sh.lineTo(-z, y) : sh.moveTo(-z, y))); sh.closePath();
  k.add(new THREE.ExtrudeGeometry(sh, { depth: 0.222, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 3 }).translate(0, 0, -0.111).rotateY(Math.PI / 2), S.white);
  k.add(turn(roundProfile([[0, 0.034], [0.1, 0.034], [0.1, 0.038], [0.112, 0.039], [0.112, 0.045], [0, 0.045]], 0.0025, 4), 72), { ...S.steel, r: 0.24 }, { dir: 'spin' }); for (const x of [-1, 1]) for (const z of [Z0 + 0.025, Z1 - 0.03]) k.add(turn([[0, 0], [0.011, 0], [0.012, 0.006], [0, 0.006]], 16), S.rubber, { p: [x * 0.09, 0, z] });
  const a = Math.atan2(0.02, Z1 - 0.105), face = (o: THREE.Object3D, x: number, t: number, up = 0) => { const z = 0.105 + (Z1 - 0.105) * t; o.position.set(x, 0.034 - 0.02 * t + 0.0045 + up, z + 0.0012); o.rotation.x = -Math.PI / 2 + a; };
  const bz = new THREE.Object3D(); face(bz, 0, 0.5); const nrm = new THREE.Vector3(0, 0, 1).applyEuler(bz.rotation); k.add(rbox(0.152, 0.05, 0.003, 0.0014), S.black, { p: [-0.026, bz.position.y - 0.0006, bz.position.z], r: [bz.rotation.x, 0, 0] });
  for (const [x, c] of [[0.071, S.cherry], [0.095, S.greenDeep]] as const) k.add(turn(roundProfile([[0, 0], [0.0095, 0], [0.0095, 0.0025], [0, 0.0032]], 0.001), 22), c, { p: [x, bz.position.y - 0.0006, bz.position.z], r: [a, 0, 0] });
  group.add(k.build(uber())); const scr = new Screen(512, 160, '#0b1a17', 1.35), m = new THREE.Mesh(new THREE.PlaneGeometry(0.144, 0.045), scr.mat); face(m, -0.026, 0.5); m.position.addScaledVector(nrm, 0.0012); group.add(m);
  let key = ''; const C = { ok: '#79ffb0', low: '#ffe9b0', over: '#ff5a4e' }; const setReading = (g: number, tone: 'ok' | 'low' | 'over' = 'low') => { const v = Math.abs(g) < 100 ? g.toFixed(1) : String(Math.round(g)), k2 = v + tone; if (k2 === key) return; key = k2; scr.clear(); const c = C[tone]; scr.num(v, 420, 24, 112, c, 5); scr.label('g', 448, 112, 62, c); if (tone === 'ok') { scr.g.strokeStyle = c; scr.g.lineWidth = 9; scr.g.lineCap = 'round'; scr.g.beginPath(); scr.g.moveTo(448, 46); scr.g.lineTo(460, 58); scr.g.lineTo(484, 30); scr.g.stroke(); } else { scr.g.fillStyle = c; scr.g.beginPath(); const d = tone === 'over' ? 1 : -1; scr.g.moveTo(450, 44 - 13 * -d); scr.g.lineTo(482, 44 - 13 * -d); scr.g.lineTo(466, 44 + 13 * -d); scr.g.fill(); } scr.commit(); }; setReading(0, 'low');
  return { group, setReading };
}
export function createRack(): RackModel {
  const group = new THREE.Group(), k = new Kit(), { w: W, h: H, d: D } = RACK, x = W / 2 - 0.02, z = D / 2 - 0.02, Y = Array.from({ length: 6 }, (_, i) => 0.3 + i * 0.24);
  for (const s of [-1, 1]) k.add(bent([[s * x, 0.13, -z], [s * x, H - 0.02, -z], [s * x, H - 0.02, z], [s * x, 0.13, z]], 0.0115, 0.06, 12), S.chrome); k.add(wire([-x, H - 0.1, -z], [x, H - 0.1, -z], 0.0085, 10), S.chrome).add(wire([-x, 0.16, -z], [x, 0.16, -z], 0.0085, 10), S.chrome);
  for (const y of Y) { k.add(bent([[-x, y - 0.007, -z], [-x, y - 0.007, z], [x, y - 0.007, z], [x, y - 0.007, -z]], 0.0052, 0.012, 7, true), S.wire); for (let i = 1; i < 22; i++) { const q = -x + (2 * x * i) / 22; k.add(wire([q, y - 0.0018, -z], [q, y - 0.0018, z], 0.0018, 5), S.wire); } for (const q of [-0.13, 0.13]) k.add(wire([-x, y - 0.0065, q], [x, y - 0.0065, q], 0.003, 6), S.wire); k.add(wire([-x, y + 0.028, -z], [x, y + 0.028, -z], 0.0032, 6), S.wire); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(turn(roundProfile([[0.0118, -0.018], [0.0165, -0.016], [0.0175, 0.012], [0.0118, 0.014]], 0.002, 2), 14), S.brass, { p: [sx * x, y - 0.004, sz * z] }); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.add(turn([[0.0135, 0.1], [0.0135, 0.14]], 14), S.steelDark, { p: [sx * x, 0, sz * z] }).add(rbox(0.036, 0.05, 0.05, 0.006), S.steelDark, { p: [sx * x, 0.082, sz * z] }).add(turn(roundProfile([[0, -0.012], [0.036, -0.012], [0.036, 0.012], [0, 0.012]], 0.006), 26), S.rubber, { p: [sx * x, 0.036, sz * z + 0.012], r: [0, 0, Math.PI / 2] }).add(turn([[0, -0.0135], [0.014, -0.0135], [0.014, 0.0135], [0, 0.0135]], 16), S.brass, { p: [sx * x, 0.036, sz * z + 0.012], r: [0, 0, Math.PI / 2] }); }
  group.add(k.build(uber())); return { group, slots: Y.map(y => slot(group, 0, y, 0)) };
}
export function createTurntable(): TurntableModel {
  const group = new THREE.Group(), k = new Kit(), iron = { ...S.greenDeep, r: 0.55, k: 0.6 }; k.add(turn(roundProfile([[0, 0], [0.095, 0], [0.095, 0.007], [0.075, 0.013], [0.036, 0.022], [0.024, 0.034], [0.026, 0.05], [0.05, 0.063], [0.055, 0.068], [0, 0.068]], 0.007, 5), 56), iron, { dir: 'spin' }).add(turn(roundProfile([[0.0265, 0.036], [0.032, 0.0385], [0.032, 0.0425], [0.0255, 0.045]], 0.0015, 3), 40), S.brassPol); group.add(k.build(uber()));
  const pl = new THREE.Object3D(); pl.position.y = 0.09; group.add(pl); const top = new THREE.Mesh(turn(roundProfile([[0, -0.018], [0.152, -0.018], [0.158, -0.013], [0.158, -0.003], [0.155, 0], [0.1452, 0], [0.1445, -0.0009], [0.1435, 0], [0, 0]], 0.0016, 4), 96), marble()); top.castShadow = top.receiveShadow = true; top.name = 'turntable:plate';
  const b = new Kit(); b.add(turn(roundProfile([[0.05, -0.0215], [0.13, -0.0215], [0.13, -0.017]], 0.002), 48), S.brass, { dir: 'spin' }).add(turn(roundProfile([[0.1578, -0.0115], [0.1595, -0.011], [0.1595, -0.0055], [0.1578, -0.005]], 0.0008, 3), 96), S.brassPol); pl.add(top, b.build(uber()));
  return { group, plate: pl, setAngle(q) { pl.rotation.y = q; } };
}
