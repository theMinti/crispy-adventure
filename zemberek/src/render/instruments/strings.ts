// Keman ailesi: gerçek kontur, kubbeli kapak, f delikleri, eşik, tuşe, salyangoz; yaylar (özgün).
import * as THREE from 'three';
import type { V3 } from '../../core/instruments';
import { GeoBuilder } from '../shared/geo';
import { Tris, lathe, tube } from './curves';
import type { Hold } from './holds';
import { M, cog, loft, planks, put, putAt, windKey } from './parts';

interface Spec {
  L: number; rib: number; arch: number; nut: number; fb: number; bridge: number; bz: number; nz: number; w0: number; w1: number; scroll: number; str: number; n: [number, number, number];
  bass?: boolean; hi: number; lo: number; back: number;
}
const S: Record<'vln' | 'vla' | 'vc' | 'cb', Spec> = {
  vln: { L: 0.356, rib: 0.031, arch: 0.015, nut: 0.486, fb: 0.222, bridge: 0.161, bz: 0.049, nz: 0.013, w0: 0.043, w1: 0.025, scroll: 0.0125, str: 0.0009, n: [8, 6, 7], hi: 0xcc6a1e, lo: 0x5a1a07, back: 0x8a3510 },
  vla: { L: 0.356, rib: 0.034, arch: 0.016, nut: 0.482, fb: 0.224, bridge: 0.161, bz: 0.049, nz: 0.013, w0: 0.044, w1: 0.026, scroll: 0.0125, str: 0.0011, n: [8, 6, 7], hi: 0xb5611f, lo: 0x43160a, back: 0x702e10 },
  vc: { L: 0.755, rib: 0.115, arch: 0.026, nut: 1.03, fb: 0.455, bridge: 0.352, bz: 0.116, nz: 0.028, w0: 0.066, w1: 0.036, scroll: 0.024, str: 0.0017, n: [11, 8, 10], hi: 0xbf5c1c, lo: 0x4e1507, back: 0x7c2f10 },
  cb: { L: 1.11, rib: 0.185, arch: 0.036, nut: 1.54, fb: 0.7, bridge: 0.5, bz: 0.182, nz: 0.036, w0: 0.094, w1: 0.05, scroll: 0.032, str: 0.0026, n: [11, 8, 11], bass: true, hi: 0x9c4f1e, lo: 0x331006, back: 0x5c2611 },
};
const spline = (p: [number, number][], n: number): [number, number][] => { const c = new THREE.CatmullRomCurve3(p.map(q => new THREE.Vector3(q[0], q[1], 0)), false, 'centripetal'); return Array.from({ length: n }, (_, i) => { const v = c.getPoint(i / n); return [v.x, v.y]; }); };
/** Yarım kontur (gövde boyu = 1): alt gövde, bel, üst gövde; köşeler sivri */
function outline(s: Spec): [number, number][] {
  const lo: [number, number][] = [[0, 0], [0.13, 0.01], [0.232, 0.065], [0.284, 0.145], [0.291, 0.215], [0.268, 0.285], [0.243, 0.33], [0.266, 0.362]];
  const mid: [number, number][] = [[0.266, 0.362], [0.205, 0.388], [0.166, 0.445], [0.156, 0.51], [0.168, 0.572], [0.222, 0.63]];
  const up: [number, number][] = s.bass ? [[0.222, 0.63], [0.2, 0.662], [0.212, 0.72], [0.222, 0.775], [0.196, 0.845], [0.13, 0.905], [0.076, 0.95], [0.045, 0.992], [0, 1]] : [[0.222, 0.63], [0.201, 0.66], [0.217, 0.72], [0.236, 0.795], [0.225, 0.87], [0.168, 0.947], [0.085, 0.988], [0, 1]];
  const h = [...spline(lo, s.n[0]), ...spline(mid, s.n[1]), ...spline(up, s.n[2])], all: [number, number][] = [...h, [0, 1]];
  for (let i = h.length - 1; i > 0; i--) all.push([-h[i][0], h[i][1]]);
  return all.map(([x, y]) => [x * s.L, y * s.L]);                // saat yönünün tersine (x>0 yukarı çıkar)
}
/** Kubbe: t=1 kenar → 0 orta. [t, yükseklik oranı] */
const TOP: [number, number][] = [[1, 0], [0.92, -0.06], [0.7, 0.55], [0.4, 0.92], [0, 1]], BACK: [number, number][] = [[1, 0], [0.72, 0.6], [0, 1]];

