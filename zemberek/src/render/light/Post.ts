// Son işlem zinciri: sahne → AO (n8ao) → ışınlar (yarım çöz.) → parıltı + derecelendirme + ton eşleme → SMAA + gren.
// Kaynaklar: postprocessing (pmndrs, Zlib), n8ao (N8python, CC0); ton eşleme gövdesi three.js AgX uyarlaması (aşağıda). Kalanı özgün.
import * as THREE from 'three';
import { BlendFunction, BloomEffect, Effect, EffectAttribute, EffectComposer, EffectPass, Pass, RenderPass, SMAAEffect, SMAAPreset } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import type { FrameCtx } from '../../core/types';
import { ATMOS, LOOK_STATE as G } from './state';

/** high'ta çizilecek en çok piksel: tümleşik GPU bütçesi için pikselRatio bununla kırpılır */
const MAX_PIXELS = 1920 * 1080 * 1.25, LOW_SCALE = .7;   // .7² ≈ yarı piksel

class AtmosPass extends Pass {
  readonly rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false });
  constructor(private cam: THREE.PerspectiveCamera) { super('Atmos'); this.needsSwap = false; this.needsDepthTexture = true; }
  override setDepthTexture(t: THREE.Texture): void { ATMOS.depth.value = t; }
  override setSize(w: number, h: number): void { const k = Math.min(.5, 560 / h); this.rt.setSize(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))); }
  override render(r: THREE.WebGLRenderer): void { this.cam.getWorldDirection(ATMOS.camZ.value); ATMOS.nearFar.value.set(this.cam.near, this.cam.far); ATMOS.res.value.set(this.rt.width, this.rt.height); r.setRenderTarget(this.rt); r.render(ATMOS.scene, this.cam); }
  override dispose(): void { this.rt.dispose(); super.dispose(); }
}

