// Gürültü çekirdekleri (GLSL). Dört alıntı, hepsi vmix_ önekiyle ki başka modüllerle çakışmasın.
export const NOISE = /* glsl */ `
// — Simplex 2B, döndürülebilir gradyan ("flow noise"). Uyarlama: periyot ve türev çıkarıldı.
// Kaynak: https://github.com/stegu/webgl-noise (psrdnoise2D.glsl), Stefan Gustavson, (c) 2016, MIT
vec3 vmix_m289(vec3 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 vmix_m289(vec4 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 vmix_perm(vec3 x){ return vmix_m289(((x * 34.0) + 10.0) * x); }
vec4 vmix_perm(vec4 x){ return vmix_m289(((x * 34.0) + 10.0) * x); }
float vmix_sn2(vec2 pos, float rot){
  pos.y += 0.01; vec2 uv = vec2(pos.x + pos.y * 0.5, pos.y), i0 = floor(uv), f0 = fract(uv);
  vec2 i1 = f0.x > f0.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec2 p0 = vec2(i0.x - i0.y * 0.5, i0.y), p1 = vec2(p0.x + i1.x - i1.y * 0.5, p0.y + i1.y), p2 = vec2(p0.x + 0.5, p0.y + 1.0);
  vec2 d0 = pos - p0, d1 = pos - p1, d2 = pos - p2;
  vec3 iu = vmix_m289(vec3(i0.x, i0.x + i1.x, i0.x + 1.0)), iv = vmix_m289(vec3(i0.y, i0.y + i1.y, i0.y + 1.0));
  vec3 u = fract(vmix_perm(vmix_perm(iu) + iv) * 0.0243902439 + rot) * 6.28318530718, cu = cos(u), su = sin(u);
  vec3 w = vec3(cu.x * d0.x + su.x * d0.y, cu.y * d1.x + su.y * d1.y, cu.z * d2.x + su.z * d2.y);
  vec3 t = max(0.8 - vec3(dot(d0, d0), dot(d1, d1), dot(d2, d2)), 0.0); t *= t; return 11.0 * dot(t * t, w);
}
// — Worley F1/F2 (3x3). Uyarlama: sadeleştirildi, başka hash.
// Kaynak: https://github.com/patriciogonzalezvivo/lygia generative/worley.glsl, (c) 2021 Patricio Gonzalez Vivo, Prosperity 3.0.0 (ticari olmayan)
// Hash: "Hash without Sine" https://www.shadertoy.com/view/4djSRW, (c) 2014 David Hoskins, MIT
vec2 vmix_h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
vec2 vmix_worley(vec2 p){
  vec2 n = floor(p), f = fract(p); float F1 = 1.0, F2 = 1.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); float d = distance(g + vmix_h2(n + g), f); if (d < F1) { F2 = F1; F1 = d; } else if (d < F2) F2 = d; }
  return vec2(F1, F2);
}
`;
export const NOISE3 = /* glsl */ `
// — Simplex 3B. Kaynak: https://github.com/ashima/webgl-noise (noise3D.glsl), Ian McEwan / Ashima Arts, (c) 2011, MIT
vec4 vmix_tis(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }
float vmix_sn3(vec3 v)
  { 
  const vec2  C = vec2(1.0/6.0, 1.0/3.0) ;
  const vec4  D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy) );
  vec3 x0 =   v - i + dot(i, C.xxx) ;
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min( g.xyz, l.zxy );
  vec3 i2 = max( g.xyz, l.zxy );
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy; // 2.0*C.x = 1/3 = C.y
  vec3 x3 = x0 - D.yyy;      // -1.0+3.0*C.x = -0.5 = -D.y
  i = vmix_m289(i); 
  vec4 p = vmix_perm( vmix_perm( vmix_perm( 
             i.z + vec4(0.0, i1.z, i2.z, 1.0 ))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0 )) 
           + i.x + vec4(0.0, i1.x, i2.x, 1.0 ));
  float n_ = 0.142857142857; // 1.0/7.0
  vec3  ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);  //  mod(p,7*7)
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_ );    // mod(j,N)
  vec4 x = x_ *ns.x + ns.yyyy;
  vec4 y = y_ *ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4( x.xy, y.xy );
  vec4 b1 = vec4( x.zw, y.zw );
  vec4 s0 = floor(b0)*2.0 + 1.0;
  vec4 s1 = floor(b1)*2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy ;
  vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww ;
  vec3 p0 = vec3(a0.xy,h.x);
  vec3 p1 = vec3(a0.zw,h.y);
  vec3 p2 = vec3(a1.xy,h.z);
  vec3 p3 = vec3(a1.zw,h.w);
  vec4 norm = vmix_tis(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;
  vec4 m = max(0.5 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 105.0 * dot( m*m, vec4( dot(p0,x0), dot(p1,x1), 
                                dot(p2,x2), dot(p3,x3) ) );
  }
`;
