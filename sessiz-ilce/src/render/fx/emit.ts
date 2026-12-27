// Yayıcı çekirdek: parçacık havuzları, sürekli alev örnekleri, 3 sabit PointLight. Reçeteler index.ts / events.ts içinde.
import * as THREE from 'three';
import { CAM_D, HALF_K, env, type FrameCtx, type Quality } from '../shared/env';
import { PuffAtlas } from './bake';
import { Pool } from './pool';
import { Marks } from './marks';
import { Debris } from './debris';
import { FLAME_FRAG, FLAME_VERT, GLOW_FRAG, GLOW_VERT, PUFF_FRAG, PUFF_VERT } from './shaders';

export type C3 = readonly [number, number, number];
export const lin = (h: number): C3 => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export const SOOT: C3 = [.026, .023, .021], SMOKE: C3 = [.13, .12, .11], WHITE: C3 = [.62, .64, .66], VAPOR: C3 = [.8, .84, .88], SNOW: C3 = [.78, .82, .88], BLOOD: C3 = [.13, .009, .007], PLASTER = lin(0xb3a68e), WOODC = lin(0x9a7a50), DUSTC = lin(0x87755a), CONC = lin(0x9a968c), WATERC: C3 = [.42, .48, .5];
export const FIRE: C3 = [1, .42, .11], HOT: C3 = [1, .66, .31], WELD: C3 = [.55, .75, 1];

/** Puf biçemleri (karede tahsis olmasın diye sabit nesneler) */
export interface Style { drag: number; rise: number; op: number; cool?: number; wind: number; turb: number; grow: number; fade?: number; leak?: boolean; loop?: boolean; bias?: number; spin?: number; low?: boolean; soft?: number }
export const ST = {
  gun: { drag: 5, rise: .22, op: .42, wind: .8, turb: .35, grow: .28, spin: .8, soft: 1.2 },
  dust: { drag: 4, rise: .12, op: .4, wind: .7, turb: .3, grow: .35, fade: .02, spin: .6, soft: 1.5 },
  jet: { drag: 4.5, rise: -.6, op: .8, wind: .4, turb: .15, grow: .16, spin: .5, soft: .8 },
  mist: { drag: 6, rise: -.35, op: .72, wind: .5, turb: .12, grow: .12, spin: .8, soft: .9 },
  drop: { drag: .6, rise: -9.8, op: .95, wind: .05, turb: 0, grow: .2, spin: 0, soft: .5 },
  fire: { drag: 4.2, rise: 1.5, op: .8, cool: .34, wind: .5, turb: .6, grow: .16, leak: true, spin: 1, bias: .3 },
  smoke: { drag: .9, rise: 1.25, op: .5, cool: .3, wind: .9, turb: .8, grow: 1.5, fade: .22, spin: .4, low: true, leak: true, soft: 1.1 },
  indoor: { drag: 1.6, rise: .42, op: .42, cool: .3, wind: 0, turb: .8, grow: 1.2, fade: .2, spin: .4, low: true, leak: true, soft: 1.2 },
  chimney: { drag: .7, rise: .75, op: .3, wind: 1.1, turb: .7, grow: 2.6, fade: .5, spin: .3, low: true, leak: true, soft: 1.2 },
  breath: { drag: 2.6, rise: .12, op: .3, wind: .5, turb: .2, grow: .6, fade: .1, spin: .4, soft: 1.3 },
  screen: { drag: 1.2, rise: .06, op: .85, wind: .25, turb: .6, grow: 2.2, fade: .5, loop: true, spin: .25, leak: true, soft: 1 },
  step: { drag: 5, rise: .1, op: .26, wind: .7, turb: .2, grow: .3, spin: .5, low: true, soft: 1.3 },
} satisfies Record<string, Style>;

const FCAP = 288, NL = 3; const QK: Record<Quality, number> = { low: .45, medium: .7, high: 1, ultra: 1.25 };

