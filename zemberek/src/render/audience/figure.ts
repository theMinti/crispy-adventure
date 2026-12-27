// Seyirci figürünün GPU iskeleti: doku-köşe çekme + analitik iki kemikli kol IK + durum karışımları (özgün).
import type * as THREE from 'three';
import { toyMaterial } from '../shared/stage';
import { TEXW } from './models';

/** Sahneden salona vuran ışık: ışık modülünden bağımsız, yüzleri okutur. uFoot = sahne sıcağı, uHouse = salonun loş tavan ışığı */
export function stageGlow(s: THREE.WebGLProgramParametersWithUniforms, u: Record<string, { value: unknown }>): void {
  Object.assign(s.uniforms, u);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform vec3 uFoot,uHouse;')
    // salon lambası balkona çok yakın: yayınık ışığı yumuşakça sınırla, renkler yanmasın
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    {vec3 dd=reflectedLight.directDiffuse;float l=dot(dd,vec3(.3,.6,.1));reflectedLight.directDiffuse=dd*.5/(1.+l*2.2);reflectedLight.directSpecular*=.5/(1.+l*2.);reflectedLight.indirectDiffuse*=.7;}`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    {vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz),V=normalize(cameraPosition-vW);float nv=max(dot(wn,V),0.),pol=pow(1.-roughnessFactor,3.),ex=mix(110.,8.,roughnessFactor);bool vel=vMatK.w>1.5&&vMatK.w<2.5;
     vec3 base=mix(diffuseColor.rgb,diffuseColor.rgb*.3,metalnessFactor),sc=mix(vec3(1.),diffuseColor.rgb*2.2,metalnessFactor);if(vel)base*=.88+.24*zn(vObj*95.);
     // ana ışık: sahnenin solundan sıcak; karşı ışık: sağdan mercan-pembe, zayıf
     vec3 A=vec3(-5.+vW.x*.25,4.8,.2)-vW,B=vec3(6.5,2.2,.6)-vW;float da=length(A),db=length(B);A/=da;B/=db;
     float la=smoothstep(-.18,1.,dot(wn,A)),lb=max(dot(wn,B),0.);float fa=1./(1.+da*da*.0055),fb=1./(1.+db*db*.012);
     float ga=pow(max(dot(wn,normalize(A+V)),0.),ex)*pol*1.6,gb=pow(max(dot(wn,normalize(B+V)),0.),ex)*pol;
     float nap=vel?pow(1.-nv,2.2)*1.5:0.;
     totalEmissiveRadiance+=uFoot*(fa*(base*(la*1.25+nap*la)+ga*sc)+vec3(1.,.62,.5)*fb*(base*(lb*.5+nap*lb)+gb*sc*.6));
     vec3 rim=vec3(.45,.85,.9)*pow(1.-nv,3.)*max(wn.y*.6+.4,0.);
     // arkadan bakınca sahne ışığı silueti kenardan yalar
     totalEmissiveRadiance+=uFoot*fa*sc*pow(1.-nv,2.6)*smoothstep(.1,.9,dot(-V,A))*smoothstep(-.35,.5,dot(wn,A))*(.25+diffuseColor.rgb)*5.;
     totalEmissiveRadiance+=uHouse*(base*(wn.y*.4+.6)+rim*(base+.05)*.9);}`);
}

