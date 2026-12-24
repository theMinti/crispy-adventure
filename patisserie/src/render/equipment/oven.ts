// Fırın: retro-profesyonel, koyu yeşil emaye + pirinç. Taban y=0, ön yüz +z, cam kapı y∈[0.85,1.65] alttan menteşeli.
import * as THREE from 'three';
import { OVEN } from '../../core/layout';
import type { OvenModel } from '../contracts';
import { rbox, roundProfile } from '../shared/geo';
import { Screen } from './display';
import { bent, hollow, Kit, plate, slot, turn, wire, type P3 } from './kit';
import { elementMat, glass, hazeMat, SURF as S, uber, type GlowU } from './materials';
const CW = 0.72, CY0 = 0.9, CY1 = 1.6, CM = (CY0 + CY1) / 2, ZF = 0.345, RACK_Y = [0.985, 1.19, 1.395];
export function createOven(): OvenModel {
  const { w: W, d: D } = OVEN, group = new THREE.Group(), u: GlowU = { uHeat: { value: 0 }, uWarm: { value: 0 }, uLamp: { value: 0 } }, mat = uber();
  // ── gövde ──
  const k = new Kit(); k.add(plate(W, 1.8, 0.05, D / 2 + ZF, { cy: 1.0, hole: { w: CW + 0.006, h: CY1 - CY0 + 0.006, r: 0.048, cy: CM }, bevel: 0.008 }), S.green, { p: [0, 0, -D / 2] });
  k.add(rbox(W - 0.03, 0.025, D - 0.06, 0.01), S.steel, { p: [0, 1.905, -0.02] }).add(rbox(W - 0.14, 0.08, 0.6, 0.01), S.iron, { p: [0, 0.075, -0.05] });
  k.add(bent([[-W / 2 + 0.05, 1.94, -D / 2 + 0.05], [-W / 2 + 0.05, 1.94, ZF - 0.045], [W / 2 - 0.05, 1.94, ZF - 0.045], [W / 2 - 0.05, 1.94, -D / 2 + 0.05]], 0.007, 0.05, 8), S.brassPol); // üst korkuluk
  for (const x of [-0.5, -0.25, 0, 0.25, 0.5]) k.add(turn([[0.011, 0], [0.011, 0.004], [0.005, 0.008], [0.005, 0.03]], 12), S.brass, { p: [x, 1.914, ZF - 0.045] });
  for (const x of [-1, 1]) for (const z of [-0.3, ZF - 0.07]) k.add(turn(roundProfile([[0, 0], [0.022, 0], [0.026, 0.02], [0.016, 0.045], [0.034, 0.1], [0, 0.1]], 0.008), 20), S.brass, { p: [x * (W / 2 - 0.07), 0, z], dir: 'spin' });
  k.add(rbox(W - 0.004, 0.009, 0.014, 0.004), S.brassPol, { p: [0, 1.668, ZF] }).add(rbox(W - 0.004, 0.009, 0.014, 0.004), S.brassPol, { p: [0, 0.835, ZF] }); // pirinç kuşaklar
  // alt çekmece + dolap
  for (const [y, h] of [[0.665, 0.27], [0.315, 0.35]]) { k.add(plate(0.98, h, 0.022, 0.026, { cy: y, bevel: 0.007, seg: 4 }), S.green, { p: [0, 0, ZF - 0.002] }).add(plate(0.9, h - 0.075, 0.014, 0.005, { cy: y, bevel: 0.002, hole: { w: 0.89, h: h - 0.085, r: 0.01 } }), S.brass, { p: [0, 0, ZF + 0.022] }); handle(k, 0.62, y + h / 2 - 0.075, ZF + 0.024, 0.0085, 0.036); }
  for (let i = 0; i < 16; i++) k.add(rbox(0.032, 0.006, 0.006, 0.002, 1), S.iron, { p: [-0.3 + i * 0.04, 0.16, ZF + 0.026] });
  // kumanda paneli
  const PY = 1.785; k.add(plate(1.0, 0.185, 0.02, 0.014, { cy: PY, bevel: 0.004 }), S.ivory, { p: [0, 0, ZF] }).add(plate(1.014, 0.199, 0.027, 0.009, { cy: PY, bevel: 0.003, hole: { w: 0.99, h: 0.175, r: 0.017 } }), S.brassPol, { p: [0, 0, ZF + 0.002] });
  k.add(plate(0.424, 0.134, 0.016, 0.014, { cy: PY, bevel: 0.004, hole: { w: 0.394, h: 0.104, r: 0.008 } }), S.brassPol, { p: [0, 0, ZF + 0.01] });
  for (const x of [-0.35, 0.35]) { k.add(turn([[0.05, 0], [0.05, 0.004], [0.044, 0.006], [0, 0.006]], 40), S.brass, { p: [x, PY, ZF + 0.013], r: [Math.PI / 2, 0, 0], dir: 'spin' }); for (let i = 0; i <= 10; i++) { const a = (-135 + i * 27) * (Math.PI / 180); k.add(new THREE.BoxGeometry(i % 5 ? 0.0022 : 0.0036, i % 5 ? 0.007 : 0.011, 0.001), i === 10 && x < 0 ? S.cherry : S.greenDeep, { p: [x + Math.sin(a) * 0.063, PY + Math.cos(a) * 0.063, ZF + 0.0145], r: [0, 0, -a] }); } }
  for (const x of [-0.24, 0.24]) k.add(turn([[0.0095, 0], [0.0095, 0.004], [0.007, 0.006]], 18), S.brassPol, { p: [x, PY + 0.03, ZF + 0.013], r: [Math.PI / 2, 0, 0] });
  const body = k.build(mat); body.name = 'oven:body'; group.add(body);
  // ── oyuk içi ── (gövdeyle aynı yerel uzay: ışıma konumdan hesaplanır)
  const cav = new Kit(), wall = { c: 0x3a3f46, m: 0, r: 0.42, k: 0.6 }; for (const g of hollow(CW, CY1 - CY0, 0.045, CM, -0.29, ZF + 0.002)) cav.add(g, wall);
  cav.add(turn(roundProfile([[0.135, 0], [0.135, 0.018], [0.1, 0.03], [0, 0.03]], 0.008), 40), { c: 0x5a6068, r: 0.45, k: 0.4 }, { p: [0, 1.27, -0.29], r: [Math.PI / 2, 0, 0] });
  cav.add(turn(roundProfile([[0.036, 0], [0.036, 0.008], [0.027, 0.03], [0, 0.038]], 0.01), 24), { c: 0xffe9c4, r: 0.3 }, { p: [0.27, 1.5, -0.288], r: [Math.PI / 2, 0, 0] });
  const inner = cav.build(uber({ glow: 'oven', u, speckle: true }), false); inner.name = 'oven:cavity'; group.add(inner);
  const rk = new Kit(); // tel raflar + yan ray + fan kafesi
  for (const y of RACK_Y) { rk.add(bent([[-0.335, y - 0.004, -0.255], [-0.335, y - 0.004, 0.3], [0.335, y - 0.004, 0.3], [0.335, y - 0.004, -0.255]], 0.0042, 0.025, 7, true), S.wire); for (let i = 0; i < 21; i++) { const x = -0.3 + i * 0.03; rk.add(wire([x, y - 0.002, -0.255], [x, y - 0.002, 0.3], 0.002, 5), S.wire); } for (const z of [-0.08, 0.12]) rk.add(wire([-0.335, y - 0.007, z], [0.335, y - 0.007, z], 0.0035, 6), S.wire); }
  for (const s of [-1, 1]) { for (const z of [-0.24, 0.0, 0.27]) rk.add(wire([s * 0.351, 0.95, z], [s * 0.351, 1.55, z], 0.0032, 6), S.wire); for (const y of [0.975, 1.085, 1.18, 1.29, 1.385, 1.49]) rk.add(wire([s * 0.348, y - 0.002, -0.25], [s * 0.348, y - 0.002, 0.3], 0.003, 6), S.wire); }
  for (const r of [0.03, 0.05, 0.07, 0.09, 0.11]) rk.add(new THREE.TorusGeometry(r, 0.0017, 5, 32), S.wire, { p: [0, 1.27, -0.244] }); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; rk.add(wire([0, 1.27, -0.244], [Math.cos(a) * 0.12, 1.27 + Math.sin(a) * 0.12, -0.252], 0.0017, 5), S.wire); }
  const racks = rk.build(uber({ glow: 'oven', u }), false); group.add(racks);
  const fk = new Kit(); for (let i = 0; i < 5; i++) fk.add(new THREE.BoxGeometry(0.03, 0.075, 0.002), S.steelDark, { p: [Math.sin(-i * 1.2566) * 0.05, Math.cos(i * 1.2566) * 0.05, 0], r: [0, 0.6, i * 1.2566] }); const fan = fk.build(uber({ glow: 'oven', u: { uHeat: { value: 0 }, uWarm: u.uWarm, uLamp: { value: 0.25 } } }), false); fan.position.set(0, 1.27, -0.254); group.add(fan);
  // rezistanslar
  const serp = (y: number, n: number, x0: number, z0: number, z1: number): P3[] => { const o: P3[] = [[x0, y, -0.285]]; for (let i = 0; i < n; i++) { const x = x0 + (i * (-2 * x0)) / (n - 1); o.push([x, y, i % 2 ? z1 : i ? z0 : -0.2], [x, y, i % 2 ? z0 : z1]); } o.push([-x0, y, -0.285]); return o; };
  const el = new Kit(); el.add(bent(serp(1.567, 6, -0.27, -0.17, 0.22), 0.0052, 0.024, 7), S.iron).add(bent(serp(0.93, 4, -0.29, -0.17, 0.25), 0.0052, 0.03, 7), S.iron); const elem = new THREE.Mesh(el.geo(), elementMat(u)); group.add(elem);
  const haze = new THREE.Mesh(new THREE.PlaneGeometry(CW - 0.02, CY1 - CY0 - 0.02).translate(0, CM, ZF - 0.012), hazeMat(u)); haze.renderOrder = 3; group.add(haze);
  // ── kapı ──
  const door = new THREE.Group(); door.position.set(0, 0.85, ZF + 0.006); door.name = 'oven:door'; const dk = new Kit(), H = 0.8, win = { w: 0.69, h: 0.545, r: 0.035, cy: 0.375 };
  dk.add(plate(0.96, H - 0.006, 0.03, 0.034, { cy: H / 2, hole: win, bevel: 0.007, seg: 4 }), S.green, { p: [0, 0, 0.01] }).add(plate(0.9, H - 0.05, 0.025, 0.011, { cy: H / 2, hole: { ...win, w: 0.66, h: 0.515 }, bevel: 0.002 }), S.black);
  dk.add(plate(win.w + 0.022, win.h + 0.022, 0.044, 0.01, { cy: win.cy, hole: { ...win, w: win.w - 0.008, h: win.h - 0.008, r: 0.03 }, bevel: 0.0035 }), S.brassPol, { p: [0, 0, 0.04] }); handle(dk, 0.76, 0.728, 0.043, 0.0125, 0.046); for (const s of [-1, 1]) dk.add(wire([s * 0.47, 0.012, 0.006], [s * 0.38, 0.012, 0.006], 0.008, 12), S.brass);
  const doorM = dk.build(mat); doorM.name = 'oven:door'; const pane = new THREE.PlaneGeometry(0.69, 0.545, 1, 1).translate(0, win.cy, 0); const gk = new THREE.Mesh(pane.clone().translate(0, 0, 0.03), glass(0x2a3a36, 0.1)); gk.renderOrder = 6; gk.name = 'oven:door'; const in2 = new THREE.Mesh(pane.translate(0, 0, 0.004), glass(0x3a2c1c, 0.05, 0)); in2.renderOrder = 5; in2.name = 'oven:door'; door.add(doorM, gk, in2); group.add(door);
  // ── düğmeler, gösterge, pilot ışıklar ──
  const knob = (x: number, name: string) => { const n = new Kit(); n.add(turn(roundProfile([[0.041, 0], [0.041, 0.007], [0.034, 0.012], [0.031, 0.036], [0, 0.037]], 0.003), 36, (a, r, y) => [y > 0.013 && y < 0.032 ? r - 0.0013 * (0.5 + 0.5 * Math.cos(a * 24)) : r, y]), S.black, { r: [Math.PI / 2, 0, 0] }).add(turn([[0.024, 0], [0.024, 0.0025], [0, 0.0032]], 28), S.brassPol, { p: [0, 0, 0.0365], r: [Math.PI / 2, 0, 0] }).add(rbox(0.0045, 0.028, 0.004, 0.0015, 1), S.ivory, { p: [0, 0.022, 0.0385] }); const m = n.build(mat); m.position.set(x, PY, ZF + 0.018); m.name = name; group.add(m); return m; };
  const kTemp = knob(-0.35, 'oven:knob-temp'), kTime = knob(0.35, 'oven:knob-time');
  const scr = new Screen(1024, 270), panel = new THREE.Mesh(new THREE.PlaneGeometry(0.396, 0.106), scr.mat); panel.position.set(0, PY, ZF + 0.0165); panel.name = 'oven:display'; group.add(panel);
  const pil = (x: number, c: number) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: new THREE.Color(c).multiplyScalar(0.25), emissive: c, emissiveIntensity: 0, roughness: 0.2 })); m.position.set(x, PY + 0.03, ZF + 0.017); group.add(m); return m.material; }; const p1 = pil(-0.24, 0x5dff9a), p2 = pil(0.24, 0xff7a1e);
  const st = { on: false, tempC: 22, setC: 180, light: true, fan: false, timer: -1 }; let shown = '', first = true, angle = 0;
  const draw = () => { const key = `${st.on}|${Math.round(st.tempC)}|${Math.round(st.setC)}|${st.timer < 0 ? -1 : Math.ceil(st.timer)}`; if (key === shown) return; shown = key; scr.clear(); const g = scr.g, amber = '#ffb347', hot = st.on ? '#ff6a2b' : '#c98a5a', mint = '#7df0c0'; g.strokeStyle = '#ffffff18'; g.lineWidth = 3; for (const x of [318, 716]) { g.beginPath(); g.moveTo(x, 40); g.lineTo(x, 230); g.stroke(); }
    g.lineWidth = 6; g.strokeStyle = amber; g.beginPath(); g.arc(44, 50, 15, 0, 7); g.stroke(); g.fillStyle = amber; g.beginPath(); g.arc(44, 50, 5, 0, 7); g.fill(); scr.label('°C', 288, 50, 38, amber, 'right'); scr.num(String(Math.round(st.setC)), 288, 100, 122, amber, 3); // hedef
    g.strokeStyle = hot; g.beginPath(); g.moveTo(364, 32); g.lineTo(364, 54); g.stroke(); g.fillStyle = hot; g.beginPath(); g.arc(364, 62, 11, 0, 7); g.fill(); scr.label('°C', 684, 50, 38, hot, 'right'); scr.num(String(Math.round(st.tempC)), 684, 88, 146, hot, 3); // gerçek
    g.strokeStyle = mint; g.beginPath(); g.arc(766, 50, 16, 0, 7); g.moveTo(766, 40); g.lineTo(766, 50); g.lineTo(775, 54); g.stroke(); scr.label('min', 988, 50, 38, mint, 'right'); scr.num(st.timer < 0 ? '--' : String(Math.min(999, Math.ceil(st.timer))), 988, 100, 122, mint, 3); scr.commit(); }; draw();
  return {
    group, slots: RACK_Y.map(y => slot(group, 0, y, 0.03)), pick: [doorM, gk, kTemp, kTime, panel, body],
    setDoor(o) { door.rotation.x = THREE.MathUtils.clamp(o, 0, 1) * 1.535; haze.visible = o < 0.98; },
    set(o) { Object.assign(st, o); draw(); },
    update(ctx) {
      const t = ctx.time, need = st.setC - st.tempC, heat = !st.on ? Math.max(0, (st.tempC - 80) / 220) * 0.18 : need > 4 ? 1 : THREE.MathUtils.clamp(0.52 + need * 0.06 + 0.1 * Math.sin(t * 0.5), 0.34, 0.9), warm = THREE.MathUtils.clamp((st.tempC - 45) / 190, 0, 1.15), a = first ? 1 : Math.min(1, ctx.dt * 1.6); first = false;
      u.uHeat.value += (heat - u.uHeat.value) * a; u.uWarm.value += (warm - u.uWarm.value) * a; u.uLamp.value += ((st.light ? 1 : 0) - u.uLamp.value) * Math.min(1, a * 5); if (st.fan) { angle -= ctx.dt * 16; fan.rotation.z = angle; }
      p1.emissiveIntensity = st.on ? 2.2 : 0; p2.emissiveIntensity = st.on && need > 1.5 ? 2.6 : 0; kTemp.rotation.z = -THREE.MathUtils.degToRad(-135 + THREE.MathUtils.clamp(st.setC / 300, 0, 1) * 270); kTime.rotation.z = -THREE.MathUtils.degToRad(-135 + THREE.MathUtils.clamp(Math.max(0, st.timer) / 90, 0, 1) * 270);
    },
  };
}
/** Pirinç çubuk kulp */
export function handle(k: Kit, w: number, y: number, z: number, r: number, out: number, s = S.brassPol, x = 0): void { k.add(wire([x - w / 2, y, z + out], [x + w / 2, y, z + out], r, 14), s); for (const e of [-1, 1]) { k.add(turn(roundProfile([[0, 0], [r * 1.35, 0], [r * 1.35, r * 1.1], [0, r * 1.7]], r * 0.5, 3), 14), s, { p: [x + (e * w) / 2, y, z + out], r: [0, 0, -e * Math.PI / 2] }); k.add(turn([[r * 1.7, 0], [r * 1.5, r * 0.5], [r * 0.8, r], [r * 0.8, out]], 14), s, { p: [x + e * (w / 2 - w * 0.07), y, z], r: [Math.PI / 2, 0, 0] }); } }
