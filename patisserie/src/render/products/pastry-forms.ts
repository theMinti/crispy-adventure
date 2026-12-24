// Yedi hamur işinin biçim denklemleri. Hepsi metre; taban y=0; kesit düzlemi z=0.
import { clamp, lerp, mulberry, smooth } from '../../core/rng';
import { cell, crackle, fbm, grid, join, noise, ringFn, rings, type BodyDef, type CapDef, type Outline, type Pose, type VertFn } from './pastry-geo';
const PI = Math.PI, TAU = PI * 2, { sin, cos, abs, pow, sqrt, max, min, exp } = Math;
type V6 = Float64Array; const rgb = (o: V6, r: number, g: number, b: number) => { o[3] = r; o[4] = g; o[5] = b; };
/** pişmiş renk çarpanı: k>0 koyulaşır (kahveye), k<0 soluklaşır */
const toast = (o: V6, k: number) => (k >= 0 ? rgb(o, 1 - 0.42 * k, 1 - 0.6 * k, 1 - 0.74 * k) : rgb(o, 1 - 0.3 * k, 1 - 0.46 * k, 1 - 0.85 * k));
const cosU = (o: Outline, u: number, inset = 0) => { const m = (o.x0 + o.x1) / 2, h = (o.x1 - o.x0) / 2 - inset; return m - h * cos(PI * u); };
export interface FormTpl { bodies: BodyDef[]; caps: CapDef[] }

/** Dolu kesit yüzü: gözenek girintili, kabuğa yakın koyu */
const crumbCap = (of: string, name: string, s: number, o2: { nu?: number; nv?: number; pore?: number; size?: number; crust?: number; /** gövdenin tabanı açık */ floor?: boolean } = {}): CapDef => ({ name, of, nu: o2.nu ?? 64, nv: o2.nv ?? 16, fn(ol, u, v, p, br, o) {
  const x = cosU(ol, u), lo = o2.floor ? 0 : ol.lo(x), hi = ol.hi(x), y = lerp(lo, hi, v), size = o2.size ?? 0.0035, d = min(v, 1 - v) * (hi - lo), e = min(d, min(x - ol.x0, ol.x1 - x)), n = noise(x / size, y / size * 1.3, 1, s) * 0.6 + noise(x / size * 2.3, y / size * 2.6, 4, s) * 0.4;
  o[0] = x; o[1] = y; o[2] = -(o2.pore ?? 0.0008) * smooth(0.05, 0.5, n) * smooth(0, 0.0015, e) * (0.35 + 0.65 * p.rise); toast(o, br * (o2.crust ?? 0.6) * (1 - smooth(0, 0.0028, e)) + 0.25 * smooth(0.1, 0.5, n) * smooth(0, 0.0015, e)); } });
/** Kesitte dolgu: ana kesitin içinde, biraz taşkın mercek */
const lensCap = (of: string, name: string, s: number, f: (o: Outline, p: Pose) => [cx: number, cy: number, rx: number, ry: number], lump = 0.12, z = 0.0009): CapDef => ({ name, of, nu: 44, nv: 18, fn(ol, u, v, p, _br, o) {
  const [cx, cy, rx, ry] = f(ol, p), k = cos(PI * u), h = sin(PI * u), w = v * 2 - 1, n = fbm(k * 2.2 + s, w * 1.6 * h, 2, s, 2) * lump; o[0] = cx - rx * k * (1 + n); o[1] = cy + ry * h * w * (1 + n * 1.6); const e = (1 - w * w) * h; o[2] = 0.00025 + z * sqrt(max(0, e)) * (1 + noise(k * 7, w * 5 * h, 1, s) * lump * 1.4); } });

