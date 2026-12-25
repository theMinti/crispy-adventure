// Platformların paylaştığı biçimler: kabza, tetik, şarjör, yarık, dipçik takozu…
import { P, circ, strip, stripEnd, rect, type WB, type MatName, type Sec, type V3 } from './kit';
/** Eğimli tabanca kabzası: tepe merkezi (x,y) → dip merkezi. secs: [t, önArka, genişlik, öne kayma, üs?] */
export function grip(b: WB, x0: number, y0: number, x1: number, y1: number, secs: [number, number, number, number?, number?][], seg = 26): void {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), t = Math.atan2(dy, dx), ux = -Math.sin(t), uy = Math.cos(t), f = ux < 0 ? -1 : 1; void l;
  b.loft(secs.map(s => ({ x: x0 + dx * s[0] + ux * f * (s[3] ?? 0), y: y0 + dy * s[0] + uy * f * (s[3] ?? 0), w: s[2], h: s[1], n: s[4] ?? 2.8, t: t + (-Math.PI / 2 - t) * Math.max(0, 1 - s[0] / .3) }) as Sec), { seg });
}
/** Kavisli tetik dili; tepe (0,0), aşağı sarkar. flat: düz yüzlü */
export function trigger(b: WB, m: MatName, h = 26, flat = false, w = 7): void { b.mat(m); if (flat) b.ext(P(b, [-5, 2], [4, 2], [3.5, -h * .5], [4.5, -h, 1.5], [.5, -h - .5, 1.5], [-2, -h * .5]), w, { bev: 1 }); else b.ext(P(b, [-6, 2], [4, 2], [1, -h * .35, 6], [0, -h * .65, 6], [5, -h, 1.5], [1.5, -h - 1, 1.5], [-4.5, -h * .62, 6], [-5, -h * .3, 6]), w, { bev: 1.2 }); }
/** Silindir çevresine n adet koyu yarık (alev gizleyen, delikli kılıf). */
export function slots(b: WB, x0: number, x1: number, r: number, n: number, w: number, o: { y?: number; z?: number; ph?: number; skip?: (i: number) => boolean } = {}): void { if (!b.hi && n > 6) n = 6; b.mat('void'); for (let i = 0; i < n; i++) { if (o.skip?.(i)) continue; b.at(0, o.y ?? 0, o.z ?? 0, { rx: (o.ph ?? 0) + i / n * Math.PI * 2 }, () => b.box(x0, x1, r - 2, r + .18, -w / 2, w / 2, .1)); } }
/** Uzunlamasına oluklu silindir (tırtıl, topuz). */
export function knurl(b: WB, x0: number, x1: number, r: number, n = 24, w = 1.4, o: { y?: number; z?: number } = {}): void { if (!b.hi) return; for (let i = 0; i < n; i++) b.at(0, o.y ?? 0, o.z ?? 0, { rx: i / n * Math.PI * 2 }, () => b.box(x0, x1, r - .6, r + .7, -w / 2, w / 2, .3)); }
export function thread(b: WB, x0: number, x1: number, r: number, bore: number, o: { y?: number; z?: number } = {}): void { b.mat('bright'); b.pipe(x0, x1, r, bore, { ...o, seg: 18 }); if (b.hi) for (let x = x0 + 1.5; x < x1 - 1; x += 1.6) b.lathe([[x - .6, r], [x, r + .7], [x + .6, r]], { ...o, seg: 18 }); }
/** Kavisli/düz şarjör gövdesi. Köken: hazne ağzı merkezi (0,0). up: hazne içinde kalan kısım */
export function mag(b: WB, m: MatName, o: { w: number; d: number; len: number; a0?: number; bend?: number; up?: number; ribs?: [number, number, number][] /*from,to,ins*/; base?: number; baseM?: MatName; shift?: number; brass?: boolean; bev?: number }): void {
  const a0 = o.a0 ?? 0, bend = o.bend ?? 0, up = o.up ?? 34; const ux = -Math.sin(a0) * up, uy = Math.cos(a0) * up; b.mat(m); b.ext(strip(b, ux, uy, a0, 0, up + 4, o.w - 1), o.d - 1, { bev: .8 }); b.ext(strip(b, 0, 0, a0, bend, o.len, o.w), o.d, { bev: 1.6 });
  if (b.hi) { for (const r of o.ribs ?? []) b.ext(strip(b, 0, 0, a0, bend, o.len, o.w, r[0], r[1], r[2]), o.d + 2.2, { bev: 1 }); if (o.brass !== false) b.mat('brass').at(ux + 2, uy + 3, 0, { rz: a0 }, () => b.cyl(-o.w * .42, o.w * .22, Math.min(5.5, o.d * .24)).mat('copper').lathe([[o.w * .22, Math.min(4, o.d * .17)], [o.w * .32, Math.min(3, o.d * .14)], [o.w * .44, .4]])); }
  const [ex, ey, ea] = stripEnd(0, 0, a0, bend, o.len); const bh = o.base ?? 7; b.mat(o.baseM ?? m).at(ex, ey, 0, { rz: ea }, () => b.box(-o.w / 2 - 2.5, o.w / 2 + 2.5, -bh, 1, -o.d / 2 - 1.8, o.d / 2 + 1.8, 1.4));
}
/** Pahlı dikdörtgen kesit [z,y] */
export const oct = (w: number, y0: number, y1: number, c: number): [number, number][] => [[-w / 2 + c, y0], [w / 2 - c, y0], [w / 2, y0 + c], [w / 2, y1 - c], [w / 2 - c, y1], [-w / 2 + c, y1], [-w / 2, y1 - c], [-w / 2, y0 + c]];
/** Üstü yuvarlak (tünel) kesit [z,y] */
export const dome = (b: WB, w: number, y0: number, y1: number): [number, number][] => { const n = b.hi ? 12 : 4, r = w / 2, o: [number, number][] = [[-r, y0], [r, y0]]; const h = Math.min(r, y1 - y0); for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; o.push([Math.cos(a) * r, y1 - h + Math.sin(a) * h]); } return o; };
/** Tetik korkuluğu: şerit yol */
export function guard(b: WB, m: MatName, pts: V3[], w = 10, t = 2.6): void { b.mat(m); if (!b.hi) { b.wire(pts, 2.2); return; } b.at(0, 0, 0, { sz: w / (t * 2) }, () => b.wire(pts, t, { seg: 10, n: pts.length * 7, tension: .3 })); }
/** Yanlardaki koyu göz (pencere) */
export function eye(b: WB, x0: number, x1: number, y0: number, y1: number, z: number): void { b.mat('void'); b.box(x0, x1, y0, y1, z - .2, z + .2, 0); }
/** Kovan */
export function shell(b: WB, x: number, y: number, z: number, L: number, r: number, m: MatName = 'hullR'): void { b.mat('brass').lathe([[x, 0], [x, r * 1.1], [x + 2, r * 1.1], [x + 2, r], [x + L * .3, r], [x + L * .3, 0]], { y, z, seg: 16 }).mat(m).cyl(x + L * .28, x + L, r * .98, { y, z, seg: 16, ch: 1.5 }); }
export { P, circ, rect };
