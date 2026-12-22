// İskelet: kemik indeksleri, bağlama (bind) eksenleri, dördey matematiği, ileri kinematik ve analitik iki kemik IK.
// Model uzayı: +X ileri, +Y yukarı, +Z sağ. Uzuvlar bağlama pozunda -Y'ye sarkar.
// IK: kosinüs teoremiyle kapalı çözüm (genel bilinen yöntem; kod bu proje için yazıldı).

export const B = {
  pelvis: 0, spine: 1, chest: 2, head: 3, rArm: 4, rFore: 5, lArm: 6, lFore: 7,
  rThigh: 8, rShin: 9, rFoot: 10, lThigh: 11, lShin: 12, lFoot: 13, weapon: 14, launcher: 15, tool: 16, prop: 17,
} as const;
export const NB = 18;
export const HIP_Z = 0.1, SHO_Z = 0.2, THIGH = 0.42, SHIN = 0.41, UARM = 0.3, FARM = 0.34; // FARM: dirsek → avuç ortası
export const BIND = new Float64Array([
  0, 0.95, 0, 0, 1.04, 0, 0, 1.2, 0, 0, 1.5, 0,
  0, 1.43, SHO_Z, 0, 1.13, SHO_Z, 0, 1.43, -SHO_Z, 0, 1.13, -SHO_Z,
  0, 0.92, HIP_Z, 0, 0.5, HIP_Z, 0, 0.09, HIP_Z, 0, 0.92, -HIP_Z, 0, 0.5, -HIP_Z, 0, 0.09, -HIP_Z,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
]);
const PARENT = [-1, 0, 1, 2, 2, 4, 2, 6, 0, 8, 9, 0, 11, 12];

/** Çalışma alanı: model uzayında kemik dönüşleri ve konumları. */
export const Q = new Float64Array(NB * 4), P = new Float64Array(NB * 3);
/** qRot / localTo çıktısı */
export const V = new Float64Array(3);
export let ikError = 0; // son çözümde ulaşılamayan mesafe (yalnız denetim betiği okur)

