// Süslerin estetik dizilimi: koltuklar (gül/tepe üstü), kenar çemberi, merkez öbeği, seyrek ve kümeli serpme. Sonuç: örnek matrisleri.
import * as THREE from 'three';
import type { Placed, ToppingId } from '../../core/types';
import { lerp, mulberry, type Rng } from '../../core/rng';
import { V } from './geomkit';
import type { Piped } from './piping';
import type { Area, Field } from './surface';
import { topping, type Topping } from './toppings';
export interface Item { id: string; variant: number; m: THREE.Matrix4; tint: THREE.Color | null }
const UP = V(0, 1, 0), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), P0 = V(), SC = V();
export function matrixOf(t: Topping, p: THREE.Vector3, n: THREE.Vector3, rot: number, s: number, variant: number, sink = t.sink) { const N = V().copy(UP).lerp(n, t.align).normalize(); q0.setFromUnitVectors(UP, N); q1.setFromAxisAngle(UP, rot); q0.multiply(q1); const m = new THREE.Matrix4().compose(P0.copy(p).addScaledVector(N, -sink * s), q0, SC.set(s, s, s)), pose = t.variants[variant].pose; return pose ? m.multiply(pose) : m; }
const tintOf = (t: Topping, r: Rng) => { if (!t.tints && !t.vary) return null; const c = new THREE.Color(1, 1, 1); if (t.tints) c.set(t.tints[Math.floor(r() * t.tints.length)]); if (t.vary) { const k = 1 + (r() - 0.5) * 2 * t.vary; c.r *= k; c.g *= k; c.b *= k * (1 - t.vary * 0.3 * r()); } return c; };
export function placedItem(p: Placed, i: number): Item { const t = topping(p.id), r = mulberry(i * 733 + Math.round((p.x + p.z * 3) * 1e5) + 7), v = t.mode === "feature" ? 0 : Math.floor(r() * t.variants.length); const n = V(p.nx, p.ny, p.nz); if (n.lengthSq() < 1e-6) n.set(0, 1, 0); n.normalize(); const tt = n.y < 0.5 && t.h < 0.03 ? { ...t, align: 1 } : t; return { id: p.id, variant: v, m: matrixOf(tt, V(p.x, p.y, p.z), n, p.rot, p.s || 1, v), tint: tintOf(t, r) }; }
export function arrange(a: Area, f: Field, pp: Piped | null, list: { id: ToppingId; n: number }[], seed: number, text: boolean): Item[] {
  const out: Item[] = [], occ: { x: number; z: number; r: number }[] = [], n = V(), TAU = Math.PI * 2, peak = pp?.peak, seats = pp?.seats ?? [], usedSeat = new Set<number>(), inner = pp && !peak ? pp.band : 0;
  const free = (x: number, z: number, r: number, k = 0.86) => !a.void?.(x, z) && occ.every(o => Math.hypot(o.x - x, o.z - z) > (o.r + r) * k);
  list.forEach((L, li) => {
    const t = topping(L.id), R = mulberry(seed * 919 + li * 57 + 3), N = Math.min(400, Math.max(0, Math.round(L.n))), sc = t.mode === 'scatter' ? 1 : Math.min(1, lerp(0.62, 1, (a.min - 0.02) / 0.04)) * (peak ? 0.92 : 1), rad = t.rad * sc; let done = 0;
    const put = (x: number, z: number, rot: number, o: { s?: number; v?: number; nn?: THREE.Vector3; y?: number; sink?: number; mark?: boolean } = {}) => { const s = sc * (o.s ?? 0.93 + R() * 0.14), y = o.y ?? f.sit(x, z, t.rad * s, n), v = o.v ?? Math.floor(R() * t.variants.length); if (o.y !== undefined) n.set(0, 1, 0); if (o.nn) n.copy(o.nn); out.push({ id: L.id, variant: v, m: matrixOf(t, V(x, y, z), n, rot, s, v, o.sink), tint: tintOf(t, R) }); if (o.mark !== false) occ.push({ x, z, r: t.rad * s }); done++; };
    if (t.mode === 'scatter') {
      const cl = Array.from({ length: 3 + Math.floor(N / 25) }, () => [R() * TAU, Math.sqrt(R()) * 0.72]); let tries = N * 14; const lim = peak ? peak.r / a.min : 0.93; while (done < N && tries-- > 0) { let x: number, z: number; if (R() < 0.62) { x = (R() * 2 - 1) * a.hx; z = (R() * 2 - 1) * a.hz; } else { const c = cl[Math.floor(R() * cl.length)], g = Math.sqrt(-2 * Math.log(1 - R() * 0.98)) * 0.13, h = R() * TAU; x = (Math.cos(c[0]) * c[1] + Math.cos(h) * g) * a.hx; z = (Math.sin(c[0]) * c[1] + Math.sin(h) * g) * a.hz; } if (a.sd(x, z) > -a.min * (1 - lim) - t.rad * 0.4 || !free(x, z, t.rad, 0.62)) continue; f.sit(x, z, t.rad, n); if (n.y < 0.3) continue; put(x, z, R() * TAU, { mark: N < 160 && t.rad > 0.002, s: 0.85 + R() * 0.3 }); } return;
    }
    if (L.id === 'candle') { const ro = N === 1 ? 0 : a.min * (inner ? Math.max(0.2, 1 - inner / a.min - 0.12) : 0.52); for (let i = 0; i < N; i++) { const h = (i / N) * TAU + 0.4; put(Math.cos(h) * ro, Math.sin(h) * ro * (a.hz / a.min), 0, { s: 1 }); } return; }
    if (peak) {
      if (N === 1) { put(peak.x, peak.z, 0.6, { y: peak.y - t.h * (L.id === 'mint' ? 0.1 : 0.42), v: 0, sink: 0 }); return; }
      const all = list.reduce((s, q) => s + (topping(q.id).mode === 'feature' ? q.n : 0), 0); for (let i = 0; i < N; i++) { let best: [number, number] | null = null; for (let k = 0; k < 60 && !best; k++) { const h = ((i + k * 0.37) / N) * TAU + li * 1.1 + 0.5, ro = peak.r * (0.42 + 0.3 * R() + (all > 7 ? 0.08 : 0)); const x = Math.cos(h) * ro, z = Math.sin(h) * ro; if (free(x, z, rad)) best = [x, z]; } if (best) put(best[0], best[1], Math.atan2(best[0], best[1])); } return;
    }
    if (seats.length && t.mode === 'feature' && N >= 4) { const m = Math.min(N, seats.length); for (let i = 0; i < m; i++) { const k = Math.round((i * seats.length) / m) % seats.length; if (usedSeat.has(k)) continue; usedSeat.add(k); const s = seats[k]; if (a.void?.(s.x, s.z)) { done++; continue; } put(s.x, s.z, Math.atan2(s.x, s.z), { v: i % 2 && t.variants.length > 1 ? 1 : 0, s: Math.min(1.12, (s.r * 1.02) / t.rad) / 1, y: f.sit(s.x, s.z, t.rad, n) - t.h * (L.id === 'strawberry' ? 0.2 : 0.1) }); } }
    const left = N - done; if (left <= 0) return;
    if (t.mode === 'loose' && (left > 5 || a.narrow)) { const pad = Math.max(inner, rad * 0.9); for (let i = 0; i < left; i++) { let bx = 0, bz = 0, bd = -1; for (let k = 0; k < 26; k++) { const x = (R() * 2 - 1) * a.hx, z = (R() * 2 - 1) * a.hz; if (a.sd(x, z) > -pad || a.void?.(x, z)) continue; let d = 1; for (const o of occ) d = Math.min(d, Math.hypot(o.x - x, o.z - z) - o.r - rad); d += R() * rad * 0.5; if (d > bd) { bd = d; bx = x; bz = z; } } if (bd > -rad * 0.5) put(bx, bz, R() * TAU); } return; }
    if (L.id === 'lemon-slice' && left <= 5) { for (let i = 0; i < left; i++) { const h = (i / left) * TAU + 0.5, ro = left > 1 ? rad * 0.62 : 0, x = Math.cos(h) * ro, z = Math.sin(h) * ro; f.sit(x, z, rad, n); put(x, z, -h + R(), { y: f.at(0, 0) + rad * 0.2, s: 1, nn: V(-Math.sin(h) * 0.34 + Math.cos(h) * 0.12, 1, Math.cos(h) * 0.34 + Math.sin(h) * 0.12).normalize() }); } return; }
    const clusterMax = 7; if (left > clusterMax && !text ? true : left > clusterMax) { // kenar çemberi (gerekirse iki sıra)
      let rest = left, ins = Math.max(inner + rad * 0.9, rad * 1.18); while (rest > 0 && ins < a.min) { const cap = Math.floor(a.peri(-ins) / (rad * 2.02)), m = Math.min(rest, Math.max(1, cap)); for (let i = 0; i < m; i++) { const o = a.out((i + 0.5) / m, -ins); if (a.void?.(o.x, o.z)) continue; put(o.x, o.z, Math.atan2(o.nx, o.nz), { v: i % 2 && t.variants.length > 1 ? 1 : 0 }); } rest -= m; ins += rad * 2.1; } return; }
    // merkez öbeği; yazı varsa arkaya
    const cx = 0, cz = text ? -(a.hz - inner) * 0.62 : 0; for (let i = 0; i < left; i++) for (let k = 0; k < 140; k++) { const h = k * 2.39996 + li * 1.7 + 0.7, ro = rad * 0.5 * Math.sqrt(k + (left > 1 || occ.length ? 0.6 : 0)), x = cx + Math.cos(h) * ro * (text ? 1.7 : 1), z = cz + Math.sin(h) * ro * (text ? 0.6 : 1); if (a.sd(x, z) > -rad * 0.4 || !free(x, z, rad, 0.8)) continue; put(x, z, left === 1 ? 0.5 : Math.atan2(x - cx, z - cz)); break; }
  }); return out;
}
