import * as THREE from 'three'; import { U, PARS, hook } from './glsl';
const V_UBER = `attribute vec4 aMat; attribute float aSway; varying vec4 vMat;
#ifdef ACTOR
attribute vec4 aLimb; uniform float uPhase;
#endif`;
const V_BEGIN = `vMat=aMat;
 transformed.x+=sin(uTime*1.35+position.y*2.)*aSway; transformed.z+=cos(uTime*.9+position.x)*aSway*.35;
 if(aMat.z>8.5&&aMat.z<9.5) transformed+=normal*.0035*sin(uTime*1.7);
 if(normal.y>.7&&aMat.z>.5&&aMat.z<8.5) transformed.y+=uSnow*.028;`;
const ACTOR = `if(aLimb.z!=0.){ float a=aLimb.z>8.?-uPhase*1.6:sin(uPhase+aLimb.w)*aLimb.z; vec2 q=transformed.yz-aLimb.xy; float c=cos(a),s=sin(a); transformed.yz=aLimb.xy+vec2(q.x*c-q.y*s,q.x*s+q.y*c); }`;
/** Bütün duvar/ahşap/metal/taş bu tek malzemede */
export function uberMaterial(actor?: THREE.IUniform<number>) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 0.9 }); if (actor) m.defines = { ...m.defines, ACTOR: '' };
  return hook(m, actor ? 'uber-actor' : 'uber', {
    vPars: V_UBER, vBegin: V_BEGIN + (actor ? ACTOR : ''), uniforms: actor ? { uPhase: actor } : undefined,
    fPars: `varying vec4 vMat; float stHt; float stSnw; float stW;`,
    color: `{ float k=floor(vMat.z+.5); vec3 p=vWP, an=abs(vWN); vec2 q=an.x>an.z?p.zy:p.xy; if(an.y>.75) q=p.xz; stHt=0.; float px=length(fwidth(q)); float dt=1.-smoothstep(.01,.05,px);
 float big=stF(q*.9+3.); vec3 c=diffuseColor.rgb;
 if(k==1.){ float f=stF(q*vec2(5.,3.5)); stHt=f*.012*dt+stN(q*70.)*.0012*dt; c*=.86+.26*f; c=mix(c,c*vec3(.72,.68,.62),smoothstep(.55,.8,stF(q*vec2(6.,.7)+9.))*.45); c=mix(c,vec3(.62,.36,.26),smoothstep(.71,.74,stF(q*1.3+17.))*.55*step(p.y,3.2)); }
 else if(k==2.){ float g=stN(q*vec2(46.,2.2)); stHt=g*.0011*dt; c*=.92+.16*big+.06*(g-.5)*dt; }
 else if(k==3.){ float y=q.y/.145, f=fract(y), id=floor(y); float aa=clamp(px/.145,.02,.5); float gap=smoothstep(.10+aa,.02,f); stHt=(-f*.02)*(1.-smoothstep(.15,.45,aa)); c*=(.93+.13*stH(vec2(id,floor(q.x/2.6+stH(vec2(id,3.))))))*(1.-.42*gap)*(.9+.2*big); c*=.95+.1*stN(q*vec2(3.,60.))*dt; }
 else if(k==4.){ vec2 t=vec2(p.x+(an.x>.6?p.z:0.),p.z*1.2+p.y)/vec2(.19,.3); t.x+=.5*mod(floor(t.y),2.)*0.; vec2 f=fract(t)-.5; stHt=(sqrt(max(.25-f.x*f.x,0.))*.09+f.y*.03)*dt; c*=.72+.5*stH(floor(t))*.8; c*=1.-.45*smoothstep(.34,.5,abs(f.x)); }
 else if(k==5.){ vec2 t=q/vec2(.36,.2); float row=floor(t.y); t.x+=stH(vec2(row,1.))*3.; t+=(vec2(stN(q*5.),stN(q*5.+7.))-.5)*.32; vec2 id=vec2(floor(t.x),floor(t.y)),f=abs(fract(t)-.5); float e=smoothstep(.5,.38,f.x)*smoothstep(.5,.34,f.y); stHt=(e*.022+stF(q*14.)*.012)*dt; float r=stH(id); c*=(.62+.55*r)*(.82+.3*stF(q*9.)); c=mix(vec3(.42,.39,.34),c,.25+.75*e); c=mix(c,vec3(.16,.24,.09),smoothstep(.5,.75,stF(q*2.2+5.))*.5*smoothstep(1.2,.0,p.y)); }
 else if(k==6.){ c*=.86+.22*big; c=mix(c,c*.62,smoothstep(.035,.0,abs(stF(q*2.4)-.5))*.55); }
 else if(k==7.){ c*=.78+.4*stF(q*11.); c=mix(c,vec3(.86,.8,.72),smoothstep(.62,.8,stF(q*8.+4.))*.35); }
 else if(k==8.){ float b=stF(q*vec2(26.,5.)); stHt=b*.02*dt; c*=.6+.8*b; }
 else if(k==9.){ c*=.88+.24*stN(q*vec2(120.,60.)); }
 if(p.y<.5&&p.z>6.) c*=mix(.72,1.,smoothstep(0.,.35,p.y+.12*big));
 float up=smoothstep(.35,.8,vWN.y); stSnw=uSnow*smoothstep(.3,.75,up*1.25-.25*stN(q*9.)); if(k==9.||p.z<6.06&&p.y<3.) stSnw*=0.; stSnw=max(stSnw,uSnow*.55*smoothstep(.56,.7,stF(q*vec2(2.2,7.)))*step(k,8.5)*step(.5,k)*smoothstep(.5,.2,p.y)*.6);
 bool rm=p.z<6.04&&p.y<3.3&&abs(p.x)<4.6; if(rm) stSnw=0.; float w=rm?0.:uWet*(1.-stSnw); stW=w; c*=1.-w*(vMat.y>.5?.0:mix(.2,.38,up)); c=mix(c,vec3(.86,.9,.96),stSnw); diffuseColor.rgb=c; }`,
    rough: `roughnessFactor=mix(mix(vMat.x,vMat.x*.55+.04,stW*.8),.85,stSnw);`, metal: `metalnessFactor=vMat.y*(1.-stSnw);`,
    normal: `normal=stBump(-vViewPosition,normal,stHt);`,
    emissive: `totalEmissiveRadiance+=diffuseColor.rgb*(stLights(vWP,normalize(vWN))*(1.-.5*metalnessFactor)+vMat.w*uLamp);`,
  });
}
/** Kaldırım taşı + arnavut kaldırımı + birikinti + kar; tek malzeme */
export function groundMaterial() {
  return hook(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }), 'ground', {
    fPars: `float gH,gP,gS,gR,gW; vec2 gRip;
 vec3 sett(vec2 p,vec2 s,float j){ float r=floor(p.y/s.y); p.x+=(mod(r,2.)*.5+(stH(vec2(r,7.))-.5)*j)*s.x; vec2 id=vec2(floor(p.x/s.x),r); vec2 f=(fract(p/s)-.5)*s; vec2 b=s*.5-(.0035+.007*stH2(id+3.)); vec2 q=abs(f)-b+.014; float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.014; return vec3(smoothstep(.004,-.022,d),stH(id+11.),d); }
 vec2 ripple(vec2 p){ vec2 o=vec2(0.); for(int k=0;k<2;k++){ vec2 q=p*(k==0?5.:8.)+float(k)*3.7; vec2 i=floor(q); float t=uTime*1.5+stH(i+float(k))*7.; float n=floor(t); vec2 c=stH2(i+n*1.7)*.5+.25; vec2 d=fract(q)-c; float l=length(d),a=fract(t); float w=sin((l-a*.45)*48.)*smoothstep(.09,.0,abs(l-a*.42))*(1.-a); o+=d/(l+.001)*w; } return o; }`,
    color: `{ vec2 p=vWP.xz; bool road=vWP.y<-.05; float px=length(fwidth(p)); vec3 c; vec3 t; float ss;
 float edge=smoothstep(7.58,7.6,p.y)+smoothstep(6.5,6.48,p.y); if(p.y>11.8) edge=smoothstep(12.35,12.33,p.y);
 if(road){ vec2 q=p.yx+vec2(.03*sin(p.x*1.3),.06*sin(p.y*2.4)); t=sett(q,vec2(.185,.125),.35); ss=.024; c=mix(vec3(.20,.205,.22),vec3(.40,.385,.37),t.y); c=mix(c,vec3(.42,.33,.27),step(.86,t.y)*.6); }
 else if(edge>.5){ t=sett(p,vec2(.115,.11),.5); ss=.012; c=mix(vec3(.30,.29,.29),vec3(.52,.49,.45),t.y); }
 else { t=sett(p,vec2(.62,.4),.7); ss=.008; c=mix(vec3(.47,.45,.41),vec3(.60,.565,.505),t.y); c*=.86+.28*stF(p*14.); }
 float dt=1.-smoothstep(.02,.07,px); c*=.8+.4*stF(p*3.1); vec3 jo=mix(vec3(.13,.12,.10),vec3(.13,.17,.07),smoothstep(.45,.65,stF(p*1.3+2.))*.8); c=mix(jo,c,mix(.8,smoothstep(0.,.5,t.x),dt));
 float bowl=stF(p*.62+4.2)+.12*stF(p*3.); if(road) bowl+=.13*smoothstep(.5,.0,min(p.y-8.1,11.8-p.y)); gP=smoothstep(.49,.60,bowl+(1.-t.x)*.05)*smoothstep(.35,.9,uWet)*(1.-uSnow);
 float damp=uWet; if(!road&&p.y<7.2&&p.x>-2.1&&p.x<4.1) damp*=mix(.35,1.,smoothstep(6.95,7.25,p.y+.12*stN(p*4.)));  gP*=smoothstep(.5,.9,damp);
 gH=(t.x*ss+stN(p*38.)*.0018)*dt; gW=damp;
 float sn=smoothstep(.25,.6,uSnow*1.35-.32*stF(p*2.3)-(t.x<.5?0.:.05)); if(p.y<7.2&&p.x>-2.1&&p.x<4.1) sn*=smoothstep(6.85,7.3,p.y+.2*stN(p*3.)); 
 if(road){ float tr=smoothstep(.16,.05,abs(abs(p.y-9.95+.12*sin(p.x*.6))-.62)); sn*=1.-.75*tr*smoothstep(.2,.6,stF(p*vec2(1.2,6.))+.15); }
 else { vec2 fp=p-vec2(0.,7.45+.1*sin(p.x*.8)); if(p.x<-2.4) fp.y=p.y-mix(6.2,7.45,smoothstep(-3.05,-2.4,p.x)); vec2 fc=vec2(fract(fp.x/.36)-.5,(fp.y-(mod(floor(fp.x/.36),2.)-.5)*.17)/.36); sn*=1.-.8*smoothstep(.0,-.12,length(fc*vec2(1.,2.3))-.36); }
 gS=sn; c*=1.-.45*damp; c=mix(c,c*.45,gP); c=mix(c,vec3(.84,.89,.96)*(.9+.12*stF(p*5.)),sn); gH=mix(gH,stF(p*4.)*.03,sn); gH*=1.-gP; gRip=ripple(p)*uRain; diffuseColor.rgb=c; gR=mix(mix(mix(.82,.42,damp*(.5+.5*t.x)),.05,gP),.9,sn); }`,
    ibl: `radiance*=mix(1.,.12,gW*(1.-gS));`, // ıslak zeminin yansıması stFacade'den gelir; ortam haritası iç mekâna ait
    rough: `roughnessFactor=gR;`, normal: `normal=stBump(-vViewPosition,normal,gH); { vec3 r=vec3(gRip.x,0.,gRip.y)*(.10*gP+.035*gW*(1.-gS)); normal=normalize(normal+(viewMatrix*vec4(r,0.)).xyz); }`,
    emissive: `{ vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz); vec3 vd=normalize(vWP-cameraPosition); totalEmissiveRadiance+=diffuseColor.rgb*stLights(vWP,wn);
 float sh=gW*(1.-gS); if(sh>.02){ vec3 fl=normalize(mix(wn,vec3(0.,1.,0.),gP*.35+.6)); vec3 rr=reflect(vd,fl); rr.y=abs(rr.y); float f=.03+.97*pow(1.-clamp(dot(-vd,fl),0.,1.),5.); totalEmissiveRadiance+=stFacade(vWP,rr,mix(.16,.012,gP))*min(f*2.6+.04,.92)*mix(.42,1.,gP)*sh; } }`,
  });
}
/** Yaprak ve çiçek kümeleri: top normali, rüzgâr, ışık geçirme, kar */
export function foliageMaterial() {
  return hook(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.62, side: THREE.DoubleSide, envMapIntensity: 0.6 }), 'foliage', {
    vPars: `attribute vec4 aDir;`, vBegin: `{ vec3 ip=instanceMatrix[3].xyz; float g=sin(uTime*.7+ip.x*.6)*.5+.5; float w=aDir.w*uWind; transformed+=vec3(sin(uTime*2.1+ip.x*4.+ip.y*3.),cos(uTime*1.7+ip.y*5.),sin(uTime*2.6+ip.z*4.+position.x*6.))*w*(.04+.07*g)*(.4+length(position)); }`,
    vNormal: `transformedNormal=normalize(mix(normalize(transformedNormal),normalize((viewMatrix*vec4(aDir.xyz,0.)).xyz),.72));\n#ifndef FLAT_SHADED\nvNormal=normalize(transformedNormal);\n#endif`,
    color: `{ float s=uSnow*smoothstep(.3,.85,(vec4(normalize(vNormal),0.)*viewMatrix).y+.5*stN(vWP.xz*17.)-.2); diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.25*uWet),vec3(.86,.9,.96),s*.85); }`, normal: `normal=normalize(vNormal);`, rough: `roughnessFactor=mix(.62,.3,uWet);`,
    emissive: `{ vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz); totalEmissiveRadiance+=diffuseColor.rgb*(stLights(vWP,wn)+uSunColor*uDay*.22*pow(clamp(1.-dot(wn,uSunDir),0.,1.),2.)); }`,
  });
}
/** Çizgili tente: dalga, dikiş, alttan ışık geçirme */
export function awningMaterial(a: THREE.ColorRepresentation, b: THREE.ColorRepresentation) {
  return hook(new THREE.MeshStandardMaterial({ roughness: 0.86, side: THREE.DoubleSide, envMapIntensity: 0.7 }), 'awning', {
    uniforms: { uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) } },
    vPars: `attribute vec3 aAwn; varying vec3 vAw;`, vBegin: `vAw=aAwn; { float f=aAwn.y; float w=uWind; transformed.y+=w*(sin(uTime*1.6+position.x*1.9)*.012+sin(uTime*2.7+position.x*4.3)*.006)*f; float v=aAwn.z; transformed.z+=w*(sin(uTime*2.3+position.x*3.1)*.035+sin(uTime*3.9-position.x*6.)*.018)*v; transformed.y-=uSnow*.02*sin(f*3.1416); }`,
    fPars: `varying vec3 vAw; uniform vec3 uA,uB; float aS;`,
    color: `{ float s=vAw.x; float f=fract(s*.5)*2.; float aa=fwidth(s)*1.2; float st=smoothstep(-aa,aa,f)*(1.-smoothstep(1.-aa,1.+aa,f))+smoothstep(2.-aa,2.+aa,f); vec3 c=mix(uB,uA,st); vec2 q=vec2(vWP.x,vWP.z+vWP.y); float dt=1.-smoothstep(.002,.008,length(fwidth(q))); c*=.93+.1*stF(q*3.)+.05*(stN(q*vec2(300.,60.))-.5)*dt; c*=1.-.25*smoothstep(.05,.0,abs(vAw.z-.93))*step(.01,vAw.z); vec3 n=normalize(vWN)*(gl_FrontFacing?1.:-1.); c*=1.-.32*uWet; aS=uSnow*smoothstep(.4,.7,n.y+.25*stN(vWP.xz*6.))*step(vAw.z,.01); diffuseColor.rgb=mix(c,vec3(.87,.91,.97),aS); }`,
    rough: `roughnessFactor=mix(.86,.45,uWet*(1.-aS));`,
    emissive: `{ vec3 n=normalize(vWN)*(gl_FrontFacing?1.:-1.); totalEmissiveRadiance+=diffuseColor.rgb*(stLights(vWP,n)+(gl_FrontFacing?0.:.34)*uSunColor*uDay*(1.-uSnow*.7)); }`,
  });
}
const V_PANE = `varying vec3 vWP; varying vec3 vWN; varying vec2 vUv; attribute vec4 aPane; varying vec4 vPane; void main(){ vPane=aPane; vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vWP=w.xyz; vWN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`;
const OUT = `\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n`;
const REFL = `vec3 stStreetRefl(vec3 r){ vec3 s=stSkyLite(r); float a=atan(r.x,abs(r.z))*5.; float id=floor(a); float h=.34+.2*stH(vec2(id,2.)); vec3 b=mix(vec3(.42,.30,.24),vec3(.36,.40,.42),stH(vec2(id,5.)))*(.2*uDay+.012); return mix(b,s,smoothstep(h-.02,h+.02,r.y)); }`;
/** Ev pencereleri: perde, karanlık oda, gece yanan ışık, gök yansıması (saydam değil) */
export function paneMaterial() {
  return new THREE.ShaderMaterial({ uniforms: U, vertexShader: V_PANE, fragmentShader: `varying vec3 vWP; varying vec3 vWN; varying vec2 vUv; varying vec4 vPane; ${PARS} ${REFL}
 void main(){ vec3 n=normalize(vWN),v=normalize(vWP-cameraPosition); vec3 r=reflect(v,n); float sd=vPane.x; vec2 par=vUv-v.xy/max(-dot(v,n),.2)*vec2(-.12,.12)*0.; par.x+=dot(v,normalize(cross(vec3(0.,1.,0.),n)))*.25;
 float on=uLamp*step(.42,stH(vec2(sd,4.)))*vPane.w; vec3 warm=mix(vec3(1.,.58,.24),vec3(1.,.74,.46),stH(vec2(sd,9.)));
 vec3 room=mix(vec3(.045,.04,.04)*uDay,warm*(.35+.55*exp(-3.*length(par-vec2(.5,.95)))),on); float fold=.75+.25*sin(vUv.x*vPane.y*60.+sin(vUv.y*6.)); float side=smoothstep(.30,.22,.5-abs(vUv.x-.5)+.06*sin(vUv.y*3.));
 float lace=step(stH(vec2(sd,1.)),.6)*(1.-smoothstep(.44,.46,vUv.y+.012*abs(sin(vUv.x*vPane.y*28.)))); vec3 cl=mix(vec3(.85,.82,.74),vec3(.8,.62,.55),stH(vec2(sd,6.)))*(.34*uDay+on*.8*warm)*fold; vec3 c=mix(room,cl,max(side*.95,lace*.8));
 float f=.05+.95*pow(1.-clamp(-dot(v,n),0.,1.),5.); c=mix(c,stStreetRefl(r+vec3(0.,.012*sin(vWP.y*9.+sd*6.),0.)),clamp(f*2.2+.05,0.,.8)); gl_FragColor=vec4(c,1.); ${OUT} }` });
}
/** Vitrin camı. Damla katmanları: "Heartfelt" - Martijn Steinrucken (BigWings), 2017, CC BY-NC-SA 3.0, https://www.shadertoy.com/view/ltffzl
 *  Uyarlama: pencere ölçüsüne (metre) bağlandı, kırılma yerine sahte yansıma/ters gök rengi, buğu ve ön-çarpılmış saydamlık eklendi. */
