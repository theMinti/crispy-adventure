// Tezgâh malzemesi: PBR + türe göre yordamsal yüzey (ceviz damarı, fırça izi, mühür, pürüz), kenar aşınması, çizik, pas, is, yağ.
import * as THREE from 'three'; import { uberMaterial } from '../shared/worldfx';
/* snoise: Ian McEwan, Ashima Arts (glsl-noise/simplex/3d), MIT. https://github.com/ashima/webgl-noise
 * wRand3/worley2: LYGIA generative/random.glsl + worley.glsl, Patricio Gonzalez Vivo, Prosperity 3.0 (ticari olmayan). https://lygia.xyz  (uyarlama: yalnız F1/F2, Öklid)
 * Geri kalanı (aşınma, pas, ağaç, dokuma, kabartma) bu proje için yazıldı. */
const NOISE = /* glsl */`
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;} vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;} vec4 permute4(vec4 x){return mod289(((x*34.)+1.)*x);}
float snoise(vec3 v){ const vec2 C=vec2(1./6.,1./3.); const vec4 D=vec4(0.,.5,1.,2.); vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx); vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy); vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy; i=mod289(i);
 vec4 p=permute4(permute4(permute4(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.)); float n_=.142857142857; vec3 ns=n_*D.wyz-D.xzx; vec4 j=p-49.*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.*x_); vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.-abs(x)-abs(y); vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw); vec4 s0=floor(b0)*2.+1.; vec4 s1=floor(b1)*2.+1.; vec4 sh=-step(h,vec4(0.)); vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
 vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w); vec4 norm=1.79284291400159-.85373472095314*vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)); p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w; vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.); m=m*m; return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3))); }
vec3 wRand3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+19.19); return fract((p.xxy+p.yzz)*p.zyx); }
vec2 worley2(vec3 p){ vec3 n=floor(p),f=fract(p); float a=1.,b=1.; for(int k=-1;k<=1;k++)for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec3 g=vec3(i,j,k); float d=distance(g+wRand3(n+g),f); if(d<a){b=a;a=d;}else if(d<b)b=d; } return vec2(a,b); }`;
const PARS = /* glsl */`
flat varying vec2 vKd; varying float vEdge; varying vec3 vP; varying vec4 vMt; uniform vec3 uW; /* kondisyon, is, tohum */ float wR, wM, wE, wH; ${NOISE}
float fb(vec3 p){ return snoise(p)*.55+snoise(p*2.1+7.)*.3+snoise(p*4.3+3.)*.15; }
float fine(float f){ return 1.-smoothstep(.35,1.1,f); }
vec3 wBump(vec3 N, vec3 vp, float h){ vec3 sx=dFdx(vp),sy=dFdy(vp); vec3 r1=cross(sy,N),r2=cross(N,sx); float d=dot(sx,r1); vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(d)*N-g); }`;
const SURF = /* glsl */`{
  vec3 p=vP*1000., q=p+uW.z*37.; int k=int(vKd.x+.5); float cond=uW.x, wear=1.-cond, dirt=uW.y; vec3 c=diffuseColor.rgb; wR=vMt.x; wM=vMt.y; wE=vMt.z; wH=0.;
  float n0=fb(q*.022), n1=fb(q*.09+11.), n2=snoise(q*.55), px=max(length(dFdx(p)),length(dFdy(p)));
  bool steel=k==0||k==1||k==7||k==13, metal=steel||k==2||k==8;
  if(k==4){ /* ağaç: iç içe halka + gözenek + dalga */
    vec3 g=vKd.y>.5?p.yxz:p; vec2 r=g.yz*vec2(1.,1.35)+vec2(38.,22.)+vec2(snoise(vec3(g.x*.006,g.yz*.012)),snoise(vec3(g.x*.005+9.,g.yz*.012)))*11.; float d=length(r)*.42+snoise(vec3(g.x*.012,g.yz*.05))*.7; float ring=fract(d); ring=smoothstep(0.,.75,ring)*(1.-smoothstep(.82,1.,ring));
    float por=smoothstep(.35,.8,snoise(vec3(g.x*.09,g.yz*2.1)))*fine(px*1.6), fig=snoise(vec3(g.x*.035,g.yz*.03))*.5+.5; c*=mix(.62,1.28,ring)*mix(.86,1.14,fig); c*=1.-por*.45; c=mix(c,c*vec3(1.05,.93,.82),n0*.35); wR+=por*.25-ring*.06; wH-=por*.05;
    float w=smoothstep(.62-wear*.75,.95-wear*.6,n1*.5+.5+vEdge*.3); c=mix(c,c*1.55+vec3(.045,.033,.02),w*(.25+.5*wear)); wR=mix(wR,.86,w*.8); float ding=smoothstep(.13,.04,worley2(q*.05).x)*step(.2,wear+.1); c*=1.-ding*.45; wH-=ding*.35;
  } else if(k==5){ float s=snoise(q*.05+vec3(n1*2.)); c*=1.+s*.45; c=mix(c,vec3(.03,.012,.008),smoothstep(.35,.7,n1)*.5); }
  else if(k==6){ vec2 u=abs(vN0.z)>.6?p.xy:(abs(vN0.x)>.6?p.yz:p.xz); u=mat2(.707,.707,-.707,.707)*u/1.7; vec2 f=abs(fract(u)-.5); float dm=(.5-max(f.x,f.y))*2.; wH+=dm*.32*fine(px*1.1); c*=mix(.7,1.12,dm)*(1.+n0*.12); }
  else if(k==3){ wH+=n2*.05*fine(px*.8)+snoise(p*1.9)*.035*fine(px*2.6); c*=1.+n0*.12; wR+=n1*.07; }
  else if(k==10||k==11){ vec3 a=k==11?p*2.6:p*3.4; float wv=sin(a.x)*sin(a.y+a.z)*fine(px*1.4); wH+=wv*.12; c*=1.+wv*.18+n0*.25; if(k==11){ float tw=sin((p.x+p.y+p.z)*1.6); c*=1.+tw*.25; wH+=tw*.2*fine(px*.8);} }
  else if(k==12){ float cr=worley2(q*.35).x; wH+=(cr-.4)*.22*fine(px*.6); c*=.8+cr*.45+n0*.2; }
  if(metal){ float br=snoise(vec3(p.x*.06,p.yz*3.2))*fine(px*3.); if(k==7||k==8){ wR+=br*.09; c*=1.+br*.05+n0*.06; wH+=br*.008; } if(k==0){ c*=1.+n0*.22; c+=vec3(.004,.006,.014)*smoothstep(-.2,.7,n1); wR+=n0*.08+br*.03; } if(k==1||k==2){ wH+=snoise(p*2.6)*.03*fine(px*3.); c*=1.+n0*.16; wR+=n1*.06; } if(k==13){ c*=1.+n1*.3; wR+=n1*.14; wH+=n2*.08; } }
  /* çizik: birkaç yönde ince çizgi */
  float sc=0.; for(int i=0;i<3;i++){ float a=float(i)*1.13+.35; vec3 s=vec3(p.x*cos(a)+p.y*sin(a),p.y*cos(a)-p.x*sin(a),p.z); float l=abs(snoise(vec3(s.x*.016,s.y*.42,s.z*.05+float(i)*5.+uW.z))); sc=max(sc,(1.-smoothstep(0.,.035+px*.05,l))*smoothstep(.42-wear*.4,.62-wear*.2,snoise(q*.035+float(i)*9.))); } sc*=fine(px*1.2)*(.35+.65*wear);
  if(metal&&k!=7&&k!=8){ vec3 bare=k==2?vec3(.50,.51,.52):vec3(.42,.41,.39); float e=vEdge*smoothstep(.30-wear*1.,.75-wear*.8,n1*.5+.5+n2*.12), rub=smoothstep(.80-wear*.35,1.08-wear*.2,n1*.5+.5+vEdge*.35+n2*.06); float w=clamp(max(max(e*.85,rub*.6*(.35+wear)),sc*.7),0.,1.); c=mix(c,bare,w); wR=mix(wR,.34+n2*.05,w*.9); wM=mix(wM,.95,w); wH-=sc*.03; }
  else if(k==3||k==6||k==15||k==5){ float e=max(vEdge*smoothstep(.45-wear*.6,.9-wear*.5,n1*.5+.5),sc*.8); vec3 un=k==15?vec3(.30,.27,.24):c*1.9+.035; c=mix(c,un,e*.55); wR=mix(wR,.8,e*.5); if(k==15)wM=mix(wM,.7,e*.6); }
  if(steel){ float amt=smoothstep(.12,1.,wear)*(k==13?1.25:k==7?.75:1.)+(k==13?.22:0.); float rs=smoothstep(1.02-amt*.95,1.22-amt*.75,n1*.5+.5+n2*.13+n0*.2); vec3 rc=mix(vec3(.16,.052,.018),vec3(.34,.135,.045),smoothstep(-.5,.6,snoise(q*.3))); rc*=.8+.35*snoise(q*1.1); c=mix(c,rc,rs*.92); wR=mix(wR,.93,rs); wM=mix(wM,.08,rs); wH+=rs*(.12+snoise(q*1.3)*.12*fine(px*1.5)); }
  if(k==9){ float f=pow(1.-abs(dot(normalize(vViewPosition),normalize(vNv))),2.); c=mix(c,c*vec3(2.2,1.1,3.),f); wR+=smoothstep(.3,.8,n1)*.1*(wear+dirt); }
  if(k!=14){ /* is ve yağ */ float soot=clamp(dirt*1.1*smoothstep(-.5,.6,n0+n1*.4)+dirt*.15,0.,.85); c=mix(c,vec3(.022,.02,.018),soot*.8); wR=mix(wR,.82,soot*.7); float dust=smoothstep(.1,.9,vN0.y)*smoothstep(-.2,.7,n1)*(.05+wear*.16); c=mix(c,vec3(.24,.2,.15),dust); wR=mix(wR,.9,dust); if(metal){ float oil=smoothstep(.42,.6,snoise(q*.017+31.))*(1.-wear)*.6; wR*=1.-oil*.38; c*=1.-oil*.12; } }
  diffuseColor.rgb=max(c,vec3(0.)); wR=clamp(wR,.07,1.); wM=clamp(wM,0.,1.);
}`;
export interface WearU { value: THREE.Vector3 }
/** Parça başına malzeme (program ortak). userData.wear: x kondisyon, y is, z tohum. */
export function benchMaterial(cond = 1, dirt = 0, seed = 0): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 1 }); const u: WearU = { value: new THREE.Vector3(cond, dirt, seed) }; m.userData.wear = u;
  m.onBeforeCompile = sh => {
    sh.uniforms.uW = u; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMat; attribute vec3 aKind; flat varying vec2 vKd; varying float vEdge; varying vec3 vP; varying vec4 vMt; varying vec3 vN0; varying vec3 vNv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKd = aKind.xz; vEdge = aKind.y; vP = position; vMt = aMat; vN0 = normal; vNv = normalMatrix * normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vN0; varying vec3 vNv; ${PARS}`).replace('#include <color_fragment>', `#include <color_fragment>\n${SURF}`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = wR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = wM;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = wBump(normal, -vViewPosition, wH * .0006);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * wE * 5.;');
  }; m.customProgramCacheKey = () => 'si-weapon-bench-1'; return m;
}
let glass: THREE.MeshStandardMaterial | null = null;
export const glassMaterial = (): THREE.MeshStandardMaterial => glass ??= new THREE.MeshStandardMaterial({ color: 0x9fc4b4, transparent: true, opacity: .16, roughness: .03, metalness: .1, envMapIntensity: 2.4, side: THREE.DoubleSide, depthWrite: false });
let game: THREE.MeshStandardMaterial | null = null;
/** Oyun içi ortak malzeme (dünya efektli). */
export const gameMaterial = (): THREE.MeshStandardMaterial => game ??= uberMaterial({ objectNoise: true, grime: .55, weather: false, key: 'weapon' });