export function buildViol(kind: keyof typeof S, k: number, h: Hold): GeoBuilder {
  const s = S[kind], g = new GeoBuilder(); g.m.copy(h.m).scale(new THREE.Vector3(k, k, k)); const O = outline(s), n = O.length, yc = s.L * 0.5, big = kind === 'vc' || kind === 'cb';
  const cHi = new THREE.Color(s.hi), cLo = new THREE.Color(s.lo), cB = new THREE.Color(s.back), th = s.L * 0.011;
  const pt = (i: number, t: number, z: number) => { const o = O[(i + n) % n]; return new THREE.Vector3(o[0] * t, yc + (o[1] - yc) * t, z); };
  // kubbeli kapaklar: ışınsal halkalar, yumuşak normal sonlu farkla
  const plate = (pr: [number, number][], z0: number, sg: 1 | -1, hi: THREE.Color, lo: THREE.Color) => {
    const t = new Tris(), R = pr.map(([tt, a]) => Array.from({ length: n }, (_, i) => pt(i, tt, z0 + sg * a * s.arch))), C = pr.map(([tt]) => lo.clone().lerp(hi, Math.pow(1 - tt, 0.55) * 1.0));
    const N = R.map((r, q) => r.map((p, i) => { const a = R[Math.max(0, q - 1)][i], b = R[Math.min(R.length - 1, q + 1)][i]; const u = new THREE.Vector3().subVectors(b, a), sl = -(b.z - a.z) / Math.max(1e-5, Math.hypot(u.x, u.y)); const nn = new THREE.Vector3(u.x, u.y, 0); if (nn.lengthSq() < 1e-10) nn.set(0, 0, 0); else nn.normalize(); return new THREE.Vector3(nn.x * sl, nn.y * sl, 1).setZ(sg).normalize(); }));
    const last = R.length - 1; N[last].forEach(v => v.set(0, 0, sg));
    for (let q = 0; q < last; q++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, A = R[q][i], B = R[q][j], D = R[q + 1][j], E = R[q + 1][i], f = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, na: THREE.Vector3, nb: THREE.Vector3, nd: THREE.Vector3, ca: THREE.Color, cb: THREE.Color, cd: THREE.Color) => sg > 0 ? t.tri(a, b, d, na, nb, nd, ca, cb, cd) : t.tri(a, d, b, na, nd, nb, ca, cd, cb);
      f(A, B, D, N[q][i], N[q][j], N[q + 1][j], C[q], C[q], C[q + 1]); if (q < last - 1) f(A, D, E, N[q][i], N[q + 1][j], N[q + 1][i], C[q], C[q + 1], C[q + 1]);
    }
    return t.geo();
  };
  const wood = { rough: 0.26, metal: 0, paint: 0.32 }; put(g, plate(TOP, 0, 1, cHi, cLo), wood); put(g, plate(BACK, -s.rib, -1, cB, cLo), wood);
  // yan duvar + kapak kenarı
  const band = (t0: number, z0: number, z1: number) => { const t = new Tris(), nr = (i: number) => { const a = pt(i - 1, 1, 0), b = pt(i + 1, 1, 0); return new THREE.Vector3(b.y - a.y, a.x - b.x, 0).normalize(); }; for (let i = 0; i < n; i++) t.quad(pt(i, t0, z0), pt(i + 1, t0, z0), pt(i + 1, t0, z1), pt(i, t0, z1), nr(i), nr(i + 1), nr(i + 1), nr(i)); return t.geo(); };
  put(g, band(0.955, -s.rib, -th), { ...wood, c: s.back }); put(g, band(1, -th, 0), { ...wood, c: s.lo }); if (big) put(g, band(1, -s.rib, -s.rib + th), { ...wood, c: s.lo });
  // noktanın kapak yüksekliği (halkalarla aynı doğrusal ara değer)
  const zAt = (x: number, y: number) => {
    const dy = y - yc; let best = 0.5; for (let i = 0; i < n; i++) { const a = O[i], b = O[(i + 1) % n], ax = a[0], ay = a[1] - yc, ex = b[0] - ax, ey = b[1] - yc - ay, d = x * ey - dy * ex; if (Math.abs(d) < 1e-9) continue; const u = (ax * ey - ay * ex) / d, v = (ax * dy - ay * x) / d; if (u > 0 && v >= -1e-6 && v <= 1 + 1e-6) { best = 1 / u; break; } }
    for (let i = 0; i < TOP.length - 1; i++) if (best >= TOP[i + 1][0]) { const [t0, a0] = TOP[i], [t1, a1] = TOP[i + 1]; return s.arch * (a0 + (a1 - a0) * (t0 - best) / (t0 - t1)); } return s.arch;
  };
  // f delikleri
  for (const sd of [1, -1]) {
    const F = spline([[0.066, 0.538], [0.084, 0.562], [0.101, 0.54], [0.1, 0.47], [0.104, 0.4], [0.12, 0.362], [0.142, 0.382]], big ? 10 : 8), t = new Tris(), off = 0.0012 * (big ? 2 : 1); F.push([0.142, 0.382]);
    const W = (i: number) => 0.0045 + 0.0062 * Math.sin(Math.PI * i / (F.length - 1)), Q = F.map((p, i) => { const a = F[Math.max(0, i - 1)], b = F[Math.min(F.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l; return [1, -1].map(e => { const x = sd * (p[0] + nx * W(i) * e) * s.L, y = (p[1] + ny * W(i) * e) * s.L; return new THREE.Vector3(x, y, zAt(x, y) + off); }); });
    for (let i = 0; i < Q.length - 1; i++) sd > 0 ? t.quad(Q[i][1], Q[i][0], Q[i + 1][0], Q[i + 1][1]) : t.quad(Q[i][0], Q[i][1], Q[i + 1][1], Q[i + 1][0]);
    for (const [ex, ey, r] of [[0.071, 0.535, 0.0125], [0.136, 0.387, 0.0155]]) { const m = 6, c = new THREE.Vector3(sd * ex * s.L, ey * s.L, 0); c.z = zAt(c.x, c.y) + off * 1.2; const V = Array.from({ length: m }, (_, i) => { const a = i / m * Math.PI * 2, x = c.x + Math.cos(a) * r * s.L, y = c.y + Math.sin(a) * r * s.L; return new THREE.Vector3(x, y, zAt(x, y) + off * 1.2); }); V.forEach((v, i) => t.tri(c, v, V[(i + 1) % m])); }
    put(g, t.geo(), M.dark);
  }
  // sap, tuşe, salyangoz kutusu
  const w = s.w1, fz = (y: number) => s.nz + (s.bz * 0.62 - s.nz) * (s.nut - y) / (s.nut - s.fb), fbT = w * 0.2;
  const neck = (y: number, ww: number, z: number, d: number): V3[] => [[-ww * 0.5, y, z], [ww * 0.5, y, z], [ww * 0.36, y, z - d * 0.7], [0, y, z - d], [-ww * 0.36, y, z - d * 0.7]];
  const nk = { ...wood, c: s.back, paint: 0.2 };
  put(g, loft([neck(s.L * 0.985, w * 1.3, fz(s.L) - fbT, s.rib * 0.95 + fz(s.L)), neck(s.L * 1.03, w * 1.2, fz(s.L * 1.03) - fbT, w * 0.95), neck(s.nut, w, s.nz - fbT, w * 0.8)].map(q => q.reverse())), nk);
  const fbS = (y: number, ww: number): V3[] => { const z = fz(y); return [[-ww / 2, y, z - fbT], [-ww / 2, y, z - ww * 0.12], [-ww * 0.2, y, z], [ww * 0.2, y, z], [ww / 2, y, z - ww * 0.12], [ww / 2, y, z - fbT]]; };
  put(g, loft([fbS(s.fb, s.w0), fbS(s.nut, w)]), M.ebony); g.box(w, w * 0.12, w * 0.3, 0, s.nut + w * 0.06, s.nz - w * 0.05, M.ivory);
  const q = s.scroll, yP = s.nut + q * 0.2, pl = q * 5.2, tilt = -0.32;
  put(g, loft([[-w * 0.46, w * 0.46, 0, 0.008], [-w * 0.42, w * 0.42, 0.5, 0.1], [-w * 0.3, w * 0.3, 1, 0.2]].map(([a, b, u]): V3[] => { const y = yP + pl * u, z = s.nz - fbT * 0.8 + pl * u * tilt, d = w * (0.95 - 0.25 * u); return [[a, y, z - d], [a, y, z], [b, y, z], [b, y, z - d]]; })), nk);
  // salyangoz: YZ düzleminde sarılan, ortaya doğru yana taşan boru
  const cy = yP + pl + q * 0.95, cz = s.nz + pl * tilt - q * 0.25, sp: V3[] = [], sr: number[] = [], turns = big ? 13 : 10;
  for (let i = 0; i <= turns; i++) { const a = -2.2 - i / turns * 8.6, r = q * 1.35 * Math.pow(1 - i / (turns + 2.2), 0.95); sp.push([0, cy - Math.sin(a) * -r, cz + Math.cos(a) * r]); sr.push(q * (0.55 - 0.22 * i / turns)); }
  put(g, tube(sp, sr, { seg: 5, sub: 1, caps: true, up: [1, 0, 0], flat: 1 }).applyMatrix4(new THREE.Matrix4().makeScale(1.45, 1, 1)), nk);
  for (const sd of big ? [1, -1] : [1]) cog(g, [sd * q * 0.45, cy, cz], [sd, 0, 0], q * 0.72, big ? 8 : 6, q * 0.42);
  put(g, tube([[-q * 0.9, cy, cz], [q * 0.9, cy, cz]], q * 0.22, { seg: 5, poly: true, caps: true }), M.brass);
  // burgular
  for (let i = 0; i < 4; i++) { const sd = i % 2 ? 1 : -1, y = yP + pl * (0.17 + i * 0.2), z = s.nz - fbT + (y - yP) * tilt - w * 0.32, m = kind === 'cb' ? M.brass : M.ebony; put(g, tube([[-sd * w * 0.4, y, z], [sd * w * 1.15, y, z]], q * 0.2, { seg: 4, poly: true }), m); g.box(q * 0.95, q * 1.0, q * 0.34, sd * (w * 1.15 + q * 0.35), y, z, m); if (kind === 'cb') cog(g, [sd * w * 0.62, y, z - q * 0.1], [sd, 0, 0], q * 0.75, 7, q * 0.2); }
  // eşik
  { const bw = s.w0 * 0.98, z0 = zAt(bw * 0.45, s.bridge) - 0.001, H = s.bz - z0, P: [number, number][] = [[-0.5, 0], [-0.5, 0.12], [-0.38, 0.34], [-0.46, 0.55], [-0.4, 0.88], [0, 1], [0.4, 0.88], [0.46, 0.55], [0.38, 0.34], [0.5, 0.12], [0.5, 0], [0.26, 0], [0.16, 0.24], [-0.16, 0.24], [-0.26, 0]]; g.push(0, s.bridge, z0, 0, Math.PI / 2); g.extrude(P.map(([x, y]): [number, number] => [x * bw, y * H]).reverse(), s.L * 0.011, 0, 0, 0, { c: 0xe8c48c, rough: 0.5, metal: 0, paint: 0.2 }); g.pop(); }
  // kuyruk, teller
  const t0 = s.L * 0.035, t1 = s.bridge * 0.72, tz = (u: number) => zAt(0, t0) + s.arch * 0.5 + (s.bz * 0.74 - zAt(0, t0) - s.arch * 0.5) * u; put(g, planks([[t0, s.w0 * 0.38, tz(0) - fbT * 0.7, tz(0)], [t1, s.w0 * 0.92, tz(1) - fbT, tz(1)]]), M.ebony);
  for (let i = 0; i < 4; i++) { const u = i / 3 - 0.5, sx = s.w0 * 0.72, br: V3 = [u * sx, s.bridge, s.bz + s.L * 0.001 - Math.abs(u) * Math.abs(u) * s.bz * 0.16]; put(g, tube([[u * sx * 0.85, t1 - s.L * 0.01, tz(1) + 0.0005], br, [u * w * 0.72, s.nut, s.nz + s.L * 0.002], [u * w * 0.4, yP + pl * 0.3, s.nz - fbT + pl * 0.3 * tilt]], s.str * (1.5 - i * 0.22), { seg: 3, poly: true }), i < 2 ? { ...M.brass, c: 0xd9b26a } : M.silver); if (big) g.ball(s.w0 * 0.05, 0, u * sx * 0.85, t1 - s.L * 0.02, tz(1) + s.w0 * 0.04, M.brass); }
  if (!big) { // çenelik ve kuyruk düğmesi yerine minik kurma kolu
    g.add(lathe([[0.62, 0], [1, 0.35], [0.9, 0.62], [0.5, 0.4], [0, 0.34]], 9), -0.046, 0.034, 0.0015, { ...M.ebony, rx: Math.PI / 2, sx: 0.034, sy: 0.02, sz: 0.026 });
  } else { // pike: yere kadar pirinç mil
    const o = new THREE.Vector3().setFromMatrixPosition(h.m).y, ay = h.m.elements[5], len = o / ay / k, r = s.L * 0.0085;
    putAt(g, lathe([[r * 2.6, -0.004], [r * 2.9, s.L * 0.018], [r * 1.5, s.L * 0.03], [r * 1.9, s.L * 0.045], [r, s.L * 0.055], [r, len * 0.55], [r * 1.9, len * 0.58], [r * 1.9, len * 0.63], [r * 0.8, len * 0.66], [r * 0.7, len * 0.95], [0, len]], 8), [0, 0, -s.rib * 0.5], [0, -1, 0], M.brass);
    cog(g, [0, -s.L * 0.052, -s.rib * 0.5], [0, -1, 0], r * 3.4, 10, r * 0.9); windKey(g, [0, -len * 0.605, -s.rib * 0.5], [0, 0, 1], s.L * 0.045);
  }
  return g;
}

/** Yay: köken bilek, +X uca; kıllar y=0 çizgisinden geçer. Kıl yönü en kısa dönüşten sonra tele bakacak biçimde yuvarlanır. */
export function buildBow(h: Hold, kind: keyof typeof S): { geo: THREE.BufferGeometry; length: number } {
  const L = { vln: 0.7, vla: 0.7, vc: 0.68, cb: 0.64 }[kind], f = { vln: 1, vla: 1.08, vc: 1.35, cb: 1.7 }[kind], g = new GeoBuilder(); const mo = h.motion; if (mo.kind !== 'bow') throw new Error('yay');
  const n = new THREE.Vector3().setFromMatrixColumn(h.m, 2), d = new THREE.Vector3(...mo.dir), qi = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d).invert(), Y = n.addScaledVector(d, -n.dot(d)).normalize().applyQuaternion(qi), X = new THREE.Vector3(1, 0, 0);
  g.m.makeBasis(X, Y, new THREE.Vector3().crossVectors(X, Y)); const r = 0.0042 * f, top = 0.021 * f, x0 = 0.018, x1 = 0.03 + 0.06 * f, stick = kind === 'cb' ? 0x3a1d10 : 0x6b2c12;
  put(g, tube([[x0, top, 0], [L * 0.25, top * 0.8, 0], [L * 0.55, top * 0.56, 0], [L * 0.8, top * 0.62, 0], [L - 0.008, top * 0.95, 0]], [r, r, r * 0.92, r * 0.8, r * 0.65], { seg: 5, sub: 2 }), { c: stick, rough: 0.28, metal: 0, paint: 0.2 });
  g.box(x1 - 0.036, top * 0.86, 0.013 * f, (x1 + 0.036) / 2, top * 0.45, 0, M.ebony); g.ball(0.0035 * f, 0, (x1 + 0.036) / 2, top * 0.45, 0.0062 * f, M.ivory);
  putAt(g, lathe([[0, 0], [r * 1.35, 0.002], [r * 1.35, 0.016]], 6), [x0 - 0.008, top, 0], [1, 0, 0], M.silver); g.box(0.05, r * 2.5, r * 2.5, x1 + 0.012, top * 0.97, 0, { ...M.silver, sx: 0.8 });
  put(g, loft([[[L - 0.022, top * 0.72, -r], [L - 0.022, top * 0.72, r], [L - 0.012, top * 1.15, r], [L - 0.012, top * 1.15, -r]], [[L - 0.012, -0.001, -r], [L - 0.012, -0.001, r], [L + 0.002, 0.001, r], [L + 0.002, 0.001, -r]]]), M.ivory);
  g.box(L - 0.015 - x1, 0.0016, 0.009 * f, (L - 0.015 + x1) / 2, 0.0008, 0, { c: 0xf3ead6, rough: 0.7, metal: 0, paint: 0 });
  return { geo: g.build(), length: L };
}
