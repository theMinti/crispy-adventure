// Gün döngüsü: güneş/ay konumu, atmosfer rengi (CPU), sanat yönetimine göre pozlama eğrileri.
//
// Atmosfer yürüyüşü (saçılma toplamı, Rayleigh evresi, Henyey-Greenstein) lygia/lighting/atmosphere.glsl'den CPU'ya uyarlandı:
//   https://github.com/patriciogonzalezvivo/lygia — Copyright (c) 2021 Patricio Gonzalez Vivo, Prosperity Public License 3.0.0 (ticari olmayan)
// Fiziksel katsayılar (Rayleigh, Mie, ozon katmanı) @takram/three-atmosphere src/AtmosphereParameters.ts'ten:
//   https://github.com/takram-design-engineering/three-geospatial — MIT
// Güneş konumu eğrileri ve pozlama/palet bu proje için yazıldı.
import * as THREE from 'three';
import type { GameTime, Weather } from '../../core/types';
import { clamp, lerp, smooth } from '../../core/math';

const RAD = Math.PI / 180, LAT = 39.6 * RAD, NOON = 12.75;   // İç Anadolu, UTC+3'te güneş öğlesi ≈ 12:45
const RG = 6360, RT = 6420;                                  // km
const BR = [0.005802, 0.013558, 0.0331], BM = 0.003996, BME = 0.00444, BO = [0.00065, 0.001881, 0.000085];
const ozone = (h: number) => Math.max(0, h < 25 ? h / 15 - 2 / 3 : 8 / 3 - h / 15);

const od = new Float64Array(3);
/** (0,y) noktasından mu yönünde atmosfer tepesine optik derinlik (R,M,O). Yere çarparsa false. */
function depth(r: number, mu: number, n: number): boolean {
  const b = r * mu, disc = b * b - r * r;
  if (mu < 0 && disc + RG * RG > 0) return false;
  const L = -b + Math.sqrt(disc + RT * RT), ds = L / n; od[0] = od[1] = od[2] = 0;
  for (let i = 0; i < n; i++) { const t = (i + 0.5) * ds, h = Math.sqrt(r * r + t * t + 2 * r * t * mu) - RG; od[0] += Math.exp(-h / 8) * ds; od[1] += Math.exp(-h / 1.2) * ds; od[2] += ozone(h) * ds; }
  return true;
}
const T = (c: number, R: number, M: number, O: number) => Math.exp(-(BR[c] * R + BME * M + BO[c] * O));

/** Güneşin yerden görülen rengi (geçirgenlik). mu = sin(yükseliş) */
export function sunTransmittance(mu: number, out: THREE.Color): THREE.Color {
  if (!depth(RG + 0.9, Math.max(mu, 0.012), 24)) return out.setRGB(0, 0, 0);
  return out.setRGB(T(0, od[0], od[1], od[2]), T(1, od[0], od[1], od[2]), T(2, od[0], od[1], od[2]));
}
/** Tek saçılmalı gökyüzü ışınımı. (vx,vy): bakış; güneş (sx,sy) aynı düşey düzlemde. */
export function skyRadiance(vx: number, vy: number, sx: number, sy: number, out: THREE.Color): THREE.Color {
  const r0 = RG + 0.9, b = r0 * vy, L = -b + Math.sqrt(b * b - r0 * r0 + RT * RT), N = 14;
  let R = 0, M = 0, O = 0; const sR = [0, 0, 0], sM = [0, 0, 0]; let prev = 0;
  for (let i = 0; i < N; i++) {
    const t1 = L * ((i + 1) / N) ** 2, ds = t1 - prev, t = prev + ds * 0.5; prev = t1; // yakın katmanda sık adım
    const px = vx * t, py = r0 + vy * t, r = Math.hypot(px, py), h = r - RG;
    const dR = Math.exp(-h / 8) * ds, dM = Math.exp(-h / 1.2) * ds; R += dR * 0.5; M += dM * 0.5; O += ozone(h) * ds * 0.5;
    if (depth(r, (px * sx + py * sy) / r, 7)) for (let c = 0; c < 3; c++) { const a = T(c, R + od[0], M + od[1], O + od[2]); sR[c] += dR * a; sM[c] += dM * a; }
    R += dR * 0.5; M += dM * 0.5; O += ozone(h) * ds * 0.5;
  }
  const mu = vx * sx + vy * sy, pR = 3 * (1 + mu * mu) / (16 * Math.PI), g = 0.76, pM = (1 - g * g) / (4 * Math.PI * Math.pow(1 + g * g - 2 * g * mu, 1.5));
  const f = (c: number) => sR[c] * BR[c] * pR + sM[c] * BM * pM;
  return out.setRGB(f(0), f(1), f(2));
}

