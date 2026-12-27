// Salon malzemeleri: toyMaterial + salona özgü yüzey kodları (aMat.w). Tüm GLSL özgün.
//  5 çini pano (renk.rg = uv) · 6 kumaş duvar · 7 tavan rozeti · 8 parter zemini · 9 oluklu ceviz · 10 yıldızlı tavan eteği
import * as THREE from 'three';
import { SEATS } from '../../core/layout';
import { toyMaterial } from '../shared/stage';
import { damask, lilyPanel, rosette } from './paint';
export const HU = {
  uPanel: { value: null as THREE.Texture | null }, uDamask: { value: null as THREE.Texture | null }, uRosette: { value: null as THREE.Texture | null }, uAO: { value: null as THREE.Texture | null },
  uHouse: { value: 1 }, uLamp: { value: 1 }, uGear: { value: 0 }, uShake: { value: 0 }, uSwing: { value: 0 },
};
export function initTextures(): void { HU.uPanel.value = lilyPanel(); HU.uDamask.value = damask(); HU.uRosette.value = rosette(); HU.uAO.value = seatAO(); }
/** Müzisyenlerin ayak altı gölgesi: 128² (x -11..11, z -13..2.4+) */
function seatAO(): THREE.DataTexture {
  const N = 128, d = new Uint8Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = -11 + 22 * (i + .5) / N, z = -13 + 16 * (j + .5) / N; let k = 1; for (const s of SEATS) { const q = (x - s.x) ** 2 + (z - s.z) ** 2; if (q < 1.2) k *= 1 - .55 * Math.exp(-q * 5.5); } d[j * N + i] = 255 * k; }
  const t = new THREE.DataTexture(d, N, N, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
const HEAD = /* glsl */`
varying vec3 vWp;uniform sampler2D uPanel,uDamask,uRosette,uAO;uniform float uHouse,uLamp;
float hh(vec2 p){p=fract(p*vec2(.1031,.1030)+p.yx*.013);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*1.7);}
// salonun yalancı çevresi: pirinç ve ciladaki sıcak/soğuk parıltı
vec3 hallEnv(vec3 R){vec3 e=mix(vec3(.03,.055,.06),vec3(.42,.27,.13),smoothstep(-.35,.9,R.y));e+=vec3(1.7,1.05,.5)*(pow(max(dot(R,vec3(.36,.86,.36)),0.),26.)+pow(max(dot(R,vec3(-.62,.42,.66)),0.),34.)+.7*pow(max(dot(R,vec3(.68,.3,-.67)),0.),34.));e+=uMood*.35*pow(max(-R.z,0.),6.);return e;}
`;
/** Kumaş duvarda aplik ışığı havuzu için: duvar boyunca eksen */
const SURF = /* glsl */`
float pool=0.;float wc=vMatK.w;float rMul=1.;
if(wc>4.5){
  float side=step(3.,vWp.z);float uu=vWp.z>14.?14.+atan((vWp.z-14.)/13.,abs(vWp.x)/14.)*13.5:vWp.z;if(abs(vNormalW.z)>.8&&vWp.z<3.)uu=vWp.x;
  if(wc<5.5){vec3 t=texture2D(uPanel,vColor.rg).rgb;diffuseColor.rgb=t*mix(.5,.85,vColor.b);}
  else if(wc<6.5){float m=texture2D(uDamask,vec2(uu,vWp.y)*vec2(.7,.55)).r;diffuseColor.rgb*=1.+m*.95;rMul=1.-.35*m;
    if(vWp.z>3.){float lw=vWp.z>14.?3.855:1.9;float lu=vWp.z>14.?(uu-14.)/lw:(uu-4.5)/lw;lu=(fract(lu)-.5)*lw;float ly=vWp.y<2.6?vWp.y-1.75:(vWp.y<6.?vWp.y-4.9:vWp.y-8.3);pool=1.9*exp(-(lu*lu*1.6+ly*ly*1.1));}}
  else if(wc<7.5){vec2 q=(vWp.xz-vec2(0.,13.5))/12.8+.5;diffuseColor.rgb=texture2D(uRosette,q).rgb;pool=.55;}
  else if(wc<8.5){float r=length(vWp.xz-vec2(0.,-10.));float cw=min(abs(vWp.x)-.92,min(r-15.9,29.6-r));cw=min(cw,abs(abs(vWp.x)-10.1)-.85);float carpet=1.-smoothstep(-.015,.015,cw);
    vec2 pq=vec2(vWp.x*7.,r*1.1);float id=hh(floor(vec2(pq.x,pq.y+floor(pq.x)*.37)));vec3 wood=vec3(.085,.034,.016)*(.7+.6*id);float m=texture2D(uDamask,vWp.xz*.55).r;
    float edge=smoothstep(.05,.03,abs(cw+.14))+smoothstep(.03,.015,abs(cw+.24));vec3 cp=vec3(.012,.062,.066)*(1.+1.5*m);cp=mix(cp,vec3(.42,.25,.08),edge*.8);diffuseColor.rgb=mix(wood,cp,carpet);rMul=mix(.75,1.1,carpet);}
  else if(wc<9.5){float s=fract(vWp.z*3.4);float gr=smoothstep(.0,.12,s)*smoothstep(1.,.88,s);diffuseColor.rgb*=(.45+.55*gr)*(.82+.36*hh(vec2(floor(vWp.z*3.4),3.)));diffuseColor.rgb*=1.-.25*zn(vWp*vec3(1.5,1.5,22.));}
  else if(wc<10.5){vec3 sp=vWp/.85,ci=floor(sp);float h=hh(ci.xz+ci.y*17.);vec3 o=vec3(hh(ci.xy+3.),hh(ci.yz+7.),hh(ci.zx+13.))*.6+.2;float st=step(.35,h)*smoothstep(.085,.03,length(sp-ci-o));diffuseColor.rgb+=vec3(.75,.5,.2)*st;pool=.35+st*1.5;}
}
`;
export function hallHook(s: THREE.WebGLProgramParametersWithUniforms): void {
  Object.assign(s.uniforms, HU);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp,vNormalW;').replace('#include <begin_vertex>', `#include <begin_vertex>
vWp=position;vNormalW=normal;
#ifdef USE_INSTANCING
vWp=(instanceMatrix*vec4(position,1.)).xyz;
#endif`);
  s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\nvarying vec3 vNormalW;' + HEAD)
    .replace('float roughnessFactor=roughness*vMatK.x;', SURF + 'float roughnessFactor=roughness*vMatK.x*rMul;')
    .replace('totalEmissiveRadiance+=diffuseColor.rgb*vMatK.z*4.;', 'float lampK=(vWp.z>2.6?uHouse:1.)*uLamp;totalEmissiveRadiance+=diffuseColor.rgb*vMatK.z*4.*lampK+diffuseColor.rgb*vec3(1.,.66,.36)*pool*lampK;')
    .replace('#include <opaque_fragment>', `{float dl=distance(vWp,vec3(0.,9.5,13.));outgoingLight=min((outgoingLight-totalEmissiveRadiance)*mix(.05,1.,smoothstep(1.2,5.,dl)),vec3(4.))+min(totalEmissiveRadiance,vec3(5.));}   // kubbe avizesinin içindeki nokta ışık patlamasın
{float mk=max(vMatK.y,vMatK.w>2.5&&vMatK.w<5.5?.045:0.);
#ifdef USE_ENVMAP
mk*=.4;
#endif
if(mk>0.){vec3 wn=inverseTransformDirection(normal,viewMatrix);outgoingLight+=mix(vec3(1.),diffuseColor.rgb*1.7,step(.2,vMatK.y))*mk*hallEnv(reflect(normalize(vWp-cameraPosition),wn))*mix(1.,.8+.2*uHouse,step(2.6,vWp.z));}}
#include <opaque_fragment>`);
}
export const hallMaterial = (): THREE.MeshPhysicalMaterial => toyMaterial({ key: 'hall', hook: hallHook });

/** Dişliler: aSpin = (cx, cy, oran, faz), aKind 0 döner · 1 rakkas (salınır) · 2 ana yay (zemberek gerilimiyle sıkışır) */
export const gearMaterial = (): THREE.MeshPhysicalMaterial => toyMaterial({ key: 'hallgear', hook: s => {
  hallHook(s);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSpin;attribute float aKind;uniform float uGear,uShake,uSwing,uSpring;')
    .replace('#include <beginnormal_vertex>', 'float gA=aKind<.5?uGear*aSpin.z+aSpin.w+uShake*sign(aSpin.z):(aKind<1.5?uSwing*aSpin.z:0.);float gc=cos(gA),gs=sin(gA);mat2 gR=mat2(gc,gs,-gs,gc);\n#include <beginnormal_vertex>\nobjectNormal.xy=gR*objectNormal.xy;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
{vec2 d=position.xy-aSpin.xy;if(aKind>1.5){float r=length(d),t=clamp((r-aSpin.z)/(aSpin.w-aSpin.z),0.,1.);d*=mix(aSpin.z,aSpin.w,pow(t,mix(.3,1.9,uSpring)))/max(r,1e-3);}else d=gR*d;transformed.xy=aSpin.xy+d;}`).replace('vWp=position;', 'vWp=transformed;');
} });

/** Sahne zemini: balık sıkı ceviz parke (yükseltilerde halka tahta), cila yansıması: ışıklı perde ağzı + yan aplikler analitik */
export const floorMaterial = (): THREE.MeshPhysicalMaterial => toyMaterial({ key: 'hallfloor', specularIntensity: .16, envMapIntensity: .45, hook: s => {
  hallHook(s);
  s.fragmentShader = s.fragmentShader.replace(SURF, /* glsl */`float rMul=1.;float pool=0.;float gloss=1.;{
  vec2 P=vWp.xz;float along,cross_;vec2 id;float len;
  if(vWp.y>.05){float r=length(P),a=atan(P.x,-P.y)*r;float ri=floor(r/.12);cross_=fract(r/.12);float off=hh(vec2(ri,2.))*1.4;len=1.4/.12;along=fract((a+off)/1.4)*len;id=vec2(ri+floor(vWp.y*20.)*31.,floor((a+off)/1.4));}
  else{vec2 p=mat2(.7071,.7071,-.7071,.7071)*P/.125;const float n=5.;len=n;vec2 c=floor(p);float k=mod(c.x-c.y,2.*n);
    if(k<n){along=fract(p.x)+k;cross_=fract(p.y);id=vec2(c.x-k,c.y);}else{float j=2.*n-1.-k;along=fract(p.y)+j;cross_=fract(p.x);id=vec2(c.x,c.y-j)+57.;}}
  float px=fwidth(P.x)+fwidth(P.y);float far=smoothstep(.03,.13,px);
  float h=hh(id),h2=hh(id+11.);float g1=zn(vec3(along*.9+h*40.,cross_*7.+h2*20.,h*9.)),g2=zn(vec3(along*2.6+h*17.,cross_*26.,h2*9.));
  float e=min(min(cross_,1.-cross_),min(along,len-along));float gap=1.-smoothstep(.0,.05+px*4.,e);
  vec3 a=vec3(.05,.02,.0095),b=vec3(.135,.058,.024);vec3 wd=mix(a,b,.15+.7*h);wd*=.72+.42*g1+.2*g2;wd=mix(wd,mix(a,b,.5)*1.02,far*.8);wd*=1.-.62*gap*(1.-far);
  // kürsü çevresinde pirinç kakma çember
  float rr=length(P);float inl=step(vWp.y,.05)*(smoothstep(.028+px,.018,abs(rr-1.55))+smoothstep(.016+px,.006,abs(rr-1.66)));wd=mix(wd,vec3(.55,.33,.1),clamp(inl,0.,1.)*.9);
  float ao=texture2D(uAO,vec2((P.x+11.)/22.,(P.y+13.)/16.)).r;float pd=length(max(abs(P)-vec2(.62,.57),0.));ao*=1.-.6*exp(-pd*6.);
  diffuseColor.rgb=wd*ao;gloss=ao*(1.-.75*gap*(1.-far))*(.75+.5*h2);rMul=.8+.5*g1;}
  `).replace('outgoingLight+=mix(vec3(1.),diffuseColor.rgb*1.7,step(.2,vMatK.y))', 'outgoingLight+=0.*vec3(1.)')
    .replace(/\{float mk=/, /* glsl */`{vec3 wn=inverseTransformDirection(normal,viewMatrix);vec3 V=normalize(vWp-cameraPosition),R=reflect(V,wn);R=normalize(R+vec3(1.,0.,.4)*(zn(vWp*vec3(2.2,1.,2.2))-.5)*.05);vec3 rf=vec3(.012,.03,.032);
    float fz=.05+.6*pow(1.-max(dot(-V,wn),0.),4.);
    if(R.z<-.01){float t=(-12.6-vWp.z)/R.z;vec3 q=vWp+R*t;float bl=.25+t*.06;float m=smoothstep(9.5+bl,9.5-bl,abs(q.x))*smoothstep(1.2,1.9+bl*2.,q.y)*smoothstep(9.5+bl,9.5-bl*1.5,q.y);rf+=uMood*m*(.55+.55*uEnergy.x)*(.55+.45*sin(q.x*.9+1.)*sin(q.x*.37));rf+=vec3(.8,.5,.2)*.5*exp(-pow((abs(q.x)-9.7)/.28,2.))*smoothstep(1.,3.,q.y);}
    float tx=(sign(R.x)*10.6-vWp.x)/(abs(R.x)<1e-3?1e-3:R.x);vec3 q=vWp+R*tx;float zz=(q.z+12.3)/3.6;float lz=(fract(zz+.5)-.5)*3.6;rf+=vec3(1.6,.95,.42)*exp(-lz*lz/(.05+.012*tx*tx))*exp(-pow((q.y-3.6)/1.5,2.))*step(-13.,q.z)*step(q.z,2.6);
    outgoingLight*=mix(1.,.62,smoothstep(.08,.4,fz));outgoingLight+=rf*vec3(1.,.8,.6)*fz*gloss*1.25;}
  {float mk=`);
} });
