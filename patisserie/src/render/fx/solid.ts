// Katı minik nesneler: kalp, para, konfeti. three'nin ışığı/ortam yansımasıyla aydınlanırlar; sönme = küçülme (opak kalır, derinlik yazar: DoF/AO doğru okur).
import * as THREE from 'three';
import { env } from '../shared/env';
import { INST } from './glsl';
type Mats = THREE.MeshStandardMaterial;
/** motion: `void fxMove(inout vec3 P, inout vec3 N)` tanımlar; P nesne uzayından dünyaya taşınır */
function patch<T extends Mats>(m: T, key: string, motion: string, frag = ''): T {
  m.onBeforeCompile = s => {
    s.uniforms.uTime = env.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${INST}\nvarying vec3 vFxC, vFxP;\n${motion}`).replace('#include <beginnormal_vertex>', 'vFxC = iC.rgb; vFxP = position; vec3 fxP = position, objectNormal = normal; { float t = uTime - iP.w; if(t < 0. || t >= iV.w) fxP = vec3(0.,-50.,0.); else fxMove(fxP, objectNormal, t, t/iV.w); }').replace('#include <begin_vertex>', 'vec3 transformed = fxP;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFxC, vFxP;').replace('#include <color_fragment>', `diffuseColor.rgb *= vFxC;\n${frag}`);
  }; m.customProgramCacheKey = () => 'fx-' + key; return m;
}
const POP = 'float fxPop(float a, float t){ float u = 1.-min(t/.24,1.); return (1. - 2.7*u*u*u + 1.7*u*u)*smoothstep(1.,.78,a); }\n';
/** Şişkin kalp: dış çizgi × yastık profili */
export function heartGeo() {
  const S = 36, R = 5, pos: number[] = [], idx: number[] = [];
  const row = (j: number) => { const f = (j / (R * 2)) * Math.PI, rad = Math.pow(Math.sin(f), 0.8), z = Math.cos(f) * 0.42; for (let i = 0; i < S; i++) { const a = (i / S) * Math.PI * 2, sx = Math.sin(a), x = 16 * sx * sx * sx, y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a); pos.push((x / 17) * rad, ((y + 1.5) / 17) * rad, z * (0.9 + (0.18 * Math.cos(a) - 0.08) * rad)); } };
  for (let j = 0; j <= R * 2; j++) row(j); for (let j = 0; j < R * 2; j++) for (let i = 0; i < S; i++) { const a = j * S + i, b = j * S + ((i + 1) % S); idx.push(a, b, a + S, b, b + S, a + S); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const nn = g.attributes.normal; for (let i = 0; i < S; i++) { nn.setXYZ(i, 0, 0, 1); nn.setXYZ(R * 2 * S + i, 0, 0, -1); } return g; // kutup noktaları
}
export const heartMat = () => patch(new THREE.MeshPhysicalMaterial({ name: 'fx-heart', roughness: 0.5, clearcoat: 0.55, clearcoatRoughness: 0.16, emissive: 0x8c0a20, emissiveIntensity: 0.5 }), 'heart', POP + /* glsl */ `
void fxMove(inout vec3 P, inout vec3 N, float t, float a){
  float s = iS.x*6.283, sw = sin(t*3.1 + s); vec3 o = iP.xyz + iV.xyz*(1.-exp(-2.2*t))/2.2; o.y += .07*t; o.x += .016*sw*min(t*2.,1.); o.z += .008*cos(t*2.3+s);
  float yaw = atan(cameraPosition.x-o.x, cameraPosition.z-o.z) + .5*sin(t*1.9+s*2.); mat3 R = fxAxis(vec3(0.,1.,0.),yaw)*fxAxis(vec3(0.,0.,1.), -.3*cos(t*3.1+s));
  P = R*(P*iC.w*fxPop(a,t)*(1.+.06*sin(t*9.+s))) + o; N = R*N; }`);
/** Kenarı kabarık para, ekseni z */
export const coinGeo = () => new THREE.LatheGeometry([[0, -0.07], [0.8, -0.07], [0.85, -0.12], [0.96, -0.12], [1, -0.08], [1, 0.08], [0.96, 0.12], [0.85, 0.12], [0.8, 0.07], [0, 0.07]].map(p => new THREE.Vector2(p[0], p[1])), 28).rotateX(Math.PI / 2);
export const coinMat = () => patch(new THREE.MeshStandardMaterial({ name: 'fx-coin', metalness: 0.8, roughness: 0.3, emissive: 0xb8700c, emissiveIntensity: 0.6 }), 'coin', POP + /* glsl */ `
void fxMove(inout vec3 P, inout vec3 N, float t, float a){
  float s = iS.x*6.283; vec3 o = iP.xyz + iV.xyz*t; o.y -= .5*iS.y*t*t; float yaw = atan(cameraPosition.x-o.x, cameraPosition.z-o.z);
  mat3 R = fxAxis(vec3(0.,1.,0.), yaw + (iS.z)*t + s)*fxAxis(vec3(1.,0.,0.), .35*sin(s*3.+t*4.)); P = R*(P*iC.w*fxPop(a,t)) + o; N = R*N; }`, /* glsl */ `
{ vec2 q = vFxP.xy; float r = length(q), an = atan(q.y,q.x), w = .03 + fwidth(r); // beş yapraklı vanilya çiçeği kabartması
  float fl = .3 + .25*abs(cos(an*2.5)), ln = 1.-smoothstep(w,w*2.,abs(r-fl)), dot_ = 1.-smoothstep(.1,.1+w,r), rim = 1.-smoothstep(w,w*2.4,abs(r-.8));
  float face = step(r,.83); diffuseColor.rgb *= 1. - face*(.38*ln + .3*rim) + face*.18*(1.-smoothstep(fl,fl+w,r)) - face*.4*dot_; }`);
/** Konfeti: 12 parçalı şerit. iS.y 0 pul, 1 kıvırcık serpantin */
export const confGeo = () => new THREE.PlaneGeometry(1, 1, 1, 12);
export const confMat = () => patch(new THREE.MeshStandardMaterial({ name: 'fx-confetti', roughness: 0.38, metalness: 0.12, side: THREE.DoubleSide }), 'confetti', POP + /* glsl */ `
void fxMove(inout vec3 P, inout vec3 N, float t, float a){
  float s = iS.x*6.283, k = iS.z, vt = iS.w, e = exp(-k*t), sz = iC.w*smoothstep(1.,.86,a)*min(t/.08,1.);
  if(iS.y > .5){ float q = P.y*11.; N = vec3(cos(q),0.,sin(q)); P = vec3(cos(q)*.75, P.y*7.5 + P.x*.5, sin(q)*.75); }
  else { float b = P.y*1.1; N = vec3(0.,-sin(b),cos(b)); P = vec3(P.x*.72, sin(b)/1.1, (cos(b)-1.)/1.1); }
  vec3 o = iP.xyz + vec3(iV.x,iV.y+vt,iV.z)*(1.-e)/k; o.y -= vt*t; float f = 1.-e; o.x += .05*f*sin(t*2.6+s); o.z += .05*f*cos(t*2.1+s*2.);
  mat3 R = fxAxis(normalize(vec3(sin(s),.35+cos(s*3.)*.6,cos(s))), s*4. + t*(iS.y > .5 ? 2.2 : 5.+3.*sin(s*5.))); P = R*(P*sz) + o; N = R*N; }`);