// ───────── KURABİYE ─────────
export function cookie(s: number, cut: boolean): FormTpl {
  const R0 = 0.0425, rnd = mulberry(s * 977 + 5), NR = 50, NS = 120, chips: { a: number; t: number; x: number; z: number; r: number; k: number }[] = [];
  const edge = (a: number) => R0 * (1 + 0.05 * noise(cos(a) * 1.4, sin(a) * 1.4, 0, s) + 0.028 * noise(cos(a) * 4, sin(a) * 4, 3, s) + 0.01 * noise(cos(a) * 11, sin(a) * 11, 5, s));
  const FB = 0.1, FE = 0.28, er = 0.0052, tOf = (q: number) => FE + (1 - FE) * (1 - q);
  for (let k = 0; k < 400 && chips.length < 15; k++) { const a = rnd() * TAU, q = sqrt(rnd()) * 0.9, r = R0 * 0.88 * q, x = cos(a) * r, z = sin(a) * r, c = 0.0036 + rnd() * 0.0023; if (chips.some(h => Math.hypot(h.x - x, h.z - z) < (h.r + c) * 1.18)) continue; if (cut && z > -c * 0.4) continue; chips.push({ a, t: tOf(q), x, z, r: c, k: rnd() }); }
  const surf = (t: number, a: number, p: Pose, br: number, o: V6) => {
    // çiğ: kaşıktan çıkmış, altı basık top
    const ca = cos(a), sa = sin(a), f = PI * (t < FB ? 1 - t / FB * 0.24 : t < FE ? lerp(0.76, 0.5, (t - FB) / (FE - FB)) : 0.5 * (1 - (t - FE) / (1 - FE))), l = 1 + 0.07 * fbm(ca * sin(f) * 2.6, cos(f) * 2.6, sa * sin(f) * 2.6, s, 3) + 0.035 * noise(ca * sin(f) * 9, cos(f) * 9, sa * sin(f) * 9, s), rr = 0.0246 * sin(f) * l, ry = max(0, 0.0165 + 0.0212 * cos(f) * l);
    if (p.spread === 0) { o[0] = ca * rr; o[1] = ry; o[2] = sa * rr; toast(o, 0.12 * noise(ca * rr * 300, ry * 300, sa * rr * 300, s)); return; }
    const Re = edge(a), hs = lerp(0.62, 1, p.rise), hE = 0.0093 * hs; let r: number, y: number, q = 1;
    if (t < FB) { r = (Re - er * 0.55) * t / FB; y = 0; } else if (t < FE) { const e = lerp(-1.1, PI / 2, (t - FB) / (FE - FB)); r = Re - er + er * (e < 0 ? cos(e) : cos(e) ** 0.8); y = hE / 2 + hE / 2 * sin(e); if (e === -1.1) y = 0; } else { q = 1 - (t - FE) / (1 - FE); r = (Re - er) * q; y = hE; }
    const x = ca * r, z = sa * r, top = smooth(FB, FE, t); let cr = 0, u = 0;
    if (t > FB) {
      const nn = fbm(x * 95, 1, z * 95, s, 3); u = (0.0052 * (1 - q * q) + 0.0011 * smooth(0.98, 0.8, q) * smooth(0.55, 0.8, q)) * hs + nn * 0.0021 * top + 0.00055 * sin(q * 27 + noise(ca * 2, sa * 2, 1, s) * 2.4) * smooth(0.4, 0.75, q) * smooth(1, 0.9, q);
      for (const c of chips) { const d = ((x - c.x) ** 2 + (z - c.z) ** 2) / (c.r * c.r); if (d < 6) u += 0.0015 * exp(-d * 0.75) * top; }
      cr = crackle(x, z, 0.0155, 0.26, s, 0.3) * smooth(1, 0.8, q) * top; const pl = smooth(0.05, 0.4, cell(x / 0.0155, z / 0.0155, s)); u += p.crack * (-0.0042 * cr + 0.0009 * pl * top) - p.sink * 0.0042 * smooth(0.85, 0.2, q) * top; }
    o[0] = x; o[1] = max(0, y + u); o[2] = z; const rim = smooth(0.7, 1, q); toast(o, 0.52 * rim - 0.12 * (1 - rim) + 0.35 * noise(x * 160, 2, z * 160, s) * 0.5 + (t < FB ? 0.4 : 0)); if (p.crack) { const k = 1 - 0.34 * cr; o[3] *= k; o[4] *= k; o[5] *= k; } };
  // damla/kırık çikolatalar: hamur yüzeyine gömülü, pişince yumuşayıp yassılır
  const cn = rings(5, 11), a = new Float64Array(6), b = new Float64Array(6), c2 = new Float64Array(6), cp = chips.map(h => ({ ...cn, fn: ringFn(5, 11, (t, th, p, _b, o) => {
    surf(h.t, h.a, p, 0, a); surf(min(0.999, h.t + 0.02), h.a, p, 0, b); surf(h.t, h.a + 0.06 / max(0.15, 1 - h.t), p, 0, c2); let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c2[0] - a[0], vy = c2[1] - a[1], vz = c2[2] - a[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * a[0] + (ny + 1e-12) * 0.02 + nz * a[2] < 0) { nx = -nx; ny = -ny; nz = -nz; } if (p.spread) ny += Math.hypot(nx, ny, nz) * 1.2; let l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    ux = -nz; uz = nx; uy = 0; l = Math.hypot(ux, uz); if (l < 1e-3) { ux = 1; uz = 0; l = 1; } ux /= l; uz /= l; vx = ny * uz; vy = nz * ux - nx * uz; vz = -ny * ux;
    const f = PI * (1 - t), chunk = h.k > 0.55, sh = chunk ? 1 + 0.3 * noise(cos(th) * 1.6 + h.k * 9, cos(f) * 1.4, sin(th) * 1.6, s) : 1, rr = h.r * sh * (chunk ? pow(sin(f), 0.6) : sin(f)) * (p.spread ? 1.06 : 0.92), hh = h.r * (p.spread ? 0.5 : 0.8) * cos(f) * sh + (!chunk && t > 0.95 ? h.r * 0.2 : 0) + h.r * (0.02 - 0.3 * h.k * h.k), X = cos(th) * rr, Z = sin(th) * rr;
    o[0] = a[0] + ux * X + vx * Z + nx * hh; o[1] = max(0.0004, a[1] + vy * Z + ny * hh); o[2] = a[2] + uz * X + vz * Z + nz * hh; }) }));
  const bodies: BodyDef[] = [{ name: 'body', ...rings(NR, NS), fn: ringFn(NR, NS, surf), top: true }, join('chips', cp, { noClip: true })];
  const caps = [crumbCap('body', 'crumb', s, { pore: 0.001, size: 0.003, crust: 0.45 })]; for (const [fx, fy, r] of [[-0.52, 0.45, 0.0052], [0.12, 0.55, 0.0061], [0.6, 0.4, 0.0047]]) caps.push(lensCap('body', 'chips', s + r * 1e4, o => { const x = lerp(o.x0, o.x1, 0.5 + fx / 2); return [x, lerp(o.lo(x), o.hi(x), fy), r, min(r * 0.72, (o.hi(x) - o.lo(x)) * 0.4)]; }, 0.3, 0.0004)); return { bodies, caps };
}

