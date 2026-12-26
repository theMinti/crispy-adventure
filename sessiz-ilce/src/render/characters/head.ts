// Baş: yüz yüzeyi (burun, kaş kemeri, göz çukuru, elmacık, çene), kulak, 8 saç stili, sakal ve şapkalar. Göz/dudak/kaş boyası shader'da, bağlama konumundan.
import { B } from './rig';
import { CL, MK, Mb, type MatO, type P3, type W } from './mesh';

const PI = Math.PI, G = (x: number, s: number) => Math.exp(-(x / s) * (x / s)), cl = (x: number, a = 0, b = 1) => x < a ? a : x > b ? b : x, ss = (a: number, b: number, x: number) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** y, ön x, arka x, yarı genişlik */
const PROF = [
  [1.505, 0.062, -0.030, 0.026], [1.515, 0.078, -0.040, 0.036], [1.528, 0.089, -0.052, 0.046], [1.545, 0.090, -0.068, 0.054], [1.565, 0.0905, -0.082, 0.0595], [1.59, 0.0905, -0.094, 0.065],
  [1.615, 0.090, -0.101, 0.0695], [1.637, 0.0875, -0.104, 0.0715], [1.66, 0.0905, -0.105, 0.0735], [1.685, 0.0875, -0.102, 0.0745], [1.708, 0.076, -0.093, 0.0705], [1.727, 0.058, -0.078, 0.060], [1.741, 0.034, -0.056, 0.043], [1.750, 0.004, -0.024, 0.014],
];
function prof(y: number): [number, number, number] { let i = 0; while (i < PROF.length - 2 && y > PROF[i + 1][0]) i++; const a = PROF[i], b = PROF[i + 1], t = cl((y - a[0]) / (b[0] - a[0])); return [mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3], b[3], t)]; }
/** Baş yüzeyi: a=0 öne bakar, +π/2 sağ (+Z). */
export function headSurf(a: number, y: number, out = 0): P3 {
  const [f, k, w] = prof(y), c0 = -0.012, c = Math.cos(a), s = Math.sin(a), e = 0.88, u = Math.sign(c) * Math.abs(c) ** e, v = Math.sign(s) * Math.abs(s) ** e; let x = c0 + (c > 0 ? u * (f - c0) : u * (c0 - k)), z = v * w;
  if (c > 0) {
    const nose = y > 1.583 && y < 1.655 ? (y < 1.597 ? ss(1.583, 1.597, y) : 1 - 0.86 * ss(1.597, 1.652, y)) * (1 - ss(1.648, 1.656, y)) : 0;
    x += 0.026 * nose * G(z, y < 1.606 ? 0.0135 : 0.0088) + 0.005 * G(y - 1.658, 0.009) * G(Math.abs(z) - 0.026, 0.026) - 0.009 * G(y - 1.637, 0.012) * G(Math.abs(z) - 0.031, 0.0135);
    x += 0.0045 * G(y - 1.565, 0.0095) * G(z, 0.022) + 0.006 * G(y - 1.527, 0.011) * G(z, 0.02) - 0.004 * G(y - 1.546, 0.006) * G(z, 0.03); z += Math.sign(z) * 0.004 * G(y - 1.611, 0.013) * G(Math.abs(z) - 0.055, 0.02);
  }
  if (out) { const dx = x + 0.008, dy = (y - 1.64) * 0.9, l = Math.hypot(dx, dy, z) || 1; return [x + dx / l * out, y + dy / l * out, z + z / l * out]; }
  return [x, y, z];
}
const wrapA = (u: number) => PI * (0.52 * u + 0.48 * u * u * u);           // öne sık, arkaya seyrek
export function headW(x: number, y: number): W { if (y < 1.5667 && x > -0.045) return [B.head, B.jaw, ss(-0.045, 0.03, x)]; if (y < 1.55 && x <= -0.03) return [B.head, B.neck, 0.35 * ss(1.55, 1.51, y)]; return [B.head, 0, 0]; }

