// Son-işlem zinciri. Geçişler elle sürülür (EffectComposer yok): ara tamponları paylaşır, gereksiz kopya yapmayız.
// sahne (HalfFloat, MSAA) → N8AO → ½ ön süzgeç → mip bloom → ½ odak bulanıklığı → birleştirme+AgX (RGBA8, sRGB) → SMAA/FXAA → ekran
import * as THREE from 'three';
import { EffectPass, FXAAEffect, MipmapBlurPass, SMAAEffect, SMAAPreset } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import type { MapData } from '../../core/types';
import type { Quality } from '../shared/env';
import { resolveLook, type Look } from './presets';
import { COMPOSITE_FRAG, FS_VERT, PREFILTER_FRAG, TILT_FRAG } from './shaders';

export interface PostParams {
  shake?: number;            // 0..1 kamera sarsıntısı → kroma kayması
  flash?: number;            // 0..1 beyaz parlama; ani yükselt, sönümü pipeline yapar
  underground: number;       // 0..1
  droneView: number;         // 0..1 FPV kamera (0.5 üstünde görüntü analog videoya geçer)
  thermal: number;           // 0..1 beyaz-sıcak termal
  suppress: number;          // 0..1 baskı altında
  grain: boolean; paused: boolean; time: number;
  focusDist: number;         // kamera-odak uzaklığı, m
  signal?: number;           // 0..1 FPV sinyal gücü (1 = temiz). Verilmezse 1.
}

interface Tier { msaa: number; ao: 'off' | 'half' | 'full'; aoMode: 'Performance' | 'Low' | 'Medium' | 'High'; bloom: number; tilt: boolean; sharpen: boolean; aa: 'fxaa' | SMAAPreset; dpr: number }
const TIER: Record<Quality, Tier> = {
  low: { msaa: 0, ao: 'off', aoMode: 'Performance', bloom: 4, tilt: false, sharpen: false, aa: 'fxaa', dpr: 1 },
  medium: { msaa: 0, ao: 'half', aoMode: 'Performance', bloom: 5, tilt: true, sharpen: true, aa: SMAAPreset.MEDIUM, dpr: 1.25 },
  high: { msaa: 4, ao: 'half', aoMode: 'Medium', bloom: 6, tilt: true, sharpen: true, aa: SMAAPreset.MEDIUM, dpr: 1.5 },
  ultra: { msaa: 4, ao: 'full', aoMode: 'Medium', bloom: 7, tilt: true, sharpen: true, aa: SMAAPreset.HIGH, dpr: 2 },
};
const SHOCK_LIFE = 0.7;

