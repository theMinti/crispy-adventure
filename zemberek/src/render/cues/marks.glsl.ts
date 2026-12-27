// İşaretlerin tek "her şeyi çizen" shader'ı. Her işaret bir örneklenmiş dörtgen; biçimler uzaklık alanı. Özgün (Zemberek).
import { PLAY } from '../../core/layout';
export const K = { bead: 0, ring: 1, arrow: 2, badge: 3, badgeRing: 4, swell: 5, hold: 6, cut: 7, text: 8, shock: 9, guide: 10 };
export const MARK_VERT = /* glsl */`
attribute vec4 iA,iB,iC,iD,iE;                 // iA: x,y,hx,hy (oyun birimi) · iB: tür,saydamlık,p0,p1 · iC: renk,p2 · iD: p3..p6 · iE: dönüş,p7,p8,p9
varying vec2 vP;flat varying vec4 vB,vC,vD,vE;flat varying vec2 vH;
void main(){
  vec2 p=position.xy*iA.zw;vP=p;vB=iB;vC=iC;vD=iD;vE=iE;vH=iA.zw;
  float c=cos(iE.x),s=sin(iE.x);p=mat2(c,s,-s,c)*p;
  vec3 w=vec3(vec2(${PLAY.cx.toFixed(3)},${PLAY.cy.toFixed(3)})+(iA.xy+p)*${PLAY.s.toFixed(3)},${PLAY.cz.toFixed(3)});
  gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
}`;
export const MARK_FRAG = /* glsl */`
precision highp float;
varying vec2 vP;flat varying vec4 vB,vC,vD,vE;flat varying vec2 vH;
uniform sampler2D uAtlas;uniform float uTime,uBeat;
const float PI=3.14159265;
vec4 acc;float px;
void over(vec3 c,float a){a=clamp(a,0.,1.);acc=vec4(c*a,a)+acc*(1.-a);}
void add(vec3 c){acc.rgb+=max(c,0.);}
float cov(float d){return clamp(.5-d/px,0.,1.);}
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
// sahte salon yansıması: üstte sıcak sahne ışığı, altta petrol, bir de pencere parıltısı
vec3 env(vec3 n){vec3 c=mix(vec3(.02,.07,.08),vec3(.95,.72,.42),smoothstep(-.35,.95,n.y));c+=vec3(1.7,1.4,1.)*smoothstep(.80,.97,dot(n,normalize(vec3(-.5,.66,.56))));c+=vec3(.10,.34,.36)*smoothstep(.55,.95,dot(n,normalize(vec3(.62,-.6,.45))));return c;}
vec3 brass(vec3 n){return env(n)*vec3(1.1,.72,.3)+vec3(.10,.055,.015);}
// yuvarlak kesitli halkanın (simit) dışa dönük normali; t: kesitte -1..1, u: dışa birim vektör
vec3 tor(vec2 u,float t){t=clamp(t,-1.,1.);return normalize(vec3(u*t,sqrt(max(.02,1.-t*t))));}
vec2 glyph(vec2 q,vec4 r,vec2 gx,vec2 gy){vec2 uv=r.xy+(q*vec2(.5,-.5)+.5)*r.zw;if(abs(q.x)>1.||abs(q.y)>1.)return vec2(0.);vec2 s=vec2(.5,-.5)*r.zw;return textureGrad(uAtlas,uv,gx*s,gy*s).rg;}
vec4 cell(float i){return vec4(mod(i,8.)/8.,.5+floor(i/8.)*.25,.125,.25);}
// bölge biçimleri: 0 daire, 1 altıgen, 2 sekiz dilimli güneş, 3 baklava. R = iç yarıçap benzeri ölçü
float shape(vec2 p,float R,float z){
  float r=length(p);if(z<.5)return r-R;
  if(z<1.5){float a=mod(atan(p.x,p.y)+PI/6.,PI/3.)-PI/6.;return cos(a)*r-R*.93;}
  if(z<2.5){float a=atan(p.y,p.x);return (r-R*(1.+.115*cos(8.*a)))*.86;}
  vec2 q=abs(p);float k=R*.30;vec2 u=vec2(q.x+q.y,q.x-q.y)*.7071;float b=R*.93-k;vec2 d=abs(u)-b;return length(max(d,0.))+min(max(d.x,d.y),0.)-k;
}
void bead(vec2 p){
  float R=vB.z,strong=vB.w,imm=vC.w,gl=vD.x,hot=vD.y;vec3 col=vC.rgb;float r=length(p);vec2 u=p/max(r,1e-4);float a=atan(p.y,p.x);
  float Ro=R+strong*R*.17*smoothstep(-.35,.35,cos(a*12.+uBeat*.5236));
  acc.a=.80*exp(-max(r-Ro,0.)/(R*.36));
  add(col*imm*imm*1.1*exp(-max(r-R,0.)/(R*.34))*step(R*.7,r));
  float t=(r-R*.86)/(R*.15);over(brass(tor(u,strong>.5?min(t,.9)*.9:t))*(1.+.5*imm),cov(r-Ro));
  over(vec3(.02,.012,.004),cov(abs(r-R*.75)-R*.022)*.8);
  float ri=R*.735;vec2 s=p/ri;float z=sqrt(max(0.,1.-dot(s,s)));vec3 n=vec3(s,z);
  vec3 g=mix(vec3(.0015,.011,.014),vec3(.004,.05,.055),1.-z);
  g+=col*(.02+1.25*imm)*exp(-dot(s-vec2(.12,-.2),s-vec2(.12,-.2))*(2.6-1.2*imm));
  g+=env(n)*(.012+.5*pow(1.-z,3.));
  over(g,cov(r-ri));
  if(gl>=0.){vec2 q=p/(R*.66);vec2 t2=glyph(q,cell(gl),dFdx(vP)/(R*.66),dFdy(vP)/(R*.66));over(vec3(0.),t2.y*.5*(1.-imm));over(mix(vec3(1.05,.82,.50),vec3(.06,.03,.01),smoothstep(.35,.8,imm)),t2.x*.92);}
  acc.rgb*=hot;vec2 h=s-vec2(-.36,.48);h=mat2(.8,.6,-.6,.8)*h;add(vec3(1.5,1.4,1.2)*smoothstep(1.,.2,length(h/vec2(.30,.15)))*.75*cov(r-ri));
  add(vec3(.25,.6,.6)*smoothstep(.72,.95,length(s))*smoothstep(0.,.9,-s.y+s.x*.4)*cov(r-ri)*.6);
}
void ring(vec2 p){
  float R=vB.z,w=vB.w,strong=vC.w,near=vD.x;float r=length(p),d=abs(r-R);
  acc.a=.68*exp(-max(d-w,0.)/.015);
  vec3 c=vC.rgb*(1.+1.1*near);over(c,cov(d-w));
  if(strong>.5){float d2=abs(r-R-w*3.6);acc.a=max(acc.a,.35*exp(-d2/.012));float dash=smoothstep(-.2,.2,cos(atan(p.y,p.x)*12.));over(c*.85,cov(d2-w*(.45+.9*dash)));}
}
void arrow(vec2 p){                          // +x = varış yönü; sağ uç boncuğa değer
  float L=vH.x,al=(p.x+L)/(2.*L),ph=vB.z;float w=mix(.001,.011,al);
  acc.a=.6*smoothstep(0.,.5,al)*exp(-max(abs(p.y)-w,0.)/.022);
  vec3 c=vC.rgb;over(c*.8,cov(abs(p.y)-w)*al*.9);
  for(int i=0;i<2;i++){float x=L-.018-float(i)*.062;vec2 q=vec2(p.x-x,abs(p.y));float d=max(abs(q.x+q.y*.95)-.0125,q.y-.040+float(i)*.008);acc.a=max(acc.a,.45*exp(-max(d,0.)/.012));float f=.5+.5*cos((ph-float(i)*.28)*2.*PI);over(c*(.8+.9*f*f),cov(d)*(i==0?1.:.75));}
}
void badge(vec2 p){
  float R=vB.z,z=vB.w,imm=vC.w,gl=vD.x,w=vD.y;vec3 col=vC.rgb;p.y-=vD.z;float r=length(p),a=atan(p.y,p.x);float d=shape(p,R,z);
  acc.a=.78*exp(-max(d,0.)/(R*.26));
  add(col*imm*.9*exp(-max(d,0.)/(R*.22))*step(0.,d));
  // kurdele uçları
  for(int i=0;i<2;i++){float sg=i==0?-1.:1.;vec2 q=p-vec2(sg*R*.36,-R*.75);q=mat2(.966,sg*-.259,sg*.259,.966)*q;float y=-q.y,ln=R*1.05;float notch=ln-R*.26*(1.-abs(q.x)/(R*.25));float dd=max(abs(q.x)-R*.25,max(-y,y-notch));acc.a=max(acc.a,.5*exp(-max(dd,0.)/(R*.14)));vec3 rc=col*(.30+.34*cos(q.x/(R*.25)*1.4+sg*.5))*(1.-.45*smoothstep(.35*R,0.,y));over(rc,cov(dd));over(vec3(1.,.78,.4)*.55,cov(abs(abs(q.x)-R*.19)-R*.018)*cov(dd));}
  // pileli kenar
  float pl=.5+.5*cos(a*32.);float edge=smoothstep(R*.0,R*.34,-d);
  over(col*(.34+.50*pl)*(1.-.45*edge)*(1.+.6*imm),cov(d));
  over(col*1.5,cov(abs(d+px*1.4)-px*1.1)*.85);
  // pirinç çember + mine
  float rb=R*.72;float t=(r-rb)/(R*.075);over(vec3(.03,.02,.01),cov(r-rb-R*.10)*.55);over(brass(tor(p/max(r,1e-4),t)),cov(abs(r-rb)-R*.075));
  vec2 s=p/(R*.66);float dome=sqrt(max(0.,1.-dot(s,s)*.8));over(mix(col*.018+vec3(.001,.004,.005),col*col*(.05+.75*imm),exp(-dot(s,s)*1.8)),cov(r-R*.665));
  float gs=R*.62;vec2 g=glyph(p/gs,cell(gl),dFdx(vP)/gs,dFdy(vP)/gs);over(vec3(0.),g.y*.6);over(vec3(1.35,1.22,.98)*(1.+.5*imm),g.x);
  add(vec3(1.,.95,.8)*.30*smoothstep(.25,1.,dot(normalize(vec3(s,dome)),normalize(vec3(-.45,.7,.5))))*smoothstep(.1,.6,s.y)*cov(r-R*.62));
  // önem taşları
  for(int i=0;i<3;i++){if(float(i)>=w)break;float x=(float(i)-(w-1.)*.5)*R*.27;float dd=length(p-vec2(x,-R*.72))-R*.085;over(vec3(.02),cov(dd-R*.035)*.8);over(vec3(1.5,1.3,.95),cov(dd));}
}
void badgeRing(vec2 p){
  float R=vB.z,z=vB.w,w=vC.w,near=vD.x;float d=shape(p,R,z);float e=abs(d);acc.a=.68*exp(-max(e-w,0.)/.016);
  over(mix(vC.rgb,vec3(1.),.08)*(1.05+.7*near),cov(e-w));add(vC.rgb*.25*exp(-e/.03));
}
void swell(vec2 p){
  const float H=.56;float tg=vB.z,lf=vB.w,up=vC.w,v0=vD.x,v1=vD.y,fill=vD.z,mt=vD.w,near=vE.y,fl=vE.z,live=vE.w;vec3 col=vC.rgb;
  float y=p.y,l=(y+H)/(2.*H),lc=clamp(l,0.,1.);float w=mix(.020,.088,lc);float dT=max(abs(p.x)-w,abs(y)-H);
  acc.a=.60*exp(-max(dT,0.)/.028);
  over(vec3(.001,.007,.009),cov(dT)*.86);
  float yT=mix(-H,H,tg),y0=mix(-H,H,v0),y1=mix(-H,H,v1),yL=mix(-H,H,lf);
  // geçilen bölüm: tutturdukça dolu ışık
  float done=up>0.?step(y0,y)*step(y,yT):step(y,y0)*step(yT,y);done*=live;
  over(col*(.16+.95*fill)*(.8+.2*sin(y*60.-uTime*4.*up)),done*cov(dT+.006)*(.35+.6*fill));
  // akan oklar (yön = renkten bağımsız)
  float todo=up>0.?smoothstep(yT-.02,yT+.03,y)*step(y,y1+.02):smoothstep(yT+.02,yT-.03,y)*step(y1-.02,y);
  float cy=(y-up*fl*.16)/.16;float ci=(fract(cy)-.5)*.16;float ch=abs(ci+up*(abs(p.x)*.62-w*.31))-.009;
  over(col*1.25,cov(max(ch,abs(p.x)-w*.72))*mix(.16,.85,todo));
  // saç iğnesi çizgileri
  float e=abs(abs(p.x)-w);over(mix(vec3(1.,.72,.34)*.9,col*1.7,mt),cov(max(e-.0055,abs(y)-H)));add(col*mt*.35*exp(-max(e,0.)/.02)*step(abs(y),H));
  // hedef ayracı
  float hb=.095*(1.+1.4*near),wb=mix(.020,.088,clamp((yT+H)/(2.*H),0.,1.))+.038;vec2 q=vec2(abs(p.x),abs(y-yT));
  float br=min(max(abs(q.x-wb)-.0075,q.y-hb),max(abs(q.y-hb)-.0075,max(q.x-wb-.0075,wb-.036-q.x)));
  acc.a=max(acc.a,.55*exp(-max(br,0.)/.014));over(mix(vec3(1.2,.95,.6),vec3(1.7,1.45,1.),mt),cov(br));
  // oyuncunun eli: fildişi boncuk + yan kulaklar
  vec2 b=p-vec2(0.,yL);float rb=length(b);acc.a=max(acc.a,.6*exp(-max(rb-.036,0.)/.018));over(vec3(.02),cov(rb-.041));vec3 n=vec3(b/.036,sqrt(max(0.,1.-dot(b,b)/.0013)));over(env(n)*vec3(.95,.9,.8)*.7+vec3(.42,.38,.30)+col*mt*.8,cov(rb-.035));
  add(mix(vec3(.4),col,.7)*(.12+.8*mt)*exp(-max(rb-.035,0.)/.03)*step(.035,rb));
}
void fermata(vec2 p){
  float S=vB.z,fill=vB.w,mn=vC.w,rdy=vD.x,held=vD.y;vec3 col=vC.rgb;float r=length(p),ri=length(p+vec2(0.,S*.13));
  float d=max(max(r-S,S*.86-ri),-p.y);float cap=min(length(vec2(abs(p.x)-S*.922,p.y))-S*.075,1.);d=min(d,cap);
  float dd=length(p-vec2(0.,S*.20))-S*.15;float m=min(d,dd);acc.a=.80*exp(-max(m,0.)/(S*.13));
  float u=1.-atan(max(p.y,0.),p.x)/PI;float lit=held*smoothstep(fill+.006,fill-.006,u);
  vec2 dir=p/max(r,1e-4);float mid=(S+(S*.86-S*.13*dir.y))*.5,th=max(.02*S,(S-(S*.86-S*.13*dir.y))*.5);vec3 bn=tor(dir,(r-mid)/th);
  over(mix(brass(bn)*mix(.8,.28,held),col*1.7+env(bn)*.35,lit),cov(d));add(col*lit*.5*exp(-max(d,0.)/(S*.07))*step(0.,d));
  float am=(1.-mn)*PI;vec2 md=vec2(cos(am),sin(am));over(vec3(1.7,1.55,1.2),held*cov(seg(p,md*S*1.03,md*S*1.15)-S*.018));
  vec2 b=(p-vec2(0.,S*.20))/(S*.15);vec3 n=vec3(b,sqrt(max(0.,1.-dot(b,b))));over(mix(brass(n)*mix(1.,.4,held),col*1.7+env(n)*.4,rdy),cov(dd));add(col*rdy*(.5+.3*sin(uTime*7.))*exp(-max(dd,0.)/(S*.10))*step(0.,dd));
}
void cutRing(vec2 p){
  float R=vB.z,w=vB.w,near=vC.w,gl=vD.x;float r=length(p),d=abs(r-R);vec3 c=vC.rgb;acc.a=.5*exp(-max(d-w,0.)/.02);
  float a=mod(atan(p.y,p.x)+vD.y,PI/4.)-PI/8.;vec2 q=vec2(r*cos(a),r*sin(a));float h=.055;float x=(R-w-q.x)/h;float tri=max(abs(q.y)-.026*(1.-x),-x*h);tri=max(tri,(x-1.)*h);
  if(R>.10){acc.a=max(acc.a,.45*exp(-max(tri,0.)/.012));over(c*(1.1+near),cov(tri));}
  over(c*(1.2+1.2*near),cov(d-w));
  // hedef: yumruk nişanı
  float rt=.085;acc.a=max(acc.a,.55*exp(-max(r-rt,0.)/.025));over(vec3(.012,.035,.04),cov(r-rt)*.85);over(brass(tor(p/max(r,1e-4),(r-rt)/.009)),cov(abs(r-rt)-.009));
  vec2 g=glyph(p/.062,cell(gl),dFdx(vP)/.062,dFdy(vP)/.062);over(vec3(1.3,1.15,.95)*(1.+near),g.x);
}
void main(){
  acc=vec4(0.);vec2 p=vP;px=max(length(vec2(dFdx(vP.x),dFdy(vP.x))),1e-5)*1.1;int k=int(vB.x+.5);
  if(k==0)bead(p);else if(k==1)ring(p);else if(k==2)arrow(p);else if(k==3)badge(p);else if(k==4)badgeRing(p);else if(k==5)swell(p);else if(k==6)fermata(p);else if(k==7)cutRing(p);
  else if(k==8){vec2 q=p/vH;vec2 g=glyph(q,vec4(vB.z,vB.w,.25,.25),dFdx(vP)/vH,dFdy(vP)/vH);over(vec3(.0,.006,.008),g.y*.92);over(vC.rgb,g.x);}
  else if(k==9){float r=length(p),d=r-vB.z;float f=exp(-abs(d)/(vB.w*(d<0.?1.8:.6)));add(vC.rgb*f*smoothstep(vH.x,vH.x*.9,r));acc.a=.18*f;}
  else {float r=length(p),R=vB.z;acc.a=.55*exp(-max(r-R,0.)/(R*.9));add(vC.rgb*.55*exp(-max(r-R,0.)/(R*.8)));over(vC.rgb*1.5,cov(r-R));over(vec3(.02,.05,.055),cov(abs(r-R*1.0)-px*.9)*.5);}
  // dörtgen kenarında iz bırakma
  vec2 ed=vH-abs(vP);acc*=smoothstep(0.,.02,min(ed.x,ed.y))*vB.y;
  if(acc.a+dot(acc.rgb,vec3(1.))<.004)discard;
  float lm=dot(acc.rgb,vec3(.2126,.7152,.0722));acc.rgb=max(vec3(0.),mix(vec3(lm),acc.rgb,1.22));
  gl_FragColor=acc;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