// ───────── MAKARON ─────────
export const MAC = { r: 0.0225, foot: 0.003, crown: 0.0066, fill: 0.0046 };
export function macaron(s: number): FormTpl {
  const NR = 32, NS = 112, FB = 0.09, FF = 0.42;
  const shellH = (p: Pose) => (p.spread ? MAC.foot * p.rise + lerp(0.0048, MAC.crown, p.rise) - p.sink * 0.0012 : 0.0052);
  const shell = (seed: number, place: (p: Pose) => [y: number, sgn: number]): VertFn => ringFn(NR, NS, (t, a, p, br, o) => {
    const ca = cos(a), sa = sin(a), raw = p.spread === 0, R = raw ? 0.0208 : MAC.r * (1 + 0.012 * noise(ca * 1.5, sa * 1.5, 1, seed)), hf = raw ? 0.0004 : MAC.foot * p.rise + 0.0003, H = raw ? 0.0046 : lerp(0.0045, MAC.crown, p.rise); let r: number, y: number, k = 0;
    if (t < FB) { r = R * 0.97 * t / FB; y = 0; } else if (t < FF) { const q = (t - FB) / (FF - FB); y = hf * q; const ruf = (noise(ca * 11, q * 3.2, sa * 11, seed) * 0.62 + noise(ca * 27, q * 5, sa * 27, seed + 2) * 0.55); r = R * 0.985 + (raw ? 0 : p.rise * (0.00085 * sin(q * PI) + 0.00115 * ruf * smooth(0, 0.12, q) * smooth(1, 0.86, q))); k = ruf; }
    else { const q = (t - FF) / (1 - FF), e = q * PI / 2; r = R * pow(cos(e), 0.8) * (raw ? 1 : 1.012); y = hf + 0.0002 + (H - 0.0002) * pow(sin(e), 0.88); if (q >= 1) r = 0; y += -p.sink * 0.0016 * exp(-((r / 0.012) ** 2)) + p.sink * 0.0006 * noise(ca * r * 260, 1, sa * r * 260, seed);
      if (p.crack) { const c = crackle(ca * r, sa * r, 0.0115, 0.13, seed + 5, 0.5) * smooth(0, 0.18, q); y -= 0.0021 * c; k = -c; } }
    const x = ca * r, z = sa * r; if (t < FF) toast(o, raw ? 0 : br * (-0.1 + 0.16 * smooth(0.25, -0.4, k) * p.rise)); else { const c = 1 - 0.3 * max(0, -k); rgb(o, c, c, c); }
    const [y0, sg] = place(p); o[0] = x; o[1] = y0 + sg * y; o[2] = z; });
  const fillY = (p: Pose) => shellH(p) - 0.0003, topY = (p: Pose) => (p.spread ? fillY(p) + MAC.fill : 0);
  const g = rings(NR, NS), fg = rings(9, 72), fill: VertFn = ringFn(9, 72, (t, a, p, _b, o) => { const e = PI * (t - 0.5), R = MAC.r * (0.9 + 0.035 * noise(cos(a) * 3, 1, sin(a) * 3, s) + 0.012 * noise(cos(a) * 9, t * 4, sin(a) * 9, s)), r = t <= 0 || t >= 1 ? 0 : R * (0.93 + 0.07 * cos(e * 1.0) ** 0.5), y = t < 0.11 ? 0 : t > 0.89 ? 1 : (t - 0.1) / 0.8; o[0] = cos(a) * r; o[1] = fillY(p) + (MAC.fill + 0.0004) * y; o[2] = sin(a) * r; });
  return { bodies: [{ name: 'body', ...g, fn: shell(s, p => [topY(p), 1]), top: true }, { name: 'bottom', ...g, index: g.index.slice(), fn: shell(s + 31, p => [shellH(p), -1]) }, { name: 'fill', ...fg, fn: fill }],
    caps: [crumbCap('body', 'crumb', s, { nu: 48, nv: 10, size: 0.0016, pore: 0.0007, crust: 0.05 }), crumbCap('bottom', 'crumb', s + 3, { nu: 48, nv: 10, size: 0.0016, pore: 0.0007, crust: 0.05 }), { name: 'fill', of: 'fill', nu: 40, nv: 6, fn(ol, u, v, _p, _b, o) { const x = cosU(ol, u); o[0] = x; o[1] = lerp(ol.lo(x), ol.hi(x), v); o[2] = 0.0005 * sin(v * PI) * sin(u * PI); } }] };
}

