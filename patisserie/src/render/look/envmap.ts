// Prosedürel ortam haritası. Fikir: ışınım doğrusal olduğundan sahneyi 6 "temel" (gök, ufuk, lamba, duvar, zemin, lamba ışığı) olarak RGB kanallarına ayırıp
// yalnız BİR KEZ PMREM'den geçiriyoruz; her saat/hava = bu temellerin renkli toplamı (36 minik çizim). Böylece saat akarken takılma yok, ara değer kusursuz. (Özgün.)
import * as THREE from 'three';
import type { Mood } from './times';
const SIZE = 256;
const ROOM = /* glsl */`
#ifdef INDOOR
// Göz tezgâh hizasında (y=0). Pencereler -z duvarında (mutfak); dükkânda ortam 180° döndürülür.
float box1(float x, float a, float b, float s){ return smoothstep(a - s, a + s, x) * (1. - smoothstep(b - s, b + s, x)); }
float pane(vec2 p, vec2 c, vec2 h){ vec2 q = (p - c) / h; float f = box1(q.x, -1., 1., .025) * box1(q.y, -1., 1., .018); f *= 1. - box1(q.x, -.045, .045, .014); f *= 1. - box1(q.y, .30, .355, .012); return f; }
void basis(vec3 d, out vec3 A, out vec3 B){
  A = vec3(0.); B = vec3(0.); vec3 hi = vec3(4., 1.95, 3.3), lo = vec3(-4., -1.0, -3.3); vec3 tt = max(hi / d, lo / d); float t = min(tt.x, min(tt.y, tt.z)); vec3 p = d * t;
  float nearWin = exp(-(p.z + 3.3) * .33);
  if (t == tt.z && d.z < 0.) {                                   // pencere duvarı
    float w = pane(p.xy, vec2(-1.55, .62), vec2(1.12, .98)) + pane(p.xy, vec2(1.55, .62), vec2(1.12, .98));
    float s = smoothstep(-.15, .75, p.y + .12 * sin(p.x * 2.3) + .05 * sin(p.x * 7.1)); A.r = w * s * mix(.85, 1.15, smoothstep(.4, 1.6, p.y)); A.g = w * (1. - s) * .55;
    B.r = (1. - w) * .34 * (1. - .5 * smoothstep(.3, 1.9, p.y)); B.b = (1. - w) * .5;
  } else if (t == tt.x) {                                        // yan duvarlar: solda ikinci pencere (parlak yüzeylerin önünde görünen yansıma)
    float w = d.x < 0. ? pane(vec2(p.z, p.y), vec2(-.1, .60), vec2(1.25, .86)) : 0.; A.r = w * .95 * smoothstep(-.3, .9, p.y); A.g = w * .5 * (1. - smoothstep(-.3, .9, p.y));
    B.r = (1. - w) * (.42 + .75 * nearWin) * mix(1., .72, step(p.y, -.05)); B.b = (1. - w) * mix(.75, .42, smoothstep(-.6, 1.8, p.y));
    B.r *= 1. - .55 * box1(p.y, .55, .62, .02) * box1(abs(p.z), .3, 2.3, .05);                                             // raf çizgisi
  } else if (t == tt.z) { float o = box1(abs(p.x), -1., 2.3, .06) * step(p.y, 1.1); B.r = mix(.62, .85, o); B.b = mix(.62, .8, o); B.r *= 1. - .3 * box1(p.y, .1, .16, .02); }
  else if (d.y > 0.) { B.r = .5 + 1.0 * nearWin; B.b = .30; for (int i = 0; i < 3; i++) { vec2 c = vec2(float(i - 1) * 2.1, i == 1 ? -.7 : .8); vec2 e = p.xz - c; B.b += .55 * exp(-dot(e, e) * .8); } }
  else { float patch_ = box1(p.x + p.z * .35, -2.4, -.3, .15) + box1(p.x + p.z * .35, .7, 2.8, .15); B.g = .55 + .8 * nearWin + .9 * patch_ * box1(p.z, -2.2, .4, .3); B.b = .5; }
  for (int i = 0; i < 3; i++) { vec3 c = normalize(vec3(float(i - 1) * 2.1, 1.28, i == 1 ? -.7 : .8)); float a = acos(clamp(dot(d, c), -1., 1.)); A.b += 1. - smoothstep(.075, .10, a); A.b += .10 * exp(-a * a * 18.); }
}
#else
float h1(float n){ return fract(sin(n * 91.345) * 47453.5453); }
void basis(vec3 d, out vec3 A, out vec3 B){
  A = vec3(0.); B = vec3(0.); float az = atan(d.x, -d.z), e = d.y / max(length(d.xz), 1e-3);
  float id = floor(az * 5.), roof = (.30 + .22 * h1(id)) * (.45 + .55 * smoothstep(1.9, .6, abs(az))); float b = 1. - smoothstep(roof - .012, roof + .012, e);
  float up = smoothstep(-.02, .75, d.y), sky = (1. - b) * step(0., d.y); A.r = sky * up; A.g = sky * (1. - up);
  A.b = sky * (exp(-pow(distance(d, normalize(vec3(-.45, .55, -.62))), 2.) * 9.));
  if (d.y >= 0.) { float f = fract(az * 5.); vec2 g = vec2(f * 4., e / .085); vec2 q = fract(g); float win = step(.28, q.x) * step(q.x, .72) * step(.22, q.y) * step(q.y, .8) * b * smoothstep(.0, .03, e);
    B.g = b * mix(.42 + .5 * h1(id + 3.), .16, win); B.b = win * step(.45, h1(floor(g.x) + floor(g.y) * 17. + id * 31.)); }
  else { B.r = mix(.42, .6, smoothstep(-.25, -.05, d.y)); }
}
#endif
`;
const mat = (o: Partial<THREE.ShaderMaterialParameters>) => new THREE.ShaderMaterial({ vertexShader: THREE.ShaderChunk.cube_vert, side: THREE.BackSide, blending: THREE.NoBlending, depthTest: false, depthWrite: false, toneMapped: false, ...o });
const set3 = (v: THREE.Vector3, c: readonly number[], s = 1) => v.set(c[0] * s, c[1] * s, c[2] * s);

