// Poz çekirdeği: gövde/ayak hedefleri (s), IK ile çözüm, serbest ve tutan kol, adım döngüsü, poz harmanlama.
import { ANK, B, BIND, FARM, HIP_Z, NB, P, PALM_Y, PALM_Z, Q, SHIN, THIGH, UARM, V, at, basisDown, eul, eulRel, fk, fkAll, ik, ikError, mulQ, rot, setP } from './rig';

export const PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos;
export const cl = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v, ss = (a: number, b: number, v: number) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t, fr = (v: number) => v - Math.floor(v);
/** yumuşak gürültü ±1 */
export const n1 = (t: number, k: number) => sin(t + k * 17.1) * 0.5 + sin(t * 2.17 + k * 41.7) * 0.3 + sin(t * 3.71 + k * 7.3) * 0.2;
/** [t0,v0,t1,v1,...] anahtar kareler, yumuşak geçiş */
export function K(t: number, a: readonly number[]): number { const n = a.length; if (t <= a[0]) return a[1]; for (let i = 2; i < n; i += 2) if (t < a[i]) { const u = (t - a[i - 2]) / (a[i] - a[i - 2]); return a[i - 1] + (a[i + 1] - a[i - 1]) * u * u * (3 - 2 * u); } return a[n - 1]; }

