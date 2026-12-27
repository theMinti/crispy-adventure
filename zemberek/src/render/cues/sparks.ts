// Değerlendirme parçacıkları: tek GPU havuzu, konum bütünüyle köşe shader'ında (doğum + hız + sürüklenme + yerçekimi). Özgün.
import * as THREE from 'three';
import { PLAY } from '../../core/layout';
import { U } from '../shared/stage';
import { PREMUL } from './marks';
export const S = { spark: 0, gear: 1, shard: 2, smoke: 3, glint: 4 };
const MAX = 640, STRIDE = 16;
export class Sparks {
  readonly mesh: THREE.Mesh; private a = new Float32Array(MAX * STRIDE); private buf: THREE.InstancedInterleavedBuffer; private g = new THREE.InstancedBufferGeometry(); private head = 0; private from = -1; private count = 0; private alive = -1; private rng = 7;
  constructor() {
    for (let i = 0; i < MAX; i++) this.a[i * STRIDE + 3] = -99;
    this.g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); this.g.setIndex([0, 1, 2, 0, 2, 3]); this.buf = new THREE.InstancedInterleavedBuffer(this.a, STRIDE, 1); this.buf.setUsage(THREE.DynamicDrawUsage);
    ['aP', 'aV', 'aK', 'aC'].forEach((k, i) => this.g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4))); this.g.instanceCount = MAX;
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({
      uniforms: { ...U }, side: THREE.DoubleSide, ...PREMUL,
      vertexShader: /* glsl */`attribute vec4 aP,aV,aK,aC;uniform float uTime;varying vec2 vP;flat varying vec4 vK;flat varying vec3 vC;varying float vA;
void main(){float t=uTime-aP.w,L=aV.w;if(t<0.||t>L){gl_Position=vec4(2.,2.,2.,1.);return;}
 int k=int(aK.x+.5);float u=t/L;float dr=k==3?2.2:k==0?3.6:1.5;float e=exp(-dr*t);vec3 v=aV.xyz*e;vec3 p=aP.xyz+aV.xyz*(1.-e)/dr;p.y-=aC.w*.5*t*t;v.y-=aC.w*t;
 vec2 q=position.xy;float s=aK.y;vP=q;vK=vec4(aK.x,aK.z,u,t);vC=aC.rgb;vA=1.;
 if(k==0){float sp=length(v.xy);vec2 d=sp>1e-3?v.xy/sp:vec2(1.,0.);vec2 l=q*vec2(s+sp*.030,s*.55)*(1.-u*.6);q=d*l.x+vec2(-d.y,d.x)*l.y;vA=1.-u*u;}
 else if(k==3){s*=.5+1.6*sqrt(u);float a=aK.z*6.28+aK.w*t;q=mat2(cos(a),sin(a),-sin(a),cos(a))*q*s;vA=smoothstep(0.,.12,u)*(1.-u);}
 else if(k==4){s*=sin(3.1416*min(1.,u*1.05+.02));float a=aK.w*t;q=mat2(cos(a),sin(a),-sin(a),cos(a))*q*s;}
 else {float a=aK.z*6.28+aK.w*t,b=aK.z*17.+aK.w*.8*t;q*=s;q.x*=.25+.75*abs(cos(b));q=mat2(cos(a),sin(a),-sin(a),cos(a))*q;vA=1.-smoothstep(.65,1.,u);vK.w=.5+.5*sin(b*2.);}
 p.xy+=q;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: /* glsl */`varying vec2 vP;flat varying vec4 vK;flat varying vec3 vC;varying float vA;
float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*4375.85);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){int k=int(vK.x+.5);float r=length(vP),px=fwidth(vP.y)+1e-4;vec4 o=vec4(0.);
 if(k==0){float d=length(vec2(max(abs(vP.x)-.4,0.)/.6,vP.y));float a=smoothstep(1.,.15,d);o=vec4(vC*a*(1.+smoothstep(.0,.9,vP.x)),a*.35);}
 else if(k==1){float a=atan(vP.y,vP.x);float R=.78+.20*smoothstep(-.3,.3,cos(a*9.));float d=max(r-R,.30-r);float c=clamp(.5-d/px,0.,1.);float sh=.35+.9*vK.w+.35*vP.y;sh*=mix(.6,1.,smoothstep(.36,.42,r))*mix(1.,.7,step(.62,r)*step(r,.70));float b=clamp(.5-(d-.16)/px*.5,0.,1.);o=vec4(vC*sh*c,max(c,b*.45));}
 else if(k==2){vec2 q=vP;float s1=vK.y;float d=max(max(dot(q,normalize(vec2(1.,.35+s1))),dot(q,normalize(vec2(-.8,.75)))),dot(q,normalize(vec2(.1-s1*.4,-1.))))-.42;float c=clamp(.5-d/px,0.,1.);float ed=smoothstep(.16,.0,-d);o=vec4(vC*(.18+1.3*ed+1.2*smoothstep(.75,1.,vK.w))*c,c*.55);}
 else if(k==3){float m=n(vP*2.3+vK.y*30.)*.6+n(vP*5.+vK.y*60.-vK.w*.6)*.4;float a=smoothstep(1.,.15,r+.5*(m-.5))*(.30+.6*m);o=vec4(vC*a*(.55+.45*m),a);}
 else {vec2 q=abs(vP);float st=.045/(q.x*q.y*14.+.06)*smoothstep(1.,.2,r)-.05;float a=clamp(st+smoothstep(.22,.0,r),0.,1.);o=vec4(vC*a,a*.25);}
 o*=vA;if(o.a+o.r+o.g+o.b<.004)discard;gl_FragColor=o;
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 930; this.mesh.visible = false;
  }
  rnd() { this.rng = (Math.imul(this.rng, 1664525) + 1013904223) >>> 0; return this.rng / 4294967296; }
  /** x,y oyun düzlemi; hız dünya m/sn; size m */
  put(k: number, t: number, x: number, y: number, vx: number, vy: number, vz: number, life: number, size: number, spin: number, c: THREE.Color, gain: number, grav: number) {
    const i = this.head; this.head = (i + 1) % MAX; if (this.from < 0) this.from = i; this.count++; let o = i * STRIDE; const a = this.a;
    a[o++] = PLAY.cx + x * PLAY.s; a[o++] = PLAY.cy + y * PLAY.s; a[o++] = PLAY.cz; a[o++] = t; a[o++] = vx; a[o++] = vy; a[o++] = vz; a[o++] = life; a[o++] = k; a[o++] = size; a[o++] = this.rnd(); a[o++] = spin; a[o++] = c.r * gain; a[o++] = c.g * gain; a[o++] = c.b * gain; a[o++] = grav; this.alive = Math.max(this.alive, t + life);
  }
  update(t: number) {
    this.mesh.visible = t < this.alive; if (this.from < 0) return;
    if (this.from + this.count <= MAX) this.buf.addUpdateRange(this.from * STRIDE, this.count * STRIDE); else this.buf.addUpdateRange(0, MAX * STRIDE); this.buf.needsUpdate = true; this.from = -1; this.count = 0;
  }
  reset() { for (let i = 0; i < MAX; i++) this.a[i * STRIDE + 3] = -99; this.from = 0; this.count = MAX; this.head = 0; this.alive = -1; }
  dispose() { this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
