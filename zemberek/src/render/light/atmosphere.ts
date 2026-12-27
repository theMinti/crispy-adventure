// Hacimsel ışın konileri + havada süzülen toz/altın sim. Özgün kod.
// Işın-koni kesişimi: standart ikinci derece çözüm, kendi yazımım. `j` titremesi: three.js shadowmap parçasındaki interleavedGradientNoise (MIT).
import * as THREE from 'three';
import { U } from '../shared/stage';
import { ATMOS } from './state';

export const BEAMS = 9;                                   // 0 ana, 1-2 çapraz, 3 avize, 4-7 bölge, 8 dekordan ters ışık
export interface Beam { p: THREE.Vector3; d: THREE.Vector3; len: number; tan: number; col: THREE.Color; }

function noise3D(): THREE.Data3DTexture {                 // 32³ döşenebilir değer gürültüsü, 2 oktav
  const N = 32, d = new Uint8Array(N * N * N); let s = 7; const R = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const grid = (n: number) => { const g = new Float32Array(n * n * n); for (let i = 0; i < g.length; i++) g[i] = R(); return (x: number, y: number, z: number) => { const f = (v: number) => { const i = Math.floor(v), t = v - i; return [i % n, (i + 1) % n, t * t * (3 - 2 * t)]; }; const [x0, x1, u] = f(x), [y0, y1, v] = f(y), [z0, z1, w] = f(z), at = (a: number, b: number, c: number) => g[a + n * (b + n * c)], l = (a: number, b: number, t: number) => a + (b - a) * t; return l(l(l(at(x0, y0, z0), at(x1, y0, z0), u), l(at(x0, y1, z0), at(x1, y1, z0), u), v), l(l(at(x0, y0, z1), at(x1, y0, z1), u), l(at(x0, y1, z1), at(x1, y1, z1), u), v), w); }; };
  const a = grid(4), b = grid(8); for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) d[i++] = 255 * (a(x / 8, y / 8, z / 8) * .62 + b(x / 4, y / 4, z / 4) * .38);
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RedFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