export function head(b: Mb, q: number): void {
  const nu = q ? 36 : 18, ys = q ? [1.507, 1.515, 1.525, 1.535, 1.546, 1.556, 1.5645, 1.5685, 1.576, 1.584, 1.59, 1.598, 1.607, 1.618, 1.628, 1.637, 1.647, 1.658, 1.67, 1.688, 1.707, 1.725, 1.738, 1.7485] : [1.509, 1.527, 1.548, 1.5645, 1.5685, 1.583, 1.597, 1.615, 1.637, 1.659, 1.69, 1.722, 1.746];
  b.set({ cls: CL.skin, rough: 0.62, crease: 80 });
  b.grid(nu, ys.length - 1, (i, j) => headSurf(wrapA(i / nu * 2 - 1), ys[j]), { wrap: true, inner: p => [-0.01, p[1] < 1.54 ? 1.56 : p[1] > 1.7 ? 1.68 : p[1], 0], wf: (_i, _j, p) => headW(p[0], p[1]), col: (x, y) => 1 - 0.3 * ss(1.53, 1.505, y) });
  const top = ys[ys.length - 1]; for (let i = 0; i < nu; i++) { const a = headSurf(wrapA(i / nu * 2 - 1), top), c = headSurf(wrapA((i + 1) / nu * 2 - 1), top); b.tri([-0.01, 1.751, 0], c, a, b.def, [B.head, 0, 0], [B.head, 0, 0], [B.head, 0, 0]); }
  b.on(B.head); for (const s of [-1, 1]) { b.loft([{ p: [-0.004, 1.592, 0.068 * s], r: [0.007, 0.007] }, { p: [-0.008, 1.606, 0.077 * s], r: [0.013, 0.008] }, { p: [-0.015, 1.628, 0.082 * s], r: [0.019, 0.007] }, { p: [-0.018, 1.645, 0.08 * s], r: [0.015, 0.006] }, { p: [-0.016, 1.653, 0.074 * s], r: [0.007, 0.005] }], q ? 9 : 5, { capB: true, k: 0.93 }); }
  // boyun
  const n = (y: number): W => y > 1.52 ? [B.neck, B.head, ss(1.52, 1.57, y) * 0.8] : [B.neck, B.chest, 1 - ss(1.445, 1.49, y)];
  b.loft([1.42, 1.455, 1.49, 1.525, 1.565].map((y, i) => ({ p: [[-0.012, -0.012, -0.008, -0.012, -0.022][i], y, 0] as P3, r: [[0.066, 0.06, 0.054, 0.053, 0.056][i], [0.075, 0.063, 0.054, 0.052, 0.052][i]] as [number, number], w: n(y) })), q ? 16 : 8, { k: 0.86 });
}