/** Gövde hedefleri. Açılar rad; pitch + geriye/yukarı, yaw + sağa, roll + sağa. */
export const s = {
  px: 0, py: 0.93, pz: 0, pyw: 0, ppt: 0, prl: 0, syw: 0, spt: 0, srl: 0, cyw: 0, cpt: 0, crl: 0,
  habs: false, hyw: 0, hpt: 0, hrl: 0, jaw: 0, hemx: 0, hemz: 0,
  rx: 0, ry: ANK, rz: 0.12, ryw: 0.18, rpt: 0, rrl: 0, lx: 0, ly: ANK, lz: -0.12, lyw: -0.18, lpt: 0, lrl: 0,
  rkx: 1, rky: 0, rkz: 0.2, lkx: 1, lky: 0, lkz: -0.2,
};
const S0 = { ...s }, SK = Object.keys(s) as (keyof typeof s)[]; void SK;
export function reset(): void { s.px = s.pz = s.pyw = s.ppt = s.prl = s.syw = s.spt = s.srl = s.cyw = s.cpt = s.crl = s.hyw = s.hpt = s.hrl = s.jaw = s.hemx = s.hemz = s.rx = s.rpt = s.rrl = s.lx = s.lpt = s.lrl = s.rky = s.lky = 0; s.py = S0.py; s.habs = false; s.ry = s.ly = ANK; s.rz = 0.12; s.lz = -0.12; s.ryw = 0.18; s.lyw = -0.18; s.rkx = s.lkx = 1; s.rkz = 0.2; s.lkz = -0.2; hold.left = hold.attach = false; }
/** Gövde ve bacakları çöz. */
export function solveBody(): void {
  setP(B.pelvis, s.px, s.py, s.pz); eul(B.pelvis, s.pyw, s.ppt, s.prl); fk(B.spine); eulRel(B.spine, B.pelvis, s.syw, s.spt, s.srl); fk(B.chest); eulRel(B.chest, B.spine, s.cyw, s.cpt, s.crl); fk(B.neck);
  let y = s.hyw, p = s.hpt, r = s.hrl; if (s.habs) { y -= s.pyw + s.syw + s.cyw; p -= s.ppt + s.spt + s.cpt; r -= s.prl + s.srl + s.crl; y = cl(y, -1.35, 1.35); p = cl(p, -1.0, 1.0); }
  eulRel(B.neck, B.chest, y * 0.4, p * 0.45, r * 0.45); fk(B.head); eulRel(B.head, B.neck, y * 0.6, p * 0.55, r * 0.55); fk(B.jaw); eulRel(B.jaw, B.head, 0, -s.jaw, 0);
  fk(B.rArm); fk(B.lArm); fk(B.rThigh); fk(B.lThigh); fk(B.hem); eul(B.hem, s.pyw, s.ppt * 0.35 + s.hemx, s.prl * 0.35 + s.hemz);
  ik(B.rThigh, B.rShin, s.rx, s.ry, s.rz, THIGH, SHIN, s.rkx, s.rky, s.rkz, false); fk(B.rFoot); eul(B.rFoot, s.ryw, s.rpt, s.rrl);
  ik(B.lThigh, B.lShin, s.lx, s.ly, s.lz, THIGH, SHIN, s.lkx, s.lky, s.lkz, false); fk(B.lFoot); eul(B.lFoot, s.lyw, s.lpt, s.lrl);
}
const armB = (sd: number) => sd > 0 ? B.rArm : B.lArm;
/** Serbest kol (göğse göre): fwd öne kaldırma, out yana açma, tw kol ekseninde dönüş, el dirsek bükümü. */
export function arm(sd: number, fwd: number, out: number, tw: number, el: number): void {
  const A = armB(sd), F = A + 1, co = cos(out), so = sin(out) * sd, cf = cos(fwd), sf = sin(fwd), dx = sf * co, dy = -cf * co, dz = so, fx = cf, fy = sf; // f ⟂ d (yaklaşık), z bileşeni 0
  const gx = -(dy * 0 - dz * fy), gy = -(dz * fx - dx * 0), gz = -(dx * fy - dy * fx), ct = cos(tw * sd), st = sin(tw * sd); // g = -(d×f)
  const hx = fx * ct + gx * st, hy = fy * ct + gy * st, hz = gz * st; rot(B.chest, dx, dy, dz); const Dx = V[0], Dy = V[1], Dz = V[2]; rot(B.chest, hx, hy, hz); const Hx = V[0], Hy = V[1], Hz = V[2], ce = cos(el), se = sin(el);
  basisDown(A, Dx, Dy, Dz, Hx, Hy, Hz); fk(F); basisDown(F, Dx * ce + Hx * se, Dy * ce + Hy * se, Dz * ce + Hz * se, Hx * ce - Dx * se, Hy * ce - Dy * se, Hz * ce - Dz * se); fk(A + 2);
}
/** Elin önkola göre dönüşü. flex + avuca, dev + başparmağa, tw kendi ekseninde. curl: parmak bükümü */
export function wrist(sd: number, flex: number, dev: number, tw: number, curl: number): void { const A = armB(sd); eulRel(A + 2, A + 1, tw * sd, dev, flex * sd); fingers(sd, curl); }
export function fingers(sd: number, curl: number): void { const H = armB(sd) + 2; fk(H + 1); eulRel(H + 1, H, 0, 0, curl * sd); }
/** Bileği hedefe götür (model uzayı), el önkolla düz devam eder. */
export function reach(sd: number, x: number, y: number, z: number, px: number, py: number, pz: number, flex = 0, curl = 0.35, tw = 0): void { const A = armB(sd); ik(A, A + 1, x, y, z, UARM, FARM, px, py, pz, true); fk(A + 2); wrist(sd, flex, 0, tw, curl); }

