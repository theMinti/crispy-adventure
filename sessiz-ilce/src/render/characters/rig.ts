// İskelet: kemikler, bağlama (bind) eksenleri, dördey matematiği, ileri kinematik, iki kemikli kapalı çözüm IK.
// Model uzayı: +X ileri, +Y yukarı, +Z sağ. Kollar ve parmaklar bağlama pozunda -Y'ye sarkar; avuç içe, başparmak öne bakar.
// Eski oyunumuzdaki (../src/render/infantry/rig.ts) çekirdekten büyütüldü: boyun, çene, el, parmak ve sarkan kumaş kemikleri eklendi.

export const B = {
  pelvis: 0, spine: 1, chest: 2, neck: 3, head: 4, jaw: 5,
  rArm: 6, rFore: 7, rHand: 8, rFing: 9, lArm: 10, lFore: 11, lHand: 12, lFing: 13,
  rThigh: 14, rShin: 15, rFoot: 16, lThigh: 17, lShin: 18, lFoot: 19, hem: 20,
  weapon: 21, // yalnız CPU: eldeki eşya
} as const;
export const NB = 21, NQ = 22;
export const SHO_Y = 1.425, SHO_Z = 0.178, HIP_Y = 0.92, HIP_Z = 0.092, ANK = 0.085;
export const UARM = 0.285, FARM = 0.255, THIGH = 0.42, SHIN = 0.415;
/** el yerelinde avuç ortası (sap ekseni buradan geçer); z: sağ el için eksi */
export const PALM_Y = -0.078, PALM_Z = 0.03;
const EL = SHO_Y - UARM, WR = EL - FARM, KN = HIP_Y - THIGH;
export const BIND = new Float64Array([
  0, 0.95, 0, -0.005, 1.05, 0, -0.01, 1.2, 0, -0.012, 1.465, 0, 0.005, 1.54, 0, 0.0, 1.585, 0,
  0, SHO_Y, SHO_Z, 0, EL, SHO_Z, 0, WR, SHO_Z, 0, WR - 0.092, SHO_Z, 0, SHO_Y, -SHO_Z, 0, EL, -SHO_Z, 0, WR, -SHO_Z, 0, WR - 0.092, -SHO_Z,
  0, HIP_Y, HIP_Z, 0, KN, HIP_Z, 0, ANK, HIP_Z, 0, HIP_Y, -HIP_Z, 0, KN, -HIP_Z, 0, ANK, -HIP_Z, 0, 0.98, 0,
  0, 0, 0,
]);
export const ELBOW_Y = EL, WRIST_Y = WR, KNEE_Y = KN;
const PARENT = [-1, 0, 1, 2, 3, 4, 2, 6, 7, 8, 2, 10, 11, 12, 0, 14, 15, 0, 17, 18, 0, 8];

/** Çalışma alanı: model uzayında dönüş ve konum. */
export const Q = new Float64Array(NQ * 4), P = new Float64Array(NQ * 3), V = new Float64Array(3);
/** Vücut ölçüsü (kişi başına): omuz/kalça genişlik çarpanı, boyun uzaması (m) */
export const D = { sho: 1, hip: 1, neck: 0 };
export let ikError = 0;