export class EnvMap {
  readonly target: THREE.WebGLCubeRenderTarget;
  private bases: Partial<Record<'in' | 'out', [THREE.WebGLCubeRenderTarget, THREE.WebGLCubeRenderTarget]>> = {};
  private pm: THREE.PMREMGenerator | null = null; private r: THREE.WebGLRenderer;
  private cam: THREE.CubeCamera; private box: THREE.Mesh; private comp: THREE.ShaderMaterial; private c = Array.from({ length: 6 }, () => new THREE.Vector3());
  private last = new Float32Array(19).fill(-1); private cur = new Float32Array(19);
  constructor(renderer: THREE.WebGLRenderer) {
    this.r = renderer;
    // Hedef, PMREMGenerator'ın ürettiğiyle aynı biçimde: küp + süzülmüş mip'ler (three r187, extras/PMREMGenerator.js `_allocateTarget`, MIT).
    const t = this.target = new THREE.WebGLCubeRenderTarget(SIZE, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: false, type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false });
    for (let l = 0; l <= Math.log2(SIZE) - 3; l++) (t.texture.mipmaps as unknown[]).push({ width: SIZE >> l, height: SIZE >> l }); t.texture.name = 'look:env'; (t.texture as any).isPMREMTexture = true;
    this.cam = new THREE.CubeCamera(0.1, 10, t); this.box = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5));
    this.comp = mat({ uniforms: { tA: { value: null }, tB: { value: null }, uL: { value: 0 }, uC: { value: this.c } }, fragmentShader: 'varying vec3 vWorldDirection; uniform samplerCube tA, tB; uniform float uL; uniform vec3 uC[6]; void main(){ vec3 a = textureLod(tA, vWorldDirection, uL).rgb, b = textureLod(tB, vWorldDirection, uL).rgb; gl_FragColor = vec4(a.r * uC[0] + a.g * uC[1] + a.b * uC[2] + b.r * uC[3] + b.g * uC[4] + b.b * uC[5], 1.); }' });
  }
  /** Temelleri hazırla (bir kez). */
  build(kind: 'in' | 'out') {
    if (this.bases[kind]) return this.bases[kind]!; const pm = (this.pm ??= new THREE.PMREMGenerator(this.r)), sc = new THREE.Scene(), g = new THREE.BoxGeometry(10, 10, 10);
    const mk = (ch: string) => { const m = mat({ defines: kind === 'in' ? { INDOOR: 1 } : {}, fragmentShader: `varying vec3 vWorldDirection;\n${ROOM}\nvoid main(){ vec3 A, B; basis(normalize(vWorldDirection), A, B); gl_FragColor = vec4(${ch}, 1.); }` }), o = new THREE.Mesh(g, m); o.frustumCulled = false; sc.add(o); const t = pm.fromScene(sc, 0, 0.1, 100, { size: SIZE }); sc.remove(o); m.dispose(); return t; };
    const pair = this.bases[kind] = [mk('A'), mk('B')]; g.dispose(); return pair;
  }
  /** Değişiklik gözle görülmeyecek kadar küçükse çizim yapmaz. */
  update(kind: 'in' | 'out', m: Mood) {
    const c = this.c;
    if (kind === 'in') { set3(c[0], m.sky, 1.1); set3(c[1], m.hor, 0.85); set3(c[2], [14, 10.4, 6.8], m.lamp); set3(c[3], m.bounce, 0.5); set3(c[4], [m.bounce[0] * 0.92, m.bounce[1] * 0.85, m.bounce[2] * 0.74], 0.46); set3(c[5], [0.42, 0.33, 0.25], m.lamp * 0.62); }
    else { set3(c[0], m.sky, 0.15); set3(c[1], m.hor, 0.15); set3(c[2], m.sun, Math.min(1.6, m.sunI * 0.3)); const d = (m.hor[0] + m.hor[1] + m.hor[2]) / 3; set3(c[3], [0.07, 0.066, 0.062], d); set3(c[4], [0.11, 0.097, 0.08], d); set3(c[5], [2.6, 1.5, 0.65], m.night); }
    const u = this.cur; for (let i = 0; i < 6; i++) { u[i * 3] = c[i].x; u[i * 3 + 1] = c[i].y; u[i * 3 + 2] = c[i].z; } u[18] = kind === 'in' ? 0 : 1; let df = Math.abs(u[18] - this.last[18]); for (let i = 0; i < 18; i++) df = Math.max(df, Math.abs(u[i] - this.last[i]) / (0.02 + Math.abs(u[i])));
    if (df < 0.012) return; this.last.set(u); const [a, b] = this.build(kind), t = this.target, un = this.comp.uniforms; un.tA.value = a.texture; un.tB.value = b.texture; this.box.material = this.comp; const ac = this.r.autoClear; this.r.autoClear = false;
    for (let l = 0; l < t.texture.mipmaps.length; l++) { un.uL.value = l; this.cam.activeMipmapLevel = l; const s = SIZE >> l; t.viewport.set(0, 0, s, s); this.cam.update(this.r, this.box as unknown as THREE.Scene); } t.viewport.set(0, 0, SIZE, SIZE); this.r.autoClear = ac;
  }
}