/** Eldeki eşya */
export const hold = { left: false /*sol el eşyaya kenetli*/, attach: false /*eşya sağ ele bağlı*/, gl: null as unknown as Float64Array, lx: 0, ly: 0, lz: 0, lpx: 0, lpy: -1, lpz: -0.3, lcurl: 1.1 };
type Grip = Float64Array;
const rz = (a: number): Grip => new Float64Array([0, 0, sin(a / 2), cos(a / 2)]);
const fromAxes = (d: [number, number, number], palm: [number, number, number]): Grip => { // -Y → d, +Z → avuç yönü
  const l = Math.hypot(...d), a = d.map(v => v / l), k = palm[0] * a[0] + palm[1] * a[1] + palm[2] * a[2], z = palm.map((v, i) => v - a[i] * k), zl = Math.hypot(...z), Z = z.map(v => v / zl), Y = a.map(v => -v), X = [Y[1] * Z[2] - Y[2] * Z[1], Y[2] * Z[0] - Y[0] * Z[2], Y[0] * Z[1] - Y[1] * Z[0]];
  basisDown(B.weapon, a[0], a[1], a[2], X[0], X[1], X[2]); return Q.slice(B.weapon * 4, B.weapon * 4 + 4);
};
export const G = { gun: rz(PI / 2 - 0.12), haft: rz(0.35), haftL: rz(0.35), pistolL: rz(PI / 2 - 0.4), guardL: fromAxes([0.86, 0.05, 0.5], [0, 1, 0]), pumpL: fromAxes([0.8, 0.05, 0.6], [0, 1, 0]), flat: rz(0) };
const tmpG = new Float64Array(4); /** sap tutuşu: bilek açısı θ (0: önkola dik, π/2: önkolla aynı doğrultuda) */
export const haftGrip = (th: number): Grip => { tmpG[0] = tmpG[1] = 0; tmpG[2] = sin(th / 2); tmpG[3] = cos(th / 2); return tmpG; };
/** Eli, eşya yerelindeki (x,y,z) noktasını avuçlayacak biçimde yerleştir. sd=+1 iken ulaşılamazsa eşya ele çekilir. */
export function grip(sd: number, x: number, y: number, z: number, g: Grip, px: number, py: number, pz: number, curl = 1.15): void {
  const A = armB(sd), H = A + 2, w = B.weapon * 4; mulQ(H, Q[w], Q[w + 1], Q[w + 2], Q[w + 3], g[0], g[1], g[2], g[3]);
  at(B.weapon, x, y, z); const gx = V[0], gy = V[1], gz = V[2]; rot(H, 0, PALM_Y, -PALM_Z * sd); const tx = gx - V[0], ty = gy - V[1], tz = gz - V[2];
  ik(A, A + 1, tx, ty, tz, UARM, FARM, px, py, pz, true); foreTwist(sd); fk(H);
  if (sd > 0) { if (ikError > 0.001) { const i = B.weapon * 3, h = H * 3; P[i] += P[h] - tx; P[i + 1] += P[h + 1] - ty; P[i + 2] += P[h + 2] - tz; } hold.attach = true; }
  else { hold.left = true; hold.gl = g; hold.lx = x; hold.ly = y; hold.lz = z; hold.lpx = px; hold.lpy = py; hold.lpz = pz; hold.lcurl = curl; }
  fingers(sd, curl);
}
/** Önkolu elin dönüşüne yarı yarıya uydur: bilekte burulma dağılsın */
function foreTwist(sd: number): void { const F = armB(sd) + 1; rot(F, 0, -1, 0); const dx = V[0], dy = V[1], dz = V[2]; rot(F, 1, 0, 0); const ex = V[0], ey = V[1], ez = V[2]; rot(F + 1, 1, 0, 0); if (V[0] * ex + V[1] * ey + V[2] * ez > -0.5) basisDown(F, dx, dy, dz, ex + V[0] * 0.8, ey + V[1] * 0.8, ez + V[2] * 0.8); }
/** Eşyayı elde taşı: el pozundan eşyanın dönüşümünü çıkar. */
export function carry(sd: number, x: number, y: number, z: number, g: Grip): void {
  const H = armB(sd) + 2, o = H * 4; mulQ(B.weapon, Q[o], Q[o + 1], Q[o + 2], Q[o + 3], -g[0], -g[1], -g[2], g[3]); at(H, 0, PALM_Y, -PALM_Z * sd); const a = V[0], b = V[1], c = V[2]; rot(B.weapon, x, y, z); setP(B.weapon, a - V[0], b - V[1], c - V[2]); if (sd > 0) hold.attach = true;
}
/** Nişan çerçevesi: göğüs kökünden (ileri, yukarı, sağ), yalnız yaw. Eşyayı oraya koy. */
export function placeW(yawF: number, f: number, u: number, r: number, yaw: number, pitch: number, roll: number): void { const c = cos(yawF), k = sin(yawF), i = B.chest * 3; setP(B.weapon, P[i] + c * f - k * r, P[i + 1] + u, P[i + 2] + k * f + c * r); eul(B.weapon, yawF + yaw, pitch, roll); }
/** Aynı çerçevede model noktası → V */
export function frameAt(yawF: number, f: number, u: number, r: number): void { const c = cos(yawF), k = sin(yawF), i = B.chest * 3; V[0] = P[i] + c * f - k * r; V[1] = P[i + 1] + u; V[2] = P[i + 2] + k * f + c * r; }
export function onChest(x: number, y: number, z: number, yaw: number, pitch: number, roll: number): void { at(B.chest, x, y, z); setP(B.weapon, V[0], V[1], V[2]); eulRel(B.weapon, B.chest, yaw, pitch, roll); }