// AgX sigmoid + matrisler: three.js tonemapping_pars_fragment.glsl.js (MIT); oradaki nota göre Filament uyarlaması, github.com/google/filament/pull/7236.
// Uyarlama: AgX uzayında kontrast/doygunluk/bölünmüş ton "look"u ve çıkışın doğrudan sRGB kodlanması eklendi.
const GRADE = /* glsl */`
uniform sampler2D tAtmos;uniform vec3 uGain,uShadow;uniform vec4 uA;uniform vec4 uB;uniform float uHaze,uLow;
const mat3 M_IN=mat3(vec3(.856627153315983,.137318972929847,.11189821299995),vec3(.0951212405381588,.761241990602591,.0767994186031903),vec3(.0482516061458583,.101439036467562,.811302368396859));
const mat3 M_OUT=mat3(vec3(1.1271005818144368,-.1413297634984383,-.14132976349843826),vec3(-.11060664309660323,1.157823702216272,-.11060664309660294),vec3(-.016493938717834573,-.016493938717834257,1.2519364065950405));
const mat3 TO_2020=mat3(vec3(.6274,.0691,.0164),vec3(.3293,.9195,.0880),vec3(.0433,.0113,.8956));
const mat3 TO_709=mat3(vec3(1.6605,-.1246,-.0182),vec3(-.5876,1.1329,-.1006),vec3(-.0728,-.0083,1.1187));
vec3 agxS(vec3 x){vec3 x2=x*x,x4=x2*x2;return 15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232;}
void mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){
  vec3 c=inputColor.rgb;vec2 d=uv-.5;float r=dot(d,d);
  if(uB.x>.004){vec2 o=d*r*uB.x*.026;c.r+=texture2D(inputBuffer,uv+o).r-texture2D(inputBuffer,uv).r;c.b+=texture2D(inputBuffer,uv-o).b-texture2D(inputBuffer,uv).b;}
  c+=texture2D(tAtmos,uv).rgb*uHaze;
  float vg=1.-smoothstep(.12,.62,r*mix(1.,1.25,uB.x))*(uA.w+uB.x*.45);c*=mix(vec3(vg*vg*.92,vg*vg,vg),vec3(vg),vg);
  float l0=dot(c,vec3(.2126,.7152,.0722));c*=mix(vec3(1.),vec3(1.10,1.02,.88),uB.y*smoothstep(.05,.9,l0));
  c=M_IN*(TO_2020*(max(c,0.)*uGain*uA.x*1.3));
  c=clamp((log2(max(c,1e-10))+12.47393)/16.5,0.,1.);c=agxS(c);
  c=max(c,0.);c=pow(c,vec3(uA.z))*mix(1.,1.06,uA.z-1.);
  float l=dot(c,vec3(.2126,.7152,.0722));c=l+(c-l)*uA.y;c+=uShadow*2.2*(1.-smoothstep(0.,.42,l));
  c=TO_709*pow(max(M_OUT*c,0.),vec3(2.2));c=clamp(c,0.,1.);
  c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
  outputColor=vec4(c,1.);
}`;
class GradeEffect extends Effect {
  constructor() {
    super('Grade', GRADE, { blendFunction: BlendFunction.SRC, attributes: EffectAttribute.CONVOLUTION, uniforms: new Map<string, THREE.Uniform>([
      ['tAtmos', new THREE.Uniform(null)], ['uGain', new THREE.Uniform(new THREE.Color(1, 1, 1))], ['uShadow', new THREE.Uniform(new THREE.Color(0, 0, 0))],
      ['uA', new THREE.Uniform(new THREE.Vector4(1, 1.1, 1.05, .3))], ['uB', new THREE.Uniform(new THREE.Vector4())], ['uHaze', new THREE.Uniform(1)], ['uLow', new THREE.Uniform(0)]]) });
  }
}
// Gren aynı zamanda 8 bit bantlaşmayı kırar; orta tonlarda en güçlü.
class GrainEffect extends Effect {
  constructor() {
    super('Grain', /* glsl */`uniform float uSeed,uAmt;
      float gh(vec2 p){uvec2 u=uvec2(p);uint h=u.x*73856093u^u.y*19349663u^uint(uSeed*97.);h=(h^(h>>15u))*2246822519u;h^=h>>13u;h*=3266489917u;h^=h>>16u;return float(h&0xffffu)/65535.;}   // özgün tamsayı karması
      void mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){vec2 p=floor(uv*resolution)+uSeed;float n=gh(p)+gh(p+17.3)-1.;float l=dot(inputColor.rgb,vec3(.33));outputColor=vec4(inputColor.rgb+n*(uAmt*(.35+l*(1.-l)*2.6)+.6/255.),1.);}`,
      { blendFunction: BlendFunction.SRC, uniforms: new Map<string, THREE.Uniform>([['uSeed', new THREE.Uniform(0)], ['uAmt', new THREE.Uniform(.011)]]) });
  }
}