const lum = (c: THREE.Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
/** Rengin parlaklığını L'ye getir, doygunluğu s ile çarp. */
function grade(c: THREE.Color, L: number, s: number): THREE.Color { const l = Math.max(1e-7, lum(c)); return c.setRGB(L * lerp(1, c.r / l, s), L * lerp(1, c.g / l, s), L * lerp(1, c.b / l, s)); }

export interface SkyState {
  dir: THREE.Vector3; sun: THREE.Color /*yoğunluk 1'e göre renk*/; intensity: number;
  sky: THREE.Color; ground: THREE.Color; horizon: THREE.Color; night: number; day: number /*0..1 göğün aydınlığı (görüş, lightAt)*/; elev: number /*derece*/;
}
export const SUN_REF = 3.2, HEMI = 1.6;

export class Sky implements SkyState {
  dir = new THREE.Vector3(0, 1, 0); sun = new THREE.Color(); intensity = 0; sky = new THREE.Color(); ground = new THREE.Color(); horizon = new THREE.Color(); night = 0; day = 1; elev = 45;
  private lastEl = 999; private tSun = new THREE.Color(); private tZen = new THREE.Color(); private tHor = new THREE.Color(); private tmp = new THREE.Color(); private want = new THREE.Vector3(); private first = true;

  update(time: GameTime, w: Weather, darkness: number): void {
    const doy = (time.month * 30.44 + (time.date || 1) + 10) / 365.25, dec = -23.44 * RAD * Math.cos(doy * 2 * Math.PI), H = (time.hour - NOON) * 15 * RAD;
    const up = Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(H), east = -Math.cos(dec) * Math.sin(H), north = Math.cos(LAT) * Math.sin(dec) - Math.sin(LAT) * Math.cos(dec) * Math.cos(H);
    const el = this.elev = Math.asin(clamp(up, -1, 1)) / RAD;
    if (Math.abs(el - this.lastEl) > 0.12) { // pahalı kısım yalnız güneş yeterince oynayınca
      this.lastEl = el; const sx = Math.cos(el * RAD), sy = Math.sin(el * RAD);
      sunTransmittance(sy, this.tSun); skyRadiance(0.34, 0.94, sx, sy, this.tZen); skyRadiance(-0.985, 0.17, sx, sy, this.tHor); skyRadiance(0.985, 0.17, sx, sy, this.tmp); this.tHor.lerp(this.tmp, 0.35);
    }
    const morning = smooth(4.5, 6.5, time.hour) * (1 - smooth(8, 10.5, time.hour));
    const cl = clamp(w.cloud, 0, 1), over = clamp(cl * cl * 0.9 + w.rain * 0.25 + w.snow * 0.2, 0, 0.94), fog = clamp(w.fog, 0, 1), dark = clamp(darkness, 0.3, 1.5);
    const dirCut = (1 - over) * (1 - 0.72 * fog);
    // --- doğrudan ışık: güneş, sonra (ikisi de sönükken yer değiştirerek) ay
    const sunI = SUN_REF * (1.08 + 0.55 * (1 - smooth(12, 34, el))) * Math.pow(smooth(-1.6, 24, el), 0.62), nightK = 1.25 / (0.25 + dark), moonW = smooth(-6, -12, el);
    if (el > -5) {
      const e = Math.max(up, Math.sin(9 * RAD)), h = Math.sqrt(1 - e * e) / Math.max(1e-4, Math.hypot(east, north)); this.want.set(east * h, e, -north * h);
      this.sun.copy(this.tSun); grade(this.sun, 0.86, lerp(1, 0.72, smooth(8, 30, el))); this.tmp.setRGB(0.74, 0.86, 1.0); this.sun.lerp(this.tmp, morning * 0.55); this.tmp.setRGB(0.8, 0.86, 0.92); this.sun.lerp(this.tmp, over * 0.7);
      this.intensity = sunI * dirCut * (1 - 0.35 * morning);
    } else {
      const t = ((time.hour + 6) % 24) / 12 * Math.PI, u = 0.5 + 0.28 * Math.sin(t); this.want.set(Math.cos(t) * 0.9, u + 0.25, 0.42 - 0.3 * Math.sin(t)).normalize();
      const ph = 0.62 + 0.38 * Math.cos(((time.date + time.month * 30.44 - 15) / 29.53) * 2 * Math.PI);
      this.sun.setRGB(0.5, 0.6, 0.82); this.intensity = 0.85 * moonW * ph * nightK * lerp(1, 0.25, over) * (1 - 0.6 * fog);
    }
    // Yönü küçük adımlarla değiştir: gölge kenarı sürekli kaynamasın
    if (this.first || this.dir.dot(this.want) < Math.cos(0.18 * RAD)) { this.dir.copy(this.want).normalize(); this.first = false; }
    // --- gök ışığı: seviye logaritmik eğri, renk modelden
    this.night = 1 - smooth(-10, 1.5, el);
    const nf = 0.1 * nightK, a = smooth(-11, 3, el), b = smooth(0, 26, el), lvl = Math.exp(lerp(lerp(Math.log(nf), Math.log(0.27), a), Math.log(0.66), b));
    const z = this.sky.copy(this.tZen).multiplyScalar(1 / Math.max(1e-7, lum(this.tZen))); this.tmp.copy(this.tHor).multiplyScalar(1 / Math.max(1e-7, lum(this.tHor))); z.lerp(this.tmp, 0.45);
    grade(z, 1, 0.34); this.tmp.setRGB(0.8, 0.99, 1.48); z.lerp(this.tmp, this.night * 0.85); this.tmp.setRGB(0.82, 1.0, 1.32); z.lerp(this.tmp, morning * 0.6); this.tmp.setRGB(0.93, 1.0, 1.1); z.lerp(this.tmp, Math.max(over, fog * 0.8) * 0.75 * (1 - this.night));
    const flat = lvl * (1 + 0.3 * Math.sin(Math.min(1, cl * 1.2) * Math.PI) * (1 - this.night)) * (1 - 0.22 * over - 0.12 * w.rain); z.multiplyScalar(flat);
    this.tmp.setRGB(1.18, 1.0, 0.76); this.ground.copy(z).multiply(this.tmp).multiplyScalar(lerp(0.46, 0.36, this.night)); this.tmp.copy(this.sun).multiplyScalar(this.intensity / SUN_REF * 0.055); this.ground.add(this.tmp);
    // ufuk: post için arka plan/pus rengi
    this.horizon.copy(this.tHor); grade(this.horizon, lvl * 1.15, 0.55); this.horizon.lerp(z, clamp(this.night * 0.8 + over * 0.7 + fog * 0.5, 0, 1));
    this.day = clamp(Math.pow(flat / 0.66, 0.8) + 0, 0, 1) * lerp(1, 0.85, over);
  }
}