/** Adım: duty yerde kalma oranı; basan ayak gövdeye göre tam -hızla geri gider (kayma yok). Sonuç foot'a yazılır. */
export const foot = { rx: 0, ry: 0, rz: 0, rpt: 0, lx: 0, ly: 0, lz: 0, lpt: 0 };
export function gait(ph0: number, L: number, duty: number, lift: number, heel: number, toe: number, bias: number, wid: number, run: number, dx: number, dz: number, limp = 0 /*-1 sol, +1 sağ kısa basar*/): void {
  const back = dx < -0.3;
  for (let i = 0; i < 2; i++) {
    const lame = limp * (i ? -1 : 1) > 0 ? Math.abs(limp) : 0, d = duty - lame * 0.12, ph = fr(ph0 + i * 0.5), half = L * d * 0.5; let al: number, y = 0, pt: number;
    if (ph < d) { const u = ph / d; al = mix(half, -half, u) + bias; const b = back ? 1 - u : u; pt = b > 0.55 ? -heel * ss(0.55, 1, b) : toe * (1 - ss(0, 0.2, b)); }
    else { const u = (ph - d) / (1 - d), e = u * u * (3 - 2 * u); al = mix(-half, half, e) + bias; y = lift * (1 - lame * 0.75) * sin(PI * Math.pow(u, mix(0.85, 0.72, run))); const b = back ? 1 - u : u; pt = mix(-heel, toe, ss(0.1, 0.9, b)) - run * 0.7 * sin(PI * Math.min(1, u * 1.25)); }
    pt *= 1 - 0.6 * Math.abs(dz) * (1 - Math.abs(dx)); const up = pt < 0 ? 0.13 * sin(-pt) : 0.07 * sin(pt), fw = pt < 0 ? 0.13 * (1 - cos(pt)) : 0, x = dx * al + fw, z = dz * al + (i ? -wid : wid);
    if (i) { foot.lx = x; foot.lz = z; foot.ly = ANK + y + up; foot.lpt = pt; } else { foot.rx = x; foot.rz = z; foot.ry = ANK + y + up; foot.rpt = pt; }
  }
}