// ───────── KRUVASAN ─────────
// Üçgenin sarılması birebir: katman n, θ açısında yarı genişlik w = W(1 − (θ+2πn)/2πN); ızgara çizgileri basamak kenarına oturur.
export function croissant(s: number, cut: boolean): FormTpl {
  const N = 4, M = 11, NS = 72, side = 4 + N * M, cols = cut ? side + 1 : side * 2 + 1, B = 0.95, QS = [0, 0.012, 0.04, 0.085, 0.15, 0.24, 0.36, 0.5, 0.66, 0.83, 0.97];
  const dims = (p: Pose) => (p.spread === 0 ? { W: 0.071, t: 0.0027, r: 0.0056 } : { W: 0.082, t: lerp(0.0033, 0.0055, p.rise), r: lerp(0.0062, 0.0092, p.rise) });
  const at = (v: number, r: number, th: number, W: number, env: number, p: Pose, o: V6) => { // omurga yayı + basık altlı kesit
    const Rc = W / B, ps = v / Rc, lat = sin(th) * r * 1.06, fl = 0.8 * env, y0 = -cos(th) * r, yy = (y0 < -fl ? -fl + (y0 + fl) * 0.08 : y0) + fl, y = yy * (1 - 0.34 * p.sink) * 0.97; const x = Rc * sin(ps) + sin(ps) * lat, z = Rc * (1 - cos(ps)) - cos(ps) * lat - 0.012;
    if (cut) { o[0] = -(z + 0.012); o[1] = y; o[2] = x; } else { o[0] = x; o[1] = y; o[2] = z; } };
  const fn: VertFn = (i, p, br, o) => {
    const j = i % (NS + 1), c = (i - j) / (NS + 1), sg = c <= side - 1 || cut ? -1 : 1, k = sg < 0 ? c : cols - 1 - c, th = clamp(j / NS, 0.0001, 0.9999) * TAU, D = dims(p), W = D.W, w = (n: number) => W * (1 - (th + TAU * n) / (TAU * N)), wob = (v: number) => 1 + 0.03 * noise(v * 60 * sg, cos(th) * 1.5, sin(th) * 1.5, s) + 0.012 * noise(v * 40 * sg, cos(th) * 7, sin(th) * 7, s);
    let v: number, r: number, q = 1, n = -1;
    if (k < 4) { const u = k / 4, w0 = w(0) * 0.995; v = lerp(W * 1.025, w0, u); r = D.r * (0.86 + 0.14 * u); q = 0.7; }
    else { n = min(N - 1, Math.floor((k - 4) / M)); const m = k - 4 - n * M, atEnd = k >= side; q = atEnd ? 1 : QS[m]; const wo = w(n) * (1 + 0.012 * noise(cos(th) * 3, n * 3.1, sin(th) * 3 + sg, s)), wi = n === N - 1 ? 0 : w(n + 1); v = atEnd ? 0 : lerp(wo, wi, q); const base = (kk: number) => D.r * (kk < 0 ? 0.72 : 1) + D.t * (kk + th / TAU), lip = q === 0 ? 0 : pow(1 - pow(1 - min(1, q / 0.3), 2.4), 0.6), puff = 0.42 * D.t * (n === N - 1 ? sin(PI / 2 * min(1, q * 1.25 + 0.1)) : sin(PI * min(1, q * 0.92 + 0.06))) * (p.rise ? 1 : 0.35); r = lerp(base(n - 1) * 0.985, base(n) + puff, lip); if (q > 0 && q < 0.1) v = lerp(v, wo + (p.rise ? 0.0007 : 0.0002), 0.6); }
    const env = (D.r + D.t * N * max(0, 1 - abs(v) / W)) * 1.0; r *= wob(v) * (1 - 0.1 * (v / W) ** 2); r *= pow(clamp((W * 1.026 - v) / (W * 0.3)), 0.62); if (p.crack && n >= 0) r -= p.crack * 0.0016 * smooth(0.25, 0.55, noise(v * 260, th * 5, 3, s)); at(sg * v, r, th, W, env, p, o);
    // sırtlar koyu altın, basamak dibi ve yanlar soluk tereyağı
    if (br) { const up = smooth(-0.35, 0.75, -cos(th)), lipD = n >= 0 ? smooth(0, 0.05, q) * smooth(0.62, 0.12, q) : 0.35, dip = n >= 0 && n < N - 1 ? smooth(0.7, 0.98, q) : 0, st = noise(v * 520, th * 2.2, 5, s) * 0.13; toast(o, clamp(0.8 * lipD * (0.3 + 0.7 * up) + 0.14 * up - 0.42 * dip - 0.22 * (1 - up) + st, -0.6, 1)); if (q === 0) { o[3] *= 0.72; o[4] *= 0.62; o[5] *= 0.5; } } else if (q === 0) rgb(o, 0.82, 0.78, 0.68); };
  const ix: number[] = [], V = (c: number, j: number) => c * (NS + 1) + j; for (let c = 0; c < cols - 1; c++) for (let j = 0; j < NS; j++) ix.push(V(c, j), V(c + 1, j), V(c, j + 1), V(c, j + 1), V(c + 1, j), V(c + 1, j + 1));
  const bodies: BodyDef[] = [{ name: 'body', n: cols * (NS + 1), index: ix, fn, top: true, noClip: true }];
  if (cut) { // petek gözenek: sarmal zarlar arasında uzun hava boşlukları
    const NR = 46, NA = 120, g = grid(NR, NA); bodies.push({ name: 'crumb', ...g, noClip: true, closed: false, fn(i, p, br, o) {
      const ja = i % (NA + 1), u = (i - ja) / (NA + 1) / NR, th = clamp(ja / NA, 0.0001, 0.9999) * TAU, D = dims(p), full = (D.r + D.t * (N - 1 + th / TAU) + 0.42 * D.t * (p.rise ? 1 : 0.35)) * (1 + 0.03 * noise(0, cos(th) * 1.5, sin(th) * 1.5, s) + 0.012 * noise(0, cos(th) * 7, sin(th) * 7, s)), r = full * u;
      const X = cos(th) * u, Z = sin(th) * u, wr = 0.42 * noise(X * 3.1, 1, Z * 3.1, s) + 0.2 * noise(X * 8, 2, Z * 8, s), ph = u * 5.4 - th / TAU + wr, lay = Math.floor(ph), f = ph - lay, sec = 2.6 + max(0, lay) * 1.7, aa = (th / TAU + lay) * sec + 0.75 * noise(X * 4 + lay * 3.3, 5, Z * 4, s) + 0.3 * noise(X * 13, 6, Z * 13, s), ci = Math.floor(aa), fa = aa - ci, big = 0.35 + 0.65 * smooth(-0.5, 0.3, noise(lay * 5.1 + 0.5, ci * 1.7, 4, s)), hole = pow(sin(PI * clamp((f - 0.1) / 0.84)), 0.6) * pow(sin(PI * clamp((fa - 0.03) / 0.94)), 0.45) * big * smooth(1, 0.93, u) * smooth(0.03, 0.16, u);
      at(-0.008 * hole * p.rise, r, th, D.W, D.r + D.t * N, p, o); toast(o, br * (0.7 * smooth(0.95, 1, u) + 0.5 * hole * hole * p.rise - 0.16)); } }); }
  return { bodies, caps: [] };
}

