// Timpani, vurmalı, arp (özgün).
import * as THREE from 'three';
import type { V3 } from '../../core/instruments';
import { GeoBuilder, type PrimOpts } from '../shared/geo';
import { PAL } from '../shared/stage';
import { at, gear, lathe, tube } from './curves';
import { TIMPS, TIMP_R, TIMP_Y, type Hold } from './holds';
import { M, cog, loft, put, putAt, windKey } from './parts';
const rod = (g: GeoBuilder, a: V3, b: V3, r: number, m: PrimOpts, seg = 6) => put(g, tube([a, b], r, { seg, poly: true, caps: true }), m);

export function timpani(): GeoBuilder {
  const g = new GeoBuilder();
  for (const [deg, r] of TIMPS) {
    const a = deg * Math.PI / 180; g.push(Math.sin(a) * TIMP_R, 0, Math.cos(a) * TIMP_R, a); const Y = TIMP_Y, d = r * 1.18;
    putAt(g, lathe([[r * 0.1, Y - d], [r * 0.52, Y - d * 0.93], [r * 0.82, Y - d * 0.69], [r * 0.945, Y - d * 0.38], [r * 0.955, Y - 0.03]], 24), [0, 0, 0], [0, 1, 0], M.copper);
    putAt(g, lathe([[r * 0.95, Y - 0.035], [r * 1.02, Y - 0.034], [r * 1.02, Y + 0.002], [r * 0.965, Y + 0.004]], 24), [0, 0, 0], [0, 1, 0], M.brass);
    putAt(g, lathe([[r * 0.97, Y + 0.0005], [0, Y + 0.001]], 24), [0, 0, 0], [0, 1, 0], { c: 0xefe0c0, rough: 0.6, metal: 0, paint: 0 });
    for (let i = 0; i < 6; i++) { const b = (i + 0.5) / 6 * Math.PI * 2, s = Math.sin(b), c = Math.cos(b); rod(g, [s * r * 1.045, Y - 0.01, c * r * 1.045], [s * r * 1.03, Y - 0.13, c * r * 1.03], 0.0055, M.brass, 5); g.box(0.034, 0.011, 0.011, s * r * 1.05, Y + 0.004, c * r * 1.05, { ...M.brass, ry: b + Math.PI / 2 }); }
    for (let i = 0; i < 3; i++) { const b = i / 3 * Math.PI * 2 + Math.PI, s = Math.sin(b), c = Math.cos(b); put(g, tube([[s * r * 1.0, Y - 0.05, c * r * 1.0], [s * r * 1.06, Y - d * 0.6, c * r * 1.06], [s * r * 0.5, 0.15, c * r * 0.5], [s * r * 0.62, 0.035, c * r * 0.62]], [0.009, 0.011, 0.013, 0.012], { seg: 5, sub: 2 }), M.walnut); g.ball(0.026, 0, s * r * 0.62, 0.026, c * r * 0.62, M.brass); }
    putAt(g, lathe([[r * 0.52, 0.13], [r * 0.56, 0.135], [r * 0.56, 0.165], [r * 0.1, 0.185], [r * 0.1, Y - d]], 14), [0, 0, 0], [0, 1, 0], M.brassDk);
    // akort: dişli + kurma kolu oyuncu yanında
    g.push(r * 0.78, 0, -r * 0.78); rod(g, [0, Y - 0.12, 0], [0, Y + 0.02, 0], 0.005, M.brass, 5); cog(g, [0, Y - 0.03, 0], [0, 1, 0], 0.03, 10, 0.008); windKey(g, [0, Y + 0.02, 0], [0, 1, 0], 0.055); g.pop(); g.pop();
  }
  return g;
}
export function mallet(L: number, head: 'felt' | 'big' | 'wood', stick: PrimOpts = { c: PAL.lime, rough: 0.4, metal: 0, paint: 0.3 }): GeoBuilder {
  const g = new GeoBuilder(); put(g, tube([[-0.05, 0, 0], [L * 0.5, 0, 0], [L - 0.006, 0, 0]], [0.0065, 0.0052, 0.0042], { seg: 6, sub: 1, caps: true }), stick);
  if (head === 'wood') g.ball(0.0085, 1, L - 0.004, 0, 0, { ...stick, smooth: true }); else { const r = head === 'big' ? 0.027 : 0.021; putAt(g, lathe([[0, -r * 0.7], [r * 0.6, -r * 0.62], [r, -r * 0.2], [r, r * 0.25], [r * 0.6, r * 0.62], [0, r * 0.7]], 9), [L - r * 0.35, 0, 0], [1, 0, 0], M.felt); g.ball(0.007, 0, L + r * 0.35, 0, 0, M.brass); } return g;
}