/** RotY(-yaw)·RotZ(pitch)·RotX(roll). pitch + yukarı/öne kaldırır, roll + sağa yatırır. */
export function eul(b: number, yaw: number, pitch: number, roll: number): void {
  const o = b * 4, sy = Math.sin(-yaw / 2), cy = Math.cos(yaw / 2), sz = Math.sin(pitch / 2), cz = Math.cos(pitch / 2), sx = Math.sin(roll / 2), cx = Math.cos(roll / 2);
  const x = sy * sz, y = sy * cz, z = cy * sz, w = cy * cz;
  Q[o] = w * sx + x * cx; Q[o + 1] = y * cx + z * sx; Q[o + 2] = z * cx - y * sx; Q[o + 3] = w * cx - x * sx;
}
export function eulRel(b: number, parent: number, yaw: number, pitch: number, roll: number): void { eul(b, yaw, pitch, roll); mulInto(b, parent, b); }
export function mulInto(out: number, a: number, b: number): void {
  const i = a * 4, j = b * 4; mulQ(out, Q[i], Q[i + 1], Q[i + 2], Q[i + 3], Q[j], Q[j + 1], Q[j + 2], Q[j + 3]);
}
/** Q[out] = a·b (açık bileşenler) */
export function mulQ(out: number, ax: number, ay: number, az: number, aw: number, bx: number, by: number, bz: number, bw: number): void {
  const o = out * 4;
  Q[o] = aw * bx + ax * bw + ay * bz - az * by; Q[o + 1] = aw * by - ax * bz + ay * bw + az * bx;
  Q[o + 2] = aw * bz + ax * by - ay * bx + az * bw; Q[o + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
/** V = Q[b]·(x,y,z) */
export function rot(b: number, x: number, y: number, z: number): void {
  const o = b * 4, qx = Q[o], qy = Q[o + 1], qz = Q[o + 2], qw = Q[o + 3];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  V[0] = x + qw * tx + qy * tz - qz * ty; V[1] = y + qw * ty + qz * tx - qx * tz; V[2] = z + qw * tz + qx * ty - qy * tx;
}
/** V = kemiğin yerel noktası → model uzayı */
export function at(b: number, x: number, y: number, z: number): void { rot(b, x, y, z); const o = b * 3; V[0] += P[o]; V[1] += P[o + 1]; V[2] += P[o + 2]; }
export function setP(b: number, x: number, y: number, z: number): void { const i = b * 3; P[i] = x; P[i + 1] = y; P[i + 2] = z; }
/** Çocuğun konumunu ebeveyn dönüşünden hesapla (kişi ölçüleriyle). */
export function fk(b: number): void {
  const a = PARENT[b], i = b * 3, j = a * 3; let y = BIND[i + 1] - BIND[j + 1], z = BIND[i + 2] - BIND[j + 2];
  if (b === B.head) y += D.neck; else if (b === B.rArm || b === B.lArm) z *= D.sho; else if (b === B.rThigh || b === B.lThigh) z *= D.hip;
  rot(a, BIND[i] - BIND[j], y, z); P[i] = P[j] + V[0]; P[i + 1] = P[j + 1] + V[1]; P[i + 2] = P[j + 2] + V[2];
}
/** Q[b]: sütunları verilen dik eksenler (x, y, z = x×y) */
export function basis(b: number, xx: number, xy: number, xz: number, yx: number, yy: number, yz: number): void {
  const zx = xy * yz - xz * yy, zy = xz * yx - xx * yz, zz = xx * yy - xy * yx, o = b * 4, t = xx + yy + zz; let s: number;
  if (t > 0) { s = Math.sqrt(t + 1) * 2; Q[o + 3] = s / 4; Q[o] = (yz - zy) / s; Q[o + 1] = (zx - xz) / s; Q[o + 2] = (xy - yx) / s; }
  else if (xx > yy && xx > zz) { s = Math.sqrt(1 + xx - yy - zz) * 2; Q[o + 3] = (yz - zy) / s; Q[o] = s / 4; Q[o + 1] = (yx + xy) / s; Q[o + 2] = (zx + xz) / s; }
  else if (yy > zz) { s = Math.sqrt(1 + yy - xx - zz) * 2; Q[o + 3] = (zx - xz) / s; Q[o] = (yx + xy) / s; Q[o + 1] = s / 4; Q[o + 2] = (zy + yz) / s; }
  else { s = Math.sqrt(1 + zz - xx - yy) * 2; Q[o + 3] = (xy - yx) / s; Q[o] = (zx + xz) / s; Q[o + 1] = (zy + yz) / s; Q[o + 2] = s / 4; }
}
/** Q[b]: -Y → d (birim), +X → f'nin d'ye dik bileşeni */
export function basisDown(b: number, dx: number, dy: number, dz: number, fx: number, fy: number, fz: number): void {
  const k = fx * dx + fy * dy + fz * dz; let xx = fx - dx * k, xy = fy - dy * k, xz = fz - dz * k, l = Math.hypot(xx, xy, xz);
  if (l < 1e-4) { xx = 1 - dx * dx; xy = -dx * dy; xz = -dx * dz; l = Math.hypot(xx, xy, xz); if (l < 1e-4) { xx = 0; xy = 1; xz = 0; l = 1; } }
  basis(b, xx / l, xy / l, xz / l, -dx, -dy, -dz);
}
/** up/lo kemiklerini P[up] kökünden hedefe çöz. (px,py,pz): eklemin (dirsek/diz) baktığı yön. arm → ön yüz (+X) eklemin tersine bakar. */
export function ik(up: number, lo: number, tx: number, ty: number, tz: number, a: number, b: number, px: number, py: number, pz: number, arm: boolean): void {
  const i = up * 3; let nx = tx - P[i], ny = ty - P[i + 1], nz = tz - P[i + 2]; const d = Math.hypot(nx, ny, nz) || 1e-5; nx /= d; ny /= d; nz /= d;
  ikError = Math.max(0, d - a - b);
  const c = Math.min(Math.max(d, Math.abs(a - b) + 0.05), a + b - 0.002), m = (a * a - b * b + c * c) / (2 * c), h = Math.sqrt(Math.max(0, a * a - m * m));
  let k = px * nx + py * ny + pz * nz, ox = px - nx * k, oy = py - ny * k, oz = pz - nz * k, l = Math.hypot(ox, oy, oz);
  if (l < 1e-3) { ox = ny; oy = -nx; oz = 0.01; k = ox * nx + oy * ny + oz * nz; ox -= nx * k; oy -= ny * k; oz -= nz * k; l = Math.hypot(ox, oy, oz) || 1; }
  ox /= l; oy /= l; oz /= l; const s = arm ? -1 : 1, j = lo * 3;
  const mx = nx * m + ox * h, my = ny * m + oy * h, mz = nz * m + oz * h;
  basisDown(up, mx / a, my / a, mz / a, ox * s, oy * s, oz * s);
  basisDown(lo, (nx * c - mx) / b, (ny * c - my) / b, (nz * c - mz) / b, ox * s, oy * s, oz * s);
  P[j] = P[i] + mx; P[j + 1] = P[i + 1] + my; P[j + 2] = P[i + 2] + mz;
}
/** Harmanlama sonrası tüm zincirin konumlarını dönüşlerden yeniden kur (pelvis hariç). */
export function fkAll(): void { for (let b = 1; b < NB; b++) fk(b); }