/** saç alt çizgisi (şakak, kulak üstü, ense) */
const hairLine = (a: number, front = 1.712, nape = 1.548) => { const t = Math.abs(a); return t < 0.75 ? front : t < 1.2 ? mix(front, 1.668, ss(0.75, 1.15, t)) : t < 1.5 ? mix(1.668, 1.615, ss(1.2, 1.34, t)) : t < 1.62 ? mix(1.615, 1.664, ss(1.5, 1.6, t)) : t < 2.05 ? 1.664 : mix(1.664, nape, ss(2.02, 2.3, t)); };
interface Shell { th: (a: number, v: number) => number; front?: number; nape?: number; nu?: number; nv?: number; shift?: (a: number, v: number) => P3; jit?: number; o?: MatO }
function shell(b: Mb, q: number, s: Shell): void {
  const nu = s.nu ?? (q ? 40 : 20), nv = s.nv ?? (q ? 9 : 5), ang = (i: number) => (i / nu * 2 - 1) * PI, J: number[] = []; for (let i = 0; i < (nu + 1) * (nv + 2); i++) J.push(b.rnd() - 0.5);
  b.grid(nu, nv, (i, j) => { const a = ang(i % nu), v = j / nv, y0 = hairLine(a, s.front, s.nape), y = mix(y0, 1.7495, v ** 0.8), jj = J[(i % nu) * (nv + 1) + j] * (s.jit ?? 0.004) * (j ? 1 : 0.3), t = s.th(a, v) + jj, p = headSurf(a, y, t), d = s.shift?.(a, v); return d ? [p[0] + d[0], p[1] + d[1], p[2] + d[2]] : p; }, { wrap: true, inner: () => [-0.01, 1.65, 0], col: (_x, y) => 0.72 + 0.28 * ss(1.6, 1.73, y), ...s.o });
  // tepe kapağı
  const a0 = headSurf(0, 1.7495, s.th(0, 1)), c: P3 = [-0.012, a0[1] + 0.002, 0], dd = s.shift?.(0, 1); if (dd) { c[0] += dd[0]; c[1] += dd[1]; } const J2 = (i: number) => { const a = ang(i % nu), jj = J[(i % nu) * (nv + 1) + nv] * (s.jit ?? 0.004), p = headSurf(a, 1.7495, s.th(a, 1) + jj), d = s.shift?.(a, 1); return (d ? [p[0] + d[0], p[1] + d[1], p[2] + d[2]] : p) as P3; };
  for (let i = 0; i < nu; i++) b.tri(c, J2(i + 1), J2(i), { ...b.def, ...s.o });
}
const edge = (v: number, a = 0.16) => ss(0, a, v);
/** Saç. hat: altında kabarık saç ezilir */
export function hair(b: Mb, style: number, q: number, hat = false): void {
  b.set({ cls: CL.hair, rough: 0.58, crease: 48 }).on(B.head); const h = hat ? 0.4 : 1;
  const wave = (a: number, n: number, p = 0) => 0.5 + 0.5 * Math.sin(a * n + p);
  switch (style) {
    case 0: return;
    case 1: shell(b, q, { th: (_a, v) => 0.002 + 0.0085 * h * edge(v), jit: 0.003 }); return;
    case 2: shell(b, q, { front: 1.708, th: (a, v) => 0.002 + (hat ? 0.006 : mix(0.007, 0.024 + 0.006 * wave(a, 9), ss(0.35, 0.85, v)) * (a < -0.1 && a > -1.5 ? 0.72 : 1)) * edge(v), shift: (a, v) => hat ? [0, 0, 0] : [0.012 * G(a, 0.7) * ss(0.1, 0.4, v) * (1 - v * 0.5), 0.008 * G(a - 0.3, 0.6) * v, 0.006 * v], jit: 0.006 }); return;
    case 3: shell(b, q, { front: 1.716, nape: 1.52, th: (a, v) => 0.002 + h * (0.013 + 0.007 * wave(a, 13) + 0.012 * G(Math.abs(a) - PI, 0.8) * (1 - v)) * edge(v, 0.12), shift: (_a, v) => [-0.007 * v * h, 0.006 * v * h, 0], jit: 0.004 }); return;
    case 4: case 5: case 6: {
      const tight = style !== 4; shell(b, q, { front: 1.71, th: (a, v) => 0.003 + (hat ? 0.006 : tight ? 0.008 : 0.013 + 0.003 * wave(a, 17)) * edge(v, 0.1), jit: 0.003 });
      if (style === 4) { // omuza inen perde: şakaktan enseye
        const nu = q ? 26 : 10, nv = q ? 7 : 3, a0 = 1.18, J: number[] = []; for (let i = 0; i < 400; i++) J.push(b.rnd() - 0.5);
        for (const inn of [0, 1]) b.grid(nu, nv, (i, j) => { const a = a0 + (2 * PI - 2 * a0) * i / nu, v = j / nv, aa = a > PI ? a - 2 * PI : a, len = 1.41 + 0.02 * Math.cos(aa * 2) + J[i] * 0.03, y = mix(1.69, len, v), hs = headSurf(aa, Math.max(1.6, y), 0.017 + 0.004 * wave(a, 15) + J[(i * 7 + j) % 400] * 0.004), bk = Math.max(0, -Math.cos(aa)), k = ss(1.62, 1.44, y); return [hs[0] - bk * 0.012 * k - inn * Math.cos(aa) * 0.006 + 0.012 * k * (1 - bk), y, hs[2] * (1 + 0.1 * k) - inn * Math.sin(aa) * 0.006]; }, { inner: () => [-0.02, 1.55, 0], flip: false, wf: (_i, _j, p) => [B.head, B.chest, 0.55 * ss(1.54, 1.42, p[1])], k: inn ? 0.45 : 1, col: (_x, y) => 0.7 + 0.3 * ss(1.42, 1.68, y) });
      } else if (style === 5) { const R = [[-0.108, 1.705, 0.017], [-0.137, 1.7, 0.024], [-0.155, 1.67, 0.027], [-0.158, 1.62, 0.026], [-0.15, 1.56, 0.022], [-0.143, 1.51, 0.015], [-0.14, 1.475, 0.005]]; b.loft(R.slice(1).map(r => ({ p: [r[0], r[1], 0] as P3, r: [r[2] * 0.8, r[2]] as [number, number], w: [B.head, B.chest, 0.5 * ss(1.6, 1.48, r[1])] as W })), q ? 10 : 6, { capA: true, capB: true, jit: 0.08 }); b.beam([-0.1, 1.705, 0], [-0.14, 1.698, 0], 0.013, 0.018, 7, { k: 0.8 }); }
      else { b.ball(0.036, -0.112, 1.712, 0, { sx: 0.85, jit: 0.07, det: q ? 2 : 1 }); b.ball(0.022, -0.118, 1.722, 0.012, { jit: 0.1 }); }
      return;
    }
    default: shell(b, q, { front: 1.704, nape: 1.545, th: (a, v) => 0.003 + (hat ? 0.007 : 0.03 + 0.007 * wave(a, 11, v * 9) * wave(a, 5, -v * 13)) * edge(v, 0.22), jit: hat ? 0.004 : 0.012, o: { crease: 34 } });
  }
}
export function beard(b: Mb, kind: number, q: number): void {
  b.set({ cls: CL.hair, rough: 0.7, crease: 50 }); const wf = (_i: number, _j: number, p: P3) => headW(p[0] - 0.01, p[1]);
  if (kind === 2 || kind >= 3) { const n = q ? 12 : 6; b.grid(n, 2, (i, j) => { const u = i / n * 2 - 1, a = u * 0.42, y = mix(1.5715, 1.5835, j / 2) - Math.abs(u) ** 2 * 0.01; return headSurf(a, y, j === 1 ? 0.0065 * (1 - Math.abs(u) ** 3) + 0.001 : 0.0005); }, { inner: () => [0, 1.575, 0], wf: () => [B.head, 0, 0] }); }
  if (kind >= 3) { const nu = q ? 26 : 10, nv = q ? 6 : 3, full = kind >= 4; b.grid(nu, nv, (i, j) => { const u = i / nu * 2 - 1, a = u * 1.52, v = j / nv, top = mix(1.557, 1.622, ss(0.3, 0.95, Math.abs(u))), y = mix(1.506, top, v), th = (full ? 0.02 : 0.007) * ss(0, 0.3, 1 - Math.abs(u) ** 6) * ss(1, 0.75, v) + (b.rnd() - 0.5) * 0.003, p = headSurf(a, y, th); if (full) { p[1] -= 0.028 * (1 - v) * G(u, 0.5); p[0] += 0.006 * (1 - v) * G(u, 0.5); } return p; }, { inner: () => [-0.01, 1.57, 0], wf, col: (_x, y) => 0.8 + 0.2 * ss(1.5, 1.58, y) }); }
}

