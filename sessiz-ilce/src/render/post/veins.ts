// Kenar damar dokusu: açılışta bir kez üretilir (RGBA8), birleştirmede tek örnekle okunur; can/enfeksiyon arttıkça kenardan içeri "büyür".
// r: ana damarlar, g: kılcallar, b: kenar alanı (0 orta .. 1 köşe, gürültüyle bozulmuş), a: ikinci damar ağı (enfeksiyon)
import { COMMON } from './common';
export const VEIN_FRAG = COMMON + /* glsl */`
varying vec2 vUv; uniform float uAspect;
// Voronoi hücre sınırına uzaklık. Kaynak: @paper-design/shaders, shaders/voronoi 'voronoi()' https://github.com/paper-design/shaders — Paper, Apache-2.0 (iki geçişli sınır yöntemi: Inigo Quilez, "voronoi borders").
// Değişiklik: zaman ve bozulma çıkarıldı, hash değiştirildi, sınıra komşu hücrenin rastgele değeri de döndürülüyor (bazı dalları silmek için).
vec2 vborder(vec2 x){
  vec2 ip = floor(x), fp = fract(x), mg = vec2(0.), mr = vec2(0.); float md = 8.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), r = g + .12 + .76 * hash22(ip + g) - fp; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }
  md = 8.; float id = 0.; vec2 own = ip + mg;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) { vec2 g = mg + vec2(float(i), float(j)), r = g + .12 + .76 * hash22(ip + g) - fp; if (dot(mr - r, mr - r) > 1e-5) { float d = dot(.5 * (mr + r), normalize(r - mr)); if (d < md) { md = d; id = hash12(own + (ip + g) + 17.); } } }
  return vec2(md, id);
}
float vn(vec2 p){ vec2 i = floor(p), u = fract(p); u = u * u * (3. - 2. * u); return mix(mix(hash12(i), hash12(i + vec2(1., 0.)), u.x), mix(hash12(i + vec2(0., 1.)), hash12(i + 1.), u.x), u.y); }
float fbm(vec2 p){ return vn(p) * .55 + vn(p * 2.1 + 7.) * .3 + vn(p * 4.3 + 3.) * .15; }
/* p: kenardan içeri uzayan uzay; e: kenar alanı. Kalınlık kenarda çok, içeride ince; dalların bir kısmı silinir. */
float net(vec2 p, float e, float w, float keep){ vec2 b = vborder(p); float th = w * (.10 + 1.2 * e * e) * (.6 + .8 * b.y); float k = 1. - smoothstep(th * .25, th + .012, b.x); return k * smoothstep(keep - .08, keep + .12, b.y + e * .35); }
void main(){
  vec2 c = (vUv - .5) * vec2(uAspect, 1.); vec2 q = abs(vUv - .5) * 2.; float box = pow(pow(q.x, 3.2) + pow(q.y, 3.2), 1. / 3.2);
  float n = fbm(c * 5.) - .5, e = sat((box - .30) / .78 + n * .22);
  vec2 warp = vec2(fbm(c * 3.4 + 11.), fbm(c * 3.4 + 31.)) - .5, w2 = vec2(fbm(c * 11. + 5.), fbm(c * 11. + 71.)) - .5;
  float L = length(c) + 1e-4; vec2 p = c / pow(L, .38) + warp * .34 + w2 * .075;   // ışınsal yönde uzat
  float A = net(p * 5.2, e, .16, .34), B = net(p * 12.5 + 4.7, e, .20, .46), C = max(net(p.yx * 6.4 + 19., e, .13, .30), .55 * net(p * 15. + 41., e, .18, .5));
  gl_FragColor = vec4(A, B, e, C);
}`;
