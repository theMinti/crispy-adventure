// Ortak mekân malzemeleri: damarlı mermer, zellige/metro karo, ahşap, fırçalı metal, dama zemin, boya, sıva.
// Hepsi DÜNYA uzayında desenlenir (UV gerekmez). Hareket eden nesnede {local:true} ver, yoksa desen yüzeyde kayar.
// Uzakta titreme yok: derz ve pahlar fwidth ile ortalamaya söner, kaybolan normal ayrıntısı pürüzlülüğe eklenir (Toksvig benzeri); gürültü mipmap'li dokudan gelir.
// Aynı parametreyle çağrılan fonksiyon AYNI malzemeyi döndürür (paylaşım): dönen malzemeyi değiştirme, .clone() kullanma (clone onBeforeCompile'ı taşımaz).
import * as THREE from 'three';

// ───────── paylaşılan, döşenebilir gürültü dokusu ─────────
// R: fbm (taban periyodu 4)  G: fbm (periyot 5, farklı tohum)  B: ince gürültü (periyot 48)  A: beyaz gürültü
let noiseTex: THREE.DataTexture | null = null;
export function kitNoise(): THREE.DataTexture {
  if (noiseTex) return noiseTex;
  const N = 256, d = new Uint16Array(N * N * 4), rnd = (() => { let s = 1337; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
  const grad = Array.from({ length: 4 }, () => Float32Array.from({ length: 1024 }, () => rnd() * Math.PI * 2));
  const gx = grad.map(g => g.map(Math.cos)), gy = grad.map(g => g.map(Math.sin));
  const perlin = (x: number, y: number, per: number, k: number) => {
    const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const x0 = X % per, x1 = (X + 1) % per, y0 = Y % per, y1 = (Y + 1) % per, G = gx[k], H = gy[k];
    const a = (y0 * 71 + x0 * 13 + per * 7) & 1023, b = (y0 * 71 + x1 * 13 + per * 7) & 1023, c = (y1 * 71 + x0 * 13 + per * 7) & 1023, e = (y1 * 71 + x1 * 13 + per * 7) & 1023;
    const p = G[a] * fx + H[a] * fy, q = G[b] * (fx - 1) + H[b] * fy, r = G[c] * fx + H[c] * (fy - 1), s = G[e] * (fx - 1) + H[e] * (fy - 1);
    return p + (q - p) * u + (r + (s - r) * u - p - (q - p) * u) * v;
  };
  const h = THREE.DataUtils.toHalfFloat;
  for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i += 4) {
    const x = k / N, y = j / N; let r = 0, g = 0, a = 0.72;
    for (let o = 0, f = 4, f2 = 5; o < 4; o++, f *= 2, f2 *= 2, a *= 0.43) { r += a * perlin(x * f, y * f, f, 0); g += a * perlin(x * f2, y * f2, f2, 1); }
    d[i] = h(r + 0.5); d[i + 1] = h(g + 0.5); d[i + 2] = h(perlin(x * 48, y * 48, 48, 2) * 0.8 + 0.5); d[i + 3] = h(rnd());
  }
  noiseTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true; noiseTex.anisotropy = 4; noiseTex.needsUpdate = true;
  return noiseTex;
}

const PARS = /* glsl */`
varying vec3 vKP; varying vec3 vKN;
uniform sampler2D uKNoise; uniform vec3 uKC1; uniform vec3 uKC2; uniform vec4 uKA; uniform vec3 uKG;
// Hash without Sine — David Hoskins, MIT (shadertoy.com/view/4djSRW)
vec3 kHash3(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
// baskın eksene göre düzlem koordinatı ve teğet çerçevesi
void kPlane(vec3 n, vec3 p, out vec2 uv, out vec3 T, out vec3 B){ vec3 a = abs(n);
  if (a.y > a.x && a.y > a.z) { uv = p.xz; T = vec3(1,0,0); B = vec3(0,0,1); }
  else if (a.x > a.z) { uv = p.zy; T = vec3(0,0,1); B = vec3(0,1,0); }
  else { uv = p.xy; T = vec3(1,0,0); B = vec3(0,1,0); } }
`;

const SURF: Record<string, string> = {
  // Damar fikri (1-|n|^k sırtını iki eşik arasında inceltmek) TSL-Textures "Marble"dan uyarlandı — Pavel Boytchev, MIT.
  marble: /* glsl */`
    vec2 m = (vKP.xz + vKP.y * vec2(.71, .53)) * uKA.x; // eğik izdüşüm: üst yüz ile alın arasında damar kesintisiz
    vec4 w0 = texture2D(uKNoise, m * .23 + .13);
    vec2 wp = (w0.rg - .5);
    vec2 rot = mat2(.83, .56, -.56, .83) * m;
    float n1 = texture2D(uKNoise, rot * vec2(.30, .52) + wp * .34).r - .5;
    float n2 = texture2D(uKNoise, rot.yx * vec2(.9, .55) + wp * .5 + .37).g - .5;
    float mod1 = smoothstep(.38, .68, w0.g);
    float v1 = pow(1. - min(1., abs(n1) * mix(9., 4.5, mod1)), 5.) * mix(.35, 1., mod1);
    float v2 = pow(1. - min(1., abs(n2) * 9.), 7.) * smoothstep(.45, .62, w0.r) * .55;
    float halo = pow(1. - min(1., abs(n1) * 2.6), 3.) * .30;
    float cloud = smoothstep(.35, .8, texture2D(uKNoise, m * .11 + wp * .1).g) * .16;
    float gr = texture2D(uKNoise, m * 3.7).b - .5;
    float kv = clamp(v1 * .78 + v2 + halo * mod1 + cloud, 0., 1.);
    vec3 vein = mix(uKC2, uKC2 * vec3(1.22, 1.05, .78), smoothstep(.5, .7, w0.r)); // yer yer altınsı damar
    kCol = mix(uKC1, vein, kv) * (1. + gr * .035);
    kRough = uKA.y + v1 * .10 + (texture2D(uKNoise, m * .9).r - .5) * .06; // cila: damar biraz daha mat, silinme izleri
  `,
  zellige: /* glsl */`
    vec2 uv; vec3 T, B; kPlane(kN, vKP, uv, T, B);
    vec2 sz = uKA.xy, g = uv / sz; vec2 fw = fwidth(g); float w = max(max(fw.x, fw.y), 1e-5);
    float row = floor(g.y); g.x += mod(row, 2.) * uKA.z; vec2 id = floor(g), f = g - id;
    vec3 h = kHash3(id + 17.3); vec3 h2 = kHash3(id.yx + 71.7);
    float keep = 1. - smoothstep(.10, .45, w); // ayrıntı görünürlüğü
    vec2 e = min(f, 1. - f) * sz; float ed = min(e.x, e.y); // derze uzaklık (metre)
    float wob = (texture2D(uKNoise, uv * 3.1).b - .5) * .0016 * keep; float gw = .0013 + uKA.w * .0004;
    float px = max(max(fw.x * sz.x, fw.y * sz.y), 1e-5);
    float line = (1. - smoothstep(gw - px * .6, gw + px * .9, ed + wob)); line = mix(gw * (1. / sz.x + 1. / sz.y) * 2., line, 1. - smoothstep(.25, .6, w));
    // sır: her karo kendi açısında, kendi dalgasında
    vec2 c = f - .5; vec2 tilt = (h.xy - .5) * .055 * uKA.w; float ph = h.z * 6.283;
    vec2 wave = vec2(cos(c.x * 7. + ph + c.y * 3.) + .6 * cos(c.x * 13. - c.y * 9. + ph * 2.7), cos(c.y * 6. - ph + c.x * 4.) + .6 * sin(c.y * 14. + c.x * 6. + ph * 1.9)) * .021 * uKA.w;
    float bev = 1. - smoothstep(0., .006, ed - gw); vec2 sd = e.x < e.y ? vec2(sign(f.x - .5), 0.) : vec2(0., sign(f.y - .5));
    vec2 dn = (tilt + wave + sd * bev * .35) * keep * (1. - line);
    kDN = T * dn.x + B * dn.y;
    float pool = smoothstep(.012, 0., ed - gw) * .10; // kenarda biriken sır
    float mott = texture2D(uKNoise, uv * 1.7 + h.xy).r - .5;
    vec3 gl = uKC1 * (1. + ((h2.x - .5) * .17 + mott * .16 * keep) * uKA.w) * mix(vec3(1.), vec3(1.025, 1., .955), h2.y * .8);
    gl = mix(gl, gl * gl, pool + (h2.z > .9 ? .16 : 0.));
    kCol = mix(gl, uKC2, line);
    kRough = mix(uKG.x + h2.y * .05 + (1. - keep) * .16, .85, line);
  `,
  // Halka kosinüsü + çok oktavlı lif karışımı TSL-Textures "Wood" yaklaşımından uyarlandı — Pavel Boytchev, MIT.
  wood: /* glsl */`
    vec3 q = vKP; vec3 G = uKG; float al = dot(q, G); vec3 ax = 1. - G;
    vec2 cr = G.x > .5 ? q.yz : (G.y > .5 ? q.xz : q.yx); if (abs(dot(kN, G.x > .5 ? vec3(0,1,0) : (G.y > .5 ? vec3(1,0,0) : vec3(0,1,0)))) > .7) cr = cr.yx; // cr.x = yüzeyde lifi kesen yön
    float pw = uKA.x, pid = 0., gap = 0., pb = 0.;
    if (pw > 0.) { float t = cr.x / pw; pid = floor(t); float ff = t - pid, d = min(ff, 1. - ff) * pw, px = max(fwidth(cr.x), 1e-5); gap = (1. - smoothstep(.0008 - px * .5, .0012 + px, d)) * min(1., .0035 / px); pb = (1. - smoothstep(0., .005, d)) * (ff > .5 ? 1. : -1.) * (1. - smoothstep(.001, .004, px)); }
    vec3 h = kHash3(vec2(pid * 3.1 + floor(cr.y * 1.7) * (pw > 0. ? 0. : 1.), pid + 4.));
    float a2 = al * .23 + h.x * 7.3; float across = cr.x + cr.y * .62 + h.y * 3.;
    float big = texture2D(uKNoise, vec2(a2 * .55, across * .85)).r;
    float ring = cos((big * 9. + across * 13.) * 6.283 * uKA.z); ring = ring * .5 + .5;
    float fib = texture2D(uKNoise, vec2(a2 * 2.4, across * 9.)).b * .55 + texture2D(uKNoise, vec2(a2 * 5.1, across * 21. + .3)).b * .45;
    float pore = smoothstep(.60, .78, texture2D(uKNoise, vec2(a2 * 7., across * 31.)).b);
    float t = clamp(ring * .55 + (fib - .5) * 1.1 + .1, 0., 1.);
    kCol = mix(uKC1, uKC2, t * uKA.w) * (1. + (h.z - .5) * .22) * (1. - pore * .22) * (1. - gap * .72);
    kRough = uKA.y + (fib - .5) * .22 + pore * .12 + gap * .3;
    vec3 U = G.x > .5 ? vec3(0,0,1) : vec3(1,0,0); if (abs(kN.x) > .7) U = G.y > .5 ? vec3(0,0,1) : vec3(0,1,0); else if (abs(kN.z) > .7 && G.x > .5) U = vec3(0,1,0);
    kDN = U * ((fib - .5) * .05 + pb * .5);
  `,
  metal: /* glsl */`
    vec3 G = uKG; float al = dot(vKP, G); vec3 r = vKP * (1. - G); float ac = r.x + r.y * 1.31 + r.z * .87;
    float b1 = texture2D(uKNoise, vec2(al * .7, ac * 11.)).b - .5, b2 = texture2D(uKNoise, vec2(al * 1.9 + .5, ac * 29.)).b - .5;
    float br = (b1 + b2 * .8) * uKA.x; float sm = texture2D(uKNoise, vKP.xy * 1.3 + vKP.z * 1.1).r - .5;
    kCol = mix(uKC1, uKC2, clamp(.12 + sm * uKA.z + br * .3, 0., 1.)); kRough = uKA.y + br * .22 + sm * .16;
    vec3 U = normalize(cross(G, kN) + 1e-4); kDN = U * br * .10;
  `,
  // Süzülmüş dama: Inigo Quilez, "filtering the checkerboard pattern", MIT (iquilezles.org/articles/checkerfiltering)
  checker: /* glsl */`
    vec2 uv; vec3 T, B; kPlane(kN, vKP, uv, T, B); vec2 g = uv / uKA.x; vec2 fw = max(fwidth(g), 1e-5); float w = max(fw.x, fw.y);
    vec2 i2 = 2. * (abs(fract((g - .5 * fw) * .5) - .5) - abs(fract((g + .5 * fw) * .5) - .5)) / fw; float chk = .5 - .5 * i2.x * i2.y;
    vec2 id = floor(g), f = g - id; vec3 h = kHash3(id + 5.5); vec2 e = min(f, 1. - f); float ed = min(e.x, e.y), keep = 1. - smoothstep(.06, .3, w);
    float gw = .0022 / uKA.x; float line = 1. - smoothstep(gw - w * .5, gw + w, ed); line = mix(gw * 4., line, 1. - smoothstep(.2, .5, w));
    float mott = texture2D(uKNoise, uv * .9 + h.xy).r - .5, sp = texture2D(uKNoise, uv * 6.).b - .5, wear = texture2D(uKNoise, uv * .17).g - .5;
    vec3 a = uKC1 * (1. + mott * .10), b = uKC2 * (1. + mott * .30); vec3 tcol = mix(a, b, chk) * (1. + (h.z - .5) * .09 * keep + sp * .05);
    kCol = mix(tcol, vec3(.44, .43, .39), line * .8);
    vec2 sd = e.x < e.y ? vec2(sign(f.x - .5), 0.) : vec2(0., sign(f.y - .5)); float bev = (1. - smoothstep(0., .012, ed - gw)) * keep;
    vec2 dn = ((h.xy - .5) * .012 + vec2(mott, sp) * .012 + sd * bev * .10) * keep * (1. - line); kDN = T * dn.x + B * dn.y;
    kRough = mix(uKA.y + wear * .16 + sp * .05 + (1. - keep) * .06, .85, line);
  `,
  paint: /* glsl */`
    vec2 uv; vec3 T, B; kPlane(kN, vKP, uv, T, B); vec2 s = uKG.x > .5 ? uv.yx : uv;
    float br = texture2D(uKNoise, vec2(s.x * 6.5, s.y * .55)).b - .5, m = texture2D(uKNoise, uv * .6).r - .5;
    kCol = uKC1 * (1. + m * uKA.x + br * uKA.x * .45); kRough = uKA.y + br * .10 + m * .10; kDN = T * br * uKA.z + B * m * uKA.z * .3;
  `,
  // taneli dolgu (kavanoz içi): 3B hücre gürültüsü, en yakın çekirdek; uzakta ortalama renge söner
  grain: /* glsl */`
    vec3 g = vKP / uKA.x; vec3 i0 = floor(g), f0 = g - i0; float best = 9.; vec3 bh = vec3(.5), bd = vec3(0.);
    for (int k = 0; k < 8; k++) { vec3 o = vec3(float(k & 1), float((k >> 1) & 1), float(k >> 2)); vec3 c = i0 + o * (step(.5, f0) * 2. - 1.); vec3 h = kHash3(c.xy + c.z * vec2(37.3, 17.9)); vec3 dd = c + .2 + h * .6 - g; float d = dot(dd, dd); if (d < best) { best = d; bh = h; bd = dd; } }
    float keep = 1. - smoothstep(.35, 1.1, length(fwidth(g)));
    vec3 tint = .5 + .5 * cos(6.283 * (bh.y + vec3(0., .33, .67))); vec3 base = mix(vec3(1.), mix(vec3(1.), tint * 1.7 + .15, step(.35, bh.x)), uKA.z * keep);
    kCol = base * (1. + (bh.x - .5) * uKA.y * 2. * keep) * mix(1., mix(1.12, .55, smoothstep(.05, .5, best)), keep); kRough = .5; kDN = -bd * .9 * keep;
  `,
  plaster: /* glsl */`
    vec2 uv; vec3 T, B; kPlane(kN, vKP, uv, T, B); vec4 a = texture2D(uKNoise, uv * .33), b = texture2D(uKNoise, uv * 1.6 + a.rg * .2);
    kCol = uKC1 * (1. + (a.r - .5) * .07 + (b.g - .5) * .05); kRough = uKA.y; vec2 dn = vec2(b.r - .5, b.g - .5) * .11 + (texture2D(uKNoise, uv * 4.3).b - .5) * .03; kDN = T * dn.x + B * dn.y;
  `,
};

export interface MatOpts { /** desen nesneyle birlikte hareket etsin (kapı, çekmece, taşınan eşya) */ local?: boolean; /** köşe rengi (tint) ile çarp */ vertexColors?: boolean; /** ışıma, çift yüz vb. */ side?: THREE.Side }
type P = MatOpts & { c1: THREE.ColorRepresentation; c2?: THREE.ColorRepresentation; a: [number, number, number, number]; g?: [number, number, number]; metal?: number; env?: number };
const cache = new Map<string, THREE.MeshStandardMaterial>();
function kit(kind: keyof typeof SURF, p: P): THREE.MeshStandardMaterial {
  const key = kind + JSON.stringify(p); const hit = cache.get(key); if (hit) return hit;
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: p.metal ?? 0, roughness: 0.5, vertexColors: !!p.vertexColors, side: p.side ?? THREE.FrontSide }); m.name = `kit:${kind}`; m.envMapIntensity = p.env ?? 1;
  const u = { uKNoise: { value: kitNoise() }, uKC1: { value: new THREE.Color(p.c1) }, uKC2: { value: new THREE.Color(p.c2 ?? 0) }, uKA: { value: new THREE.Vector4(...p.a) }, uKG: { value: new THREE.Vector3(...(p.g ?? [0, 0, 0])) } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKP; varying vec3 vKN;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 kp = vec4(transformed, 1.); vec3 kn = objectNormal;
        #ifdef USE_INSTANCING
          kp = instanceMatrix * kp; kn = mat3(instanceMatrix) * kn;
        #endif
        ${p.local ? '' : 'kp = modelMatrix * kp; kn = mat3(modelMatrix) * kn;'} vKP = kp.xyz; vKN = kn; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 kCol = vec3(1.), kDN = vec3(0.); float kRough = .5; { vec3 kN = normalize(vKN); ${SURF[kind]} } diffuseColor.rgb *= max(kCol, vec3(0.));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(kRough, .04, 1.);')
      .replace('#include <normal_fragment_maps>', `normal = normalize(normal + ${p.local ? 'normalMatrix * kDN' : '(viewMatrix * vec4(kDN, 0.)).xyz'} * faceDirection);`);
    if (p.local) s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform mat3 normalMatrix;\nvoid main() {');
  };
  const pk = `kit-${kind}-${p.local ? 1 : 0}`; m.customProgramCacheKey = () => pk; cache.set(key, m); return m;
}
const axis = (g: 'x' | 'y' | 'z'): [number, number, number] => [+(g === 'x'), +(g === 'y'), +(g === 'z')];
const shade = (c: THREE.ColorRepresentation, k: number, h = 0) => { const x = new THREE.Color(c); const o = { h: 0, s: 0, l: 0 }; x.getHSL(o); return x.setHSL(o.h + h, Math.min(1, o.s * 1.08), o.l * k).getHex(); };