// --- harmanlama ---
export const SNAP = NB * 4 + 3;
export function save(a: Float32Array): void { for (let i = 0; i < NB * 4; i++) a[i] = Q[i]; a[NB * 4] = P[0]; a[NB * 4 + 1] = P[1]; a[NB * 4 + 2] = P[2]; }
const relQ = new Float64Array(4), relP = new Float64Array(3);
/** Q/P'yi eski anlık görüntüden k (0 eski..1 yeni) oranında karıştır; eşya ele, sol el eşyaya yeniden bağlanır. */
export function blendFrom(a: Float32Array, k: number): void {
  const w = B.weapon * 4, h = B.rHand * 4, att = hold.attach;
  if (att) { mulQ(B.weapon, -Q[h], -Q[h + 1], -Q[h + 2], Q[h + 3], Q[w], Q[w + 1], Q[w + 2], Q[w + 3]); relQ.set(Q.subarray(w, w + 4)); const dx = P[B.weapon * 3] - P[B.rHand * 3], dy = P[B.weapon * 3 + 1] - P[B.rHand * 3 + 1], dz = P[B.weapon * 3 + 2] - P[B.rHand * 3 + 2]; conj(h, dx, dy, dz); relP.set(V); }
  for (let b = 0; b < NB; b++) { const o = b * 4, d = Q[o] * a[o] + Q[o + 1] * a[o + 1] + Q[o + 2] * a[o + 2] + Q[o + 3] * a[o + 3] < 0 ? -1 : 1; let x = a[o] * d * (1 - k) + Q[o] * k, y = a[o + 1] * d * (1 - k) + Q[o + 1] * k, z = a[o + 2] * d * (1 - k) + Q[o + 2] * k, v = a[o + 3] * d * (1 - k) + Q[o + 3] * k; const l = 1 / (Math.hypot(x, y, z, v) || 1); Q[o] = x * l; Q[o + 1] = y * l; Q[o + 2] = z * l; Q[o + 3] = v * l; }
  for (let i = 0; i < 3; i++) P[i] = mix(a[NB * 4 + i], P[i], k); fkAll();
  if (att) { mulQ(B.weapon, Q[h], Q[h + 1], Q[h + 2], Q[h + 3], relQ[0], relQ[1], relQ[2], relQ[3]); at(B.rHand, relP[0], relP[1], relP[2]); setP(B.weapon, V[0], V[1], V[2]); }
}
function conj(o: number, x: number, y: number, z: number): void { const qx = -Q[o], qy = -Q[o + 1], qz = -Q[o + 2], qw = Q[o + 3], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x); V[0] = x + qw * tx + qy * tz - qz * ty; V[1] = y + qw * ty + qz * tx - qx * tz; V[2] = z + qw * tz + qx * ty - qy * tx; }
export function regrip(): void { if (hold.left) grip(-1, hold.lx, hold.ly, hold.lz, hold.gl, hold.lpx, hold.lpy, hold.lpz, hold.lcurl); }
/** Zemine batan eklemleri yukarı iterek pelvisi kaldır. */
const LOW: [number, number][] = [[B.head, 0.09], [B.chest, 0.12], [B.pelvis, 0.11], [B.rFore, 0.045], [B.lFore, 0.045], [B.rHand, 0.03], [B.lHand, 0.03], [B.rShin, 0.06], [B.lShin, 0.06], [B.rFoot, 0.05], [B.lFoot, 0.05]];
export function liftGround(y0 = 0): void { let m = 0; for (const [b, r] of LOW) m = Math.max(m, y0 + r - P[b * 3 + 1]); if (m > 0) for (let b = 0; b < NB + 1; b++) P[b * 3 + 1] += m; }
export const JZ = HIP_Z; void BIND;
/** Yerde yatarken havada kalan elleri zemine indir. k: ağırlık */
export function restHands(k: number, y = 0.045): void { for (const sd of [1, -1]) { const H = sd > 0 ? B.rHand : B.lHand, S = sd > 0 ? B.rArm : B.lArm, e = H * 3, h = P[e + 1]; if (h > y + 0.02) { const dx = P[e] - P[S * 3], dz = P[e + 2] - P[S * 3 + 2], l = Math.hypot(dx, dz) || 1, m = Math.max(1, 0.34 / l); reach(sd, P[S * 3] + dx * mix(1, m, k), mix(h, y, k), P[S * 3 + 2] + dz * mix(1, m, k), 0, 0.15, 0.9 * sd, 0.1, 0.5); } } }