export class Post {
  private composer: EffectComposer; private scenePass: RenderPass; private ao: N8AOPostPass | null = null; private atmos: AtmosPass | null = null; private bloom: BloomEffect; private grade = new GradeEffect(); private gradePass: EffectPass; private finalPass: EffectPass | null = null; private grain = new GrainEffect();
  private w = 1; private h = 1; private pr = 1; private black: THREE.DataTexture; private frame = 0;
  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, private quality: 'low' | 'high') {
    renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.info.autoReset = false;
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 0 });
    this.scenePass = new RenderPass(scene, camera);
    this.bloom = new BloomEffect({ blendFunction: BlendFunction.ADD, mipmapBlur: true, luminanceThreshold: 1.05, luminanceSmoothing: .55, intensity: .35, radius: .72, levels: 6, resolutionScale: .5 });
    this.gradePass = new EffectPass(camera, this.bloom, this.grade); this.gradePass.encodeOutput = false;   // Grade sRGB kodlu yazar
    const s = renderer.getSize(new THREE.Vector2()); this.w = s.x; this.h = s.y; this.pr = renderer.getPixelRatio(); this.build(); this.apply();
  }
  private build(): void {
    const c = this.composer, high = this.quality === 'high'; c.removeAllPasses(); c.addPass(this.scenePass);
    if (high) {
      if (!this.ao) {
        const a = this.ao = new N8AOPostPass(this.scene, this.camera, 4, 4); a.autoDetectTransparency = false; a.configuration.transparencyAware = false; a.autoDetectTransparency = false;
        a.setQualityMode('Performance'); const k = a.configuration; k.halfRes = true; k.gammaCorrection = false; k.aoRadius = .75; k.distanceFalloff = .6; k.intensity = 2.6; k.denoiseRadius = 10; k.color.setRGB(.012, .03, .034);
        // İşaretler/eller AO'dan etkilenmesin: şefe 2.4 m'den yakın yüzeyler ve kendinden parlak (HDR) pikseller muaf
        const m = (a as unknown as { effectCompositerQuad: { material: THREE.ShaderMaterial } }).effectCompositerQuad.material, hook = 'finalAo = mix(finalAo, 1.0, fogFactor);';
        if (m.fragmentShader.includes(hook)) { m.fragmentShader = m.fragmentShader.replace(hook, hook + 'finalAo=mix(1.0,finalAo,smoothstep(1.9,2.5,-getWorldPos(depth,vUv).z)*(1.0-smoothstep(.75,1.15,max(sceneTexel.r,max(sceneTexel.g,sceneTexel.b)))));'); m.needsUpdate = true; } else console.warn('n8ao birleştiricisi değişmiş: yakın alan AO muafiyeti uygulanamadı');
      }
      c.addPass(this.ao); c.addPass(this.atmos ??= new AtmosPass(this.camera));
      if (!this.finalPass) { this.finalPass = new EffectPass(this.camera, new SMAAEffect({ preset: SMAAPreset.MEDIUM }), this.grain); this.finalPass.encodeOutput = false; }
    }
    c.addPass(this.gradePass); if (high) c.addPass(this.finalPass!);
    this.grade.uniforms.get('tAtmos')!.value = high ? this.atmos!.rt.texture : this.black; this.grade.uniforms.get('uLow')!.value = high ? 0 : 1;
  }
  private apply(): void {
    const { w, h } = this, pr = this.quality === 'high' ? Math.min(this.pr, Math.sqrt(MAX_PIXELS / (w * h))) : Math.min(this.pr, 1) * LOW_SCALE;
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h); this.composer.setSize(w, h); if (this.quality === 'low') ATMOS.res.value.set(w * pr, h * pr);
  }
  setSize(w: number, h: number, pixelRatio: number): void { this.w = Math.max(1, w); this.h = Math.max(1, h); this.pr = pixelRatio || 1; this.apply(); }
  setQuality(q: 'low' | 'high'): void { if (q === this.quality) return; this.quality = q; this.build(); this.apply(); }
  render(ctx: FrameCtx): void {
    if (ctx.quality !== this.quality) this.setQuality(ctx.quality);
    const u = this.grade.uniforms; u.get('uA')!.value.set(G.exposure, G.sat, G.contrast, G.vignette); u.get('uB')!.value.set(ctx.reducedMotion ? 0 : G.miss, G.glow, 0, 0); (u.get('uGain')!.value as THREE.Color).copy(G.gain); (u.get('uShadow')!.value as THREE.Color).copy(G.shadow); u.get('uHaze')!.value = G.haze;
    this.bloom.intensity = G.bloom * (1 + G.glow * .4); const gu = this.grain.uniforms; if (!ctx.reducedMotion) gu.get('uSeed')!.value = (this.frame = (this.frame + 1) % 61) * 7.31;
    this.renderer.info.reset(); this.composer.render(ctx.dt);
  }
  dispose(): void { this.composer.dispose(); this.ao?.dispose(); this.atmos?.dispose(); this.finalPass?.dispose(); this.gradePass.dispose(); this.black.dispose(); }
}