const HEAD = /* glsl */`
uniform highp sampler2D uVT;uniform int uVN;uniform float uTime,uBeat,uMoodV,uClap,uClapW,uStand,uHat0,uHat1,uCalm;
attribute vec4 iA,iB,iE;attribute vec3 iC,iD;
mat3 rX(float a){float c=cos(a),s=sin(a);return mat3(1,0,0,0,c,s,0,-s,c);}
mat3 rY(float a){float c=cos(a),s=sin(a);return mat3(c,0,-s,0,1,0,s,0,c);}
mat3 rZ(float a){float c=cos(a),s=sin(a);return mat3(c,s,0,-s,c,0,0,0,1);}
float hh(float n){return fract(sin(n*127.1)*43758.5453);}
// kol: omuz S, hedef T; fore=1 ise ön kol. Çıkış: kemik tabanı ve konumu
void arm(vec3 S,vec3 T,vec3 pole,bool fore,inout vec3 p,inout vec3 n){
  const float a=.27,b=.255;vec3 d=T-S;float L=clamp(length(d),.06,.515);d=normalize(d);float x=(a*a-b*b+L*L)/(2.*L),h=sqrt(max(0.,a*a-x*x));
  vec3 q=normalize(pole-d*dot(pole,d));vec3 E=S+d*x+q*h;vec3 ax=normalize(cross(d,q));vec3 y=normalize(fore?E-(S+d*L):S-E);mat3 m=mat3(ax,y,cross(ax,y));p=(fore?E:S)+m*p;n=m*n;}
void figure(out vec3 p,out vec3 n,out vec3 col,out vec4 mat,out vec3 ob){
  int li=(int(iA.y+.5)*uVN+gl_VertexID)*3;ivec2 tc=ivec2(li%${TEXW},li/${TEXW});vec4 A=texelFetch(uVT,tc,0),B=texelFetch(uVT,tc+ivec2(1,0),0),D=texelFetch(uVT,tc+ivec2(2,0),0);
  p=A.xyz;n=B.xyz;ob=p+iA.x*3.;int part=int(A.w+.5),ti=int(B.w+.5);
  col=D.rgb*(ti==1?iC:ti==2?iD:ti==3?iE.rgb:vec3(1.));
  int k=int(D.w+.5);mat=vec4(float(k&15)/15.,float((k>>4)&15)/15.,float((k>>14)&15)/15.,float((k>>8)&63)/20.);if(ti==3&&mat.w>2.5){mat.w=iE.w;mat.x=iE.w>2.5?.26:.42;}
  float s1=iA.x,s2=hh(s1+.13),s3=hh(s1+.37),s4=hh(s1+.71),s5=hh(s1+.93),t=uTime+s1*61.;
  float exc=smoothstep(1.,3.,uClap),clap=smoothstep(0.,.22,uClapW*1.25-s2)*step(s3,.72+.4*exc);
  float st=clamp((uStand*1.4-iB.z*.95-s4*.12)/.33,0.,1.);float stand=st*st*(3.-2.*st)+.05*sin(st*3.1416);
  float dz=smoothstep(0.,.12,(.52-uMoodV)*1.5-s4)*(1.-clap)*(1.-stand);
  float rail=iA.z*(1.-stand)*(1.-dz*.4);
  float bf=fract(uBeat),nod=exp(-bf*4.5)*(1.-exp(-bf*30.))*(.3+.7*uMoodV)*(1.-dz)*step(.25,s5);
  // fısıldaşma: çift aynı anda birbirine eğilir
  float pr=sign(iB.y),ph=abs(iB.y)-1.;float wh=abs(pr)*smoothstep(.55,.75,sin(uTime*.27+ph*6.283))*(1.-clap)*(1.-stand)*(1.-dz);
  // eşya: dürbün kalkışı / yelpaze
  float isB=step(.5,iB.x)*step(iB.x,1.5),isF=step(1.5,iB.x);
  float look=isB*smoothstep(.15,.45,sin(t*.33+s2*6.))*(1.-clap)*(1.-dz)*(1.-wh)*(1.-rail);
  float fanw=isF*smoothstep(-.6,-.2,sin(t*.21))*(1.-clap)*(1.-dz)*(1.-rail);
  // şapka fırlatma
  float hc=uTime-uHat0-s2*1.6,cy=4.6+s3*1.6,hn=floor(hc/cy),hu=hc-hn*cy;float v0=4.2+s4*2.4,T=v0/2.9;float thr=step(0.,hc)*step(uHat0+s2*1.6+hn*cy,uHat1)*step(s5,.85)*step(.5,iB.w)*stand;
  float up=thr*smoothstep(0.,.1,hu)*(1.-smoothstep(T,T+.5,hu)),air=thr*step(hu,T)*step(0.,hu);
  float bre=sin(t*(1.25+s3*.5));
  // gövde
  float lean=-.05*(1.-stand)+rail*.4+dz*(.16+.05*sin(t*.5))+nod*.05-exc*clap*.04+fanw*-.03+bre*.008;
  float roll=(sin(uBeat*3.14159+s2*.8)*.035*uMoodV*step(.45,s3)+sin(t*.31)*.02)*(1.-dz)-wh*pr*.17+dz*(s2-.5)*.35;
  float hop=clap*exc*uCalm*abs(sin(t*(4.+s2*2.)))*.035*(.4+stand);
  vec3 H=vec3(0.,mix(.5,.885,stand)+hop,mix(-.02,.27,st)+rail*.05);mat3 RT=rY(sin(t*.17)*.06)*rZ(roll)*rX(lean);
  if(part==0){
    float dd=-p.y,Aa=1.5708*(1.-stand);float cs=Aa*smoothstep(-.03,.13,dd);mat3 r=rX(-cs);vec3 K=vec3(0.,-.42,0.);float w=smoothstep(.33,.5,dd);
    vec3 a=r*p,b=rX(-Aa)*K+(p-K);p=mix(a,b,w)+H;n=normalize(mix(r*n,n,w));
  }else{
    vec3 o=vec3(0.);
    if(part==1){p.xz*=1.+.018*(bre+1.)*smoothstep(.05,.35,p.y);}
    else if(part==9){mat3 r=rZ(t*(.5+.8*uMoodV)*(s2>.5?1.:-1.));p=r*p+vec3(0.,.55,-.1);n=r*n;}
    else if(part==3||part==4||part==5||part==6||part==8){
      float sx=part==3||part==4?1.:-1.;mat3 inv=transpose(RT);
      float ld=(iA.y>1.5&&iA.y<4.5)||(iA.y>6.5&&iA.y<7.5)?1.:0.;
      vec3 T0=mix(vec3(.085+s2*.03,.06+.125*ld,.3-s3*.05),vec3(.25,-.03,.07),stand);
      T0=mix(T0,inv*(vec3(.13+s2*.08,.885+(sx>0.?0.:.02),.56)-H),rail);
      if(sx<0.)T0=mix(T0,mix(vec3(.1,.23,.3),vec3(.1+.02*sin(t*.7),.47,.27),fanw),isF*(1.-rail));
      T0=mix(T0,vec3(.08,.73,.24),look*(sx<0.?1.:step(.5,s3)));
      if(sx*pr>0.)T0=mix(T0,vec3(.07,.7,.2),wh*step(0.,pr));
      float cr=mix(3.2,4.4,exc)+s2*1.1,g=abs(sin(t*cr*3.14159*.5+s4*9.));g=1.-pow(1.-g,1.6);
      float hiC=exc*step(.55,s3);vec3 CT=vec3(.017+g*(.09+.1*exc),mix(.36+.05*exc,.96,hiC)+g*.02,mix(.31,.15,hiC));T0=mix(T0,CT,clap);
      if(sx<0.)T0=mix(T0,vec3(.2,1.02,.08),up);else T0=mix(T0,vec3(.24,.95+.05*sin(t*7.),.08),up*step(.5,s2));
      vec3 S=vec3(.172,.485,0.);S.y+=hiC*clap*.03+up*.04;
      if(part==8){ // sağ eldeki eşya; alkışta kaybolur
        float sc=(1.-smoothstep(0.,.5,clap))*(1.-rail)*(1.-up);vec3 Tp=T0*vec3(-1.,1.,1.);mat3 r;
        if(isF>.5){r=rZ(.35+fanw*.45*sin(t*7.))*rX(mix(1.1,.12,fanw)+fanw*.35*sin(t*7.))*rY(.3);Tp+=vec3(0.,.0,.03);}
        else{r=rX(mix(.9,0.,look));Tp=mix(Tp+vec3(0.,.02,.05),vec3(0.,.785,.235),look);}
        p=r*p*sc+Tp;n=r*n;
      }else{vec3 pole=normalize(mix(vec3(.55,-1.,-.35),vec3(.9,-.6,.1),max(look,max(rail,hiC*clap))));if(sx<0.){p.x=-p.x;n.x=-n.x;}arm(S,T0,pole,part==4||part==6,p,n);if(sx<0.){p.x=-p.x;n.x=-n.x;}}
    }else{ // baş, göz, şapka
      vec3 to=transpose(mat3(instanceMatrix))*(vec3(0.,2.,0.)-instanceMatrix[3].xyz);to.y-=1.2;float yaw=clamp(atan(to.x,to.z),-.85,.85),pit=clamp(-atan(to.y,length(to.xz)),-.4,.4);
      yaw=yaw*(1.-wh)+wh*pr*.75+sin(t*.23+s2*5.)*.13*(1.-dz)*(1.-look);
      float drowse=.5+.3*sin(t*.55)-.45*smoothstep(.93,1.,sin(t*.55+1.2));
      pit=pit-lean*.8+nod*.13+dz*drowse+look*.02-up*.3+wh*.08;float rl=wh*pr*-.15+dz*(s2-.5)*.5+sin(uBeat*3.14159+s2)*.04*uMoodV*step(.45,s3)+(s4-.5)*.12;
      mat3 RH=rY(yaw*(1.-dz*.7))*rX(pit)*rZ(rl);
      if(part==10){float bl=max(smoothstep(.965,.975,fract(t*.21))*(1.-smoothstep(.985,.995,fract(t*.21))),dz);bl=max(bl,exc*clap*.45*step(.6,s2));p.y=.165+(p.y-.165)*(1.-.9*bl);}
      if(part==7&&air>.5){mat3 r=rZ(hu*(2.5+s3*3.)*sign(s3-.5))*rX(hu*6.2832/T*(1.+floor(s4*2.)));p=r*(p-vec3(0.,.32,0.))+vec3(0.,.32,0.);n=r*n;o=vec3((s3-.5)*.7*sin(hu/T*3.1416),v0*hu-2.9*hu*hu,.25*sin(hu/T*3.1416));}
      p=RH*(p*1.16)+vec3(0.,.59,.01);n=RH*n;
    }
    p=RT*p+H+o;n=RT*n;
  }
  p.y+=iA.w*(1.-stand);
  float ao=mix(.22,1.,smoothstep(.3,1.0+.35*stand,p.y));col*=part==7||part==2||part==10?1.:ao;
}`;

export function figureMaterial(u: Record<string, { value: unknown }>): THREE.MeshPhysicalMaterial {
  return toyMaterial({
    key: 'audience-figure', hook: s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD)
        .replace('#include <color_vertex>', 'vec3 fP,fN,fC,fO;vec4 fM;figure(fP,fN,fC,fM,fO);vColor=vec4(fC,1.);')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=fN;').replace('#include <begin_vertex>', 'vec3 transformed=fP;').replace('vMatK=aMat;vObj=position;', 'vMatK=fM;vObj=fO;');
      stageGlow(s, u);
    },
  });
}
