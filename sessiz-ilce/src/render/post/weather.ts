// Hava modülü: sim.weather → paylaşılan [hava] uniform'ları + yağış parçacıkları. Alçak sis ve huzme Post'un hava geçişinde çizilir. (Bu proje için yazıldı.)
import * as THREE from 'three';
import type { SimEvent, SimView } from '../../core/types';
import { env, type FrameCtx, type Quality, type RenderModule } from '../shared/env';
import { clamp, smooth } from '../../core/math';
import { PrecipField } from './field';
export class Weather implements RenderModule {
  private field: PrecipField | null = null; private first = true; private s = { rain: 0, snow: 0, wet: 0, cover: 0, wind: .3, cloud: .4, fog: 0, dx: 1, dz: 0 }; private gust = 0;
  init(scene: THREE.Scene, sim: SimView): void { this.field = new PrecipField(scene, sim.world.N); this.field.setQuality('high'); this.first = true; }
  setQuality(q: Quality): void { this.field?.setQuality(q); }
  /** Yükleme/yeni oyun sonrası yumuşatmayı atla. */ snap(): void { this.first = true; }
  onEvent(_e: SimEvent, _ctx: FrameCtx): void { /* gök gürültüsü ışığı: Post.onEvent + ışık modülü */ }
  update(ctx: FrameCtx): void {
    const w = ctx.sim.weather, s = this.s, k = this.first ? 1 : 1 - Math.exp(-ctx.simDt / 1.4), slow = this.first ? 1 : 1 - Math.exp(-ctx.simDt / 5); this.first = false; const c = (x: number) => clamp(x, 0, 1);
    s.rain += (c(w.rain) - s.rain) * k; s.snow += (c(w.snow) - s.snow) * k; s.wet += (c(w.wetGround) - s.wet) * k; s.cover += (c(w.snowCover) - s.cover) * k; s.wind += (c(w.wind) - s.wind) * slow; s.cloud += (c(w.cloud) - s.cloud) * slow; s.fog += (c(w.fog) - s.fog) * slow; s.dx += (Math.cos(w.windDir) - s.dx) * slow; s.dz += (Math.sin(w.windDir) - s.dz) * slow;
    const t = ctx.time, g = Math.sin(t * .37) * .5 + Math.sin(t * .83 + 1.3) * .3 + Math.sin(t * 1.9 + 4.) * .2; this.gust = 1 + g * (.10 + .22 * s.wind); const l = Math.hypot(s.dx, s.dz) || 1; env.uWind.value.set(s.dx / l, s.dz / l, c(s.wind * this.gust));   // esinti
    env.uWet.value = Math.max(s.wet, s.rain * .35); env.uRain.value = s.rain; env.uSnow.value = s.cover;
    // parçalı bulutta gölge belirgin; tam kapalıda düz ışık (gölge deseni silinir)
    const cl = s.cloud; env.uCloud.value.set(.012, .014, .22 + .56 * cl, .40 * smooth(.04, .3, cl) * (1 - .8 * smooth(.62, .95, cl)));
    const n = c(env.uNight.value), sky = env.uSkyColor.value, sun = env.uSunColor.value, b = 1 - .80 * n; env.uHazeColor.value.setRGB((sky.r * .72 + sun.r * .20) * b, (sky.g * .74 + sun.g * .20) * b, (sky.b * .76 + sun.b * .20) * b);
    env.uHaze.value.set(.0004 + .0075 * s.fog + .0035 * s.rain + .0060 * s.snow, .10);
    this.field?.update(ctx, s.rain, s.snow);
  }
  dispose(): void { this.field?.dispose(); this.field = null; }
}