export class Emitter {
  now = 0; q = 1; focus = new THREE.Vector3(); rad = 40;
  puffs: Pool; glows: Pool; marks: Marks; debris: Debris; lights: THREE.PointLight[] = [];
  private meshes: THREE.Mesh[] = []; private atlas = new PuffAtlas(128); private seed = 9187; private D = new THREE.Vector3(); private sun: THREE.DirectionalLight | null = null; private hemi: THREE.HemisphereLight | null = null; private scan = 0;
  private fa = new THREE.InstancedBufferAttribute(new Float32Array(FCAP * 4), 4); private fb = new THREE.InstancedBufferAttribute(new Float32Array(FCAP * 4), 4); private fc = new THREE.InstancedBufferAttribute(new Float32Array(FCAP * 4), 4); private fg: THREE.InstancedBufferGeometry; private fn = 0;
  /** [t0, life, I] × 2 anlık ışık */ private pulse = new Float32Array(6);
  private U = {
    uT: { value: 0 }, uPx: { value: .001 }, uA: { value: null as THREE.Texture | null }, uB: { value: null as THREE.Texture | null }, uSunI: { value: new THREE.Vector3() }, uSkyI: { value: new THREE.Vector3() }, uGndI: { value: new THREE.Vector3() },
    uPL: { value: Array.from({ length: NL }, () => new THREE.Vector4()) }, uPLc: { value: Array.from({ length: NL }, () => new THREE.Vector3()) }, uBlend: { value: 1 },
  };
  constructor(private scene: THREE.Scene) {
    this.U.uA.value = this.atlas.a; this.U.uB.value = this.atlas.b;
    const quad = new THREE.PlaneGeometry(2, 2); quad.deleteAttribute('normal'); quad.deleteAttribute('uv'); this.puffs = new Pool(2048, quad); this.glows = new Pool(1024, quad);
    this.marks = new Marks(scene, this.U.uT); this.debris = new Debris(scene);
    this.fg = new THREE.InstancedBufferGeometry(); this.fg.index = quad.index; this.fg.setAttribute('position', quad.attributes.position); this.fg.setAttribute('aA', this.fa.setUsage(THREE.DynamicDrawUsage)); this.fg.setAttribute('aB', this.fb.setUsage(THREE.DynamicDrawUsage)); this.fg.setAttribute('aC', this.fc.setUsage(THREE.DynamicDrawUsage)); this.fg.instanceCount = 0;
    const pre: THREE.ShaderMaterialParameters = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide };
    const mk = (g: THREE.BufferGeometry, tex: THREE.Texture | null, v: string, f: string, o: THREE.ShaderMaterialParameters, ord: number, name: string) => {
      const m = new THREE.ShaderMaterial({ uniforms: { ...(env as unknown as Record<string, THREE.IUniform>), ...this.U, uData: { value: tex } }, vertexShader: v, fragmentShader: f, ...o });
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = ord; mesh.name = 'fx-' + name; mesh.matrixAutoUpdate = false; scene.add(mesh); this.meshes.push(mesh); return mesh;
    };
    mk(this.fg, null, FLAME_VERT, FLAME_FRAG, pre, 19, 'flame'); mk(this.puffs.geo, this.puffs.tex, PUFF_VERT, PUFF_FRAG, pre, 20, 'puff').onBeforeRender = r => { if (!this.atlas.baked) this.atlas.bake(r as THREE.WebGLRenderer); };
    mk(this.glows.geo, this.glows.tex, GLOW_VERT, GLOW_FRAG, { ...pre, blendDst: THREE.OneFactor, blendDstAlpha: THREE.OneFactor }, 21, 'glow');
    // visible asla değişmez (ışık sayısı değişirse tüm malzemeler yeniden derlenir); kapalı = şiddet 0
    for (let i = 0; i < NL; i++) { const l = new THREE.PointLight(0xffaa66, 0, 10, 2); l.castShadow = false; l.name = 'fx-light' + i; l.position.set(0, -50, 0); scene.add(l); this.lights.push(l); }
  }
  prewarm(r: THREE.WebGLRenderer): void { this.atlas.bake(r); this.marks.bake(r); }
  setQuality(q: Quality): void { this.q = QK[q] ?? 1; this.U.uBlend.value = q === 'low' ? 0 : 1; }
  r(): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  rr(a: number, b: number): number { return a + (b - a) * this.r(); }
  /** beklenen değer v (kalite çarpanlı), tam sayı */ n(v: number): number { v *= this.q; const f = Math.floor(v); return f + (this.r() < v - f ? 1 : 0); }
  near(x: number, z: number, m = 0): boolean { const r = this.rad + m, dx = x - this.focus.x, dz = z - this.focus.z; return dx * dx + dz * dz < r * r; }

  puff(st: Style, t0: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, c: C3, op = 1, heat = 0, ax = 0, ay = 0, az = 0, stretch = 0): void {
    const p = this.puffs; if (st.low && p.fill > .8) return; const o = p.alloc(t0, life); if (o < 0) return; const d = p.data, b = this.rr(.88, 1.12);
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = t0; d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = life; d[o + 8] = s0; d[o + 9] = s1; d[o + 10] = st.drag; d[o + 11] = st.rise;
    d[o + 12] = c[0] * b; d[o + 13] = c[1] * b; d[o + 14] = c[2] * b; d[o + 15] = st.op * op; d[o + 16] = this.r() * 6.283; d[o + 17] = (this.r() - .5) * 2 * (st.spin ?? 0); d[o + 18] = heat; d[o + 19] = st.cool ?? .3;
    d[o + 20] = ax; d[o + 21] = ay; d[o + 22] = az; d[o + 23] = stretch; d[o + 24] = st.wind; d[o + 25] = st.turb; d[o + 26] = 1; d[o + 27] = ((this.r() * 8 | 0) << 4) | (st.loop ? 128 : 0) | (st.leak ? 256 : 0);
    d[o + 28] = st.grow; d[o + 29] = st.fade ?? 0; d[o + 30] = Math.round((st.soft ?? .6) * 10) + (st.bias ?? 0); d[o + 31] = 0;
  }
  /** kind: 0 parıltı 1 kıvılcım 2 mermi izi 3 yıldız 4 yönlü alev 5 kor */
  glow(kind: number, t0: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, a: number, b: number, drag: number, rise: number, c: C3, I: number, ax = 0, ay = 0, az = 0, extra = 0, turb = 0, leak = false): void {
    const p = this.glows; if ((kind === 1 || kind === 5) && p.fill > .85) return; const o = p.alloc(t0, life); if (o < 0) return; const d = p.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = t0; d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = life; d[o + 8] = a; d[o + 9] = b; d[o + 10] = drag; d[o + 11] = rise; d[o + 12] = c[0]; d[o + 13] = c[1]; d[o + 14] = c[2]; d[o + 15] = I;
    d[o + 16] = this.r() * 6.283; d[o + 17] = 0; d[o + 18] = extra; d[o + 19] = 0; d[o + 20] = ax; d[o + 21] = ay; d[o + 22] = az; d[o + 23] = 0; d[o + 24] = .5; d[o + 25] = turb; d[o + 26] = 1; d[o + 27] = kind | (leak ? 256 : 0); d[o + 28] = .04; d[o + 29] = 0; d[o + 30] = 0; d[o + 31] = 0;
  }
  spark(t0: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, I = 5, w = .022, len = .045, c: C3 = FIRE): void { this.glow(1, t0, x, y, z, vx, vy, vz, life, w, len, 1.1, -8.9, c, I); }
  sparks(n: number, t0: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, v: number, spread: number, I = 5, c: C3 = FIRE): void { for (let i = this.n(n); i > 0; i--) { const s = v * this.rr(.35, 1.2); this.spark(t0, x, y, z, (dx + this.rr(-spread, spread)) * s, (dy + this.rr(-spread * .5, spread)) * s, (dz + this.rr(-spread, spread)) * s, this.rr(.18, .6), I * this.rr(.6, 1.3), .02, .045, c); } }
  /** Bu karede çizilecek alev. kind: 0 açık alev, 1 köz, 2 sinek, 3 gaz. w: yarı genişlik, pull: derinlikte kameraya çekme (gövde önünde yansın) */
  flame(kind: number, x: number, y: number, z: number, h: number, w: number, seed: number, I: number, lx = 0, lz = 0, pull = 0): void {
    if (this.fn >= FCAP || I < .01) return; const o = this.fn++ * 4, a = this.fa.array as Float32Array, b = this.fb.array as Float32Array, c = this.fc.array as Float32Array;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = h; b[o] = w; b[o + 1] = seed; b[o + 2] = I; b[o + 3] = kind; c[o] = lx; c[o + 1] = lz; c[o + 2] = pull; c[o + 3] = 0;
  }
  /** slot 0: namlu, 1: patlama/kaynak */
  flash(slot: 0 | 1, x: number, y: number, z: number, I: number, range: number, life: number, c: C3 = HOT): void { const p = this.pulse, o = slot * 3; p[o] = this.now; p[o + 1] = life; p[o + 2] = I; const l = this.lights[slot]; l.position.set(x, y, z); l.distance = range; l.color.setRGB(c[0], c[1], c[2]); }
  begin(ctx: FrameCtx): void { this.fn = 0; this.now = ctx.time; this.U.uT.value = ctx.time; this.focus.copy(ctx.focus); this.rad = ctx.viewRadius * 1.1; }
  clear(): void { this.puffs.clear(); this.glows.clear(); this.marks.clear(); this.debris.clear(); this.pulse.fill(0); }
  end(ctx: FrameCtx): void {
    const cam = ctx.camera, p = this.pulse; for (let s = 0; s < 2; s++) { const u = (this.now - p[s * 3]) / (p[s * 3 + 1] || 1); this.lights[s].intensity = u >= 0 && u < 1 ? p[s * 3 + 2] * (1 - u) * (1 - u) : 0; }
    if (--this.scan < 0) { this.scan = 90; this.sun = null; this.hemi = null; this.scene.traverse(o => { const l = o as THREE.DirectionalLight; if (l.isDirectionalLight && l.intensity >= (this.sun?.intensity ?? 0)) this.sun = l; else if ((o as THREE.HemisphereLight).isHemisphereLight) this.hemi = o as THREE.HemisphereLight; }); }
    const sc = env.uSunColor.value, U = this.U, sI = (this.sun ? this.sun.intensity : 3) * .36, sC = this.sun ? this.sun.color : sc; U.uSunI.value.set(sC.r, sC.g, sC.b).multiplyScalar(sI);
    const hI = (this.hemi ? this.hemi.intensity : 1.4) * .42, hs = this.hemi ? this.hemi.color : env.uSkyColor.value, hg = this.hemi ? this.hemi.groundColor : env.uGroundColor.value; U.uSkyI.value.set(hs.r, hs.g, hs.b).multiplyScalar(hI); U.uGndI.value.set(hg.r, hg.g, hg.b).multiplyScalar(hI);
    for (let i = 0; i < NL; i++) { const l = this.lights[i], on = l.intensity > .02; U.uPL.value[i].set(l.position.x, l.position.y, l.position.z, on ? l.distance : 0); U.uPLc.value[i].set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity * .3); }
    U.uPx.value = 2 * ctx.dist * HALF_K / CAM_D / (typeof innerHeight === 'number' ? innerHeight : 720);
    cam.getWorldDirection(this.D); const D = this.D, c = cam.position, dist = c.distanceTo(this.focus), nr = Math.max(1, dist - this.rad), fr = dist + this.rad, w = env.uWind.value, k = (.12 + w.z) * 2.2;
    this.puffs.collect(this.now, this.focus.x, this.focus.z, this.rad, true, c.x, c.y, c.z, D.x, D.y, D.z, nr, fr, w.x * k, w.y * k); this.glows.collect(this.now, this.focus.x, this.focus.z, this.rad, false, c.x, c.y, c.z, D.x, D.y, D.z, nr, fr, w.x * k, w.y * k);
    this.fg.instanceCount = this.fn; if (this.fn) for (let i = 0; i < 3; i++) { const a = i === 0 ? this.fa : i === 1 ? this.fb : this.fc; a.clearUpdateRanges(); a.addUpdateRange(0, this.fn * 4); a.needsUpdate = true; }
    for (const m of this.meshes) m.visible = (m.geometry as THREE.InstancedBufferGeometry).instanceCount > 0 || !this.atlas.baked; this.marks.flush();
  }
  dispose(): void { for (const m of this.meshes) { m.removeFromParent(); (m.material as THREE.Material).dispose(); } this.puffs.dispose(); this.glows.dispose(); this.fg.dispose(); this.atlas.dispose(); this.marks.dispose(); this.debris.dispose(); for (const l of this.lights) l.removeFromParent(); }
}