export class Pipeline {
  look: Look | null = null;
  private renderer: THREE.WebGLRenderer; private scene: THREE.Scene; private camera: THREE.PerspectiveCamera;
  private q: Quality = 'high'; private t: Tier = TIER.high; private w = 1; private h = 1; private dpr = 1; private W = 0; private H = 0;
  private rtScene!: THREE.WebGLRenderTarget; private rtAO: THREE.WebGLRenderTarget; private rtBright: THREE.WebGLRenderTarget; private rtTilt: THREE.WebGLRenderTarget; private rtLdr: THREE.WebGLRenderTarget;
  private ao: N8AOPostPass | null = null; private bloom: MipmapBlurPass | null = null; private aa: EffectPass | null = null; private aaKind: Tier['aa'] | null = null;
  private pre: THREE.ShaderMaterial; private tilt: THREE.ShaderMaterial; private comp: THREE.ShaderMaterial;
  private tri: THREE.Mesh; private cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private shocks = Array.from({ length: 4 }, () => ({ p: new THREE.Vector3(), age: 9, s: 0 })); private uShock = Array.from({ length: 4 }, () => new THREE.Vector4());
  private flash = 0; private sup = 0; private pause = 0; private p: PostParams = { underground: 0, droneView: 0, thermal: 0, suppress: 0, grain: true, paused: false, time: 0, focusDist: 80 };
  private v = new THREE.Vector3(); private v2 = new THREE.Vector3();

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.renderer = renderer; this.scene = scene; this.camera = camera;
    renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
    const half = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.rtAO = half(); this.rtBright = half(); this.rtTilt = half(); this.rtLdr = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const mk = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
    const f = (value: number) => ({ value }), n = (): THREE.IUniform => ({ value: null });
    const coc = { uTilt: f(1), uSuppress: f(0), uFocus: f(80), uNear: f(1), uFar: f(600), tDepth: n() }, tx = { value: new THREE.Vector2() }, tx2 = { value: new THREE.Vector2() }, ex = f(1);
    this.pre = mk(PREFILTER_FRAG, { tScene: n(), uTexel: tx, uThr: f(1.5), uExposure: ex });
    this.tilt = mk(TILT_FRAG, { tScene: n(), uTexel: tx2, uRadius: f(0.006), ...coc });
    this.comp = mk(COMPOSITE_FRAG, {
      tScene: n(), tBloom: n(), tBlur: n(), uNoise: n(), uRes: { value: new THREE.Vector2() }, uTexel: tx, uAspect: f(1), uT: f(0), uShock: { value: this.uShock }, uCA: f(0), uExposure: ex, uOffset: f(0), uPower: f(1.2), uSat: f(1.2), uSplit: f(1), uBlack: f(0.01), uWhite: f(0.97), uNight: f(0), uVignette: f(0.3), uBloom: f(0.5), uGrain: f(0.03), uSharp: f(0.8),
      uWb: { value: new THREE.Color(1, 1, 1) }, uSlope: { value: new THREE.Color(1, 1, 1) }, uShadowTint: { value: new THREE.Color(0, 0, 0) }, uHighTint: { value: new THREE.Color(0, 0, 0) }, uFlash: f(0), uUg: f(0), uPaused: f(0), uDrone: f(0), uThermal: f(0), uSignal: f(1),
      uHeat: { value: Array.from({ length: 24 }, () => new THREE.Vector4()) }, uHeatN: { value: 0 }, uInvVP: { value: new THREE.Matrix4() }, ...coc,
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.tri = new THREE.Mesh(g, this.comp); this.tri.frustumCulled = false;
    this.setQuality('high');
  }

  setQuality(q: Quality): void {
    this.q = q; const t = this.t = TIER[q] ?? TIER.high;
    if (!this.rtScene || this.rtScene.samples !== t.msaa) { this.rtScene?.depthTexture?.dispose(); this.rtScene?.dispose(); this.rtScene = new THREE.WebGLRenderTarget(Math.max(1, this.W), Math.max(1, this.H), { type: THREE.HalfFloatType, samples: t.msaa, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) }); this.rtScene.texture.name = 'post:scene'; }
    if (t.ao === 'off') { this.ao?.dispose(); this.ao = null; }
    else {
      if (!this.ao) { this.ao = new N8AOPostPass(this.scene, this.camera, Math.max(2, this.W), Math.max(2, this.H)); this.ao.autoDetectTransparency = false; }
      const c = this.ao.configuration; c.transparencyAware = false; c.gammaCorrection = false; this.ao.setQualityMode(t.aoMode); c.halfRes = t.ao === 'half'; c.aoRadius = 2.6; c.distanceFalloff = 1.0; c.intensity = this.look?.ao ?? 2.6; if (this.look) c.color = this.look.aoColor;
      this.ao.renderToScreen = false;
    }
    if (!this.bloom || this.bloom.levels !== t.bloom) { this.bloom?.dispose(); this.bloom = new MipmapBlurPass(); this.bloom.levels = t.bloom; this.bloom.radius = 0.72; this.bloom.initialize(this.renderer, false, THREE.HalfFloatType); }
    if (this.aaKind !== t.aa) { this.aa?.dispose(); this.aaKind = t.aa; this.aa = new EffectPass(this.camera, t.aa === 'fxaa' ? new FXAAEffect() : new SMAAEffect({ preset: t.aa as SMAAPreset })); this.aa.initialize(this.renderer, false, THREE.UnsignedByteType); this.aa.fullscreenMaterial && ((this.aa as unknown as { encodeOutput: boolean }).encodeOutput = false); this.aa.renderToScreen = true; }
    this.comp.defines = {}; if (t.tilt) this.comp.defines.TILT = 1; if (t.sharpen) this.comp.defines.SHARPEN = 1; this.comp.needsUpdate = true;
    this.W = this.H = 0; this.setSize(this.w, this.h, this.dpr);
  }

