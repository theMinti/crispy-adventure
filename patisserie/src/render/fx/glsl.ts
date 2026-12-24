// Efektlerin ortak GLSL parçaları.
/** Dönen gradyanlı 2B simplex gürültü + analitik türev (x: değer, yz: türev). "flow noise": rot zamanla dönerse duman gibi kıvrılır.
 *  Kaynak: webgl-noise / psrdnoise2D.glsl (srdnoise) — https://github.com/stegu/webgl-noise
 *  Yazar: Stefan Gustavson (Ian McEwan / Ashima Arts permütasyonuyla), (c) 2016, MIT. Döngüsüz kısaltılmış, vektörleştirilmiş uyarlama. */
export const NOISE = /* glsl */ `
vec3 fxMod289(vec3 x){ return x - floor(x*(1./289.))*289.; }
vec3 fxPermute(vec3 x){ return fxMod289(((x*34.)+10.)*x); }
vec3 srdnoise(vec2 pos, float rot){
  pos.y += .001;
  vec2 uv = vec2(pos.x + pos.y*.5, pos.y), i0 = floor(uv), f0 = fract(uv), i1 = (f0.x > f0.y) ? vec2(1.,0.) : vec2(0.,1.);
  vec2 p0 = vec2(i0.x - i0.y*.5, i0.y), p1 = vec2(p0.x + i1.x - i1.y*.5, p0.y + i1.y), p2 = vec2(p0.x + .5, p0.y + 1.);
  vec2 d0 = pos - p0, d1 = pos - p1, d2 = pos - p2;
  vec3 y = vec3(p0.y,p1.y,p2.y), iu = fxMod289(vec3(p0.x,p1.x,p2.x) + .5*y), iv = fxMod289(y);
  vec3 a = fract(fxPermute(fxPermute(iu) + iv)*.0243902439 + rot)*6.28318530718, gx = cos(a), gy = sin(a);
  vec3 dx = vec3(d0.x,d1.x,d2.x), dy = vec3(d0.y,d1.y,d2.y), w = gx*dx + gy*dy;
  vec3 t = max(.8 - (dx*dx + dy*dy), 0.), t2 = t*t, t4 = t2*t2, k = -8.*t2*t*w;
  return 11.*vec3(dot(t4,w), dot(t4,gx) + dot(k,dx), dot(t4,gy) + dot(k,dy));
}`;
/** Havuz öznitelikleri (pool.ts ile aynı düzen) ve zaman yardımcıları */
export const INST = /* glsl */ `
attribute vec4 iP; // konum, doğum
attribute vec4 iV; // hız, ömür
attribute vec4 iC; // renk (doğrusal), boy
attribute vec4 iS; // tohum, + 3 parametre
uniform float uTime;
float fxH(float n){ return fract(sin(n*127.1 + 3.7)*43758.5453); }
mat3 fxAxis(vec3 a, float r){ float c=cos(r), s=sin(r), o=1.-c; return mat3(o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.z*a.x-a.y*s, o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s, o*a.z*a.x+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c); }`;
export const OUT = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>`;