// ───────── EKLER ─────────
export const ECL = { L: 0.065, w: 0.0195, h: 0.0335 };
export function eclair(s: number): FormTpl {
  const NR = 78, NS = 84, RID = 9;
  const surf = (t: number, a: number, p: Pose, br: number, o: V6) => {
    const raw = p.spread === 0, L = raw ? 0.058 : ECL.L, W = raw ? 0.0122 : ECL.w * lerp(1.02, 1, p.rise), H = raw ? 0.0205 : lerp(0.016, ECL.h, p.rise) * (1 - 0.42 * p.sink), X = -cos(PI * t), x = X * L, e = pow(max(0, 1 - pow(abs(X), 3.4)), 0.5) * (1 + 0.05 * cos(X * 5.6) * (raw ? 0 : 1)) * (1 + (raw ? 0.02 : 0.05) * noise(X * 3.2, 1, 2, s)), th = a, up = sin(th);
    const top = smooth(-0.55, 0.05, up), g = pow(abs(sin(RID * th / 2 + 0.35 * noise(X * 2, 2, 2, s))), 0.7), gd = (raw ? 0.0021 : lerp(0.0016, 0.00145, p.rise)) * top, lump = (raw ? 0.0002 : 0.0011) * fbm(x * 70, sin(th) * 1.5, cos(th) * 1.5, s, 3);
    let dr = -gd * (1 - g) + lump * top; let c = 0; if (p.crack) { c = smooth(0.09, 0.0, abs(th - PI * 0.5 - 0.62 - 0.2 * noise(X * 3, 1, 5, s))) * smooth(0.95, 0.7, abs(X)) * smooth(-0.35, 0.1, noise(X * 4, 3, 7, s)); dr -= 0.0034 * c; } if (p.sink) dr += p.sink * 0.0022 * noise(x * 120, th * 2.5, 1, s) * top;
    const flat = up > 0 ? pow(up, 0.86) : -pow(-up, 0.6); const yc = H * 0.44; o[0] = x; o[1] = max(0, yc + (up > 0 ? H - yc + dr : yc) * e * flat); o[2] = (W + dr) * e * pow(abs(cos(th)), 0.86) * Math.sign(cos(th));
    if (br) { toast(o, clamp(0.6 * g * top * smooth(-0.1, 0.7, up) - 0.3 * (1 - g) * top - 0.25 * (1 - top) + 0.22 * abs(X) ** 8 + 0.2 * noise(x * 90, th * 2, 1, s), -0.5, 0.8)); if (c) { o[3] *= 1 + 0.1 * c; o[4] *= 1 + 0.2 * c; o[5] *= 1 + 0.4 * c; } } };
  const g = rings(NR, NS), bg = rings(8, 18), a = new Float64Array(6);
  const blob: VertFn = ringFn(8, 18, (t, th, p, _b, o) => { surf(0.985, PI / 2, p, 0, a); const f = PI * t, r = p.spread ? 0.0046 : 0.002; o[0] = a[0] - r * 0.25 + cos(f) * -r * 0.62; o[1] = a[1] * 0.93 + sin(f) * cos(th) * r * (1 + 0.1 * cos(th * 5)); o[2] = sin(f) * sin(th) * r * (1 + 0.1 * cos(th * 5)); });
  const sh = 0.0033; return { bodies: [{ name: 'body', ...g, fn: ringFn(NR, NS, surf), top: true }, { name: 'fill', ...bg, fn: blob }], caps: [crumbCap('body', 'crumb', s, { nu: 90, nv: 14, size: 0.004, pore: 0.0022, crust: 0.75 }),
    { name: 'fill', of: 'body', nu: 72, nv: 12, fn(ol, u, v, p, _b, o) { const x = cosU(ol, u, 0.0052), lo = ol.lo(x), hi = ol.hi(x), wob = 0.0011 * noise(x * 160, 1, 3, s), k = pow(sin(PI * u), 0.28), m = lerp(lo, hi, 0.46), a0 = lerp(m, lo + sh + wob, k), b0 = lerp(m, max(a0, hi - sh * 1.35 + 0.0016 * noise(x * 120, 7, 3, s)), k); o[0] = x; o[1] = lerp(a0, b0, v); o[2] = 0.0004 + (0.0016 + 0.0009 * noise(x * 190, v * 3, 1, s)) * pow(sin(PI * v), 0.5) * k * (p.spread ? 1 : 0.4); } }] };
}