  /** w,h: CSS pikseli. Etkin piksel oranı kaliteye göre tavanlanır (low 1 … ultra 2). */
  setSize(w: number, h: number, dpr: number): void {
    this.w = w; this.h = h; this.dpr = dpr; const r = Math.min(dpr, this.t.dpr); if (this.renderer.getPixelRatio() !== r) this.renderer.setPixelRatio(r); this.renderer.setSize(w, h, false);
    const W = Math.max(2, Math.floor(w * r)), H = Math.max(2, Math.floor(h * r)); if (W === this.W && H === this.H) return; this.W = W; this.H = H; const w2 = Math.max(1, W >> 1), h2 = Math.max(1, H >> 1);
    this.rtScene.setSize(W, H); if (this.t.ao !== 'off') this.rtAO.setSize(W, H); else this.rtAO.setSize(1, 1); this.rtBright.setSize(w2, h2); if (this.t.tilt) this.rtTilt.setSize(w2, h2); else this.rtTilt.setSize(1, 1); this.rtLdr.setSize(W, H);
    this.ao?.setSize(W, H); this.ao?.setDepthTexture(this.rtScene.depthTexture!); this.bloom?.setSize(w2, h2); this.aa?.setSize(W, H);
    this.comp.uniforms.uTexel.value.set(1 / W, 1 / H); this.tilt.uniforms.uTexel.value.set(1 / w2, 1 / h2); this.comp.uniforms.uRes.value.set(W, H); this.comp.uniforms.uAspect.value = W / H;
  }

  setMap(map: MapData): void {
    const L = this.look = resolveLook(map), u = this.comp.uniforms;
    u.uExposure.value = L.exposure; u.uWb.value.copy(L.wb); u.uSlope.value.copy(L.slope); u.uOffset.value = L.offset; u.uPower.value = L.power; u.uSat.value = L.sat; u.uShadowTint.value.copy(L.shadowTint); u.uHighTint.value.copy(L.highTint); u.uSplit.value = L.split;
    u.uBlack.value = L.black; u.uWhite.value = L.white; u.uNight.value = L.night; u.uVignette.value = L.vignette; u.uBloom.value = L.bloom; u.uGrain.value = L.grain; this.pre.uniforms.uThr.value = L.bloomThr;
    if (this.ao) { this.ao.configuration.intensity = L.ao; this.ao.configuration.color = L.aoColor; }
    this.flash = 0; for (const s of this.shocks) s.age = 9;
  }

  /** En çok 4 etkin halka; doluysa en yaşlısının yerine geçer. strength: 0.3 el bombası … 1 balistik. */
  addShockwave(world: THREE.Vector3, strength: number): void {
    let k = this.shocks[0]; for (const s of this.shocks) if (s.age > k.age) k = s; k.p.copy(world); k.age = 0; k.s = Math.min(1.5, Math.max(0, strength));
  }
  /** İsteğe bağlı: termal görüntüde beyaz yanacak canlı/motor konumları (x, zemin y, z, yarıçap m; asker ~0.7, araç ~3.2; en çok 24). Verilmezse termal yalnız parlaklıktan üretilir. */
  setHeat(sources: ArrayLike<number>, count: number): void { const a = this.comp.uniforms.uHeat.value as THREE.Vector4[], n = Math.min(24, count); for (let i = 0; i < n; i++) a[i].set(sources[i * 4], sources[i * 4 + 1], sources[i * 4 + 2], sources[i * 4 + 3]); this.comp.uniforms.uHeatN.value = n; }

  update(p: PostParams): void { Object.assign(this.p, p); this.p.shake = p.shake ?? 0; this.p.flash = p.flash ?? 0; this.p.signal = p.signal ?? 1; }

  private quad(m: THREE.ShaderMaterial, rt: THREE.WebGLRenderTarget | null): void { this.tri.material = m; this.renderer.setRenderTarget(rt); this.renderer.render(this.tri, this.cam2); }