/** Tek çizim çağrısı: her örnek bir koni vekili, parça gölgelendirici koni içindeki yolu derinliğe kadar tümler (yüzeyde yumuşak biter). */
export class Beams {
  readonly mesh: THREE.InstancedMesh; readonly list: Beam[] = [];
  private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private c: THREE.InstancedBufferAttribute;
  readonly p4 = Array.from({ length: BEAMS }, () => new THREE.Vector4()); readonly d4 = Array.from({ length: BEAMS }, () => new THREE.Vector4()); readonly c3 = Array.from({ length: BEAMS }, () => new THREE.Vector3());
  constructor() {
    const g = new THREE.CylinderGeometry(1, 0, 1, 20, 1); g.translate(0, .5, 0); g.rotateX(Math.PI / 2);       // tepe orijinde, +Z boyunca, yarıçap 1
    const at = (n: number) => { const x = new THREE.InstancedBufferAttribute(new Float32Array(BEAMS * n), n); x.setUsage(THREE.DynamicDrawUsage); return x; };
    g.setAttribute('iA', this.a = at(4)); g.setAttribute('iB', this.b = at(4)); g.setAttribute('iC', this.c = at(3));
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending, toneMapped: false,
      uniforms: { tDepth: ATMOS.depth, uFwd: ATMOS.camZ, uNF: ATMOS.nearFar, uRes: ATMOS.res, uTime: U.uTime, tNoise: { value: noise3D() } },
      vertexShader: /* glsl */`
        attribute vec4 iA,iB;attribute vec3 iC;varying vec3 vW;flat varying vec4 vA,vB;flat varying vec3 vC;
        void main(){vA=iA;vB=iB;vC=iC;vec3 d=iB.xyz,u=normalize(cross(abs(d.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.),d)),v=cross(d,u);float h=position.z*iA.w,r=iA.w*iB.w*1.02;
          vW=iA.xyz+d*h+(u*position.x+v*position.y)*r;gl_Position=dot(iC,iC)<1e-6?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(vW,1.);}`,
      fragmentShader: /* glsl */`
        precision highp sampler3D;uniform highp sampler2D tDepth;uniform sampler3D tNoise;uniform vec3 uFwd;uniform vec2 uNF,uRes;uniform float uTime;
        varying vec3 vW;flat varying vec4 vA,vB;flat varying vec3 vC;
        void main(){
          vec3 ro=cameraPosition,rd=vW-ro;float t1=length(rd);rd/=t1;
          vec3 co=ro-vA.xyz,D=vB.xyz;float L=vA.w,T=vB.w,c2=1./(1.+T*T),dv=dot(rd,D),cv=dot(co,D);
          // giriş noktası: içerideysek 0, değilsek koni yüzü ya da taban kapağı
          float t0=0.,rr=dot(co,co)-cv*cv;
          if(!(cv>0.&&cv<L&&rr<cv*cv*T*T)){
            t0=1e5;float a=dv*dv-c2,b=dv*cv-dot(rd,co)*c2,c=cv*cv-dot(co,co)*c2,q=b*b-a*c;
            if(q>0.){q=sqrt(q);float s0=(-b-q)/a,s1=(-b+q)/a,h0=cv+s0*dv,h1=cv+s1*dv;if(s0>0.&&h0>0.&&h0<L)t0=min(t0,s0);if(s1>0.&&h1>0.&&h1<L)t0=min(t0,s1);}
            float tc=(L-cv)/dv;if(tc>0.){vec3 k=co+rd*tc-D*L;if(dot(k,k)<L*L*T*T)t0=min(t0,tc);}
          }
          float z=texture2D(tDepth,gl_FragCoord.xy/uRes).x;float lin=uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));t1=min(t1,lin/max(.05,dot(rd,uFwd)));
          float seg=t1-t0;if(seg<=0.)discard;
          float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),sum=0.;
          for(int i=0;i<STEPS;i++){float t=t0+seg*(float(i)+.5+(j-.5)*.6)/float(STEPS);vec3 p=co+rd*t;float h=dot(p,D);float r2=max(0.,dot(p,p)-h*h)/max(1e-4,h*h*T*T);
            float w=max(0.,1.-r2);w*=w;float n=texture(tNoise,(p+vA.xyz)*vec3(.075,.11,.075)+vec3(uTime*.011,-uTime*.017,uTime*.008)).r;
            sum+=w*(.45+1.35*n*n)*smoothstep(0.,.14,h/L)*pow(1.-clamp(h/L,0.,1.),1.4)*(1.+2./(1.+h*h*.4));}
          float phase=.72+.9*pow(max(0.,-dv),3.);           // ışık bize dönükse parlar
          gl_FragColor=vec4(vC*sum/float(STEPS)*seg*phase*.035*smoothstep(.0,1.2,t1),1.);
        }`,
    });
    m.defines = { STEPS: 7 };
    this.mesh = new THREE.InstancedMesh(g, m, BEAMS); this.mesh.frustumCulled = false; ATMOS.scene.add(this.mesh);
    for (let i = 0; i < BEAMS; i++) this.list.push({ p: new THREE.Vector3(), d: new THREE.Vector3(0, -1, 0), len: 10, tan: .2, col: new THREE.Color(0) });
  }
  sync(): void {
    const A = this.a.array as Float32Array, B = this.b.array as Float32Array, C = this.c.array as Float32Array;
    for (let i = 0; i < BEAMS; i++) {
      const b = this.list[i], k = i * 4; A[k] = b.p.x; A[k + 1] = b.p.y; A[k + 2] = b.p.z; A[k + 3] = b.len; B[k] = b.d.x; B[k + 1] = b.d.y; B[k + 2] = b.d.z; B[k + 3] = b.tan; C[i * 3] = b.col.r; C[i * 3 + 1] = b.col.g; C[i * 3 + 2] = b.col.b;
      this.p4[i].set(b.p.x, b.p.y, b.p.z, b.len); this.d4[i].set(b.d.x, b.d.y, b.d.z, b.tan); this.c3[i].set(b.col.r, b.col.g, b.col.b);
    }
    this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
  }
  dispose(): void { ATMOS.scene.remove(this.mesh); (this.mesh.material as THREE.ShaderMaterial).uniforms.tNoise.value.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.geometry.dispose(); this.mesh.dispose(); }
}

