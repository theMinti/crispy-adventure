// Sokak modülünün ortak uniformları ve GLSL parçaları (gürültü, sahte gece ışıkları, sahte yansıma).
import * as THREE from 'three'; import { env } from '../shared/env';
const C = (r = 0, g = 0, b = 0) => ({ value: new THREE.Color(r, g, b) });
export const U = {
  uTime: env.uTime, uSunDir: env.uSunDir, uSunColor: env.uSunColor, uWet: env.uWet, uSnow: env.uSnow, uNight: env.uNight,
  uSkyTop: C(), uSkyHor: C(), uSkyGlow: C(), uCloudLit: C(), uCloudDark: C(), uCloud: { value: 0.3 }, uLamp: { value: 0 }, uRain: { value: 0 }, uFlake: { value: 0 }, uDay: { value: 1 }, uWind: { value: 1 },
};
export const LANTERN: [number, number, number] = [-3, 2.62, 6.62];
export const POLES: [number, number, number][] = [[-3.95, 3.42, 8.02], [8.9, 3.42, 8.02], [2.6, 3.42, 12.1]];
const v3 = (a: readonly number[]) => `vec3(${a.map(x => x.toFixed(3)).join(',')})`;
export const NOISE = /* glsl */`
// "Hash without Sine" - David Hoskins, MIT (https://www.shadertoy.com/view/4djSRW)
float stH(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
vec2 stH2(vec2 p){ vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); p3+=dot(p3,p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }
float stN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(stH(i),stH(i+vec2(1,0)),f.x),mix(stH(i+vec2(0,1)),stH(i+vec2(1,1)),f.x),f.y); }
float stF(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*stN(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.1; a*=.5; } return s; }
`;
export const PARS = /* glsl */`
uniform float uTime,uWet,uSnow,uNight,uLamp,uRain,uDay,uCloud; uniform vec3 uSunDir,uSunColor,uSkyTop,uSkyHor;
${NOISE}
vec3 stPt(vec3 p,vec3 n,vec3 l,vec3 c,float r){ vec3 d=l-p; float q=dot(d,d); return c/(q+r)*(max(dot(n,d)*inversesqrt(q),0.)*.88+.12); }
// Gece: gerçek ışık eklemeden, yalnız sokak malzemelerinde hesaplanan lamba + vitrin sızması
vec3 stLights(vec3 p,vec3 n){ if(uLamp<.002) return vec3(0.); vec3 w=vec3(1.,.62,.28), s=vec3(0.);
 s+=stPt(p,n,${v3(LANTERN)},w*.75,.10); ${POLES.map(q => `s+=stPt(p,n,${v3(q)},w*3.2,.35);`).join('')}
 for(int i=0;i<3;i++) s+=stPt(p,n,vec3(-1.9+2.2*float(i),3.86,6.98),w*.42,.09);
 vec3 a=clamp(p,vec3(-1.9,.6,6.2),vec3(3.9,2.3,6.2)),d=a-p; float q=dot(d,d); if(p.z>6.24) s+=vec3(1.,.70,.38)*1.15/(1.+1.7*q)*(max(dot(n,d)*inversesqrt(q+.001),0.)*.6+.4)*smoothstep(6.2,6.6,p.z);
 return s*uLamp; }
vec3 stSkyLite(vec3 d){ return mix(uSkyHor,uSkyTop,pow(clamp(d.y*1.5,0.,1.),.6)); }
// Su birikintisi/camda ışın-düzlem ile dükkân cephesi yansıması
vec3 stFacade(vec3 o,vec3 d,float b){ vec3 sky=stSkyLite(d); if(d.z>.02){ vec3 g=o+d*(13.5-o.z)/d.z; vec3 w=mix(vec3(.62,.36,.28),vec3(.55,.56,.46),stN(vec2(g.x*.23,3.)))*(.2*uDay+.01); w=mix(w,vec3(1.,.62,.28)*.35,uLamp*smoothstep(.55,.75,stN(vec2(g.x*1.1,g.y*.8)))); return mix(w,sky,smoothstep(6.,7.5,g.y)); } if(d.z>-.02) return sky*.4; float t=(6.2-o.z)/d.z; vec3 h=o+d*t; b=max(b*t,.03);
 #define BX(a,c,x) (smoothstep(a-b,a+b,x)*(1.-smoothstep(c-b,c+b,x)))
 float bl=(1.-smoothstep(6.9-b,6.9+b,h.y))*(1.-BX(4.7,8.1,h.x)*smoothstep(1.8-b,1.8+b,h.y)); float dl=.16*uDay;
 vec3 c=mix(vec3(.05,.2,.15),vec3(.9,.78,.55),smoothstep(3.7-b,3.7+b,h.y))*dl*2.; c=mix(c,vec3(.9,.42,.46)*dl*2.4,BX(-2.1,4.1,h.x)*BX(2.2,2.95,h.y));
 c=mix(c,mix(vec3(.12,.11,.09)*dl*2.,vec3(1.,.62,.28)*.95,uLamp),BX(-1.9,3.9,h.x)*BX(.55,2.25,h.y)); c=mix(c,mix(c,vec3(1.,.62,.28)*.42,uLamp),BX(-3.5,-2.5,h.x)*BX(0.,2.7,h.y));
 c+=vec3(1.,.62,.28)*uLamp*(.35*BX(-3.,3.6,h.x)*BX(3.,3.5,h.y)+2.*exp(-dot(h.xy-vec2(-3.,2.62),h.xy-vec2(-3.,2.62))/(.02+b*b*2.)));
 return mix(sky,c,bl); }
// Yüzey türevinden kabartma (Mikkelsen, three bumpmap ile aynı bağıntı)
vec3 stBump(vec3 P,vec3 N,float h){ vec3 sx=dFdx(P),sy=dFdy(P); vec3 r1=cross(sy,N),r2=cross(N,sx); float d=dot(sx,r1); vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(d)*N-g); }
`;
/** three standart malzemesine ortak vertex çıktıları + parça kancaları ekler */
export function hook(m: THREE.MeshStandardMaterial, key: string, o: { vPars?: string; vBegin?: string; vNormal?: string; fPars?: string; color?: string; rough?: string; metal?: string; normal?: string; emissive?: string; /** IBL toplandıktan sonra */ ibl?: string; uniforms?: Record<string, THREE.IUniform> }) {
  m.customProgramCacheKey = () => 'street-' + key;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, o.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform float uTime,uSnow,uWind;\n${o.vPars ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vBegin ?? ''}`)
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>\n${o.vNormal ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 w=vec4(transformed,1.); vec3 wn=objectNormal;\n#ifdef USE_INSTANCING\n w=instanceMatrix*w; wn=mat3(instanceMatrix)*wn;\n#endif\n vWP=(modelMatrix*w).xyz; vWN=normalize(mat3(modelMatrix)*wn); }`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN;\n${PARS}\n${o.fPars ?? ''}`);
    if (o.color) f = f.replace('#include <color_fragment>', `#include <color_fragment>\n${o.color}`);
    if (o.rough) f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.rough}`);
    if (o.metal) f = f.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${o.metal}`);
    if (o.normal) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.normal}`);
    f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.emissive ?? 'totalEmissiveRadiance+=diffuseColor.rgb*stLights(vWP,normalize(vWN));'}`);
    if (o.ibl) f = f.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${o.ibl}`);
    s.fragmentShader = f;
  };
  return m;
}