/** Beyaz, gri/altın damarlı cilalı mermer. scale büyüdükçe damarlar sıklaşır. */
export const marble = (o: MatOpts & { color?: THREE.ColorRepresentation; vein?: THREE.ColorRepresentation; scale?: number; rough?: number } = {}) => kit('marble', { c1: o.color ?? 0xf3f1ec, c2: o.vein ?? 0x7f8786, a: [o.scale ?? 1, o.rough ?? 0.11, 0, 0], env: 1.3, local: o.local, vertexColors: o.vertexColors });
/** Sırlı karo. size metre [en, boy]; bond 0 düz, 0.5 metro şaşırtması; wave 0 düz fabrika, 1 el yapımı zellige. */
export const zellige = (color: THREE.ColorRepresentation = 0xf4f3ec, o: MatOpts & { size?: [number, number]; bond?: number; grout?: THREE.ColorRepresentation; wave?: number; rough?: number } = {}) => { const s = o.size ?? [0.1, 0.1]; return kit('zellige', { c1: color, c2: o.grout ?? 0xcfcabd, a: [s[0], s[1], o.bond ?? 0, o.wave ?? 1], g: [o.rough ?? 0.075, 0, 0], env: 1.5, local: o.local, vertexColors: o.vertexColors }); };
/** Ahşap. grain: lif yönü (dünya ekseni; local ise nesne ekseni). plank: tahta genişliği (m), 0 = tek parça. */
export const wood = (color: THREE.ColorRepresentation = 0xb98552, o: MatOpts & { grain?: 'x' | 'y' | 'z'; plank?: number; rough?: number; rings?: number; contrast?: number } = {}) => kit('wood', { c1: shade(color, 1.13), c2: shade(color, 0.62, -0.008), a: [o.plank ?? 0, o.rough ?? 0.46, o.rings ?? 0.55, o.contrast ?? 0.85], g: axis(o.grain ?? 'x'), local: o.local, vertexColors: o.vertexColors });
/** Eskitilmemiş, hafif fırçalı pirinç */
export const brass = (o: MatOpts & { color?: THREE.ColorRepresentation; rough?: number; grain?: 'x' | 'y' | 'z' } = {}) => kit('metal', { c1: o.color ?? 0xd9ab58, c2: 0x9a6f2c, a: [0.45, o.rough ?? 0.24, 0.5, 0], g: axis(o.grain ?? 'x'), metal: 1, local: o.local, vertexColors: o.vertexColors });
export const copper = (o: MatOpts & { rough?: number } = {}) => kit('metal', { c1: 0xe29468, c2: 0x9c4d2b, a: [0.35, o.rough ?? 0.2, 0.55, 0], g: [0, 1, 0], metal: 1, local: o.local });
/** Fırçalı paslanmaz çelik; grain fırça yönü */
export const steel = (o: MatOpts & { color?: THREE.ColorRepresentation; rough?: number; grain?: 'x' | 'y' | 'z' } = {}) => kit('metal', { c1: o.color ?? 0xd3d6d6, c2: 0x9fa5a6, a: [1, o.rough ?? 0.3, 0.35, 0], g: axis(o.grain ?? 'x'), metal: 1, local: o.local, vertexColors: o.vertexColors });
/** Dama karo zemin; karo köşeleri dünya (0,0)'dan başlar, mutfak ve dükkân zemini kendiliğinden hizalanır. */
export const checker = (o: MatOpts & { size?: number; a?: THREE.ColorRepresentation; b?: THREE.ColorRepresentation; rough?: number } = {}) => kit('checker', { c1: o.a ?? 0xf1ecdf, c2: o.b ?? 0x7dab8b, a: [o.size ?? 0.3, o.rough ?? 0.2, 0, 0], local: o.local });
/** Boyalı ahşap/dolap boyası: çok hafif fırça izi */
export const paint = (color: THREE.ColorRepresentation = 0xffffff, o: MatOpts & { rough?: number; horizontal?: boolean } = {}) => kit('paint', { c1: color, a: [0.07, o.rough ?? 0.42, 0.035, 0], g: [o.horizontal ? 1 : 0, 0, 0], local: o.local, vertexColors: o.vertexColors, side: o.side });
/** Mala izli sıva/duvar boyası */
export const plaster = (color: THREE.ColorRepresentation = 0xf7efe0, o: MatOpts = {}) => kit('plaster', { c1: color, a: [0, 0.9, 0, 0], local: o.local, vertexColors: o.vertexColors, side: o.side });
/** Kavanoz içi tane/şekerleme; köşe rengiyle çarpılır, hue>0 karışık renk */
export const grains = (o: MatOpts & { cell?: number; jitter?: number; hue?: number } = {}) => kit('grain', { c1: 0xffffff, a: [o.cell ?? 0.004, o.jitter ?? 0.3, o.hue ?? 0, 0], local: o.local, vertexColors: true });
/** Ucuz cam: düşük opaklık + yüksek ortam yansıması (transmission yok); kenarda Fresnel ile belirginleşir */
let glassM: THREE.MeshStandardMaterial | null = null;
export const glass = () => {
  if (glassM) return glassM; const m = new THREE.MeshStandardMaterial({ color: 0xdcefe8, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.13, depthWrite: false, envMapIntensity: 1.7 }); m.name = 'kit:glass';
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float kF = pow(1. - saturate(abs(dot(normal, normalize(vViewPosition)))), 2.6); diffuseColor.a = min(1., diffuseColor.a + kF * .62 + dot(totalSpecular, vec3(.33)) * .8);\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'kit-glass'; return (glassM = m);
};