// ───────── TARÇINLI RULO ─────────
export function cinnamonRoll(s: number): FormTpl {
  const IN = 0.93, T = 4.6, NA = 300, NQ = 12, TE = TAU * T, tail = 0.9;
  const dims = (p: Pose) => (p.spread === 0 ? { p: 0.0071, H: 0.029, g: 0.0032 } : { p: 0.00975, H: lerp(0.031, 0.044, p.rise), g: lerp(0.0045, 0.0088, p.rise) });
  const ro = (q: number, D: { p: number }) => { const taper = q > TE - tail ? (q - (TE - tail)) / tail : 0; return D.p * (q / TAU - taper * taper * (3 - 2 * taper)) * (1 + 0.03 * noise(cos(q) * 1.6, sin(q) * 1.6, 1, s) * min(1, q / 9)); };
  const ri = (q: number, D: { p: number }) => (q < TAU ? 0 : ro(q - TAU, D)); // önceki sarımın dışı
  const topY = (r: number, q: number, D: { H: number; p: number }, p: Pose) => { const k = r / (D.p * T); return D.H * (0.84 + 0.16 * (1 - k * k)) + (p.spread ? 0.0014 : 0.0004) * noise(cos(q) * r * 90, 3, sin(q) * r * 90, s) - p.sink * D.H * 0.3 * smooth(1, 0.2, k); };
  const gt = grid(NA, NQ), top: VertFn = (i, p, br, o) => { const j = i % (NQ + 1), q = (i - j) / (NQ + 1) / NA * TE, D = dims(p), a = ri(q, D), b = max(a, ro(q, D)), u = j / NQ * 2 - 1, uu = Math.sign(u) * (1 - pow(1 - abs(u), 1.5)), c = lerp(a, b, 0.5 + 0.5 * uu * IN), wd = min(1, (b - a) / D.p), dep = D.g * pow(abs(uu), 2.9) * (uu > 0 ? 1 : wd), cr = p.crack * 0.0022 * smooth(0.3, 0.6, noise(q * 3.1, u * 1.5, 1, s)) * (1 - u * u); const y = topY(c, q, D, p) - dep + (p.rise ? 0.0011 : 0.0003) * wd * (1 - uu * uu) - cr; o[0] = cos(q) * c; o[1] = y; o[2] = sin(q) * c;
    const e = abs(uu); if (br) toast(o, clamp(0.6 * smooth(0.75, 0.1, e) - 0.35 * smooth(0.6, 0.92, e) + 0.75 * smooth(0.93, 1, e) + 0.2 * noise(q * 2.2, u, 3, s) + 0.1 * cr * 300, -0.45, 0.9)); else toast(o, 0.35 * smooth(0.85, 1, e)); };
  const SA = 110, SV = 9, gs = grid(SA, SV, true), sideFn: VertFn = (i, p, br, o) => { const j = i % (SV + 1), q = TE - TAU + (i - j) / (SV + 1) / SA * TAU, D = dims(p), R = ro(q, D), v = j / SV, r0 = lerp(ri(q, D), R, 0.5 + 0.5 * IN), y1 = topY(r0, q, D, p) - D.g; const b = (p.rise ? 0.0026 : 0.0011) * sin(PI * pow(v, 0.75)) - 0.0018 * smooth(0.12, 0, v); o[0] = cos(q) * (r0 + b); o[1] = y1 * v; o[2] = sin(q) * (r0 + b); if (br) toast(o, lerp(-0.5, 0.05, smooth(0.35, 1, v)) + 0.45 * smooth(0.1, 0, v) + 0.12 * noise(q * 3, v * 3, 1, s)); };
  const CA = 280, gc = grid(CA, 4), cin: VertFn = (i, p, _b, o) => { const j = i % 5, q = lerp(TAU * 0.22, TE - TAU + 0.35, (i - j) / 5 / CA), D = dims(p), R = ro(q, D), u = j / 4 * 2 - 1, wn = noise(q * 4.2, 3, 1, s), wd = (p.spread ? 0.0025 : 0.0015) * (1 + 0.4 * wn), lift = D.g * (p.spread ? 0.62 : 0.7) + 0.0007 * noise(q * 6, u * 2, 5, s); o[0] = cos(q) * (R + u * wd); o[1] = topY(R, q, D, p) - D.g + lift - (u * u) * 0.0026 + (p.spread ? 0.0008 : 0); o[2] = sin(q) * (R + u * wd); const k = 1 + 0.25 * wn; rgb(o, k, k, k); };
  // kesitte sarmal çizgileri
  const stripes: CapDef[] = []; for (const [k0, a] of [[1, 0], [2, 0], [3, 0], [0.5, PI], [1.5, PI], [2.5, PI], [3.5, PI]]) stripes.push({ name: 'cinnamon', of: 'body', nu: 3, nv: 14, fn(ol, u, v, p, _b, o) { const D = dims(p), x0 = ro(k0 * TAU, D) * cos(a), hi = ol.hi(x0), w = 0.0011 * (1 + 0.5 * noise(v * 5, k0 * 7, 1, s)) * (p.spread ? 1 : 0.8), x = x0 + (u * 2 - 1) * w + (p.spread ? 0.0016 : 0.0008) * noise(v * 3.2, k0 * 3, 9, s) * (1 - v); o[0] = x; o[1] = lerp(0.0012, hi - 0.0006, v); o[2] = 0.00045 * sin(PI * lerp(0.15, 0.85, u)); } });
  return { bodies: [join('body', [{ ...gt, index: gt.index.slice(), fn: top }, { ...gs, fn: sideFn }], { top: true }), { name: 'cinnamon', ...gc, fn: cin, closed: true }], caps: [crumbCap('body', 'crumb', s, { nu: 80, nv: 20, floor: true, size: 0.004, pore: 0.0011, crust: 0.45 }), ...stripes] };
}

