import { TRENCH_DEPTH } from '../core/layout';
import { clamp } from '../core/rng';
import { Surface, type MapData, type TerrainView } from '../core/types';

/** Siper profili: t = dig'in hücre-merkezli bilineer örneği (0..1) → yükseklik farkı (m, negatif = aşağı). GLSL tarafı aynısını kullanır. */
export function digProfile(t: number): number {
  const s = (a: number, b: number) => { const v = clamp((t - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  return 0.24 * s(0.02, 0.2) * (1 - s(0.22, 0.42)) - TRENCH_DEPTH * s(0.34, 0.66);
}
export const DIG_PROFILE_GLSL = /* glsl */`
float kulDigProfile(float t){ return 0.24*smoothstep(0.02,0.2,t)*(1.0-smoothstep(0.22,0.42,t)) - ${TRENCH_DEPTH.toFixed(3)}*smoothstep(0.34,0.66,t); }
`;

export class Terrain implements TerrainView {
  size: number; dig: Float32Array; crater: Float32Array; tunnel: Uint8Array; surface: Uint8Array; private h: Float32Array;
  constructor(map: MapData) {
    this.size = map.size; this.h = map.height; this.dig = map.dig.slice(); this.tunnel = map.tunnel.slice();
    this.surface = map.surface.slice(); this.crater = new Float32Array(map.size * map.size);
  }
  baseHeightAt(x: number, z: number): number {
    const n = this.size, w = n + 1; x = clamp(x, 0, n - 0.001); z = clamp(z, 0, n - 0.001);
    const xi = x | 0, zi = z | 0, fx = x - xi, fz = z - zi, i = zi * w + xi, h = this.h;
    return (h[i] * (1 - fx) + h[i + 1] * fx) * (1 - fz) + (h[i + w] * (1 - fx) + h[i + w + 1] * fx) * fz;
  }
  /** hücre merkezli bilineer örnek */
  sampleCell(a: Float32Array, x: number, z: number): number {
    const n = this.size; x = clamp(x - 0.5, 0, n - 1.001); z = clamp(z - 0.5, 0, n - 1.001);
    const xi = x | 0, zi = z | 0, fx = x - xi, fz = z - zi, i = zi * n + xi;
    return (a[i] * (1 - fx) + a[i + 1] * fx) * (1 - fz) + (a[i + n] * (1 - fx) + a[i + n + 1] * fx) * fz;
  }
  heightAt(x: number, z: number): number {
    return this.baseHeightAt(x, z) + digProfile(this.sampleCell(this.dig, x, z)) - this.sampleCell(this.crater, x, z);
  }
  surfaceAt(x: number, z: number): Surface { const n = this.size; const xi = clamp(x | 0, 0, n - 1), zi = clamp(z | 0, 0, n - 1); return this.surface[zi * n + xi]; }
  /** Krater aç; değişen dikdörtgeni döndürür. */
  addCrater(x: number, z: number, r: number, depth: number): [number, number, number, number] {
    const n = this.size, x0 = clamp(Math.floor(x - r - 1), 0, n - 1), x1 = clamp(Math.ceil(x + r + 1), 0, n - 1), z0 = clamp(Math.floor(z - r - 1), 0, n - 1), z1 = clamp(Math.ceil(z + r + 1), 0, n - 1);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const d = Math.hypot(i + 0.5 - x, j + 0.5 - z) / r; if (d > 1.45) continue;
      const k = j * n + i, s = this.surface[k]; if (s === Surface.Water) continue;
      const hard = s === Surface.Road || s === Surface.Concrete || s === Surface.Floor ? 0.4 : 1;
      const v = d < 1 ? depth * (1 - d * d) : -depth * 0.22 * (1 - Math.abs(d - 1.2) / 0.25); // kenarda hafif yığıntı
      this.crater[k] = clamp(this.crater[k] + v * hard, -0.35, 1.5);
      if (d < 1.1 && s !== Surface.Rubble && hard === 1) this.surface[k] = s === Surface.Sand ? Surface.Sand : Surface.Dirt;
    }
    return [x0, z0, x1, z1];
  }
}
