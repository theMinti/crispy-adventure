// Ayaklı mikser: özgün, retro yuvarlak hat. Taban orijinde, ön yüz +z, ~36 cm.
import * as THREE from 'three';
import { merge, mesh, rbox, roundProfile, tint } from '../shared/geo';
import { damp, smooth } from '../../core/rng';
import type { ToolId } from '../../core/types';
import type { MixerModel } from '../contracts';
import type { VesselX } from './index';
import { lumpDepth, lumpMaterial, type Uniforms } from './surface';
import { solid, steelMat } from './shapes';
const GREEN = '#9fc79a', DEEP = '#1f5b4c', IVORY = '#f7f0de', CHROME = '#dfe3e2', BRASS = '#c79a4b', BZ = 0.078, BY = 0.0345, HY = 0.238, HZ = -0.105;
const strip = (g: THREE.BufferGeometry) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'color'].includes(k)) o.deleteAttribute(k); return o; };
const T = (g: THREE.BufferGeometry, c: string) => strip(tint(g, c));
type Sec = [t: number, cx: number, cy: number, rx: number, ry: number, n: number];
/** Süper-elips kesitlerden gövde. axis 'z': t=z, (cx,cy) merkez, rx/ry yarı en/boy; axis 'y': t=y, cy→z */
function loft(secs: Sec[], axis: 'y' | 'z', rows = 48, seg = 56, color?: (x: number, y: number, z: number) => string) {
  const at = (t: number): Sec => { const f = t * (secs.length - 1), i = Math.min(secs.length - 2, Math.floor(f)), u = f - i, g = (k: number) => secs[Math.max(0, Math.min(secs.length - 1, k))]; return secs[0].map((_, c) => { const a = g(i - 1)[c], b = g(i)[c], d = g(i + 1)[c], e = g(i + 2)[c], m0 = (d - a) / 2, m1 = (e - b) / 2, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * b + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * d + (u3 - u2) * m1; }) as Sec; };
  const P: number[] = [], ix: number[] = []; for (let i = 0; i <= rows; i++) { const s = at(i / rows); for (let j = 0; j < seg; j++) { const a = (j / seg) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), e = 2 / Math.max(1.6, s[5]), x = s[1] + Math.sign(c) * Math.pow(Math.abs(c), e) * Math.max(0, s[3]), y = s[2] + Math.sign(q) * Math.pow(Math.abs(q), e) * Math.max(0, s[4]); if (axis === 'z') P.push(x, y, s[0]); else P.push(x, s[0], y); } }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + ((j + 1) % seg), c = a + seg, d = b + seg; if (axis === 'z') ix.push(a, b, c, b, d, c); else ix.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix); g.computeVertexNormals(); if (color) { const c = new THREE.Color(), a = new Float32Array(P.length); for (let i = 0; i < P.length; i += 3) { c.set(color(P[i], P[i + 1], P[i + 2])); c.toArray(a, i); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); } return Object.assign(g, { sec: at });
}
const tube = (p: [number, number, number][], r: number, seg = 40, closed = false, rs = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(q => new THREE.Vector3(...q)), closed), seg, r, rs, closed);
function toolGeo(t: ToolId) { // ucu y=0, bağlantı y=0.150
  const g: THREE.BufferGeometry[] = [T(solid([[0, 0.118], [0.008, 0.119], [0.010, 0.124], [0.0085, 0.130], [0.0062, 0.134], [0.0062, 0.170], [0, 0.171]], 20), CHROME)];
  if (t === 'whisk') { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI, w = 0.041; g.push(T(tube([[0.0065, 0.120, 0], [0.016, 0.098, 0], [w * 0.86, 0.062, 0], [w, 0.036, 0], [w * 0.80, 0.013, 0], [w * 0.38, 0.0025, 0], [0, 0.0005 + i * 0.0006, 0], [-w * 0.38, 0.0025, 0], [-w * 0.80, 0.013, 0], [-w, 0.036, 0], [-w * 0.86, 0.062, 0], [-0.016, 0.098, 0], [-0.0065, 0.120, 0]], 0.00105, 54, false, 6).rotateY(a), CHROME)); } g.push(T(solid([[0, 0.108], [0.0095, 0.110], [0.0105, 0.116], [0.0095, 0.124], [0, 0.125]], 20), CHROME)); }
  else if (t === 'hook') { const p: [number, number, number][] = [[0, 0.125, 0], [0.002, 0.112, 0]]; for (let i = 0; i <= 16; i++) { const u = i / 16, a = u * Math.PI * 1.55 - 0.3, r = 0.004 + 0.032 * Math.sin(Math.min(1, u * 1.25) * Math.PI * 0.5); p.push([Math.cos(a) * r, 0.104 - u * 0.098, Math.sin(a) * r]); } p.push([-0.018, 0.0055, -0.030], [-0.002, 0.012, -0.031]); const h = tube(p, 0.0062, 90, false, 12); g.push(T(h, '#e9e7df'), T(new THREE.SphereGeometry(0.0062, 12, 8).translate(-0.002, 0.012, -0.031), '#e9e7df')); }
  else { const c = '#ece9e0', f: [number, number, number][] = [[0, 0.112, 0], [0.020, 0.104, 0], [0.039, 0.080, 0], [0.043, 0.052, 0], [0.034, 0.022, 0], [0.013, 0.003, 0], [0, 0.0005, 0], [-0.013, 0.003, 0], [-0.034, 0.022, 0], [-0.043, 0.052, 0], [-0.039, 0.080, 0], [-0.020, 0.104, 0]]; const flat = (x: THREE.BufferGeometry, k: number) => x.scale(1, 1, k); g.push(T(flat(tube(f, 0.0046, 90, true, 10), 1.25), c), T(flat(tube([[0, 0.125, 0], [0, 0.06, 0], [0, 0.002, 0]], 0.0042, 20), 1.25), c), T(flat(tube([[-0.041, 0.060, 0], [0, 0.047, 0], [0.041, 0.060, 0]], 0.0036, 20), 1.2), c), T(flat(tube([[-0.034, 0.024, 0], [0, 0.030, 0], [0.034, 0.024, 0]], 0.0034, 20), 1.2), c), T(flat(tube([[-0.036, 0.085, 0], [0, 0.074, 0], [0.036, 0.085, 0]], 0.0034, 20), 1.2), c)); }
  return merge(g);
}
export function buildMixer(vessel: VesselX): MixerModel {
  const group = new THREE.Group(), head = new THREE.Group(), pick: THREE.Object3D[] = [];
  const enamel = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.07 }), chrome = new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 1, roughness: 0.13 });
  // ── gövde: taban + öne eğimli boyun tek akış
  const base = loft([[0.004, 0, 0.006, 0.0, 0.0, 3.2], [0.004, 0, 0.006, 0.103, 0.186, 3.2], [0.010, 0, 0.006, 0.1085, 0.1905, 3.2], [0.018, 0, 0.006, 0.1085, 0.1905, 3.2], [0.026, 0, 0.006, 0.103, 0.185, 3.1], [0.0325, 0, 0.005, 0.090, 0.171, 3.0], [0.0345, 0, 0.004, 0.06, 0.13, 2.8], [0.0345, 0, 0.004, 0.0, 0.0, 2.8]], 'y', 60, 88, () => GREEN);
  const neck = loft([[0.022, 0, -0.112, 0.086, 0.068, 2.5], [0.036, 0, -0.113, 0.072, 0.060, 2.5], [0.062, 0, -0.116, 0.0565, 0.052, 2.5], [0.105, 0, -0.121, 0.0485, 0.046, 2.5], [0.155, 0, -0.122, 0.0465, 0.045, 2.5], [0.200, 0, -0.114, 0.0475, 0.050, 2.5], [0.228, 0, -0.106, 0.0475, 0.054, 2.5], [0.243, 0, -0.103, 0.0420, 0.047, 2.4], [0.250, 0, -0.102, 0.028, 0.030, 2.2], [0.2515, 0, -0.102, 0, 0, 2.2]], 'y', 64, 64, () => GREEN);
  const bodyM = mesh(merge([strip(base), strip(neck)]), enamel); group.add(bodyM);
  const ringPts = (y: number, k: number) => { const o: [number, number, number][] = []; for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2, e = 2 / 3.2, c = Math.cos(a), s = Math.sin(a); o.push([Math.sign(c) * Math.pow(Math.abs(c), e) * (0.1085 + k), y, 0.006 + Math.sign(s) * Math.pow(Math.abs(s), e) * (0.1905 + k)]); } return o; };
  const trims = [T(tube(ringPts(0.0125, -0.0002), 0.0016, 220, true, 6), CHROME), T(solid(roundProfile([[0, 0.0405], [0.050, 0.0405], [0.054, 0.0385], [0.064, 0.0375], [0.067, 0.033], [0.067, 0.030]], 0.0012), 64).translate(0, -0.004, BZ), CHROME), ...[[-0.082, -0.14], [0.082, -0.14], [-0.082, 0.155], [0.082, 0.155]].map(p => T(new THREE.CylinderGeometry(0.011, 0.012, 0.006, 20).translate(p[0], 0.002, p[1]), '#3a3d3c'))];
  // menteşe pimi başlıkları ve hız kadranı (sol yan, kameraya bakan yüz)
  for (const s of [-1, 1]) trims.push(T(solid(roundProfile([[0, 0.0075], [0.0095, 0.0068], [0.0125, 0.003], [0.0125, 0]], 0.002), 28).rotateZ(-s * Math.PI / 2).translate(s * 0.0475, 0.216, HZ - 0.006), CHROME));
  const KX = -0.0475, KY = 0.150, KZ = -0.106; trims.push(T(solid(roundProfile([[0, 0.004], [0.0225, 0.004], [0.0245, 0.0025], [0.0245, -0.006]], 0.0012), 48).rotateZ(Math.PI / 2).translate(KX, KY, KZ), BRASS));
  for (let i = 0; i <= 8; i++) { const a = -2.2 + (i / 8) * 4.4; trims.push(T(rbox(0.0014, i % 2 ? 0.0028 : 0.0042, 0.0012, 0.0003, 1).translate(0, 0.0205, 0).rotateX(a).translate(KX - 0.0042, KY, KZ), DEEP)); }
  group.add(mesh(merge(trims), chrome));
  const knob = mesh(merge([T(solid(roundProfile([[0, 0.0125], [0.0125, 0.0125], [0.0150, 0.010], [0.0155, 0.002], [0.0155, 0]], 0.0025), 36).rotateZ(Math.PI / 2), IVORY), T(rbox(0.007, 0.030, 0.0066, 0.0028, 3).translate(-0.0135, 0, 0), IVORY), T(rbox(0.0012, 0.009, 0.0022, 0.0005, 1).translate(-0.0172, 0.0095, 0), '#d6233f')]), enamel); knob.position.set(KX - 0.004, KY, KZ); knob.name = 'mixer:knob'; group.add(knob); pick.push(knob);
  // ── kafa (menteşe orijinli)
  head.position.set(0, HY, HZ); group.add(head); const H: Sec[] = [[-0.077, 0, 0.040, 0.0, 0.0, 2.2], [-0.0755, 0, 0.040, 0.021, 0.020, 2.2], [-0.066, 0, 0.041, 0.040, 0.036, 2.25], [-0.045, 0, 0.044, 0.0535, 0.046, 2.35], [-0.005, 0, 0.050, 0.0600, 0.0530, 2.4], [0.050, 0, 0.056, 0.0625, 0.0585, 2.4], [0.110, 0, 0.0585, 0.0615, 0.0590, 2.4], [0.165, 0, 0.058, 0.0580, 0.0555, 2.35], [0.215, 0, 0.056, 0.0510, 0.0490, 2.25], [0.247, 0, 0.0545, 0.0425, 0.0410, 2.1], [0.252, 0, 0.0545, 0.0400, 0.0385, 2.0], [0.252, 0, 0.0545, 0.0, 0.0, 2.0]];
  const shell = loft(H, 'z', 84, 72, () => GREEN);
  const hub = solid(roundProfile([[0.0, 0.014], [0.050, 0.014], [0.0505, 0.004], [0.047, -0.002], [0.040, -0.005], [0, -0.005]], 0.003), 56).translate(0, -0.0045, BZ - HZ);
  const headM = mesh(merge([strip(shell), T(hub, IVORY)]), enamel); headM.name = 'mixer:head'; head.add(headM); pick.push(headM);
  // krom şerit: kafanın yan hattı; burun halkası; pirinç vanilya çiçeği
  const side: [number, number, number][] = []; const N = 40; for (let i = 0; i <= N; i++) { const s = shell.sec(0.9 - 0.72 * (i / N)); side.push([-(s[3] + 0.0002), s[2] - 0.006, s[0]]); } const back = side.slice().reverse().map(p => [-p[0], p[1], p[2]] as [number, number, number]), rear: [number, number, number][] = []; for (let i = 1; i < 8; i++) { const a = (i / 8) * Math.PI, e = side[side.length - 1]; rear.push([e[0] * Math.cos(a), e[1], e[2] - 0.026 * Math.pow(Math.sin(a), 0.75)]); }
  const band = [...side, ...rear, ...back], hc: THREE.BufferGeometry[] = [T(tube(band, 0.0021, 200, false, 8), CHROME), T(solid(roundProfile([[0.0425, -0.006], [0.0445, -0.004], [0.0445, 0.004], [0.040, 0.009], [0.030, 0.0125], [0, 0.0145]], 0.003), 56).rotateX(Math.PI / 2).translate(0, 0.0545, 0.246), CHROME), T(solid(roundProfile([[0, 0.006], [0.0075, 0.006], [0.0085, 0.003], [0.0085, 0]], 0.0015), 24).rotateX(Math.PI / 2).translate(0, 0.0545, 0.258), BRASS)];
  for (const s of [-1, 1]) { const x = s * 0.0632, z = 0.085, y = 0.074; for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.31; hc.push(T(new THREE.SphereGeometry(1, 14, 10).scale(0.0018, 0.0068, 0.0040).translate(0, 0.0072, 0).rotateX(a).rotateZ(s * 0.13).translate(x - s * 0.0008, y, z), BRASS)); } hc.push(T(new THREE.SphereGeometry(0.0032, 12, 8).scale(0.8, 1, 1).translate(x, y, z), BRASS)); }
  // hız kilidi topuzu
  hc.push(T(solid(roundProfile([[0, 0.013], [0.0062, 0.0125], [0.0072, 0.008], [0.0045, 0.003], [0.0045, 0]], 0.002), 22).rotateZ(-Math.PI / 2).translate(0.050, 0.022, -0.015), CHROME)); const hcM = mesh(merge(hc), chrome); hcM.name = 'mixer:head'; head.add(hcM); pick.push(hcM);
  // ── gezegen mili + takım
  const orbit = new THREE.Group(), spinG = new THREE.Group(), OR = 0.030; orbit.position.set(0, -0.0095, BZ - HZ); head.add(orbit); spinG.position.set(OR, 0, 0); orbit.add(spinG);
  orbit.add(mesh(merge([T(solid(roundProfile([[0, -0.012], [0.040, -0.012], [0.044, -0.008], [0.044, 0.002]], 0.003), 48), CHROME), T(solid(roundProfile([[0, -0.026], [0.0085, -0.026], [0.0095, -0.022], [0.0095, -0.008]], 0.0012), 24).translate(OR, 0, 0), CHROME), T(new THREE.SphereGeometry(0.004, 12, 8).translate(-0.028, -0.012, 0), BRASS)]), chrome));
  const tools: Partial<Record<ToolId, THREE.Mesh>> = {}; const TY = HY - 0.0095 - (BY + 0.0165); // takım ucu kâse tabanının ~6 mm üstünde
  const ballU: Uniforms = { uBall: { value: new THREE.Vector4(0.02, 0.6, 0, 0) }, uBallW: { value: new THREE.Vector3(7.7, 2.1, 0.4) } }, cling = mesh(new THREE.SphereGeometry(1, 48, 32), lumpMaterial(vessel.uniforms, ballU), true, true); cling.name = 'mixer:cling'; cling.customDepthMaterial = lumpDepth(ballU); cling.frustumCulled = false; cling.visible = false; spinG.add(cling);
  vessel.group.position.set(0, BY, BZ); group.add(vessel.group); for (const m of vessel.meshes) { m.name = 'mixer:bowl'; pick.push(m); }
  let st = { on: false, speed: 0, tool: 'paddle' as ToolId, headUp: false }, up = 0, w = 0, kn = 0, th = 0.6, ps = 0, phase = 0, fold = 0, first = true; const local = new THREE.Vector3();
  const show = (t: ToolId) => { if (t !== 'spatula' && !tools[t]) { const m = mesh(toolGeo(t), t === 'whisk' ? chrome : steelMat()); m.position.y = -TY; spinG.add(m); m.name = 'mixer:tool'; tools[t] = m; } for (const k of Object.keys(tools) as ToolId[]) tools[k]!.visible = k === t; };
  show('paddle'); vessel.setTool('paddle', true);
  // kademe: gövde rengi köşe renginde durur; ilk seferde hangi köşelerin gövde olduğu işaretlenir
  let tier = 2; const green = new THREE.Color(GREEN), LOOK = [{ c: '#d8cfb2', r: 0.78, k: 0, m: 0, cr: 0.42 }, { c: GREEN, r: 0.42, k: 1, m: 0, cr: 0.13 }, { c: '#a3182f', r: 0.34, k: 1, m: 0.15, cr: 0.1 }, { c: '#c9764c', r: 0.24, k: 1, m: 0.92, cr: 0.08 }];
  const painted = [bodyM, headM].map(o => { const a = o.geometry.attributes.color as THREE.BufferAttribute, on: number[] = []; for (let i = 0; i < a.count; i++) if (Math.abs(a.getX(i) - green.r) + Math.abs(a.getY(i) - green.g) + Math.abs(a.getZ(i) - green.b) < 0.004) on.push(i); return { a, on }; });
  function setTier(n: number) { if (n === tier) return; tier = n; const q = LOOK[Math.max(0, Math.min(3, n - 1))], c = new THREE.Color(q.c); for (const { a, on } of painted) { for (const i of on) a.setXYZ(i, c.r, c.g, c.b); a.needsUpdate = true; } enamel.roughness = q.r; enamel.clearcoat = q.k; enamel.metalness = q.m; chrome.roughness = q.cr; }
  return {
    group, vessel, pick, setTier,
    set(o) { if (o.tool !== st.tool || first) { show(o.tool); vessel.setTool(o.tool, o.tool !== 'spatula'); } const wasUp = st.headUp || st.tool === 'spatula', nowUp = o.headUp || o.tool === 'spatula'; if (nowUp && !wasUp && !first && st.tool !== 'spatula') vessel.lift(Math.cos(th) * OR, -Math.sin(th) * OR); st = { ...o }; if (first) { up = nowUp ? 1 : 0; first = false; } },
    update(ctx) {
      const dt = Math.min(ctx.dt, 0.1), wantUp = st.headUp || st.tool === 'spatula' ? 1 : 0, run = st.on && !wantUp && up < 0.06; up = damp(up, wantUp, 5.5, dt); const e = up * up * (3 - 2 * up); head.rotation.x = -0.80 * e;
      // hız 1..8 → gezegen turu 0.6..2.6 tur/sn; takım ters yöne ~2.4 kat döner
      const target = run ? (0.45 + 0.27 * Math.max(0.5, st.speed)) * Math.PI * 2 : 0; w = damp(w, target, run ? 3.5 : 5, dt); th += w * dt; ps -= w * dt * 2.4; orbit.rotation.y = th; spinG.rotation.y = ps - th; kn = damp(kn, st.on ? st.speed : 0, 9, dt); knob.rotation.x = -2.2 + (Math.min(8, kn) / 8) * 4.4;
      phase += dt * w * 2; const shake = Math.min(1, w / 14) * (tier === 1 ? 0.0016 : tier === 4 ? 0.0002 : 0.0005); head.position.y = HY + Math.sin(phase * 3.1) * shake; vessel.group.position.x = Math.sin(phase * 2.3) * shake;
      if (w > 0.4 && st.tool !== 'spatula' && up < 0.15) { local.set(Math.cos(th) * OR, 0, -Math.sin(th) * OR); vessel.stir(Math.atan2(local.z, local.x), OR + 0.012 * Math.sin(ps * 0.5), Math.min(1, 0.25 + w / 18)); }
      if (st.tool === 'spatula' && st.on) { fold += dt * (1.6 + 0.35 * st.speed); vessel.stir(fold, 0.045 + 0.022 * Math.sin(fold * 0.37), 0.55); } // elle katlama
      const u = vessel.uniforms, stick = vessel.style.stiff * smooth(0.15, 0.6, u.uHomog.value) * (vessel.style.total > 20 ? 1 : 0), hookBall = st.tool === 'hook'; cling.visible = stick > 0.22 && st.tool !== 'spatula' && !hookBall; if (cling.visible) { const wh = st.tool === 'whisk'; (ballU.uBall.value as THREE.Vector4).set(0.035, 0.35 + 0.45 * u.uAir.value, 0, 0); cling.position.set(0, -TY + (wh ? 0.026 : 0.030), 0); const k = 0.65 + 0.35 * stick; if (wh) cling.scale.set(k, 0.9 * k, k); else cling.scale.set(k, 0.8 * k, 0.26 * k); }
      vessel.update(ctx);
    },
  };
}