/** Oyuncak davul: Y ekseni boyunca, alt derisi 0'da. Zikzak ip, boyalı kasnak */
function toyDrum(g: GeoBuilder, r: number, h: number, n: number, shell: number, rim: number, seg: number): void {
  putAt(g, lathe([[r * 0.97, h * 0.06], [r * 0.97, h * 0.94]], seg), [0, 0, 0], [0, 1, 0], { c: shell, rough: 0.32, metal: 0, paint: 0.12 });
  const e = h * 0.13; for (const y of [0, h - e]) putAt(g, lathe([[r * 0.95, y], [r * 1.03, y], [r * 1.03, y + e], [r * 0.95, y + e]], seg), [0, 0, 0], [0, 1, 0], { c: rim, rough: 0.35, metal: 0, paint: 0.25 });
  putAt(g, lathe([[r * 0.96, h - e * 0.25], [0, h - e * 0.25]], seg), [0, 0, 0], [0, 1, 0], { c: 0xf0e4ca, rough: 0.6, metal: 0, paint: 0 }); putAt(g, lathe([[0, e * 0.25], [r * 0.96, e * 0.25]], seg), [0, 0, 0], [0, 1, 0], { c: 0xf0e4ca, rough: 0.6, metal: 0, paint: 0 });
  const P: V3[] = Array.from({ length: n * 2 }, (_, i) => { const a = i / (n * 2) * Math.PI * 2; return [Math.sin(a) * r * 1.035, i % 2 ? h - e * 0.5 : e * 0.5, Math.cos(a) * r * 1.035]; }); put(g, tube(P, h * 0.011 + 0.0018, { seg: 4, poly: true, closed: true }), M.ivory);
}
export function percA(): GeoBuilder {
  const g = new GeoBuilder();
  // büyük davul: beşikte, derisi şefe bakar; ön yüzünde pirinç güneş dişlisi
  { const c: V3 = [-0.42, 0.8, 0.45], ax: V3 = [0.28, 0, 0.96], h = 0.3, r = 0.35; g.push(c[0], c[1], c[2], Math.atan2(ax[0], ax[2])); g.push(0, 0, -h / 2, 0, Math.PI / 2); toyDrum(g, r, h, 9, PAL.petrolLight, PAL.brass, 30); g.pop();
    put(g, gear(0.15, 18, 0.004).applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0, h / 2 - 0.007)), { ...M.brass, rough: 0.35 }); put(g, lathe([[0.075, 0], [0.07, 0.004], [0, 0.004]], 14).applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0, h / 2 - 0.003)), { c: PAL.plum, rough: 0.4, metal: 0, paint: 0 });
    for (const s of [-1, 1]) { put(g, tube([[s * 0.3, 0.02, -0.14], [s * 0.3, -0.35, -0.1], [s * 0.19, -0.6, -0.12], [s * 0.26, -0.78, -0.15]].map(p => p as V3), 0.014, { seg: 6, sub: 2, caps: true }), M.walnut); put(g, tube([[s * 0.3, 0.02, 0.14], [s * 0.3, -0.35, 0.1], [s * 0.19, -0.6, 0.12], [s * 0.26, -0.78, 0.15]].map(p => p as V3), 0.014, { seg: 6, sub: 2, caps: true }), M.walnut); rod(g, [s * 0.3, -0.35, -0.1], [s * 0.3, -0.35, 0.1], 0.012, M.walnut); }
    rod(g, [-0.2, -0.58, 0], [0.2, -0.58, 0], 0.012, M.walnut); windKey(g, [-0.365, 0.05, 0], [-1, 0, 0], 0.08); g.pop(); }
  // asma zil
  { const x = 0.36, z = 0.4, y = 1.085; putAt(g, lathe([[0, 0.028], [0.022, 0.026], [0.04, 0.012], [0.12, 0.003], [0.205, -0.012], [0.206, -0.0145], [0.12, -0.001], [0.04, 0.008], [0, 0.02]].reverse() as [number, number][], 30), [x, y, z], [0.05, 1, -0.16], { ...M.brass, c: 0xeab54d, rough: 0.2 });
    rod(g, [x, 0.08, z], [x, y + 0.06, z], 0.0075, M.brassDk); g.ball(0.013, 1, x, y + 0.05, z, M.felt); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; put(g, tube([[x, 0.3, z], [x + Math.sin(a) * 0.1, 0.18, z + Math.cos(a) * 0.1], [x + Math.sin(a) * 0.19, 0.008, z + Math.cos(a) * 0.19]], 0.008, { seg: 5, sub: 2 }), M.brassDk); } cog(g, [x, 0.62, z], [0, 1, 0], 0.03, 10, 0.012);
    // üçgen, aynı ayaktan çıkan kolda
    put(g, tube([[x, 0.64, z], [x - 0.08, 0.95, z + 0.05], [x - 0.12, 1.33, z + 0.07], [x - 0.2, 1.4, z + 0.07], [0.07, 1.385, 0.47]], 0.006, { seg: 5, sub: 3 }), M.brass); rod(g, [0.07, 1.385, 0.47], [0.07, 1.345, 0.47], 0.0015, M.ivory, 3);
    put(g, tube([[0.052, 1.195, 0.47], [0.0, 1.192, 0.47], [-0.014, 1.2, 0.47], [-0.01, 1.215, 0.47], [0.062, 1.34, 0.47], [0.07, 1.347, 0.47], [0.078, 1.34, 0.47], [0.15, 1.215, 0.47], [0.154, 1.2, 0.47], [0.14, 1.192, 0.47], [0.085, 1.192, 0.47]], 0.0062, { seg: 7, poly: true, caps: true }), M.silver); }
  return g;
}
export function percB(): GeoBuilder {
  const g = new GeoBuilder();
  // trampet
  g.push(-0.2, 0.75, 0.42, 0, 0.05); toyDrum(g, 0.175, 0.135, 8, PAL.plum, PAL.brass, 24); g.pop(); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, s = Math.sin(a), c = Math.cos(a); put(g, tube([[-0.2 + s * 0.18, 0.77, 0.42 + c * 0.18], [-0.2 + s * 0.17, 0.72, 0.42 + c * 0.17], [-0.2, 0.52, 0.42], [-0.2 - s * 0.19, 0.01, 0.42 - c * 0.19]], 0.0085, { seg: 5, sub: 2, caps: true }), M.brassDk); } cog(g, [-0.2, 0.52, 0.45], [0, 0, 1], 0.03, 10, 0.012);
  // glockenspiel: iki sıra çelik çubuk, ceviz kasa
  { const cx = 0.22, y = 0.9, z = 0.42, n = 13, W = 0.46; put(g, loft([[[cx - W / 2, y - 0.045, z - 0.13], [cx - W / 2, y - 0.045, z + 0.14], [cx - W / 2, y, z + 0.14], [cx - W / 2, y, z - 0.13]], [[cx + W / 2, y - 0.045, z - 0.17], [cx + W / 2, y - 0.045, z + 0.18], [cx + W / 2, y, z + 0.18], [cx + W / 2, y, z - 0.17]]]), M.walnut);
    for (let i = 0; i < n; i++) { const u = i / (n - 1), x = cx + W * (0.46 - 0.92 * u), l = 0.17 - 0.06 * u; g.box(W / n * 0.8, 0.009, l, x, y + 0.016, z - 0.05, M.silver); if (![2, 6, 9, 12].includes(i)) g.box(W / n * 0.7, 0.009, l * 0.8, x - W / n / 2, y + 0.034, z + 0.075, M.silver); }
    for (const s of [-1, 1]) { rod(g, [cx + s * 0.19, y - 0.04, z - 0.1], [cx - s * 0.2, 0.012, z - 0.12], 0.01, M.walnut); rod(g, [cx + s * 0.19, y - 0.04, z + 0.1], [cx - s * 0.2, 0.012, z + 0.12], 0.01, M.walnut); } rod(g, [cx, 0.44, z - 0.11], [cx, 0.44, z + 0.11], 0.007, M.brass); cog(g, [cx, 0.44, z + 0.11], [0, 0, 1], 0.036, 12, 0.012); }
  // çan boruları
  { const cx = 0.86, z = 0.22, W = 0.5, H = 1.62; for (const s of [-1, 1]) { putAt(g, lathe([[0.02, 0.04], [0.022, 0.1], [0.014, 0.14], [0.016, 0.8], [0.013, 1.45], [0.022, H - 0.04], [0.022, H + 0.01], [0.012, H + 0.03], [0.02, H + 0.055], [0, H + 0.075]], 9), [cx + s * W / 2, 0, z], [0, 1, 0], M.walnut); rod(g, [cx + s * W / 2, 0.04, z - 0.2], [cx + s * W / 2, 0.04, z + 0.2], 0.02, M.walnut); }
    rod(g, [cx - W / 2, H - 0.02, z], [cx + W / 2, H - 0.02, z], 0.014, M.brass, 8); rod(g, [cx - W / 2, 0.3, z], [cx + W / 2, 0.3, z], 0.01, M.walnut); for (let i = 0; i < 8; i++) { const x = cx - W * 0.41 + i * W * 0.117, l = 0.82 + (i / 7) * 0.4; rod(g, [x, H - 0.05, z + 0.012], [x, H - 0.05 - l, z + 0.012], 0.0165, { ...M.brass, c: 0xe9bd63 }, 10); }
    cog(g, [cx, H + 0.02, z - 0.012], [0, 0, 1], 0.062, 14, 0.02); cog(g, [cx + 0.09, H - 0.01, z - 0.008], [0, 0, 1], 0.036, 9, 0.014); }
  return g;
}

