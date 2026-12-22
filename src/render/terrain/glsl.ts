// Arazi ve otun paylaştığı GLSL. Yükseklik fonksiyonu sim/terrain.ts ile birebir aynı.
import { TRENCH_DEPTH } from '../../core/layout';
import { DIG_PROFILE_GLSL } from '../../sim/terrain';

export const HEIGHT_GLSL = /* glsl */`
uniform highp sampler2D uHeight, uDyn; uniform float uN;
${DIG_PROFILE_GLSL}
float kDigSlope(float t){ // kulDigProfile türevi
  float a = clamp((t - .02) / .18, 0., 1.), b = clamp((t - .22) / .2, 0., 1.), c = clamp((t - .34) / .32, 0., 1.);
  float sa = a*a*(3.-2.*a), sb = b*b*(3.-2.*b); return .24 * (6.*a*(1.-a) / .18 * (1. - sb) - sa * 6.*b*(1.-b) / .2) - ${TRENCH_DEPTH.toFixed(3)} * 6.*c*(1.-c) / .32; }
float kBase(vec2 p){ p = clamp(p, 0., uN - .001); ivec2 i = ivec2(p); vec2 f = p - vec2(i);
  return mix(mix(texelFetch(uHeight, i, 0).r, texelFetch(uHeight, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(uHeight, i + ivec2(0, 1), 0).r, texelFetch(uHeight, i + ivec2(1, 1), 0).r, f.x), f.y); }
/** x: dig, y: krater; g: gradyanlar (d/dx, d/dz) dig.xy krater.zw */
vec2 kDyn(vec2 p, out vec4 g){ p = clamp(p - .5, 0., uN - 1.001); ivec2 i = ivec2(p); vec2 f = p - vec2(i);
  vec2 a = texelFetch(uDyn, i, 0).rg, b = texelFetch(uDyn, i + ivec2(1, 0), 0).rg, c = texelFetch(uDyn, i + ivec2(0, 1), 0).rg, d = texelFetch(uDyn, i + ivec2(1, 1), 0).rg;
  vec2 gx = mix(b - a, d - c, f.y), gz = mix(c - a, d - b, f.x); g = vec4(gx.x, gz.x, gx.y, gz.y); return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
float kHeight(vec2 p){ vec4 g; vec2 d = kDyn(p, g); return kBase(p) + kulDigProfile(d.x) - d.y; }
`;

/** Yüzey ağırlıkları: gürültüyle bükülmüş örnekleme → organik sınırlar. uNoise'u kullanır. */
export const SPLAT_GLSL = /* glsl */`
uniform sampler2D uSplat0, uSplat1, uSplat2, uMisc; uniform vec4 uBiome;
struct Splat { float grass, dirt, mud, sand, water, field, rubble, road, gravel, conc, flr; vec4 n1, n2, n3, n4; vec2 warp; };
Splat kSplat(vec2 p){ Splat s;
  s.n1 = texture2D(uNoise, p * .047); s.n2 = texture2D(uNoise, p * .047 + .37); s.n3 = texture2D(uNoise, p * .21 + .11); s.n4 = texture2D(uNoise, p * .0113 + .71);
  s.warp = (vec2(s.n1.r, s.n2.r) - .5) * 3.4 + (vec2(s.n3.r, s.n3.b) - .5) * 1.1; vec2 u = p / uN, v = u + s.warp / uN; vec2 m = u + s.warp * .16 / uN;
  vec4 a = texture2D(uSplat0, v), b = texture2D(uSplat1, v); float road = texture2D(uSplat0, m).a, conc = texture2D(uSplat1, m).r; vec2 c = texture2D(uSplat2, m).rg;
  float e = (s.n3.r - .5) * .4 + (s.n3.g - .5) * .3;
  s.road = smoothstep(.42, .54, road + e * .32); s.gravel = smoothstep(.10, .40, road + e * .9) * (1. - s.road); s.conc = smoothstep(.45, .54, conc + e * .16) * (1. - s.road); s.flr = smoothstep(.46, .52, c.y);
  float man = clamp(s.road + s.conc + s.flr, 0., 1.);
  float t = a.r + a.g + a.b + b.g + b.b + b.a + c.x, k = (1. - man) / max(t, .04);
  s.grass = a.r * k; s.dirt = a.g * k + step(t, .04) * (1. - man); s.mud = a.b * k; s.sand = b.g * k; s.water = b.b * k; s.field = b.a * k; s.rubble = c.x * k;
  // çimde çıplak yamalar
  float bare = smoothstep(.55, .66, s.n1.r * .5 + s.n2.b * .12 + s.n4.r * .35 + (s.n3.r - .5) * .28 + uBiome.y); s.dirt += s.grass * bare * .85; s.grass *= 1. - bare * .85;
  s.dirt += s.gravel * .55; s.gravel *= .62; return s; }
`;