// ───────── POĞAÇA ─────────
export function pogaca(s: number): FormTpl {
  const NR = 40, NS = 84, FB = 0.1; const surf = (t: number, a: number, p: Pose, br: number, o: V6) => {
    const raw = p.spread === 0, R = (raw ? 0.0285 : 0.0402) * (1 + 0.012 * noise(cos(a) * 1.3, sin(a) * 1.3, 1, s)), H = raw ? 0.031 : lerp(0.026, 0.0445, p.rise), yc = H * 0.33; let r: number, y: number, q = 0;
    if (t < FB) { r = R * 0.8 * t / FB; y = 0; } else { q = (t - FB) / (1 - FB); const e = lerp(-1, PI / 2, pow(q, 0.92)); r = R * pow(max(0, cos(e)), e > 0 ? 0.86 : 0.45); if (e < 0) { const k = -e; r = R * lerp(1, 0.8, k * k); y = yc * (1 - pow(k, 1.6)); } else y = yc + (H - yc) * pow(sin(e), 0.95); if (t >= 1) r = 0; }
    const ca = cos(a), sa = sin(a); let l = (raw ? 0.0005 : 0.0008) * fbm(ca * r * 60, y * 60, sa * r * 60, s, 2) * smooth(0, 0.15, q); if (p.crack) { const c = smooth(0.05, 0, abs(q - 0.2 - 0.05 * noise(ca * 3, sa * 3, 2, s))) * smooth(-0.15, 0.25, noise(ca * 1.5, sa * 1.5, 6, s)); l -= 0.004 * c; } y -= p.sink * 0.015 * smooth(0.45, 1, q); l += p.sink * 0.0016 * noise(ca * r * 200, 1, sa * r * 200, s) * smooth(0.4, 0.8, q);
    o[0] = ca * (r + l * cos(q * 1.4)); o[2] = sa * (r + l * cos(q * 1.4)); o[1] = max(0, y + l * smooth(0, 0.6, q)); if (t >= 1) o[0] = o[2] = 0;
    // yumurta sarısı cila: fırça izli üst, sürülmemiş soluk etek
    const line = 0.24 + 0.05 * noise(ca * 4, sa * 4, 3, s) + 0.02 * noise(ca * 14, sa * 14, 3, s), wash = smooth(line - 0.05, line + 0.07, q), brush = noise((ca + sa) * r * 700, 1, (ca - sa) * r * 60, s); if (br) toast(o, clamp(lerp(-0.62, 0.78 * smooth(0.22, 0.85, q) + 0.08, wash) + 0.12 * brush * wash + 0.16 * noise(ca * r * 70, 4, sa * r * 70, s) * wash + (t < FB ? 0.7 : 0.4 * smooth(0.05, 0, q)), -0.62, 1)); else { const k = 0.14 * wash * (1 + 0.5 * brush); rgb(o, 1.02, 1 - k * 0.55, 1 - k * 2.2); } };
  return { bodies: [{ name: 'body', ...rings(NR, NS), fn: ringFn(NR, NS, surf), top: true }], caps: [crumbCap('body', 'crumb', s, { nu: 72, nv: 26, size: 0.0042, pore: 0.0016, crust: 0.7 }), lensCap('body', 'fill', s, o => { const h = o.hi(0); return [0.001, h * 0.43, (o.x1 - o.x0) * 0.27, h * 0.19]; }, 0.55, 0.0016)] };
}