/** Başlık. dönüş: saçı ezer mi */
export function hat(b: Mb, id: string, q: number): void {
  b.on(B.head); const full = (nu: number, nv: number, y0: (a: number) => number, th: (a: number, v: number) => number, o: MatO, sh?: (a: number, v: number) => P3) => { b.grid(nu, nv, (i, j) => { const a = (i % nu) / nu * 2 * PI - PI, v = j / nv, y = mix(y0(a), 1.7499, v ** 0.75), p = headSurf(a, y, th(a, v)), d = sh?.(a, v); return d ? [p[0] + d[0], p[1] + d[1], p[2] + d[2]] : p; }, { wrap: true, inner: () => [-0.01, 1.62, 0], ...o }); const t = headSurf(0, 1.7499, th(0, 1)), d = sh?.(0, 1) ?? [0, 0, 0]; for (let i = 0; i < nu; i++) { const g = (k: number) => { const a = (k % nu) / nu * 2 * PI - PI, p = headSurf(a, 1.7499, th(a, 1)), e = sh?.(a, 1) ?? [0, 0, 0]; return [p[0] + e[0], p[1] + e[1], p[2] + e[2]] as P3; }; b.tri([-0.012 + d[0], t[1] + 0.001 + d[1], d[2]], g(i + 1), g(i), { ...b.def, ...o }); } };
  const N = q ? 28 : 12, H = CL.hat;
  if (id === 'beanie') { b.set({ cls: H, rough: 0.96 }); full(N, q ? 7 : 3, a => 1.672 - 0.012 * Math.abs(Math.sin(a)) - (Math.cos(a) < 0 ? 0.02 : 0), (_a, v) => 0.014 + 0.008 * Math.sin(v * PI), {}, (_a, v) => [-0.008 * v, 0.014 * v, 0]); full(N, 2, a => 1.668 - 0.012 * Math.abs(Math.sin(a)) - (Math.cos(a) < 0 ? 0.02 : 0), (_a, v) => v > 0.6 ? 0.006 : 0.02, { k: 0.82 }, (_a, v) => [0, v > 0 ? -0.052 * v : 0, 0]); }
  else if (id === 'cap_flat' || id === 'cap_uniform') { const u = id !== 'cap_flat'; b.set({ cls: H, rough: 0.94 }); full(N, q ? 6 : 3, a => 1.69 - (Math.cos(a) < 0 ? 0.014 : 0), (_a, v) => (u ? 0.012 : 0.02) + 0.006 * Math.sin(v * PI), {}, (a, v) => u ? [0.004, 0.016 * v, 0] : [0.02 * Math.cos(a) * v, 0.006 * v - 0.01 * Math.max(0, Math.cos(a)) * v, 0]);
    b.grid(q ? 12 : 6, 2, (i, j) => { const t = (i / (q ? 12 : 6) * 2 - 1) * 1.05, r = [0.0, 0.03, u ? 0.062 : 0.05][j]; return [0.074 * Math.cos(t * 0.95) + r * Math.cos(t) ** 0.5 + 0.012, 1.692 - r * 0.32 - 0.006 * t * t, 0.082 * Math.sin(t) * (1 + r)]; }, { k: 0.75, crease: 60, inner: p => [p[0], p[1] - 1, p[2]] }); b.grid(q ? 12 : 6, 2, (i, j) => { const t = (i / (q ? 12 : 6) * 2 - 1) * 1.05, r = [0.0, 0.03, u ? 0.062 : 0.05][j]; return [0.074 * Math.cos(t * 0.95) + r * Math.cos(t) ** 0.5 + 0.012, 1.688 - r * 0.32 - 0.006 * t * t, 0.082 * Math.sin(t) * (1 + r)]; }, { k: 0.4, crease: 60, inner: p => [p[0], p[1] + 1, p[2]] }); }
  else if (id === 'helmet_moto') { const R = [[1.505, 0.02, 0.105, 0.09], [1.53, 0.012, 0.128, 0.108], [1.57, 0.004, 0.14, 0.12], [1.62, -0.004, 0.144, 0.126], [1.67, -0.008, 0.142, 0.125], [1.72, -0.01, 0.128, 0.113], [1.76, -0.012, 0.1, 0.09], [1.785, -0.014, 0.06, 0.055], [1.795, -0.014, 0.012, 0.012]]; b.set({ cls: H, rough: 0.24, crease: 60 }).loft(R.map(r => ({ p: [r[1], r[0], 0] as P3, r: [r[2], r[3]] as [number, number] })), q ? 28 : 12, { capB: true, capA: true, sq: 2.1 });
    b.set({ c: 0x0c0e11, rough: 0.08, metal: 0.3, crease: 70 }).grid(q ? 18 : 8, 4, (i, j) => { const n = q ? 18 : 8, a = (i / n * 2 - 1) * 1.25, y = mix(1.595, 1.688, j / 4), e = 0.004 + 0.005 * Math.sin(j / 4 * PI), t = cl((y - 1.62) / 0.05); return [-0.004 - 0.004 * t + (0.145 + e) * Math.cos(a), y, (0.127 + e) * Math.sin(a)]; }, { inner: () => [0, 1.64, 0] }); b.set({ c: 0x1a1a1c, rough: 0.8 }).box(0.02, 0.028, 0.1, 0.143, 1.553, 0, { rz: 0.1 }); b.set({ cls: H, k: 0.45, rough: 0.3 }).box(0.24, 0.006, 0.02, -0.02, 1.792, 0); }
  else if (id === 'helmet_mil' || id === 'helmet_hard' || id === 'helmet_fire') { const mil = id === 'helmet_mil', fire = id === 'helmet_fire'; b.set({ cls: H, rough: mil ? 0.88 : 0.42, crease: 55 }); const y0 = (a: number) => mil ? 1.683 - 0.055 * ss(0.9, 1.7, Math.abs(a)) : 1.694; full(N, q ? 7 : 4, y0, (_a, v) => mil ? 0.026 + 0.004 * Math.sin(v * PI) : 0.024 + 0.01 * Math.sin(v * PI), {}, (_a, v) => [0, (mil ? 0.004 : 0.014) * v, 0]);
    const br = mil ? 0.01 : fire ? 0.05 : 0.02; b.grid(N, 1, (i, j) => { const a = (i % N) / N * 2 * PI - PI, p = headSurf(a, y0(a), 0.022 + j * br * (fire ? 1 - 0.55 * Math.cos(a) : 1 + 1.4 * Math.max(0, Math.cos(a)) ** 3 * (mil ? 0.3 : 1))); return [p[0], y0(a) + 0.002 - j * (fire ? 0.016 : 0.006), p[2]]; }, { wrap: true, inner: p => [p[0], p[1] - 1, p[2]], k: 0.8 });
    if (mil) { b.set({ c: 0x2a2a24 }); for (const s of [-1, 1]) b.beam([0.02, 1.665, 0.088 * s], [0.055, 1.522, 0.03 * s], 0.0045, 0.0045, 4); } else b.set({ cls: H, k: 0.9, rough: 0.42 }).box(0.17, 0.012, 0.018, -0.01, 1.788, 0); if (fire) b.set({ c: 0xb9b08a, rough: 0.5 }).box(0.012, 0.06, 0.05, 0.106, 1.735, 0, { rz: 0.35 }); }
  else if (id === 'yazma') { // köylü başörtüsü: başı sarar, çene altında bağlanır, omza iner
    b.set({ cls: H, rough: 0.95, crease: 55 }); const nu = q ? 26 : 14, nv = 5; b.grid(nu, nv, (i, j) => { const a = 0.95 + (2 * PI - 1.9) * i / nu, aa = a > PI ? a - 2 * PI : a, v = j / nv, y = mix(1.44, 1.7495, v ** 0.8), k = ss(1.6, 1.46, y), p = headSurf(aa, Math.max(y, 1.59), 0.013 + 0.004 * Math.sin(a * 9)); return [p[0] - 0.012 * k + (Math.abs(aa) < 1.4 ? 0.03 * k : 0), y, p[2] * (1 + 0.28 * k)]; }, { inner: () => [-0.02, 1.6, 0], wf: (_i, _j, p) => [B.head, B.chest, 0.6 * ss(1.55, 1.45, p[1])] });
    b.grid(nu, 3, (i, j) => { const a = (i / nu * 2 - 1) * 1.0, p = headSurf(a, mix(1.702, 1.7495, j / 3), 0.014); return p; }, { inner: () => [-0.01, 1.65, 0], w: [B.head, 0, 0] }); const t = headSurf(0, 1.7495, 0.014); for (let i = 0; i < 12; i++) { const f = (k: number) => headSurf(k / 12 * 2 * PI, 1.7495, 0.014); b.tri([-0.01, t[1] + 0.003, 0], f(i), f(i + 1), { ...b.def, w: [B.head, 0, 0] }); b.tri([-0.01, t[1] + 0.003, 0], f(i + 1), f(i), { ...b.def, w: [B.head, 0, 0] }); }
    b.box(0.03, 0.028, 0.045, 0.085, 1.497, 0, { rz: 0.4, w: [B.head, B.chest, 0.3] }); b.box(0.014, 0.07, 0.03, 0.09, 1.452, 0.014, { rx: 0.25, w: [B.chest, B.head, 0.3] }); b.box(0.014, 0.06, 0.03, 0.09, 1.456, -0.014, { rx: -0.3, w: [B.chest, B.head, 0.3] }); }
}
export function faceGear(b: Mb, id: string, q: number): void {
  if (id === 'mask_dust') { b.set({ cls: CL.face, rough: 0.95, crease: 70 }).grid(q ? 14 : 6, 5, (i, j) => { const n = q ? 14 : 6, a = (i / n * 2 - 1) * 0.72, v = j / 5, y = mix(1.533, 1.612, v), p = headSurf(a, y), k = Math.sin(v * PI) * Math.cos(a / 0.72 * PI / 2); return [mix(p[0], 0.098 + 0.022 * k, 0.9 * Math.cos(a / 0.72 * PI / 2) ** 0.5) + 0.002, y, p[2] * 1.02]; }, { inner: () => [0, 1.57, 0], w: [B.head, 0, 0] }); b.set({ c: 0xb8b4a6 }); for (const s of [-1, 1]) b.beam([0.055, 1.585, 0.06 * s], [-0.09, 1.63, 0.05 * s], 0.0022, 0.0022, 4, { w: [B.head, 0, 0] }); return; }
  // atkı: boyna iki tur, bir ucu göğse sarkar
  b.set({ cls: CL.face, rough: 0.97, crease: 60 }); const N = q ? 22 : 10, tor = (y: number, rx: number, rz: number, th: number, tilt: number, w: W) => b.grid(N, q ? 7 : 4, (i, j) => { const n = q ? 7 : 4, a = i % N / N * 2 * PI, t = j % n / n * 2 * PI, f = 1 + 0.12 * Math.sin(a * 7), r = th * f; return [-0.008 + Math.cos(a) * (rx + r * Math.cos(t)), y + tilt * Math.cos(a) + r * 1.5 * Math.sin(t), Math.sin(a) * (rz + r * Math.cos(t))]; }, { wrap: true, inner: p => { const a = Math.atan2(p[2] / rz, (p[0] + 0.008) / rx); return [-0.008 + Math.cos(a) * rx, y + tilt * Math.cos(a), Math.sin(a) * rz]; }, w });
  tor(1.478, 0.076, 0.082, 0.021, -0.014, [B.neck, B.chest, 0.6]); tor(1.512, 0.072, 0.074, 0.019, 0.004, [B.neck, B.chest, 0.3]);
  b.box(0.02, 0.24, 0.075, 0.118, 1.36, 0.045, { rz: 0.06, rx: 0.06, w: [B.chest, 0, 0], tz: 0.8 }); b.box(0.012, 0.03, 0.075, 0.113, 1.23, 0.05, { rz: 0.06, w: [B.chest, 0, 0], k: 0.7 });
}
export const HAT_MASK = MK.hat;
