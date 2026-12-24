// Son-işlem zinciri; geçişler elle sürülür (EffectComposer yok, ara kopya yok).
// opak sahne (HalfFloat, MSAA) → N8AO → alan derinliği → yakın saydamlar+parçacıklar (net, derinlik sınamalı) → bloom → ton+renk → SMAA/FXAA → ekran
import * as THREE from 'three';
import { EffectPass, FXAAEffect, MipmapBlurPass, SMAAEffect, SMAAPreset } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import type { Quality } from '../shared/env';
import type { Mood } from './times';
import { BRIGHT_FRAG, COPY_FRAG, DOF_FILL_FRAG, DOF_GATHER_FRAG, DOF_MIX_FRAG, DOF_PRE_FRAG, DOF_TILE_FRAG, FINAL_FRAG, FS_VERT } from './shaders';
interface Tier { msaa: number; ao: 'Performance' | 'Low' | 'Medium' | null; dof: number; bloom: number; aa: 'fxaa' | SMAAPreset; dpr: number; sharp: boolean }
const TIER: Record<Quality, Tier> = { low: { msaa: 0, ao: null, dof: 0, bloom: 4, aa: 'fxaa', dpr: 1, sharp: false }, med: { msaa: 2, ao: 'Performance', dof: 26, bloom: 5, aa: SMAAPreset.LOW, dpr: 1.25, sharp: true }, high: { msaa: 4, ao: 'Medium', dof: 44, bloom: 6, aa: SMAAPreset.MEDIUM, dpr: 1.75, sharp: true } };
const LATE = 31, f = (value: number) => ({ value }), n = (): THREE.IUniform => ({ value: null }), v2 = () => ({ value: new THREE.Vector2() });
/** 0 ACES, 1 AgX, 2 Neutral, 3 karışım (varsayılan) — yalnız dev karşılaştırması için */
export const tuning = { tone: 3 };

