// Son işlem zinciri. Geçişler elle sürülür: sahne (HalfFloat, MSAA) → N8AO → hava (düşük çöz. ışın yürüyüşü) → bloom → birleştirme (tek tam ekran geçiş, RGBA8) → SMAA/FXAA → ekran.
// Zincir iskeleti eski oyunumuz KÜL HATTI'ndan uyarlandı.
import * as THREE from 'three';
import { EffectPass, FXAAEffect, MipmapBlurPass, SMAAEffect, SMAAPreset } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import type { Settings, SimEvent } from '../../core/types';
import { env, type FrameCtx, type Quality } from '../shared/env';
import { clamp, smooth } from '../../core/math';
import { COMMON, Quad, f, fsMat, tex } from './common';
import { AIR_BLUR_FRAG, AIR_FRAG } from './air';
import { VEIN_FRAG } from './veins';
import { COMPOSITE_FRAG, PREFILTER_FRAG } from './composite';
import { LookMixer, setV } from './look';
import { Condition } from './condition';

interface Tier { msaa: number; ss: 1 | 2 /*piksel dokusunda iç örnekleme katı*/; ao: 'off' | 'half' | 'full'; aoMode: 'Performance' | 'Low' | 'Medium' | 'High'; bloomDiv: number; bloom: number; airDiv: number; steps: number; shafts: boolean; sharpen: boolean; aa: 'fxaa' | SMAAPreset }
const TIER: Record<Quality, Tier> = {
  low: { msaa: 0, ss: 1, ao: 'off', aoMode: 'Performance', bloomDiv: 4, bloom: 4, airDiv: 4, steps: 4, shafts: false, sharpen: false, aa: 'fxaa' },
  medium: { msaa: 0, ss: 2, ao: 'half', aoMode: 'Performance', bloomDiv: 2, bloom: 5, airDiv: 3, steps: 7, shafts: true, sharpen: true, aa: 'fxaa' },
  high: { msaa: 4, ss: 2, ao: 'half', aoMode: 'Low', bloomDiv: 2, bloom: 6, airDiv: 2, steps: 10, shafts: true, sharpen: true, aa: SMAAPreset.MEDIUM },
  ultra: { msaa: 4, ss: 2, ao: 'full', aoMode: 'Medium', bloomDiv: 2, bloom: 7, airDiv: 2, steps: 16, shafts: true, sharpen: true, aa: SMAAPreset.HIGH },
};
const rt = (o: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
const size = (t: THREE.WebGLRenderTarget, w: number, h: number) => t.setSize(Math.max(2, Math.floor(w)), Math.max(2, Math.floor(h)));

/** 2×2 örneği bir oyun pikseline indirir; parlak örnek baskın çıkmasın diye ton ağırlıklı (Karis). */
const DOWN_FRAG = COMMON + /* glsl */`varying vec2 vUv; uniform sampler2D tScene; uniform vec2 uTexel;
void main(){ vec3 s = vec3(0.); float w = 0.; for (int i = 0; i < 4; i++) { vec2 o = vec2(i == 0 || i == 2 ? -.5 : .5, i < 2 ? -.5 : .5) * uTexel; vec3 c = max(texture2D(tScene, vUv + o).rgb, 0.); float k = 1. / (1. + lumi(c)); s += c * k; w += k; } gl_FragColor = vec4(s / w, 1.); }`;

export class Post {
  readonly look = new LookMixer(); readonly condition = new Condition();
  /** Film greni 0..1 (Settings.grain) */ grain = .5;
  /** Piksel dokusu açık: kenar yumuşatma yok, birleştirme doğrudan ekrana */ private pix = false; private ss = 1;
  private q: Quality = 'high'; private t = TIER.high; private w = 1; private h = 1; private W = 0; private H = 0;
  private rtScene!: THREE.WebGLRenderTarget; private rtAO = rt(); private rtBright = rt(); private rtAir = rt(); private rtAir2 = rt(); private rtLdr = rt({ type: THREE.UnsignedByteType }); private rtVein = rt({ type: THREE.UnsignedByteType });
  private ao: N8AOPostPass | null = null; private bloom: MipmapBlurPass | null = null; private aa: EffectPass | null = null; private aaKind: Tier['aa'] | null = null;
  private rtLow = rt(); private down = fsMat(DOWN_FRAG, { tScene: tex(), uTexel: { value: new THREE.Vector2() } }); private quad: Quad; private pre: THREE.ShaderMaterial; private air: THREE.ShaderMaterial; private airBlur: THREE.ShaderMaterial; private vein: THREE.ShaderMaterial; private comp: THREE.ShaderMaterial;
  private veinDirty = true; private lens = 0; private eye = 1; private time = 0; private drift = new THREE.Vector2(); private lightScan = 0; private sun: THREE.DirectionalLight | null = null; private hemis: THREE.HemisphereLight[] = []; private snapNext = true;
  private restored = () => { this.veinDirty = true; this.lightScan = 0; };

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.OrthographicCamera) {
    renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.info.autoReset = false; renderer.domElement.addEventListener('webglcontextrestored', this.restored);
    this.quad = new Quad(renderer); const nf = { value: new THREE.Vector2(1, 300) }, ex = f(1), v2 = () => ({ value: new THREE.Vector2() }), v3 = () => ({ value: new THREE.Vector3() }), t = f(0), asp = f(1.78);
    this.pre = fsMat(PREFILTER_FRAG, { tScene: tex(), uTexel: v2(), uThr: f(1.5), uExposure: ex });
    this.air = fsMat(AIR_FRAG, { tDepth: tex(), uNoise: env.uNoise, uLight: env.uLight, uVis: env.uVis, uVisRect: env.uVisRect, uLightK: env.uLightK, uN: env.uN, uSunDir: env.uSunDir, uInvVP: { value: new THREE.Matrix4() }, uCam: v3(), uSunL: v3(), uAmbL: v3(), uMist: { value: new THREE.Vector4(0, 0, .55, 11) }, uDrift: { value: this.drift }, uT: t, uPhaseG: f(.45), uPatch: f(.94), tShadow: tex(), uShadowM: { value: new THREE.Matrix4() } }, { STEPS: 10 });
    this.airBlur = fsMat(AIR_BLUR_FRAG, { tAir: tex(), tDepth: tex(), uTexel: v2(), uNF: nf });
    this.vein = fsMat(VEIN_FRAG, { uAspect: asp });
    this.comp = fsMat(COMPOSITE_FRAG, {
      tScene: tex(), tBloom: tex(), tAir: tex(), tDepth: tex(), tVein: { value: this.rtVein.texture }, uTexel: v2(), uAirTexel: v2(), uNF: nf, uAspect: asp, uT: t, uExposure: ex,
      uOffset: f(0), uPower: f(1.1), uSat: f(1), uSplit: f(1), uBlack: f(0), uNight: f(0), uVignette: f(.3), uBloom: f(.5), uGrain: f(.03), uSharp: f(.55), uFlash: f(0), uLens: f(0), uWb: v3(), uSlope: v3(), uShadowTint: v3(), uHighTint: v3(),
      uHurt: f(0), uBeat: f(0), uBleed: f(0), uPanic: f(0), uTired: f(0), uLid: f(0), uWoozy: f(0), uInfect: f(0), uPain: f(0), uDead: f(0), uCrit: f(0), uPale: f(0),
    });
    const s = renderer.getSize(new THREE.Vector2()); this.w = s.x; this.h = s.y; this.setQuality('high');
  }

  get quality(): Quality { return this.q; }
  /** Sim hızı çarpanı önerisi (ölüm / kafa vuruşu ağır çekimi). Kullanmak isteğe bağlı. */
  get timeScale(): number { return this.condition.timeScale; }
  setSettings(s: Partial<Settings>): void { if (s.grain !== undefined) this.grain = clamp(s.grain, 0, 1); if (s.quality && s.quality !== this.q) this.setQuality(s.quality); }
  /** Karşılaştırma için: 'agx' (varsayılan) ya da 'aces' */
  setTone(k: 'agx' | 'aces'): void { if (k === 'aces') this.comp.defines.ACES = 1; else delete this.comp.defines.ACES; this.comp.needsUpdate = true; }

  setQuality(q: Quality): void {
    this.q = q; const t = this.t = TIER[q] ?? TIER.high;
    if (!this.rtScene || this.rtScene.samples !== t.msaa) { this.rtScene?.depthTexture?.dispose(); this.rtScene?.dispose(); this.rtScene = rt({ samples: t.msaa, depthBuffer: true, depthTexture: new THREE.DepthTexture(2, 2, THREE.UnsignedIntType) }); this.rtScene.texture.name = 'post:scene'; }
    if (t.ao === 'off') { this.ao?.dispose(); this.ao = null; }
    else {
      if (!this.ao) { this.ao = new N8AOPostPass(this.scene, this.camera, Math.max(2, this.W), Math.max(2, this.H)); this.ao.autoDetectTransparency = false; }
      const c = this.ao.configuration; c.transparencyAware = false; c.gammaCorrection = false; this.ao.setQualityMode(t.aoMode); c.halfRes = t.ao === 'half'; c.aoRadius = 1.5; c.distanceFalloff = .8; c.intensity = this.look.cur.ao; c.color.set(.02, .025, .04); this.ao.renderToScreen = false;
    }
    if (!this.bloom || this.bloom.levels !== t.bloom) { this.bloom?.dispose(); this.bloom = new MipmapBlurPass(); this.bloom.levels = t.bloom; this.bloom.radius = .74; this.bloom.initialize(this.renderer, false, THREE.HalfFloatType); }
    if (this.aaKind !== t.aa) { this.aa?.dispose(); this.aaKind = t.aa; this.aa = new EffectPass(this.camera, t.aa === 'fxaa' ? new FXAAEffect() : new SMAAEffect({ preset: t.aa as SMAAPreset })); this.aa.initialize(this.renderer, false, THREE.UnsignedByteType); (this.aa as unknown as { encodeOutput: boolean }).encodeOutput = false; this.aa.renderToScreen = true; }
    if (t.sharpen) this.comp.defines.SHARPEN = 1; else delete this.comp.defines.SHARPEN; this.comp.needsUpdate = true; this.air.defines.STEPS = t.steps; this.air.needsUpdate = true;
    this.W = this.H = 0; this.setSize(this.w, this.h, this.pix);
  }

  /** w,h: çizim pikseli (tuvali View boyutlar). pix: piksel dokusu */
  setSize(w: number, h: number, pix = false): void {
    this.w = Math.max(1, w); this.h = Math.max(1, h); if (this.pix !== pix) { this.pix = pix; this.W = 0; if (pix) this.comp.defines.PIXEL = 1; else delete this.comp.defines.PIXEL; this.comp.needsUpdate = true; }
    const W = Math.max(8, Math.floor(this.w)), H = Math.max(8, Math.floor(this.h)); if (W === this.W && H === this.H) return; this.W = W; this.H = H; const t = this.t, b = t.bloomDiv, a = t.airDiv, u = this.comp.uniforms;
    const k = this.ss = pix ? t.ss : 1, X = W * k, Y = H * k; size(this.rtScene, X, Y); if (this.ao) size(this.rtAO, X, Y); else size(this.rtAO, 2, 2); if (k > 1) size(this.rtLow, W, H); else size(this.rtLow, 2, 2); this.down.uniforms.uTexel.value.set(1 / X, 1 / Y); size(this.rtBright, W / b, H / b); size(this.rtAir, W / a, H / a); size(this.rtAir2, W / a, H / a); size(this.rtLdr, W, H); size(this.rtVein, Math.min(1280, W), Math.min(1280, W) * H / W); this.veinDirty = true;
    this.ao?.setSize(X, Y); this.ao?.setDepthTexture(this.rtScene.depthTexture!); this.bloom!.setSize(this.rtBright.width, this.rtBright.height); this.aa!.setSize(W, H);
    this.pre.uniforms.uTexel.value.set(1 / W, 1 / H); u.uTexel.value.set(1 / W, 1 / H); u.uAirTexel.value.set(1 / this.rtAir.width, 1 / this.rtAir.height); this.airBlur.uniforms.uTexel.value.copy(u.uAirTexel.value); u.uAspect.value = W / H;
  }

  /** Durum yumuşatmasını atla: yeni oyun / yükleme / ışınlanma sonrası ilk karede çağır. */
  snap(): void { this.snapNext = true; }
  /** hurt, zhit, thunder, death dinlenir. */
  onEvent(e: SimEvent, _ctx?: FrameCtx): void { this.condition.onEvent(e); }

  private scanLights(): void {
    if (--this.lightScan > 0) return; this.lightScan = 90; this.sun = null; this.hemis.length = 0; let best = -1;
    this.scene.traverse(o => { const d = o as THREE.DirectionalLight, h = o as THREE.HemisphereLight; if (h.isHemisphereLight) this.hemis.push(h); else if (d.isDirectionalLight && (d.castShadow ? 100 : 0) + d.intensity > best) { best = (d.castShadow ? 100 : 0) + d.intensity; this.sun = d; } });
  }

  /** Göz uyumu: sahnedeki ışık bütçesinden pozlama telafisi. Kapalı/alçak güneşli gündüzü okunur tutar, gece karışmaz (lamba adaları karanlıkta kalsın). */
  private adapt(dt: number, snap: boolean): number {
    const lu = (c: THREE.Color) => c.r * .2126 + c.g * .7152 + c.b * .0722, s = this.sun; let E = s && s.visible ? s.intensity * lu(s.color) * Math.max(.12, env.uSunDir.value.y) : 0; for (const h of this.hemis) if (h.visible) E += h.intensity * lu(h.color); if (E < .001) E = 1;
    const n = clamp(env.uNight.value, 0, 1), goal = clamp(Math.pow(2.6 / E, .48), .85, 2) * (1 - n) + 1.65 * n; return this.eye = snap ? goal : this.eye + (goal - this.eye) * (1 - Math.exp(-dt / 1.2));
  }

  private airPass(ctx: FrameCtx): boolean {
    const L = this.look.cur, a = this.air.uniforms, m = a.uMist.value as THREE.Vector4, w = env.uWind.value; m.set(L.low, L.dust, .55, L.dust > .002 || L.low > .001 ? 11 : 0); if (L.low + L.dust < 1e-4) return false;
    this.drift.x += w.x * (.25 + 2.4 * w.z) * ctx.simDt; this.drift.y += w.y * (.25 + 2.4 * w.z) * ctx.simDt;
    const s = this.sun, sm = s?.castShadow && s.visible ? s.shadow.map?.depthTexture : null, on = this.t.shafts && !!sm && sm.compareFunction !== null && s!.intensity > .01;
    if (on !== ('SHAFTS' in this.air.defines)) { if (on) this.air.defines.SHAFTS = 1; else delete this.air.defines.SHAFTS; this.air.needsUpdate = true; } a.tShadow.value = on ? sm : null; if (on) (a.uShadowM.value as THREE.Matrix4).copy(s!.shadow.matrix);
    const sun = a.uSunL.value as THREE.Vector3, amb = a.uAmbL.value as THREE.Vector3; if (s && s.visible) sun.set(s.color.r, s.color.g, s.color.b).multiplyScalar(s.intensity * .32 * L.sun * (1 - .8 * smooth(.5, 1, ctx.sim.weather.cloud))); else sun.set(0, 0, 0);
    amb.set(0, 0, 0); for (const h of this.hemis) if (h.visible) { amb.x += h.color.r * h.intensity; amb.y += h.color.g * h.intensity; amb.z += h.color.b * h.intensity; } if (!this.hemis.length) amb.set(env.uSkyColor.value.r, env.uSkyColor.value.g, env.uSkyColor.value.b); amb.multiplyScalar(.42); const f0 = .10 * smooth(.2, 1, env.uNight.value); amb.x += .10 * f0; amb.y += .13 * f0; amb.z += .19 * f0;
    (a.uInvVP.value as THREE.Matrix4).multiplyMatrices(this.camera.matrixWorld, this.camera.projectionMatrixInverse); (a.uCam.value as THREE.Vector3).setFromMatrixPosition(this.camera.matrixWorld); a.tDepth.value = this.rtScene.depthTexture; this.quad.draw(this.air, this.rtAir);
    const b = this.airBlur.uniforms; b.tAir.value = this.rtAir.texture; b.tDepth.value = this.rtScene.depthTexture; this.quad.draw(this.airBlur, this.rtAir2); return true;
  }

  render(ctx: FrameCtx): void {
    const r = this.renderer, cam = this.camera, u = this.comp.uniforms; if (r.getContext().isContextLost()) return; r.info.reset(); const dt = ctx.dt; this.time = (this.time + dt) % 3600;
    const snap = this.snapNext; this.snapNext = false; if (snap) this.look.snap(); const L = this.look.update(ctx), c = this.condition; c.update(ctx, snap); this.scanLights(); const eye = this.adapt(dt, snap);
    u.uT.value = this.time; u.uExposure.value = L.exposure * eye; setV(u.uWb, L.wb); setV(u.uSlope, L.slope); setV(u.uShadowTint, L.sh); setV(u.uHighTint, L.hi); u.uOffset.value = L.offset; u.uPower.value = L.power; u.uSat.value = L.sat; u.uSplit.value = L.split; u.uBlack.value = L.black; u.uNight.value = L.night; u.uVignette.value = L.vig; u.uBloom.value = L.bloom; u.uGrain.value = L.grain * this.grain * 2; this.pre.uniforms.uThr.value = L.thr;
    if (this.ao) this.ao.configuration.intensity = L.ao;
    u.uHurt.value = c.hurt; u.uBeat.value = c.beat; u.uBleed.value = c.bleed; u.uPanic.value = c.panic; u.uTired.value = c.tired; u.uLid.value = c.lid; u.uWoozy.value = c.woozy; u.uInfect.value = c.infect; u.uPain.value = c.pain; u.uDead.value = c.dead; u.uCrit.value = c.crit; u.uPale.value = c.pale; u.uFlash.value = c.flash;
    const wx = ctx.sim.weather, wantLens = this.q === 'low' || c.calm || ctx.sim.player.inBld > 0 ? 0 : smooth(.62, 1, wx.rain); this.lens = snap ? wantLens : this.lens + (wantLens - this.lens) * (1 - Math.exp(-dt / 3)); u.uLens.value = this.lens < .015 ? 0 : this.lens; (u.uNF.value as THREE.Vector2).set(cam.near, cam.far);
    if (this.veinDirty) { this.veinDirty = false; this.quad.draw(this.vein, this.rtVein); }
    // sahne
    r.setRenderTarget(this.rtScene); r.clear(); r.render(this.scene, cam); let src = this.rtScene; if (this.ao) { this.ao.render(r, this.rtScene, this.rtAO); src = this.rtAO; } if (this.ss > 1) { this.down.uniforms.tScene.value = src.texture; this.quad.draw(this.down, this.rtLow); src = this.rtLow; }
    const air = this.airPass(ctx); if (air !== ('AIR' in this.comp.defines)) { if (air) this.comp.defines.AIR = 1; else delete this.comp.defines.AIR; this.comp.needsUpdate = true; } u.tAir.value = this.rtAir2.texture; u.tDepth.value = this.rtScene.depthTexture;
    this.pre.uniforms.tScene.value = src.texture; this.quad.draw(this.pre, this.rtBright); const b = this.bloom!; b.render(r, this.rtBright, this.rtBright, dt); u.tBloom.value = b.texture;
    u.tScene.value = src.texture; if (this.pix) this.quad.draw(this.comp, null); else { this.quad.draw(this.comp, this.rtLdr); this.aa!.render(r, this.rtLdr, this.rtLdr, dt); } r.setRenderTarget(null);
  }

  /** Sahne derinliği (sahne çizildikten sonra geçerli). */
  get depthTexture(): THREE.DepthTexture | null { return this.rtScene.depthTexture; }
  dispose(): void {
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.restored); this.rtScene.depthTexture?.dispose(); for (const x of [this.rtScene, this.rtAO, this.rtBright, this.rtAir, this.rtAir2, this.rtLdr, this.rtVein, this.rtLow, this.down, this.pre, this.air, this.airBlur, this.vein, this.comp, this.quad]) x.dispose(); this.ao?.dispose(); this.bloom?.dispose(); this.aa?.dispose(); this.renderer.info.autoReset = true;
  }
}
