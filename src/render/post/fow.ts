// Savaş sisi dokusu: sim.fog (N*N, 0/1/2) → RG8 (R görünürlük, G keşif). CPU'da ucuz kutu bulanıklığı + gürültüyle
// yıpratılmış kenar + zamansal yumuşatma. Kare hücre görünmez; kenar duman gibi ilerler. (Özgün kod.)
import * as THREE from 'three';
import { fbm } from '../../core/rng';
import type { SimView } from '../../core/types';

export class FogTexture {
  readonly tex: THREE.DataTexture; private n: number; private px: Uint8Array;
  private src: Uint8Array;                   // son görülen sis (değişim algılama)
  private tgt: Float32Array[]; private cur: Float32Array[]; private a: Float32Array; private b: Float32Array; private noise: Float32Array;
  private timer = 0; private stage = 0; private live = true; private first = true; private frame = 0; everyOther = false;

  constructor(n: number) {
    this.n = n; const k = n * n; this.px = new Uint8Array(k * 2); this.src = new Uint8Array(k).fill(255);
    this.tgt = [new Float32Array(k), new Float32Array(k)]; this.cur = [new Float32Array(k), new Float32Array(k)];
    this.a = new Float32Array(k); this.b = new Float32Array(k); this.noise = new Float32Array(k);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.noise[j * n + i] = fbm(i * 0.23, j * 0.23, 2, 41) - 0.5;
    this.tex = new THREE.DataTexture(this.px, n, n, THREE.RGFormat, THREE.UnsignedByteType);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.wrapS = this.tex.wrapT = THREE.ClampToEdgeWrapping; this.tex.generateMipmaps = false; this.tex.unpackAlignment = 1; this.tex.needsUpdate = true;
  }
  /** Bir eksende kayan pencere ortalaması (yarıçap r). */
  private box(s: Float32Array, d: Float32Array, r: number, horizontal: boolean): void {
    const n = this.n, inv = 1 / (2 * r + 1), st = horizontal ? 1 : n, ln = horizontal ? n : 1;
    for (let l = 0; l < n; l++) {
      const o = l * ln; let sum = s[o] * (r + 1); for (let i = 1; i <= r; i++) sum += s[o + Math.min(n - 1, i) * st];
      for (let i = 0; i < n; i++) { d[o + i * st] = sum * inv; sum += s[o + Math.min(n - 1, i + r + 1) * st] - s[o + Math.max(0, i - r) * st]; }
    }
  }
  private target(ch: 0 | 1): void {
    const { a, b, src, noise } = this, t = this.tgt[ch], k = src.length, th = ch === 0 ? 2 : 1;
    for (let i = 0; i < k; i++) a[i] = src[i] >= th ? 1 : 0;
    this.box(a, b, 1, true); this.box(b, a, 1, false); this.box(a, b, 2, true); this.box(b, a, 2, false);
    // eşik gürültüyle oynatılır: tam içerde/dışarda etkisiz, kenarda ±1.5 m dalgalanma
    for (let i = 0; i < k; i++) { let v = a[i]; v += noise[i] * 1.1 * v * (1 - v) * 4 * 0.5; v = (v - 0.2) / 0.62; v = v < 0 ? 0 : v > 1 ? 1 : v; t[i] = v * v * (3 - 2 * v); }
  }
  update(sim: SimView, viewer: number, dt: number): void {
    this.timer -= dt;
    if (this.stage === 1) { this.target(1); this.stage = 0; this.live = true; }        // iki kanalı ayrı karelere böl
    else if (this.timer <= 0) {
      this.timer = 0.2; const f = sim.fog(viewer), s = this.src; let diff = false;
      for (let i = 0; i < s.length; i++) if (s[i] !== f[i]) { diff = true; break; }
      if (diff) { s.set(f.length === s.length ? f : f.subarray(0, s.length)); this.target(0); this.stage = 1; this.live = true; }
    }
    if (this.first) { this.first = false; if (this.stage === 1) { this.target(1); this.stage = 0; } this.cur[0].set(this.tgt[0]); this.cur[1].set(this.tgt[1]); this.live = true; dt = 0; }
    if (!this.live || (this.everyOther && (this.frame++ & 1))) return;
    if (this.everyOther) dt *= 2;
    const up = 1 - Math.exp(-dt * 7), dn = 1 - Math.exp(-dt * 3), px = this.px; let busy = false;
    for (let c = 0; c < 2; c++) {
      const u = this.cur[c], t = this.tgt[c];
      for (let i = 0, p = c; i < u.length; i++, p += 2) { const d = t[i] - u[i]; if (d > 0.002 || d < -0.002) { u[i] += d * (d > 0 ? up : dn); busy = true; } else u[i] = t[i]; px[p] = u[i] * 255 + 0.5; }
    }
    this.live = busy || this.stage === 1; this.tex.needsUpdate = true;
  }
  dispose(): void { this.tex.dispose(); }
}