export function harp(h: Hold): GeoBuilder {
  const g = new GeoBuilder(); g.m.copy(h.m); const G = M.gilt, P = (w: number, y: number, o = 0): V3 => [-w, y, o];   // w = oyuncudan öne
  // ses kutusu: yarım yuvarlak, yukarı daralır
  const b0 = [0.03, 0.13], b1 = [-0.285, 1.18], ax = [b1[0] - b0[0], b1[1] - b0[1]], l = Math.hypot(ax[0], ax[1]), u = [ax[0] / l, ax[1] / l], back = [-u[1], u[0]];
  const sec = (t: number): V3[] => { const w = 0.095 - 0.052 * t, d = 0.095 - 0.045 * t, c = [b0[0] + ax[0] * t, b0[1] + ax[1] * t]; return Array.from({ length: 7 }, (_, i) => { const a = i / 6 * Math.PI; return P(c[0] + back[0] * Math.sin(a) * d, c[1] + back[1] * Math.sin(a) * d, Math.cos(a) * w); }); };
  put(g, loft([sec(0), sec(0.33), sec(0.66), sec(1)]), { ...M.maroon, c: 0x7d3a1c, rough: 0.3 });
  { const f = (t: number, k: number): V3 => P(b0[0] + ax[0] * t - back[0] * 0.002, b0[1] + ax[1] * t - back[1] * 0.002, k * (0.09 - 0.052 * t)); put(g, loft([[f(0, 1), f(0, -1), f(0, -1.0001), f(0, 1.0001)], [f(1, 1), f(1, -1), f(1, -1.0001), f(1, 1.0001)]]), { c: 0xdba45c, rough: 0.4, metal: 0, paint: 0.4 }); rod(g, P(b0[0] + 0.004, b0[1]), P(b1[0] + 0.004, b1[1]), 0.006, G, 5); }
  // boyun (harmonik eğri)
  const N: [number, number][] = [[-0.305, 1.17], [-0.29, 1.235], [-0.2, 1.235], [-0.08, 1.225], [0.05, 1.3], [0.16, 1.45], [0.24, 1.58], [0.315, 1.62]]; const nc = new THREE.CatmullRomCurve3(N.map(p => new THREE.Vector3(...P(p[0], p[1]))), false, 'centripetal');
  put(g, tube(N.map(p => P(p[0], p[1])), [0.026, 0.032, 0.03, 0.028, 0.029, 0.03, 0.032, 0.03], { seg: 8, sub: 3, caps: true, flat: 0.62, up: [0, 0, 1] }).applyMatrix4(new THREE.Matrix4()), { ...M.maroon, c: 0x7d3a1c, rough: 0.3 });
  // sütun: yivli, taçlı
  const cf = P(0.37, 0.12), ct = P(0.315, 1.6); const cl = Math.hypot(ct[0] - cf[0], ct[1] - cf[1]), cd: V3 = [ct[0] - cf[0], ct[1] - cf[1], 0]; const flute = lathe([[0.027, 0.2], [0.024, cl - 0.24]], 20); { const p = flute.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(x, z), k = Math.round(a / (Math.PI / 10)) % 2 ? 0.8 : 1.08; p.setX(i, x * k); p.setZ(i, z * k); } flute.computeVertexNormals(); }
  putAt(g, flute, cf, cd, G); putAt(g, lathe([[0.05, 0], [0.052, 0.03], [0.036, 0.05], [0.044, 0.085], [0.044, 0.1], [0.03, 0.12], [0.034, 0.16], [0.036, 0.185], [0.027, 0.205]], 12), cf, cd, G); putAt(g, lathe([[0.026, cl - 0.245], [0.036, cl - 0.225], [0.036, cl - 0.205], [0.027, cl - 0.19], [0.03, cl - 0.1], [0.046, cl - 0.02], [0.05, cl + 0.02], [0.042, cl + 0.035], [0.046, cl + 0.06], [0.03, cl + 0.075], [0.022, cl + 0.105], [0, cl + 0.12]], 12), cf, cd, G);
  cog(g, P(0.31, 1.625, 0.04), [0, 0, 1], 0.05, 14, 0.012, M.brass); cog(g, P(0.31, 1.625, -0.04), [0, 0, -1], 0.05, 14, 0.012, M.brass); windKey(g, P(0.31, 1.625, 0.05), [0, 0, 1], 0.075);
  // sütundan boyuna kıvrım süs
  for (const s of [-1, 1]) put(g, tube([P(0.325, 1.36, s * 0.012), P(0.29, 1.43, s * 0.012), P(0.235, 1.455, s * 0.012), P(0.225, 1.42, s * 0.012), P(0.252, 1.408, s * 0.012)], [0.007, 0.008, 0.007, 0.006, 0.005], { seg: 5, sub: 3, caps: true }), G);
  // kaide + pedallar
  put(g, loft([[P(-0.07, 0.035, -0.12), P(-0.07, 0.035, 0.12), P(-0.05, 0.13, 0.1), P(-0.05, 0.13, -0.1)], [P(0.41, 0.035, -0.075), P(0.41, 0.035, 0.075), P(0.4, 0.13, 0.06), P(0.4, 0.13, -0.06)]]), G); for (const [w, z] of [[-0.04, 0.1], [-0.04, -0.1], [0.38, 0.06], [0.38, -0.06]]) g.ball(0.022, 1, -w, 0.022, z, { ...G, smooth: true });
  for (let i = 0; i < 7; i++) { const z = -0.09 + i * 0.03; put(g, tube([P(-0.06, 0.085, z), P(-0.11, 0.08, z * 1.15), P(-0.135, 0.06, z * 1.2)], 0.005, { seg: 4, sub: 1, caps: true }), M.brass); }
  // teller: do kırmızı, fa mürekkep; altta ses tahtası, üstte boyun
  const n = 34; for (let i = 0; i < n; i++) { const t = i / (n - 1), s = 0.05 + 0.86 * t, lo = P(b0[0] + ax[0] * s, b0[1] + ax[1] * s, 0), hi = nc.getPoint(0.94 - 0.76 * t); hi.y -= 0.012; const k = i % 7, r = 0.0017 - 0.0008 * t; put(g, tube([lo, [hi.x, hi.y, 0]], r, { seg: 3, poly: true }), k === 0 ? { c: 0xd4422e, rough: 0.5, metal: 0, paint: 0 } : k === 3 ? { c: 0x2c3f5a, rough: 0.5, metal: 0, paint: 0 } : i < 10 ? M.brass : { c: 0xf2e6cc, rough: 0.5, metal: 0, paint: 0 }); if (i % 2 === 0) g.box(0.006, 0.014, 0.01, hi.x, hi.y + 0.008, 0.02, M.brass); }
  void at; return g;
}