  render(dt: number): void {
    const { renderer: r, camera: cam, p, t } = this, u = this.comp.uniforms; r.info.reset();
    // --- durumlar
    this.flash = Math.max(p.flash ?? 0, this.flash * Math.exp(-dt * 5)); if (this.flash < 0.002) this.flash = 0; this.sup += (p.suppress - this.sup) * Math.min(1, dt * 5); this.pause += ((p.paused ? 1 : 0) - this.pause) * Math.min(1, dt * 9);
    u.uFlash.value = this.flash; u.uSuppress.value = this.sup < 0.004 ? 0 : this.sup; u.uPaused.value = this.pause; u.uUg.value = p.underground; u.uDrone.value = p.droneView; u.uThermal.value = p.thermal; u.uSignal.value = p.signal ?? 1; u.uT.value = p.time % 600;
    u.uCA.value = (p.shake ?? 0) * 0.006 + this.sup * 0.004 + this.flash * 0.004; u.uGrain.value = p.grain ? (this.look?.grain ?? 0.03) : 0; u.uFocus.value = Math.max(1, p.focusDist); u.uNear.value = cam.near; u.uFar.value = cam.far; u.uTilt.value = p.droneView > 0.5 ? 0 : 1;
    this.shockUniforms(dt); const drone = p.droneView > 0.5;
    if (p.thermal > 0 && u.uHeatN.value > 0) (u.uInvVP.value as THREE.Matrix4).multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    // --- sahne
    r.setRenderTarget(this.rtScene); r.clear(); r.render(this.scene, cam); let src = this.rtScene;
    if (this.ao && !drone) { this.ao.render(r, this.rtScene, this.rtAO); src = this.rtAO; }
    // --- bloom
    this.pre.uniforms.tScene.value = src.texture; this.quad(this.pre, this.rtBright); const b = this.bloom!; b.render(r, this.rtBright, this.rtBright, dt); u.tBloom.value = b.texture;
    // --- odak
    u.tDepth.value = this.rtScene.depthTexture; if (t.tilt && !drone) { this.tilt.uniforms.tScene.value = src.texture; this.tilt.uniforms.uRadius.value = 0.0055; this.quad(this.tilt, this.rtTilt); u.tBlur.value = this.rtTilt.texture; }
    // --- birleştir + kenar yumuşat
    u.tScene.value = src.texture; this.quad(this.comp, this.rtLdr); this.aa!.render(r, this.rtLdr, this.rtLdr, dt); r.setRenderTarget(null);
  }

  private shockUniforms(dt: number): void {
    const cam = this.camera; for (let i = 0; i < 4; i++) {
      const s = this.shocks[i], o = this.uShock[i]; s.age += dt; if (s.age > SHOCK_LIFE) { o.w = 0; continue; }
      const k = s.age / SHOCK_LIFE, R = (6 + 26 * s.s) * (1 - (1 - k) * (1 - k)), c = this.v.copy(s.p).project(cam); if (c.z > 1) { o.w = 0; continue; }
      const d = this.v2.copy(s.p).applyMatrix4(cam.matrixWorldInverse).z, pxm = cam.projectionMatrix.elements[5] * 0.5 / Math.max(1, -d);  // 1 m'nin ekran yüksekliğine oranı
      o.set(c.x * 0.5 + 0.5, c.y * 0.5 + 0.5, R * pxm, (1 - k) * (1 - k) * Math.min(0.06, (0.6 + 2.2 * s.s) * pxm));
    }
  }

  /** Sahne derinliği. DİKKAT: sahne çizimi sırasında örneklenemez (MSAA'da bir önceki kareyi verir, MSAA'sız geri besleme hatası). Sahne sonrası geçişler içindir. */
  get depthTexture(): THREE.DepthTexture | null { return this.rtScene.depthTexture; }
  get quality(): Quality { return this.q; }

  dispose(): void { this.rtScene.depthTexture?.dispose(); for (const x of [this.rtScene, this.rtAO, this.rtBright, this.rtTilt, this.rtLdr, this.pre, this.tilt, this.comp, this.tri.geometry]) x.dispose(); this.ao?.dispose(); this.bloom?.dispose(); this.aa?.dispose(); this.renderer.info.autoReset = true; }
}