/** RotY(-yaw)·RotZ(pitch)·RotX(roll). pitch + yukarı, roll + sağa yatma. */
export function eul(b: number, yaw: number, pitch: number, roll: number): void {
  const o = b * 4, sy = Math.sin(-yaw / 2), cy = Math.cos(yaw / 2), sz = Math.sin(pitch / 2), cz = Math.cos(pitch / 2), sx = Math.sin(roll / 2), cx = Math.cos(roll / 2);
  const x = sy * sz, y = sy * cz, z = cy * sz, w = cy * cz;
  Q[o] = w * sx + x * cx; Q[o + 1] = y * cx + z * sx; Q[o + 2] = z * cx - y * sx; Q[o + 3] = w * cx - x * sx;
}
/** Q[b] = Q[parent]·euler */
export function eulRel(b: number, parent: number, yaw: number, pitch: number, roll: number): void {
  eul(b, yaw, pitch, roll); mulInto(b, parent, b);
}
export function mulInto(out: number, a: number, b: number): void {
  const i = a * 4, j = b * 4, o = out * 4, ax = Q[i], ay = Q[i + 1], az = Q[i + 2], aw = Q[i + 3], bx = Q[j], by = Q[j + 1], bz = Q[j + 2], bw = Q[j + 3];
  Q[o] = aw * bx + ax * bw + ay * bz - az * by; Q[o + 1] = aw * by - ax * bz + ay * bw + az * bx;
  Q[o + 2] = aw * bz + ax * by - ay * bx + az * bw; Q[o + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
/** V = Q[b] · (x,y,z) */
export function rot(b: number, x: number, y: number, z: number): void {
  const o = b * 4, qx = Q[o], qy = Q[o + 1], qz = Q[o + 2], qw = Q[o + 3];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  V[0] = x + qw * tx + qy * tz - qz * ty; V[1] = y + qw * ty + qz * tx - qx * tz; V[2] = z + qw * tz + qx * ty - qy * tx;
}
/** V = kemiğin yerel noktası (eksenine göre) → model uzayı */
export function at(b: number, x: number, y: number, z: number): void { rot(b, x, y, z); const o = b * 3; V[0] += P[o]; V[1] += P[o + 1]; V[2] += P[o + 2]; }
/** Çocuğun konumunu ebeveyn dönüşünden hesapla. */
export function fk(b: number): void {
  const a = PARENT[b], i = b * 3, j = a * 3; rot(a, BIND[i] - BIND[j], BIND[i + 1] - BIND[j + 1], BIND[i + 2] - BIND[j + 2]);
  P[i] = P[j] + V[0]; P[i + 1] = P[j + 1] + V[1]; P[i + 2] = P[j + 2] + V[2];
}
/** Q[b]: -Y → d, +X → f'nin d'ye dik bileşeni */
export function basisDown(b: number, dx: number, dy: number, dz: number, fx: number, fy: number, fz: number): void {
  const k = fx * dx + fy * dy + fz * dz; let xx = fx - dx * k, xy = fy - dy * k, xz = fz - dz * k, l = Math.hypot(xx, xy, xz);
  if (l < 1e-4) { xx = 1 - dx * dx; xy = -dx * dy; xz = -dx * dz; l = Math.hypot(xx, xy, xz) || 1; }
  xx /= l; xy /= l; xz /= l; const yx = -dx, yy = -dy, yz = -dz, zx = xy * yz - xz * yy, zy = xz * yx - xx * yz, zz = xx * yy - xy * yx;
  const o = b * 4, t = xx + yy + zz; let s: number;
  if (t > 0) { s = Math.sqrt(t + 1) * 2; Q[o + 3] = s / 4; Q[o] = (yz - zy) / s; Q[o + 1] = (zx - xz) / s; Q[o + 2] = (xy - yx) / s; }
  else if (xx > yy && xx > zz) { s = Math.sqrt(1 + xx - yy - zz) * 2; Q[o + 3] = (yz - zy) / s; Q[o] = s / 4; Q[o + 1] = (yx + xy) / s; Q[o + 2] = (zx + xz) / s; }
  else if (yy > zz) { s = Math.sqrt(1 + yy - xx - zz) * 2; Q[o + 3] = (zx - xz) / s; Q[o] = (yx + xy) / s; Q[o + 1] = s / 4; Q[o + 2] = (zy + yz) / s; }
  else { s = Math.sqrt(1 + zz - xx - yy) * 2; Q[o + 3] = (xy - yx) / s; Q[o] = (zx + xz) / s; Q[o + 1] = (zy + yz) / s; Q[o + 2] = s / 4; }
}
/** up/lo kemiklerini, P[up] kökünden (tx,ty,tz) hedefine çöz. (px,py,pz): eklemin bükülme yönü. arm=true → +X ekseni bükülmenin tersine bakar. */
export function ik(up: number, lo: number, tx: number, ty: number, tz: number, a: number, b: number, px: number, py: number, pz: number, arm: boolean): void {
  const i = up * 3; let nx = tx - P[i], ny = ty - P[i + 1], nz = tz - P[i + 2]; const d = Math.hypot(nx, ny, nz) || 1e-5; nx /= d; ny /= d; nz /= d;
  ikError = Math.max(0, d - a - b);
  const c = Math.min(Math.max(d, Math.abs(a - b) + 0.06), a + b - 0.004), m = (a * a - b * b + c * c) / (2 * c), h = Math.sqrt(Math.max(0, a * a - m * m));
  let k = px * nx + py * ny + pz * nz, ox = px - nx * k, oy = py - ny * k, oz = pz - nz * k, l = Math.hypot(ox, oy, oz);
  if (l < 1e-3) { ox = ny; oy = -nx; oz = 0.01; k = ox * nx + oy * ny + oz * nz; ox -= nx * k; oy -= ny * k; oz -= nz * k; l = Math.hypot(ox, oy, oz); }
  ox /= l; oy /= l; oz /= l; const s = arm ? -1 : 1, j = lo * 3;
  const mx = nx * m + ox * h, my = ny * m + oy * h, mz = nz * m + oz * h;
  basisDown(up, mx / a, my / a, mz / a, ox * s, oy * s, oz * s);
  basisDown(lo, (nx * c - mx) / b, (ny * c - my) / b, (nz * c - mz) / b, ox * s, oy * s, oz * s);
  P[j] = P[i] + mx; P[j + 1] = P[i + 1] + my; P[j + 2] = P[i + 2] + mz;
}
/** Tüm gövde zincirinin konumlarını Q'dan yeniden kur (harmanlama sonrası). */
export function fkAll(): void { for (let b = 1; b < 14; b++) fk(b); }
