import * as THREE from 'three';
import { food } from '../food';
import type { FoodKind, FoodMaterial, FoodParams } from '../contracts';
import { psrdnoise2D } from './noise';
// Dükkânın kap malzemeleri. Yiyecek olmayan bütün donuk parçalar TEK malzemede: köşe başına renk + aM(pürüz, metal, cins).
export const KIND = { plain: 0, wood: 1, kraft: 2, foil: 3, pulp: 4 } as const;
export type Kind = keyof typeof KIND;
export const COL = { oak: '#b98552', oakDark: '#8f6238', brass: '#c79a4b', steel: '#c9ccce', cream: '#fbf7ee', green: '#1f5b4c', pista: '#a9cda4', cherry: '#d6233f', butter: '#ffd35c', sky: '#bfe0ea', cork: '#c99f6c', kraft: '#c9a273', foil: '#d9dcdf' };
/** Geometriye renk + yüzey bilgisi yazar */
export function tag(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, rough = 0.6, metal = 0, kind: Kind = 'plain'): THREE.BufferGeometry {
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3), m = new Float32Array(n * 3), k = KIND[kind];
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; m[i * 3] = rough; m[i * 3 + 1] = metal; m[i * 3 + 2] = k; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('aM', new THREE.BufferAttribute(m, 3)); return g;
}
// igH/igN: Inigo Quilez'in 3B değer gürültüsü tekniği ("Noise - value - 3D", shadertoy.com/view/4sfGzS, MIT), sabitler değiştirilerek uyarlandı.
// Kabartma (igB) adımı three.js bumpmap_pars_fragment perturbNormalArb'dan (Morten Mikkelsen yöntemi; three.js, MIT) uyarlandı.
const HASH = /* glsl */ `
float igH(vec3 p){ p=fract(p*.3183099+vec3(.71,.113,.419)); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float igN(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(igH(i),igH(i+vec3(1,0,0)),f.x),mix(igH(i+vec3(0,1,0)),igH(i+vec3(1,1,0)),f.x),f.y),mix(mix(igH(i+vec3(0,0,1)),igH(i+vec3(1,0,1)),f.x),mix(igH(i+vec3(0,1,1)),igH(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;
let _std: THREE.MeshStandardMaterial | null = null;
export function std(): THREE.MeshStandardMaterial {
  if (_std) return _std; const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }); m.customProgramCacheKey = () => 'ing-std';
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aM; varying vec3 vIM; varying vec3 vIP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIM=aM; vIP=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vIM; varying vec3 vIP; float igB=0.;' + HASH)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        if(vIM.z>.5&&vIM.z<1.5){ float g=igN(vec3(vIP.x*380.,vIP.y*30.,vIP.z*380.)), r=igN(vIP*vec3(90.,14.,90.)); diffuseColor.rgb*=.86+.2*g+.2*(r-.5); igB=g*.00025; }
        else if(vIM.z>1.5&&vIM.z<2.5){ float g=igN(vec3(vIP.x*900.,vIP.y*220.,vIP.z*900.)); diffuseColor.rgb*=.9+.16*g; igB=g*.0002; }
        else if(vIM.z>3.5){ float g=igN(vIP*700.), h=igN(vIP*vec3(260.)); diffuseColor.rgb*=.8+.2*g+.14*h; igB=(g*.5+h)*.0006; }
        else if(vIM.z>2.5){ float a=igN(vIP*150.), b=igN(vIP*vec3(420.,300.,380.)+7.); igB=(abs(a-.5)*1.3+abs(b-.5)*.5)*.0012; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vIM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vIM.y;')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        if(vIM.z>.5){ vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1); vec3 gr=sign(det)*(dFdx(igB)*r1+dFdy(igB)*r2); normal=normalize(abs(det)*normal-gr); }`);
  }; return (_std = m);
}
let _glass: THREE.MeshPhysicalMaterial | null = null;
/** Cam: transmission yok. Parlama alfayı yükseltir; böylece saydam yerde bile ışık lekesi tam güçte görünür. */
export function glass(): THREE.MeshPhysicalMaterial {
  if (_glass) return _glass; const m = new THREE.MeshPhysicalMaterial({ color: '#dcebe6', roughness: 0.045, metalness: 0, ior: 1.5, transparent: true, opacity: 0.13, depthWrite: false, envMapIntensity: 1.9, vertexColors: true });
  m.customProgramCacheKey = () => 'ing-glass';
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
    float gf=1.-saturate(dot(normal,normalize(vViewPosition))); float ga=clamp(diffuseColor.a+pow(gf,2.4)*.5,0.,1.);
    #ifdef USE_COLOR
      ga=max(ga,1.-vColor.g*1.02+.02);
    #endif
    float gs=clamp(max(totalSpecular.r,max(totalSpecular.g,totalSpecular.b)),0.,1.); float gA=clamp(ga+gs*(1.-ga),0.,1.);
    outgoingLight=(totalDiffuse*mix(vec3(1.),vec3(.3,.42,.38),smoothstep(.25,.95,gf))*ga+totalSpecular)/max(gA,.001); diffuseColor.a=gA;
    #include <opaque_fragment>`); };
  return (_glass = m);
}
/** Cam gövde: köşe rengi beyaz = saydam; koyu renk = renkli cam */
export const glassTint = (g: THREE.BufferGeometry, c: THREE.ColorRepresentation = '#ffffff') => { const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const fc = new Map<string, FoodMaterial>();
/** Paylaşılan yiyecek malzemesi */
export function foodMat(kind: FoodKind, p: FoodParams = {}): FoodMaterial { const k = kind + JSON.stringify(p); let m = fc.get(k); if (!m) { m = food(kind, p); fc.set(k, m); } return m; }
// ── Toz perdesi ── psrdnoise (akış gürültüsü) ile dikey savrulan un/şeker. uv: x çevre, y düşüş (sn)
export function veilMat(uTime: { value: number }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 1, side: THREE.DoubleSide, opacity: 1 }); m.customProgramCacheKey = () => 'ing-veil';
  m.onBeforeCompile = s => { s.uniforms.uT = uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ; varying vec3 vVN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=uv; vVN=normalize(normalMatrix*normal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ; varying vec3 vVN; uniform float uT;\n' + psrdnoise2D).replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      float fy=vQ.y-uT, ca=vQ.x*6.28318;
      float n1=srnoise(vec2(sin(ca)*2.4+3.,fy*9.),uT*1.3), n2=srnoise(vec2(cos(ca)*6.+sin(ca)*5.,fy*26.),uT*2.1), n3=srnoise(vec2(ca*7.,fy*70.),0.);
      float d=.5+.42*n1+.3*n2+.22*n3; float edge=smoothstep(.02,.75,abs(normalize(vVN).z));
      diffuseColor.a*=smoothstep(.08,.8,d+.3)*edge*mix(1.,.62,smoothstep(0.,.24,vQ.y)); diffuseColor.rgb*=.93+.1*n2; totalEmissiveRadiance+=diffuseColor.rgb*.32;`); };
  return m;
}
/** Havaya kalkan ince toz: örnekli ilan tahtası, aD(yaş 0..1, tohum, alfa) */
export function dustMat(uTime: { value: number }, uColor: { value: THREE.Color }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: uTime, uColor }, toneMapped: true,
    vertexShader: /* glsl */ `attribute vec3 aD; varying vec3 vD; varying vec2 vU; void main(){ vD=aD; vU=position.xy*2.; vec4 c=modelViewMatrix*vec4(instanceMatrix[3].xyz,1.); float s=length(instanceMatrix[0].xyz); c.xy+=position.xy*s; gl_Position=projectionMatrix*c; }`,
    fragmentShader: /* glsl */ `uniform float uT; uniform vec3 uColor; varying vec3 vD; varying vec2 vU; ${psrdnoise2D}
      void main(){ float r=length(vU); if(r>1.||vD.z<=0.) discard; vec2 q=vU*1.1+vD.y*vec2(37.,91.); float a=uT*1.4+vD.y*20.; float n=srnoise(q,a)*.6+srnoise(q*2.3+4.,a*1.7)*.3+srnoise(q*5.1,a*2.3)*.14;
        float m=smoothstep(1.,.1,r+n*.45-.1*(1.-vD.x)); float al=m*m*vD.z; float sh=.8+.2*smoothstep(-.8,.9,vU.y*.6-vU.x*.4+n*.5);
        gl_FragColor=vec4(uColor*sh,al); 
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
}
/** Üzerine gelince sıcak kenar ışığı (aynı geometri, toplamalı) */
export const glowMat = (uAmt: { value: number }) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uAmt }, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  vertexShader: /* glsl */ `varying vec3 vN,vV; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-p.xyz); gl_Position=projectionMatrix*p; }`,
  fragmentShader: /* glsl */ `uniform float uAmt; varying vec3 vN,vV; void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(vec3(1.,.72,.3)*(.05+.75*pow(f,2.4))*uAmt,1.); }` });
/** Tezgâhta yumuşak ışık halkası */
export const haloMat = (uAmt: { value: number }) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uAmt }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  vertexShader: `varying vec2 vU; void main(){ vU=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform float uAmt; varying vec2 vU; void main(){ float r=length(vU); float a=smoothstep(1.,.4,r)*.14+smoothstep(.12,0.,abs(r-.72))*.12; gl_FragColor=vec4(vec3(1.,.74,.32)*a*uAmt,1.); }` });