export function glassMaterial() {
  return new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, vertexShader: V_PANE,
    fragmentShader: `varying vec3 vWP; varying vec3 vWN; varying vec2 vUv; varying vec4 vPane; ${PARS} ${REFL}
 #define S(a,b,t) smoothstep(a,b,t)
 vec3 N13(float p){ vec3 p3=fract(vec3(p)*vec3(.1031,.11369,.13787)); p3+=dot(p3,p3.yzx+19.19); return fract(vec3((p3.x+p3.y)*p3.z,(p3.x+p3.z)*p3.y,(p3.y+p3.z)*p3.x)); }
 float N1(float t){ return fract(sin(t*12345.564)*7658.76); }
 float Saw(float b,float t){ return S(0.,b,t)*S(1.,b,t); }
 vec2 DropLayer(vec2 uv,float t){ vec2 UV=uv; uv.y+=t*.75; vec2 a=vec2(6.,1.),grid=a*2.; vec2 id=floor(uv*grid); uv.y+=N1(id.x); id=floor(uv*grid); vec3 n=N13(id.x*35.2+id.y*2376.1); vec2 st=fract(uv*grid)-vec2(.5,0.); float x=n.x-.5,y=UV.y*20.; float wg=sin(y+sin(y)); x+=wg*(.5-abs(x))*(n.z-.5); x*=.7; float ti=fract(t+n.z); float fd=S(0.,.05,ti)*S(.85,.8,ti); y=1.-((Saw(.85,ti)-.5)*.9+.5); vec2 p=vec2(x,y); float d=length((st-p)*a.yx),md=S(.4,0.,d); float r=sqrt(S(0.,y,st.y)),cd=abs(st.x-x),tr=S(.23*r,.15*r*r,cd),tf=S(-.02,.02,y-st.y); tr*=tf*r*r; y=UV.y; y=fract(y*10.)+(st.y-.5); float dd=length(st-vec2(x,y)); float dr=S(.3,0.,dd); return vec2((md+dr*r*tf)*fd,tr*fd); }
 float StaticDrops(vec2 uv,float t){ uv*=40.; vec2 id=floor(uv); uv=fract(uv)-.5; vec3 n=N13(id.x*107.45+id.y*3543.654); float d=length(uv-(n.xy-.5)*.7); return S(.3,0.,d)*fract(n.z*10.)*Saw(.025,fract(t+n.z)); }
 vec2 Drops(vec2 uv,float t,float l0,float l1,float l2){ float s=StaticDrops(uv,t)*l0; vec2 m1=DropLayer(uv,t)*l1,m2=DropLayer(uv*1.85,t)*l2; return vec2(S(.3,1.,s+m1.x+m2.x),max(m1.y*l0,m2.y*l1)); }
 void main(){ vec3 n=vec3(0.,0.,1.),v=normalize(vWP-cameraPosition); bool ins=cameraPosition.z<vWP.z; vec2 q=vWP.xy; vec2 c=vec2(0.),g=vec2(0.); float w=S(.25,.9,uWet)*(1.-uSnow);
 if(w>.01){ vec2 uv=vec2(ins?-q.x:q.x,q.y)*.62+vec2(3.,0.); float t=uTime*.2,l0=S(-.5,1.,w)*2.,l1=S(.25,.75,w)*(.25+.75*uRain),l2=S(0.,.5,w)*(.25+.75*uRain); c=Drops(uv,t,l0,l1,l2); vec2 e=vec2(.0015,0.); g=vec2(Drops(uv+e,t,l0,l1,l2).x-c.x,Drops(uv+e.yx,t,l0,l1,l2).x-c.x); }
 vec3 nn=normalize(n+vec3(-g*2.2,0.)); if(ins) nn=-nn; float nv=clamp(-dot(v,nn),0.,1.); float f=.045+.955*pow(1.-nv,5.); vec3 r=reflect(v,nn);
 vec3 rc=ins?vec3(.02)+vec3(1.,.7,.42)*.05*uLamp:stStreetRefl(r); float streak=ins?0.:.05*uDay*S(.0,.5,sin((q.x*1.2+q.y)*2.1)*.5-.05)*S(.3,2.3,q.y);
 vec3 col=rc*min(f*2.6,.9)+uSkyHor*streak; if(!ins) col+=vec3(1.,.66,.34)*uLamp*uNight*(.045+.07*S(1.1,2.5,q.y)); float a=min(f*1.7,.85)+streak*.5+.015;
 vec2 ed=min(vUv,1.-vUv)*vPane.yz; float edge=S(.55,.0,min(ed.x,ed.y)); float fog=(uWet*.30+uSnow*.55)*(.18+.82*edge)*(.6+.6*stF(q*2.3))*(1.-uDay*.15); fog*=1.-max(c.y*.95,S(.1,.3,c.x)); vec3 fc=mix(uSkyHor*.55+.02,vec3(1.,.66,.36)*.4,uLamp*.6); col=mix(col,fc,fog*.8); a=mix(a,1.,fog*.72);
 float fr=uSnow*S(.16,.0,min(ed.x,ed.y)+.10*stF(q*9.)-.03); col=mix(col,vec3(.8,.88,.96)*(.15+.6*uDay+.25*uLamp),fr*.8); a=mix(a,1.,fr*.75);
 float dm=S(.12,.55,c.x); vec3 dc=mix(uSkyHor*(ins?.6:1.05)+uLamp*vec3(.35,.2,.09),vec3(.05)*uDay,S(-.25,.25,g.y*9.)); col=mix(col,dc,dm*.5); a=mix(a,1.,dm*.42); col+=S(.55,.95,dot(normalize(vec3(g*9.,.5)),normalize(vec3(-.5,.7,.5))))*dm*(ins?.45:1.)*(.55*uDay+.45*uLamp)*vec3(1.,.95,.88);
 gl_FragColor=vec4(col,a); ${OUT} }` });
}
export function signMaterial(map: THREE.Texture, bump: THREE.Texture, orm: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 5, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, envMapIntensity: 1.25 });
  return hook(m, 'sign', { emissive: `totalEmissiveRadiance+=diffuseColor.rgb*(stLights(vWP,normalize(vWN))*1.5+metalnessFactor*(.16*uDay+.12*uLamp));` });
}
