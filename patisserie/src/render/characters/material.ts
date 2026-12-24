// Tek malzeme: ten + çizilen yüz + kumaş + saç + deri/metal. Yüz, baş uzayında SDF ile çizilir; ifade yalnız uniform değiştirir.
// Uyarlama: RE_Direct_Doll içindeki saydamlık terimi three.js SubsurfaceScatteringShader'dan (MIT, three.js authors; Barré-Brisebois & Bouchard, GDC 2011).
// Saç parlaması Kajiya-Kay (1989) formülünden, ten "wrap" ışığı ve SDF yüz bu proje için yazıldı.
import * as THREE from 'three';
export interface DollUniforms { uHead: { value: THREE.Vector4 }; uEye: { value: THREE.Vector4 }; uF0: { value: THREE.Vector4 }; uF1: { value: THREE.Vector4 }; uF2: { value: THREE.Vector4 }; uF3: { value: THREE.Vector4 }; uFeat: { value: THREE.Vector4 }; uFeat2: { value: THREE.Vector4 }; uIris: { value: THREE.Color }; uBrow: { value: THREE.Color }; uLip: { value: THREE.Color }; uInner: { value: THREE.Color }; [k: string]: { value: unknown } }
export const dollUniforms = (): DollUniforms => ({
  /** baş merkezi xyz, ölçek */ uHead: { value: new THREE.Vector4(0, 1.5, 0, 1) }, /** göz x, y, yarıçap x, y */ uEye: { value: new THREE.Vector4(0.06, -0.012, 0.0235, 0.03) },
  /** göz açıklığı, kapalı eğri (0 ∪ .. 1 ∩), alt kapak, – */ uF0: { value: new THREE.Vector4(1, 0, 0, 0) }, /** bakış x,y, kaş kalkma, kaş eğimi (+ iç yukarı) */ uF1: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** gülümseme -1..1, açıklık 0..1, genişlik çarpanı, kaş asimetrisi */ uF2: { value: new THREE.Vector4(0.6, 0, 1, 0) }, /** allık, yanak şişme sol, sağ, – */ uF3: { value: new THREE.Vector4(0.6, 0, 0, 0) },
  /** kirpik kalınlığı, uzun kirpik, çil, kırışık */ uFeat: { value: new THREE.Vector4(1, 0, 0, 0) }, /** kaş kalınlığı, kaş kavsi, dudak rengi gücü, – */ uFeat2: { value: new THREE.Vector4(1, 0.5, 0.2, 0) },
  uIris: { value: new THREE.Color('#6b4427') }, uBrow: { value: new THREE.Color('#33221a') }, uLip: { value: new THREE.Color('#b4574f') }, uInner: { value: new THREE.Color('#f3ead9') },
});
const VHEAD = /* glsl */`
attribute vec3 aCol2; attribute vec4 aSurf; attribute float aX; varying vec3 vC2; varying vec4 vSurf; varying float vXx; varying vec3 vB; varying vec3 vAx; varying vec3 vAy;
uniform vec4 uHead, uF2, uF3;`;
const FHEAD = /* glsl */`
varying vec3 vC2; varying vec4 vSurf; varying float vXx; varying vec3 vB; varying vec3 vAx; varying vec3 vAy;
uniform vec4 uHead, uEye, uF0, uF1, uF2, uF3, uFeat, uFeat2; uniform vec3 uIris, uBrow, uLip, uInner;
float dRough = .7, dMetal = 0., dSheen = 0., dSss = 0., dHair = 0., dBump = 0., dThin = 0.; vec2 dTilt = vec2(0.); vec3 dSheenC = vec3(1.), dT = vec3(0., 1., 0.), dEmis = vec3(0.);
float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float vn3(vec3 p) { return (vn(p.xy + p.z * .7) + vn(p.yz + 7.3 + p.x * .6) + vn(p.zx + 3.1 + p.y * .5)) / 3.; }
// x periyodik; w oranında dolu şerit, kenarı türevle yumuşar, uzakta ortalamaya iner
float band(float x, float w) { float f = fwidth(x) * 1.2 + 1e-4, t = abs(fract(x) - .5) * 2.; return mix(smoothstep(w + f, w - f, t), w, smoothstep(.22, .65, f)); }
float cov(float d) { float f = fwidth(d) * .75 + 1e-6; return 1. - smoothstep(-f, f, d); }
vec3 clothPattern(int pat, vec2 q, vec3 a, vec3 b) {
  if (pat == 1) return mix(a, b, band(q.y / .052, .42));
  if (pat == 8) return mix(a, b, band(q.x / .036, .3));
  if (pat == 2) { float s = band(q.x / .095, .46), t = band(q.y / .095, .46); vec3 c = mix(a, b, (s + t) * .5); vec3 hi = mix(vec3(1., .93, .78), a, .25); c = mix(c, hi, .55 * band(q.x / .095 + .5, .07)); c = mix(c, hi, .55 * band(q.y / .095 + .5, .07)); return c * (.94 + .06 * band((q.x + q.y) / .006, .5)); }
  if (pat == 4) { float s = band(q.x / .034, .5), t = band(q.y / .034, .5); return mix(a, b, (s + t) * .5); }
  if (pat == 3) { vec2 g = q / .046; g.x += .5 * mod(floor(g.y), 2.); vec2 c = fract(g) - .5; return mix(a, b, cov(length(c) - .24)); }
  if (pat == 5) { vec2 g = q / .06; g.x += .5 * mod(floor(g.y), 2.); vec2 id = floor(g), c = fract(g) - .5 - (vec2(h21(id), h21(id + 9.)) - .5) * .25; float an = atan(c.y, c.x) + h21(id) * 6.28, r = length(c); vec3 o = mix(a, b, cov(r - (.2 + .065 * cos(an * 5.)))); o = mix(o, vec3(1., .75, .25), cov(r - .075)); vec2 l = fract(g + vec2(.5, .42)) - .5; return mix(o, mix(a, vec3(.25, .42, .25), .7), cov(length(l * vec2(1., 2.2)) - .11)); }
  if (pat == 6) return mix(a, b, .5 * band((q.x + abs(fract(q.y / .05) - .5) * .05) / .011, .5));
  return a;
}
float segD(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)); }
void dollFace(vec3 b3, inout vec3 col) {
  vec3 b = (b3 - uHead.xyz) / uHead.w; if (b.z < .02) return; vec2 p = b.xy; float sd = p.x < 0. ? -1. : 1.; vec3 skin = col;
  // allık, burun çevresi, çil
  vec2 m = vec2(abs(p.x), p.y), bq = (m - vec2(.092, -.058)) / vec2(.027, .021); float bl = exp(-dot(bq, bq)); vec3 blush = skin * vec3(1.06, .60, .56) + vec3(.045, 0., .004);
  col = mix(col, blush, bl * uF3.x); col = mix(col, blush, .28 * uF3.x * exp(-dot(p - vec2(0., -.045), p - vec2(0., -.045)) / .0006));
  if (uFeat.z > .01) { vec2 g = p / .0105; vec2 id = floor(g), c = fract(g) - .5 - (vec2(h21(id), h21(id + 3.7)) - .5) * .6; float on = step(.5, h21(id + 11.)) * exp(-pow(abs(p.y + .045) / .022, 2.)) * smoothstep(.115, .05, abs(p.x)); col = mix(col, skin * vec3(.72, .52, .42), .55 * uFeat.z * on * cov(length(c) - .15)); }
  // kırışık: göz altı, gülme çizgisi, alın, kaz ayağı
  if (uFeat.w > .01) { float w = 0.; vec2 q = m - vec2(uEye.x, uEye.y - uEye.w - .012); w += smoothstep(.0022, .0004, abs(q.y - 9. * q.x * q.x)) * smoothstep(.024, .012, abs(q.x)); w += smoothstep(.0024, .0004, segD(m, vec2(.034, -.052), vec2(.055, -.083))) * .9; w += smoothstep(.002, .0004, abs(p.y - .078 + 1.2 * p.x * p.x)) * smoothstep(.06, .03, abs(p.x)) * .6; w += smoothstep(.0016, .0004, min(segD(m, vec2(.096, .006), vec2(.108, .013)), segD(m, vec2(.097, -.006), vec2(.11, -.007)))) * .6; col *= 1. - vec3(.20, .30, .32) * uFeat.w * w; }
  // ── göz ──
  vec2 e = vec2(m.x - uEye.x, p.y - uEye.y), rad = uEye.zw, q = e / rad; float qx = clamp(q.x, -1., 1.), a2 = 1. - qx * qx, arc = sqrt(a2);
  float cl = mix(-.36, .42, uF0.y) * a2 - .1, up = mix(cl, arc, uF0.x), lo = mix(cl, -arc, uF0.x * (1. - uF0.z)); float f = max(max(q.y - up, lo - q.y), abs(q.x) - 1.);
  // göz çukuru gölgesi (kil hissi)
  col *= 1. - vec3(.10, .15, .16) * (1. - smoothstep(.95, 1.5, length(q * vec2(.95, .9))));
  float em = cov(f) * smoothstep(0.02, .12, uF0.x);
  if (em > 0.) {
    vec2 g = e - vec2(uF1.x * sd * .0085, uF1.y * .0095); float R = rad.x * .86, r = length(g * vec2(1., .9)) / R; vec3 wh = vec3(.90, .88, .85) * (1. - .10 * smoothstep(.5, 1., length(q)));
    vec3 ir = mix(uIris * .55, uIris * 1.75 + .035, smoothstep(.55, -.9, g.y / R)); ir *= .8 + .35 * vn(vec2(atan(g.y, g.x) * 7., 2.)); ir = mix(ir, uIris * .16, smoothstep(.76, .98, r)); ir = mix(ir, vec3(.008, .006, .007), 1. - smoothstep(.46, .54, r));
    vec3 ec = mix(wh, ir, cov(r - 1.)); ec *= 1. - .55 * smoothstep(.55, 0., up - q.y); // üst kapak gölgesi
    vec2 hl = vec2(e.x * sd, e.y) - vec2(uF1.x, uF1.y) * .004; float h1 = cov(length((hl - vec2(-.0072, .0105)) * vec2(1., .85)) - .0058), h2 = cov(length(hl - vec2(.0075, -.0095)) - .0026) * .75; float hi = max(h1, h2);
    ec = mix(ec, vec3(1.), hi); dEmis += vec3(.32) * hi * em; col = mix(col, ec, em); dRough = mix(dRough, .12, em); dSss *= 1. - em; dSheen *= 1. - em; dTilt += em * vec2(q.x * sd, q.y) * .42;
  }
  // kirpik çizgisi
  { float sl = (uF0.x * -qx / max(arc, .25) + (1. - uF0.x) * mix(-.36, .42, uF0.y) * -2. * qx) * rad.y / rad.x; float ds = abs(q.y - up) * rad.y / sqrt(1. + sl * sl); float tp = smoothstep(1.12, .7, abs(q.x)); float w = .0023 * uFeat.x * (.55 + .45 * tp + .35 * uFeat.y * smoothstep(-.4, 1., q.x)) * smoothstep(1.16, .92, abs(q.x)); float d = ds - w, c = cov(d) * step(abs(q.x), 1.12); d = 1.;
    if (uFeat.y > .01) { vec2 tip = vec2(rad.x * .86, rad.y * mix(-.12, .46, uF0.x)); float t = segD(e, tip, tip + vec2(.0095, .0065)); float u = clamp((e.x - tip.x) / .0095, 0., 1.); d = min(d, t - .0021 * uFeat.y * (1. - .7 * u)); float t2 = segD(e, tip + vec2(.002, -.008), tip + vec2(.0095, -.0045)); d = min(d, t2 - .0014 * uFeat.y); }
    c = max(c, cov(d) * step(.01, uFeat.y)); col = mix(col, vec3(.035, .022, .02), c * .93); dRough = mix(dRough, .5, c);
    float cr = smoothstep(.0016, .0003, abs((q.y - up) * rad.y - .0062 - .003 * uF0.x)) * smoothstep(.95, .5, abs(q.x)) * uF0.x; col *= 1. - vec3(.16, .24, .25) * cr; } // üst kapak kıvrımı
  // ── kaş ──
  { vec2 c = vec2(uEye.x + .002, uEye.y + uEye.w + .0205 + uF1.z * .012 + uF2.w * sd * .006); vec2 r = m - c; float an = -uF1.w * .42 + .05; r = mat2(cos(an), -sin(an), sin(an), cos(an)) * r; float L = .0245, t = r.x / L; r.y -= (.004 + .007 * uFeat2.y) * (1. - t * t) - .003; float w = .0050 * uFeat2.x * mix(1.05, .42, smoothstep(-.6, 1.1, t)) * smoothstep(-1.35, -.8, t); vec2 z = vec2(max(abs(r.x) - L, 0.), r.y); float d = length(z) - w; float k = cov(d); float st = vn(vec2(r.x * 900. + r.y * 700., r.y * 260.)); col = mix(col, uBrow * (.75 + .5 * st), k * .95); dBump += .0016 * smoothstep(.001, -.003, d); dRough = mix(dRough, .75, k); }
  // ── ağız ──
  { vec2 o = p - vec2(0., -.0915); float sm = uF2.x, op = uF2.y, W = .034 * uF2.z, t = clamp(o.x / W, -1., 1.), k = 1. - t * t; float base = sm * .0125 * (t * t - .55), ub = base + op * .0065 * k, lb = base - op * .027 * k * (1. + .15 * k); float slope = sm * .025 * t / W; float nrm = 1. / sqrt(1. + slope * slope + op * op * .9 * t * t);
    float ex = max(abs(o.x) - W, 0.); float inside = max(o.y - ub, lb - o.y) * nrm; float open = cov(max(inside, abs(o.x) - W)) * smoothstep(.03, .10, op);
    if (open > 0.) { vec3 mc = mix(vec3(.16, .022, .025), vec3(.30, .05, .05), smoothstep(ub, lb, o.y)); float tg = length((o - vec2(0., lb + .001)) * vec2(.62, 1.)) - .0105 * smoothstep(.1, .8, op); mc = mix(mc, vec3(.70, .20, .20), cov(tg)); float th = max(o.y - ub, ub - .0062 * smoothstep(.15, .6, op) - o.y); mc = mix(mc, vec3(.93, .90, .85), cov(th) * smoothstep(-.35, .15, sm)); mc *= .72 + .28 * smoothstep(0., .008, ub - o.y); col = mix(col, mc, open); dRough = mix(dRough, .28, open); dSheen *= 1. - open; }
    float du = length(vec2(ex, (o.y - ub) * nrm)), dl = length(vec2(ex, (o.y - lb) * nrm)); float tw = (.0023 + .0008 * uFeat2.z) * (1. - .45 * t * t); float ln = cov(min(du, dl) - tw); vec3 lc = mix(skin * vec3(.52, .28, .26), uLip, .35 + .5 * uFeat2.z); col = mix(col, lc, ln * .9); dRough = mix(dRough, .42, ln);
    // dudak dolgunluğu + köşe gamzesi
    float lipz = smoothstep(.0085, .001, abs(o.y - lb + .0045)) * smoothstep(W * .85, W * .2, abs(o.x)); col = mix(col, mix(skin * vec3(1.02, .72, .70), uLip * 1.15, uFeat2.z), lipz * (.48 + .4 * uFeat2.z) * (1. - open)); dBump += .0012 * lipz;
    vec2 cn = vec2(m.x - W - .004, p.y + .0915 - sm * .0125 * .45); col *= 1. - vec3(.22, .32, .33) * clamp(abs(sm), 0., 1.) * smoothstep(.0062, .001, length(cn * vec2(1., .75))); }
}
vec3 dollSurface(vec3 col) {
  int k = int(vSurf.x + .5), pat = int(vSurf.y + .5); vec2 uv = vSurf.zw;
  if (k <= 1) { dRough = .56; dSss = 1.; dThin = k == 0 ? vXx : 0.; dSheen = .22; dSheenC = vec3(1., .62, .5); col *= .97 + .06 * vn3(vB * 60.); if (k == 1) dollFace(vB, col); return col; }
  if (k == 2 || k == 6) {
    float fold = vn3(vB * vec3(13., 7., 13.)) + .5 * vn3(vB * vec3(31., 17., 31.)); dBump = .0045 * fold; vec3 baseC = col; col = clothPattern(pat, uv, col, vC2); dRough = .86; dSheen = k == 6 ? .75 : .5; dSheenC = mix(vec3(1.), col, .45);
    bool inner = false; if (vXx > .002) { float d = abs(uv.x) - vXx; inner = d < 0.; if (inner) { col = uInner * (.68 + .32 * smoothstep(0., .03, -d)); dBump = .003 * fold; } else if (d < .024) { col = baseC * (.84 + .14 * band(uv.y / .009, .5)); dBump += .0016 * smoothstep(0., .008, d) * smoothstep(.024, .016, d); } }
    if (k == 6 && !inner) { vec2 c = uv / vec2(.0135, .0115); float fu = fract(c.x), y = c.y + abs(fu - .5) * 1.5, fade = smoothstep(.55, .14, max(fwidth(c.x), fwidth(c.y))); float hh = sin(3.14159 * fract(y)) * (.35 + .65 * sin(3.14159 * fract(fu * 2.))); dBump += .0013 * hh * fade; col *= mix(.92, .74 + .36 * hh, fade); }
    if (pat == 7) { dRough = .5; dSheen = .15; }
    return col;
  }
  if (k == 3) { float n = vn(vec2(uv.x * 420., uv.y * 9.)), n2 = vn(vec2(uv.x * 95. + 5., uv.y * 5.)); float fd = smoothstep(1.4, .3, fwidth(uv.x) * 420.); col *= .74 + .26 * n2 + .22 * mix(.5, n, fd); dBump = .0011 * n * fd + .0028 * n2; dRough = .52; dHair = 1.; vec3 dp1 = dFdx(vViewPosition), dp2 = dFdy(vViewPosition); vec3 T = dp2 * dFdx(uv.x) - dp1 * dFdy(uv.x); dT = dot(T, T) > 1e-16 ? normalize(T) : vec3(0., 1., 0.); dSheen = .18; dSheenC = col; return col; }
  if (k == 4) { dRough = .34 + .2 * vXx; dBump = .0008 * vn3(vB * 90.) * vXx; return pat > 0 ? clothPattern(pat, uv, col, vC2) : col; }
  dRough = .26; dMetal = 1.; return col;
}`;
const FLIGHT = /* glsl */`
#undef RE_Direct
void RE_Direct_Doll( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  if ( dSss > 0. ) {
    float ndl = dot( geometryNormal, directLight.direction ); float wr = saturate( ( ndl + .5 ) / 1.5 ); vec3 add = max( vec3( wr * wr ) - saturate( ndl ), 0. ) * vec3( 1., .42, .28 );
    // Barré-Brisebois saydamlığı (kulak): three.js SubsurfaceScatteringShader uyarlaması
    vec3 sh = normalize( directLight.direction + geometryNormal * .25 ); float sc = pow( saturate( dot( geometryViewDir, - sh ) ), 2.5 ) * dThin * .8; add += sc * vec3( 1., .30, .18 );
    reflectedLight.directDiffuse += dSss * add * directLight.color * BRDF_Lambert( material.diffuseContribution );
  }
  if ( dHair > 0. ) {
    vec3 h = normalize( directLight.direction + geometryViewDir ); float nl = saturate( dot( geometryNormal, directLight.direction ) * .8 + .2 ); float th = dot( normalize( dT + geometryNormal * .10 ), h ), th2 = dot( normalize( dT - geometryNormal * .14 ), h );
    float s1 = pow( max( 1. - th * th, 0. ), 90. ), s2 = pow( max( 1. - th2 * th2, 0. ), 26. ); reflectedLight.directSpecular += directLight.color * nl * ( s1 * .055 + s2 * .16 * ( material.diffuseColor + .02 ) );
  }
}
#define RE_Direct RE_Direct_Doll`;
export function dollMaterial(u: DollUniforms): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.7, sheen: 1, sheenRoughness: 0.45, side: THREE.DoubleSide });
  m.shadowSide = THREE.FrontSide;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + VHEAD)
      .replace('#include <defaultnormal_vertex>', `vec3 dAx = vec3(1., 0., 0.), dAy = vec3(0., 1., 0.);
#ifdef USE_SKINNING
 dAx = (skinMatrix * vec4(dAx, 0.)).xyz; dAy = (skinMatrix * vec4(dAy, 0.)).xyz;
#endif
 vAx = normalMatrix * dAx; vAy = normalMatrix * dAy; vC2 = aCol2; vSurf = aSurf; vXx = aX; vB = position;
#include <defaultnormal_vertex>`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
 if (abs(aSurf.x - 1.) < .1 || aX > 8.) { vec3 hb = (position - uHead.xyz) / uHead.w; float fz = smoothstep(.02, .09, hb.z); transformed.y -= uHead.w * uF2.y * .013 * smoothstep(-.095, -.15, hb.y) * smoothstep(-.02, .06, hb.z);
  vec2 c = vec2(abs(hb.x) - .088, hb.y + .072); float g = exp(-dot(c, c) / .0011) * fz; float puff = hb.x > 0. ? uF3.y : uF3.z; transformed += normal * uHead.w * g * (puff * .014 + max(uF2.x, 0.) * .0045); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + FHEAD)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>' + FLIGHT)
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = dollSurface(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = dRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = dMetal;')
      .replace('#include <normal_fragment_maps>', `normal = normalize(normal + (vAx * dTilt.x + vAy * dTilt.y) * faceDirection);
 { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1) * faceDirection; vec3 gr = sign(dt) * (clamp(dFdx(dBump), -.004, .004) * r1 + clamp(dFdy(dBump), -.004, .004) * r2); normal = normalize(max(abs(dt), 1e-12) * normal - gr); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += dEmis;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.sheenColor = dSheenC * dSheen; material.sheenRoughness = .42;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n if (dSss > 0.) reflectedLight.indirectDiffuse *= mix(vec3(1.), vec3(1.10, .985, .93), dSss);');
  };
  m.customProgramCacheKey = () => 'doll-v4';
  return m;
}
