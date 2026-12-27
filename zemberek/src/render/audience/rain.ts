// Finalde localardan süzülen güller ve kâğıt taç yaprakları (GPU parçacık; özgün).
import * as THREE from 'three';
import { U, toyMaterial } from '../shared/stage';
import { stageGlow } from './figure';

export function roseMaterial(u: Record<string, { value: unknown }>): THREE.MeshPhysicalMaterial {
  return toyMaterial({ key: 'audience-rose', side: THREE.DoubleSide, hook: s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      uniform float uTime;attribute vec4 iS,iT;
      mat3 rotE(vec3 a){vec3 c=cos(a),s=sin(a);return mat3(c.y,0,-s.y,0,1,0,s.y,0,c.y)*mat3(1,0,0,0,c.x,s.x,0,-s.x,c.x)*mat3(c.z,s.z,0,-s.z,c.z,0,0,0,1);}
      mat3 roseR;vec3 roseP(vec3 p){float dur=2.6+iT.w*1.2,t=uTime-iS.w,u=clamp(t/dur,0.,1.),e=1.-pow(1.-u,1.35);float sp=1.-u;
        roseR=rotE(vec3(1.5708+sp*9.*(iT.w-.35),iT.w*40.+sp*5.,sp*7.*(.5-fract(iT.w*7.))));vec3 c=mix(iS.xyz,iT.xyz,e);c.y=mix(iS.y,iT.y,u*u*.55+u*.45)+(1.6+iT.w*1.4)*4.*u*(1.-u)*(1.-u*.35);
        c.x+=sin(t*2.6+iT.w*20.)*.22*u*sp*4.;return c+roseR*p*1.35*step(0.,t)*smoothstep(0.,.12,u);}`)
      .replace('#include <beginnormal_vertex>', 'vec3 rP=roseP(position);vec3 objectNormal=roseR*normal;').replace('#include <begin_vertex>', 'vec3 transformed=rP;')
      .replace('#include <color_vertex>', '#include <color_vertex>\n{float h=fract(iT.w*13.7);vec3 rc=h<.45?vec3(.82,.07,.06):h<.7?vec3(1.,.27,.16):h<.88?vec3(.95,.85,.68):vec3(.62,.36,.95);if(position.y>.14&&color.r>.5)vColor.rgb*=rc;}');
    stageGlow(s, u);
  } });
}

export function confettiMaterial(u: Record<string, { value: unknown }>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...u, uTime: U.uTime } as Record<string, THREE.IUniform>,
    vertexShader: /* glsl */`
      uniform float uTime,uRain0,uRain1;attribute vec4 iP;varying vec2 vQ;varying vec3 vC,vN,vP;varying float vK;
      mat3 ax(vec3 a,float t){float c=cos(t),s=sin(t),o=1.-c;return mat3(o*a.x*a.x+c,o*a.x*a.y+a.z*s,o*a.z*a.x-a.y*s,o*a.x*a.y-a.z*s,o*a.y*a.y+c,o*a.y*a.z+a.x*s,o*a.z*a.x+a.y*s,o*a.y*a.z-a.x*s,o*a.z*a.z+c);}
      float h(float n){return fract(sin(n*91.7)*47453.5);}
      void main(){
        float T=7.+iP.w*2.,k=uTime+iP.x*T,cy=floor(k/T),ph=k-cy*T,t0=uTime-ph;float on=step(uRain0,t0)*step(t0,uRain1);float r1=h(iP.y*17.+cy),r2=h(iP.z*31.+cy*3.);
        vK=step(.38,iP.w);float petal=vK;vec3 q=position;vQ=q.xy*2.;float size=mix(.05,.1,petal)*(.7+iP.y*.6);q.z+=petal*(q.x*q.x*1.1+q.y*q.y*.7)-(1.-petal)*q.y*q.y*.0;q.xy*=mix(vec2(.55,1.),vec2(.8,1.),petal);
        vec3 a=normalize(vec3(iP.y-.5,iP.z-.5,iP.w-.5)+1e-3);mat3 R=ax(a,uTime*(1.5+iP.z*3.)+iP.x*50.);
        float fl=ph/T;vec3 c=vec3((r1-.5)*17.,mix(9.5,-.9,fl),mix(-4.5,12.,r2));if(c.z<2.4)c.y=mix(9.5,-.05,fl);
        c.x+=sin(ph*1.3+iP.x*40.)*(.3+.35*petal);c.z+=cos(ph*1.05+iP.y*40.)*(.25+.3*petal);
        vec3 w=c+R*q*size*on*smoothstep(0.,.05,fl)*(1.-smoothstep(.96,1.,fl))*smoothstep(.5,1.1,distance(c,cameraPosition));
        vN=R*normalize(vec3(-petal*q.x*2.2,-petal*q.y*1.4,1.));vP=w;
        float i=h(iP.z*7.3);vC=petal>.5?(i<.4?vec3(1.,.36,.28):i<.7?vec3(.96,.86,.72):i<.88?vec3(1.,.62,.62):vec3(.62,.45,1.)):(i<.25?vec3(1.,.72,.2):i<.5?vec3(.25,.78,.62):i<.75?vec3(1.,.3,.2):vec3(.92,.84,.7));
        gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uFoot,uHouse;varying vec2 vQ;varying vec3 vC,vN,vP;varying float vK;
      void main(){
        if(vK>.5){float y=vQ.y*.5+.5;float w=sin(3.1416*pow(y,.62))*.98;if(abs(vQ.x)>w||y>.96+.0*vQ.x)discard;}
        vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec3 L=normalize(vec3(0.,4.,1.)-vP),V=normalize(cameraPosition-vP);float d=dot(n,L);
        // ince kâğıt: arkadan geçen ışık + kenar parlaması
        float li=max(d,0.)*.9+max(-d,0.)*.55+.22;float sp=pow(max(dot(n,normalize(L+V)),0.),24.)*.5;vec3 c=vC*vC;
        gl_FragColor=vec4(c*(uFoot*li+uHouse+.08)+uFoot*sp*.6,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