// ───────── MERENG YUVASI ─────────
export const MER = { r: 0.0405, well: 0.0265 };
export function meringue(s: number): FormTpl {
  const NR = 62, NS = 156, FB = 0.07, FI = 0.72, LOBES = 11; const surf = (t: number, a: number, p: Pose, br: number, o: V6) => {
    const raw = p.spread === 0, sc = raw ? 0.97 : 1, hs = (raw ? 0.95 : lerp(0.8, 1, p.rise)) * (1 - 0.3 * p.sink), ca = cos(a), sa = sin(a), wob = 1 + 0.02 * noise(ca * 1.6, sa * 1.6, 1, s); let r: number, y: number, k = 0, well = 0;
    if (t < FB) { r = MER.r * 0.86 * t / FB; y = 0; } else if (t < FI) { // üst üste üç sıkılmış halka; yıldız uç yivleri eğik döner
      const q = (t - FB) / (FI - FB) * 3, i = min(2, Math.floor(q)), f = q - i, c = [0.0345, 0.0352, 0.0335][i], R = [0.0066, 0.0062, 0.0062][i], yc = [0.0056, 0.0132, 0.0202][i] + 0.0012 * noise(ca * 2.4, i * 3.1, sa * 2.4, s) * min(1, i + 0.3); const e = i < 2 ? lerp(-1.25, 1.25, f) : lerp(-1.25, PI * 0.93, f), tw = a * (i === 2 ? LOBES : 21) + i * 1.9 + e * (i === 2 ? 1.5 : 1.15) + (i === 2 ? 0.9 : 1.6) * noise(ca * 2.6, sa * 2.6, i, s); let sf: number;
      if (i === 2) { const lobe = pow(0.5 + 0.5 * cos(tw), 0.75), star = 0.5 + 0.5 * cos(tw * 4 + e * 2); const am = 0.85 + 0.4 * noise(ca * 2.9, sa * 2.9, 9, s); sf = 0.76 + 0.4 * lobe * am + 0.1 * star; y = yc + 0.0042 * am * lobe * max(0, sin(e)); k = lobe * 0.6 + star * 0.4; } else { const star = 0.5 + 0.5 * cos(tw * 2), am = 0.75 + 0.5 * noise(ca * 5, sa * 5, i + 4, s); sf = 0.93 + 0.1 * star * am + 0.05 * noise(ca * 3.5, i, sa * 3.5, s); y = yc; k = 0.35 + 0.5 * star * am; }
      r = c + R * sf * cos(e); y += R * sf * sin(e) * 1.02; } else { const q = (t - FI) / (1 - FI), c = 0.0335 - 0.0058 * 0.9; well = 1; const sp = sin(q * 17 + a); r = lerp(c, 0, pow(q, 0.85)); y = lerp(0.0205, 0.0118, smooth(0, 0.34, q)) + 0.0009 * sp * smooth(0.15, 0.35, q) * smooth(1, 0.9, q) + 0.0004 * noise(ca * r * 150, 1, sa * r * 150, s); k = 0.5 + 0.4 * sp; if (t >= 1) r = 0; }
    r *= wob * sc; const x = ca * r, z = sa * r; let c = 0; if (p.crack && t > FB) { c = crackle(x + y * 0.8, z - y * 0.8, 0.013, 0.075, s, 0.25); const l = 1 - 0.028 * c; r *= l; y -= 0.0016 * c; }
    o[0] = ca * r; o[1] = max(0, y * hs); o[2] = sa * r; const d = 0.93 + 0.08 * k - 0.05 * well; if (br) { const b = 0.1 * k * (1 - well); rgb(o, d * (1 - 0.02 * b), d * (1 - 0.35 * b), d * (1 - b) * (1 - 0.03 * well)); } else rgb(o, d, d, d); if (c) { const m = 1 - 0.3 * c; o[3] *= m; o[4] *= m * 0.97; o[5] *= m * 0.9; } };
  return { bodies: [{ name: 'body', ...rings(NR, NS), fn: ringFn(NR, NS, surf), top: true }], caps: [crumbCap('body', 'crumb', s, { nu: 84, nv: 14, size: 0.0022, pore: 0.0012, crust: 0 })] };
}