const envs = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
/** Küçük karanlık stüdyo: şerit softbox'lar çeliğin üstünde uzun parıltı çizer. */
export function studioEnv(r: THREE.WebGLRenderer): THREE.Texture {
  const old = envs.get(r); if (old) return old; const s = new THREE.Scene(), box = new THREE.BoxGeometry(); const add = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, k: number) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) })); m.position.set(x, y, z); m.scale.set(w, h, d); s.add(m); };
  const room = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(0x2c2f30).multiplyScalar(1.1), side: THREE.BackSide })); room.scale.set(14, 9, 14); s.add(room); add(0, -4.4, 0, 14, .1, 14, 0x4a3826, .9);
  add(0, 4.2, 1.2, 7, .1, 1.3, 0xffe3bc, 9); add(0, 4.2, -2.4, 7, .1, .7, 0xdfe9ff, 6); add(0, .6, 6.9, 13, 6.5, .1, 0x9fa6a8, .62); add(-3, 1.6, 6.6, 3.4, 2.4, .1, 0xd4e0ea, 2.6); add(5, 2.2, 5.6, .5, 4.2, .5, 0xffd7a0, 5); add(-6.6, 1, -1, .1, 4, 2.4, 0xa9c3dd, 3); add(6.7, .6, -2, .1, 1, 6, 0xffc58a, 2.4); add(0, .4, -6.7, 9, .5, .1, 0xbccfe0, 3);
  const g = new THREE.PMREMGenerator(r), t = g.fromScene(s, .018).texture; g.dispose(); s.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; m?.dispose(); }); box.dispose(); envs.set(r, t); return t;
}