export class Post {
  focusDist = 2; /** 0..1 */ focusK = 0; ready = false;
  private t = TIER.high; private w = 1; private h = 1; private W = 0; private H = 0; private aaKind: Tier['aa'] | null = null;
  private rtS!: THREE.WebGLRenderTarget; private rtLate!: THREE.WebGLRenderTarget; private rtAO: THREE.WebGLRenderTarget; private rtMix: THREE.WebGLRenderTarget; private rtB: THREE.WebGLRenderTarget; private rtD: THREE.WebGLRenderTarget; private rtG: THREE.WebGLRenderTarget; private rtF: THREE.WebGLRenderTarget; private rtT0: THREE.WebGLRenderTarget; private rtT1: THREE.WebGLRenderTarget; private rtLdr: THREE.WebGLRenderTarget;
  private ao: N8AOPostPass | null = null; private bloom: MipmapBlurPass | null = null; private aa: EffectPass | null = null;
  private mBright: THREE.ShaderMaterial; private mCopy: THREE.ShaderMaterial; private mPre: THREE.ShaderMaterial; private mT0: THREE.ShaderMaterial; private mT1: THREE.ShaderMaterial; private mG: THREE.ShaderMaterial; private mF: THREE.ShaderMaterial; private mMix: THREE.ShaderMaterial; private mFin: THREE.ShaderMaterial;
  private tri: THREE.Mesh; private cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private late: THREE.Object3D[] = []; private pick: THREE.Object3D[] = []; private masks: number[] = []; private scan = 0; private v = new THREE.Vector3();
  constructor(private r: THREE.WebGLRenderer, private scene: THREE.Scene, private cam: THREE.PerspectiveCamera) {
    r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.SRGBColorSpace; r.info.autoReset = false;
    const rt = (type: THREE.TextureDataType = THREE.HalfFloatType, flt: THREE.MagnificationTextureFilter = THREE.LinearFilter) => new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false, minFilter: flt, magFilter: flt });
    this.rtAO = rt(); this.rtMix = rt(); this.rtB = rt(); this.rtD = rt(); this.rtG = rt(); this.rtF = rt(); this.rtT0 = rt(THREE.HalfFloatType, THREE.NearestFilter); this.rtT1 = rt(); this.rtLdr = rt(THREE.UnsignedByteType);
    const mk = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, defines: Record<string, number> = {}) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
    const coc = { tDepth: n(), uNear: f(0.05), uFar: f(100), uFocus: f(2), uRange: f(0.15), uGain: f(0), uMaxR: f(8) }, tx = v2(), tx2 = v2(), tx8 = v2(), ex = f(1);
    this.mBright = mk(BRIGHT_FRAG, { tMap: n(), uTexel: tx, uThr: f(1.7), uExposure: ex }); this.mCopy = mk(COPY_FRAG, { tMap: n() }); this.mPre = mk(DOF_PRE_FRAG, { tMap: n(), uTexel: tx, ...coc }); this.mT0 = mk(DOF_TILE_FRAG, { tMap: n(), uTexel: tx2 }); this.mT1 = mk(DOF_TILE_FRAG, { tMap: n(), uTexel: tx8 }, { DILATE: 1 });
    this.mG = mk(DOF_GATHER_FRAG, { tMap: n(), tTile: n(), uTexel: tx2 }, { SAMPLES: 44 }); this.mF = mk(DOF_FILL_FRAG, { tMap: n(), tTile: n(), uTexel: tx2 }); this.mMix = mk(DOF_MIX_FRAG, { tMap: n(), tBlur: n(), ...coc });
    this.mFin = mk(FINAL_FRAG, { tMap: n(), tBloom: n(), uTexel: tx, uExposure: ex, uBloom: f(0.08), uSat: f(1), uCon: f(1), uVig: f(0.22), uGrain: f(0.012), uTime: f(0), uAspect: f(1), uWb: { value: new THREE.Vector3(1, 1, 1) }, uShT: { value: new THREE.Vector3() }, uHiT: { value: new THREE.Vector3() }, toneMappingExposure: f(1) }, { TM: tuning.tone });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.tri = new THREE.Mesh(g, this.mCopy); this.tri.frustumCulled = false;
  }
  get target() { return this.rtS; }
  setQuality(q: Quality) {
    const t = this.t = TIER[q] ?? TIER.high;
    if (!this.rtS || this.rtS.samples !== t.msaa) {
      for (const x of [this.rtLate, this.rtS]) { x?.dispose(); } this.rtS?.depthTexture?.dispose(); const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const, depth = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
      this.rtS = new THREE.WebGLRenderTarget(1, 1, { ...o, samples: t.msaa, depthTexture: depth }); this.rtLate = new THREE.WebGLRenderTarget(1, 1, { ...o, depthTexture: depth });
    }
    if (!t.ao) { this.ao?.dispose(); this.ao = null; } else { if (!this.ao) { this.ao = new N8AOPostPass(this.scene, this.cam, 4, 4); this.ao.autoDetectTransparency = false; this.ao.renderToScreen = false; } const c = this.ao.configuration; c.transparencyAware = false; c.gammaCorrection = false; this.ao.setQualityMode(t.ao); c.halfRes = true; c.aoRadius = 0.22; c.distanceFalloff = 1; c.intensity = 3.6; c.color.set(0x24130a); }
    if (!this.bloom || this.bloom.levels !== t.bloom) { this.bloom?.dispose(); this.bloom = new MipmapBlurPass(); this.bloom.levels = t.bloom; this.bloom.radius = 0.7; this.bloom.initialize(this.r, false, THREE.HalfFloatType); }
    if (this.aaKind !== t.aa) { this.aa?.dispose(); this.aaKind = t.aa; this.aa = new EffectPass(this.cam, t.aa === 'fxaa' ? new FXAAEffect() : new SMAAEffect({ preset: t.aa })); this.aa.initialize(this.r, false, THREE.UnsignedByteType); (this.aa as unknown as { encodeOutput: boolean }).encodeOutput = false; this.aa.renderToScreen = true; }
    if (t.dof) { this.mG.defines.SAMPLES = t.dof; this.mG.needsUpdate = true; } if (t.sharp) this.mFin.defines.SHARP = 1; else delete this.mFin.defines.SHARP; this.mFin.needsUpdate = true; this.W = this.H = 0; if (this.w > 1) this.setSize(this.w, this.h);
  }
  setSize(w: number, h: number) {
    this.w = w; this.h = h; const dpr = Math.min(globalThis.devicePixelRatio || 1, this.t.dpr); if (this.r.getPixelRatio() !== dpr) this.r.setPixelRatio(dpr); this.r.setSize(w, h); const W = Math.max(2, Math.floor(w * dpr)), H = Math.max(2, Math.floor(h * dpr)); if (W === this.W && H === this.H) return; this.W = W; this.H = H;
    const w2 = Math.max(1, W >> 1), h2 = Math.max(1, H >> 1), w8 = Math.max(1, Math.ceil(w2 / 8)), h8 = Math.max(1, Math.ceil(h2 / 8)), t = this.t; this.rtS.setSize(W, H); this.rtLdr.setSize(W, H); this.rtB.setSize(w2, h2); const big = (r: THREE.WebGLRenderTarget, on: boolean, a: number, b: number) => (on ? r.setSize(a, b) : r.setSize(1, 1)); big(this.rtLate, t.dof > 0, W, H); big(this.rtAO, !!t.ao, W, H); big(this.rtMix, t.dof > 0, W, H);
    for (const r of [this.rtD, this.rtG, this.rtF]) big(r, t.dof > 0, w2, h2); for (const r of [this.rtT0, this.rtT1]) big(r, t.dof > 0, w8, h8);
    this.ao?.setSize(W, H); this.ao?.setDepthTexture(this.rtS.depthTexture!); this.bloom!.setSize(w2, h2); this.aa!.setSize(W, H); this.mFin.uniforms.uTexel.value.set(1 / W, 1 / H); this.mG.uniforms.uTexel.value.set(1 / w2, 1 / h2); this.mT1.uniforms.uTexel.value.set(1 / w8, 1 / h8); this.mFin.uniforms.uAspect.value = W / H; this.mMix.uniforms.uMaxR.value = h2 * 0.024;
  }
  setMood(m: Mood) { const u = this.mFin.uniforms; u.uExposure.value = m.exp; u.uWb.value.set(m.wb[0], m.wb[1], m.wb[2]); u.uSat.value = m.sat; u.uCon.value = m.con; u.uShT.value.set(m.shT[0], m.shT[1], m.shT[2]); u.uHiT.value.set(m.hiT[0], m.hiT[1], m.hiT[2]); u.uBloom.value = m.bloom; }
  private quad(m: THREE.ShaderMaterial, map: THREE.Texture, rt: THREE.WebGLRenderTarget) { const r = this.r, ac = r.autoClear; r.autoClear = false; m.uniforms.tMap.value = map; this.tri.material = m; r.setRenderTarget(rt); r.render(this.tri, this.cam2); r.autoClear = ac; }   // autoClear kapalı ŞART: rtLate sahnenin derinlik dokusunu paylaşır, temizlenirse saydamlar opakların içinden görünür
  /** Saydam ve parçacıklar derinlik yazmaz: bulanıklık onları arkalarındaki yüzeyin derinliğiyle bozardı. Odağa yakın/öndekiler ve tüm parçacıklar DoF'tan SONRA net çizilir; uzaktaki saydamlar sahneyle birlikte bulanır.
   *  Elle seçim: `object.userData.dof = 'late' | 'scene'`. */
  private collect() {
    if (this.scan-- <= 0) { this.scan = 20; this.late.length = 0; this.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined; if (!m || o.userData.dof === 'scene') return; if (Array.isArray(m) ? m.length > 0 && m.every((x) => x.transparent) : m.transparent) this.late.push(o); }); }
    const p = this.pick; p.length = 0; const lim = this.focusK > 0.04 ? this.focusDist * 1.3 + 0.25 : 1e9;
    for (const o of this.late) { const x = o as any; if (lim < 1e8 && o.userData.dof !== 'late' && !x.isPoints && !x.isSprite && !x.isInstancedMesh && o.frustumCulled && x.geometry) { const g = x.geometry as THREE.BufferGeometry; if (!g.boundingSphere) g.computeBoundingSphere(); const s = g.boundingSphere!; this.v.copy(s.center).applyMatrix4(o.matrixWorld).sub(this.cam.position); if (this.v.length() > lim) continue; } p.push(o); }
  }
  render(dt: number, time: number) {
    const { r, t, scene, cam } = this; if (!this.rtS) return; r.info.reset(); const dof = t.dof > 0 && this.focusK > 0.015, u = this.mMix.uniforms;
    if (t.dof) this.collect(); else this.pick.length = 0; const p = this.pick, masks = this.masks; for (let i = 0; i < p.length; i++) { masks[i] = p[i].layers.mask; p[i].layers.set(LATE); }
    r.setRenderTarget(this.rtS); r.clear(); r.render(scene, cam); let src = this.rtS;
    if (this.ao) { const c = this.ao.configuration, R = THREE.MathUtils.lerp(0.24, THREE.MathUtils.clamp(this.focusDist * 0.11, 0.05, 0.24), Math.min(1, this.focusK * 2.5)); if (Math.abs(c.aoRadius - R) > 0.004) c.aoRadius = R; this.ao.render(r, this.rtS, this.rtAO); src = this.rtAO; }
    if (dof) {
      const fd = this.focusDist; u.tDepth.value = this.mPre.uniforms.tDepth.value = this.rtS.depthTexture; u.uNear.value = cam.near; u.uFar.value = cam.far; u.uFocus.value = fd; u.uRange.value = Math.min(0.05 + fd * 0.09, 0.4); u.uGain.value = u.uMaxR.value * this.focusK * 1.55 * THREE.MathUtils.clamp(0.95 / fd, 0.3, 1.25);
      this.quad(this.mPre, src.texture, this.rtD); this.quad(this.mT0, this.rtD.texture, this.rtT0); this.quad(this.mT1, this.rtT0.texture, this.rtT1); this.mG.uniforms.tTile.value = this.mF.uniforms.tTile.value = this.rtT1.texture; this.quad(this.mG, this.rtD.texture, this.rtG); this.quad(this.mF, this.rtG.texture, this.rtF); u.tBlur.value = this.rtF.texture; this.quad(this.mMix, src.texture, this.rtMix); src = this.rtMix;
    }
    if (p.length) {
      this.quad(this.mCopy, src.texture, this.rtLate); const bg = scene.background, ac = r.autoClear, sa = r.shadowMap.autoUpdate, sn = r.shadowMap.needsUpdate, cm = cam.layers.mask, mu = scene.matrixWorldAutoUpdate;
      scene.background = null; r.autoClear = false; r.shadowMap.autoUpdate = r.shadowMap.needsUpdate = false; scene.matrixWorldAutoUpdate = false; cam.layers.set(LATE); r.setRenderTarget(this.rtLate); r.render(scene, cam);
      cam.layers.mask = cm; scene.background = bg; r.autoClear = ac; r.shadowMap.autoUpdate = sa; r.shadowMap.needsUpdate = sn; scene.matrixWorldAutoUpdate = mu; for (let i = 0; i < p.length; i++) p[i].layers.mask = masks[i]; src = this.rtLate;
    }
    this.quad(this.mBright, src.texture, this.rtB); this.bloom!.render(r, this.rtB, this.rtB, dt); const fu = this.mFin.uniforms; fu.tBloom.value = this.bloom!.texture; fu.uTime.value = time % 600; this.quad(this.mFin, src.texture, this.rtLdr); this.aa!.render(r, this.rtLdr, this.rtLdr, dt); r.setRenderTarget(null);
  }
}