/** Toz ve altın sim: konum tümüyle köşe gölgelendiricide, ışınların içinde parlar. */
export class Dust {
  readonly points: THREE.Points; readonly u = { uPx: { value: 700 }, uAmb: { value: new THREE.Color() }, uGold: { value: 0 }, uCalm: { value: 0 } };
  constructor(beams: Beams) {
    const N = 1500, g = new THREE.BufferGeometry(), p = new Float32Array(N * 3), r = new Float32Array(N * 4); let s = 11; const R = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < N; i++) { p[i * 3] = R(); p[i * 3 + 1] = R(); p[i * 3 + 2] = R(); for (let k = 0; k < 4; k++) r[i * 4 + k] = R(); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aR', new THREE.BufferAttribute(r, 4));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { ...this.u, uTime: U.uTime, uEnergy: U.uEnergy, uP: { value: beams.p4 }, uD: { value: beams.d4 }, uC: { value: beams.c3 } },
      vertexShader: /* glsl */`
        attribute vec4 aR;uniform float uTime,uPx,uGold,uCalm;uniform vec3 uAmb,uEnergy;uniform vec4 uP[${BEAMS}],uD[${BEAMS}];uniform vec3 uC[${BEAMS}];varying vec3 vC;
        void main(){float t=uTime;vec3 q=position;q.y=fract(q.y-t*(.004+.006*aR.x));q.x=fract(q.x+t*.0022*(aR.y-.3));
          vec3 w=vec3((q.x-.5)*19.,.25+q.y*8.6,-11.8+q.z*10.);
          w+=vec3(sin(t*.31+aR.x*40.+w.y*.7),.5*sin(t*.23+aR.y*40.+w.x*.6),cos(t*.27+aR.z*40.+w.y*.5))*(.28+.25*uEnergy.y);
          vec3 L=uAmb;for(int i=0;i<${BEAMS};i++){vec3 e=w-uP[i].xyz;float h=dot(e,uD[i].xyz);float r2=max(0.,dot(e,e)-h*h)/max(.01,h*h*uD[i].w*uD[i].w);L+=uC[i]*max(0.,1.-r2)*step(0.,h)*(1.-clamp(h/uP[i].w,0.,1.));}
          float gold=step(.62,aR.w);float sp=pow(.5+.5*sin(t*(1.2+2.6*aR.z)*mix(1.,.35,uCalm)+aR.x*50.),mix(26.,8.,uCalm));
          vec3 c=mix(vec3(1.,.93,.82)*.55,vec3(1.,.68,.26)*(.35+sp*(7.+16.*uGold)),gold);
          vec4 mv=viewMatrix*vec4(w,1.);float d=-mv.z;gl_Position=projectionMatrix*mv;float sz=mix(.011,.017,gold)*(.6+.8*aR.y)*uPx/max(.1,d);
          float px=clamp(sz,1.4,9.);vC=L*c*min(1.,sz*sz/(px*px))*smoothstep(1.7,3.2,d)*smoothstep(0.,.08,q.y)*smoothstep(1.,.9,q.y);gl_PointSize=px;}`,
      fragmentShader: /* glsl */`varying vec3 vC;void main(){vec2 p=gl_PointCoord*2.-1.;float a=max(0.,1.-dot(p,p));gl_FragColor=vec4(vC*a*a,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.renderOrder = 5;
  }
  setCount(n: number): void { this.points.geometry.setDrawRange(0, n); }
  dispose(): void { this.points.removeFromParent(); this.points.geometry.dispose(); (this.points.material as THREE.Material).dispose(); }
}
