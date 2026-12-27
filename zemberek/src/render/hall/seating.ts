// Salonun seyirci tarafı ölçüleri: koltuk yerleri, balkon/loca korkulukları, parter eğimi. three'ye bağımlı değildir.
// Yön: ry = three rotation.y; oturanın yerel +Z'si sahneye bakar. y = ayak basılan zemin.
import { STAGE } from '../../core/layout';

/** Parter sıralarının ve zemin eğiminin merkezi (0, HOUSE_CZ); sıralar bu noktanın çevresinde yaydır. */
export const HOUSE_CZ = -10;
/** Parter zemin yüksekliği (düzgün eğim, basamak yok) */
export function houseFloorY(x: number, z: number): number { const r = Math.hypot(x, z - HOUSE_CZ); return STAGE.hallFloor + Math.min(1.1, Math.max(0, r - 15) * 0.065); }

/** At nalı plan: z=HORSE.z0'a dek düz yan (localar), sonra yarım elips (balkon). İç = korkuluk hattı, dış = duvar. */
export const HORSE = { zStart: 4.5, z0: 14, ax: 11.2, bz: 7.5, wallAx: STAGE.hallHalfW, wallBz: STAGE.hallBack - 14 };
/** Balkon katları: döşeme üstü y, korkuluk üst kenarı y, döşeme altı y */
export const BALCONIES: { floorY: number; railTop: number; under: number }[] = [
  { floorY: 3.0, railTop: 3.82, under: 2.62 },
  { floorY: 6.4, railTop: 7.22, under: 6.02 },
];
/** Korkuluk: hat üstünde kalınlık 0.22 m; kol dayama yüzeyi railTop'ta. Balkonun arka sırası bir basamak yüksektir. */
export const RAIL = { height: 0.82, thick: 0.22, rowStep: 0.32, rowOffsets: [0.75, 1.72] as const };
export const BOXES = { perSide: 5, width: 1.9, z0: HORSE.zStart };

/** Korkuluk hattından d metre geride nokta; t: 0 = sağ (+X) başlangıç, 1 = sol (-X) (yalnız elips kısmı). */
export function balconyPoint(t: number, d = 0): { x: number; z: number; nx: number; nz: number } {
  const a = t * Math.PI, c = Math.cos(a), s = Math.sin(a); let nx = c / HORSE.ax, nz = s / HORSE.bz; const l = Math.hypot(nx, nz); nx /= l; nz /= l;
  return { x: HORSE.ax * c + nx * d, z: HORSE.z0 + HORSE.bz * s + nz * d, nx, nz };
}

export interface HouseSeat { x: number; y: number; z: number; ry: number; box: boolean }
const face = (x: number, z: number, tz: number) => Math.atan2(-x, tz - z);
/** Sıra: önce parter (önden arkaya; HOUSE_PARTERRE adet), sonra localar, sonra balkonlar (kat kat, önce ön sıra). */
export const HOUSE_SEATS: HouseSeat[] = [];
/** Parter sıraları: yarıçap ve yan başına koltuk (orta koridor |x| < 0.95) */
export const PARTERRE_ROWS: { r: number; n: number }[] = [8, 8, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12, 12].map((n, i) => ({ r: 16.6 + i * 1.02, n }));
for (const { r, n } of PARTERRE_ROWS) for (let k = -n; k < n; k++) {
  const s = k < 0 ? -1 : 1, i = k < 0 ? -k - 1 : k, a = s * (1.25 + i * 0.6) / r, x = Math.sin(a) * r, z = HOUSE_CZ + Math.cos(a) * r;
  HOUSE_SEATS.push({ x, y: houseFloorY(x, z), z, ry: face(x, z, HOUSE_CZ), box: false });
}
export const HOUSE_PARTERRE = HOUSE_SEATS.length;
for (const b of BALCONIES) for (const s of [-1, 1]) for (let i = 0; i < BOXES.perSide; i++) {
  const zc = BOXES.z0 + BOXES.width * (i + 0.5);
  for (const [dx, dz] of [[0.65, -0.42], [0.65, 0.42], [1.6, -0.4], [1.6, 0.44]]) { const x = s * (HORSE.ax + dx), z = zc + dz; HOUSE_SEATS.push({ x, y: b.floorY, z, ry: face(x, z, -5), box: true }); }
}
for (const b of BALCONIES) RAIL.rowOffsets.forEach((d, row) => {
  // eşit yay aralığı (~0.64 m)
  const N = 400, L: number[] = [0]; let p = balconyPoint(0, d); for (let i = 1; i <= N; i++) { const q = balconyPoint(i / N, d); L.push(L[i - 1] + Math.hypot(q.x - p.x, q.z - p.z)); p = q; }
  const len = L[N], n = Math.floor((len - 0.6) / 0.64);
  for (let k = 0; k <= n; k++) { const l = len / 2 + (k - n / 2) * 0.64; let i = 1; while (i < N && L[i] < l) i++; const q = balconyPoint((i - 1 + (l - L[i - 1]) / (L[i] - L[i - 1])) / N, d); HOUSE_SEATS.push({ x: q.x, y: b.floorY + row * RAIL.rowStep, z: q.z, ry: face(q.x, q.z, -5), box: false }); }
});
