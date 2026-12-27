// Baget izi: gerçek zamanlı ışık şeridi, kıvılcım/nota simleri ve uç parlaması. GLSL özgün.
import * as THREE from 'three';
import { U } from '../shared/stage';

const M = 112, SPARKS = 224, S = 6;   // halka: x y z t hız yol
const BLEND = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide } as const;
const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const HASH = /* glsl */`float h1(float n){return fract(sin(n*127.1)*43758.5453);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=i.x+i.y*57.;return mix(mix(h1(a),h1(a+1.),f.x),mix(h1(a+57.),h1(a+58.),f.x),f.y);}`;

export class BatonTrail {
  readonly group = new THREE.Group();
  readonly uni = { uTime: U.uTime, uZone: { value: new THREE.Color(0xffb765) }, uAlpha: { value: 0 }, uTier: { value: new THREE.Vector3() }, uLow: { value: 0 }, uPx: { value: 720 }, uFlash: { value: 0 }, uFlashT: { value: 1 }, uFlashC: { value: new THREE.Color(0xffe9c0) }, uSpeed: { value: 0 } };
  private ring = new Float32Array(M * S); private head = 0; private count = 0; private t = 0; private path = 0;
  private lx = 0; private ly = 0; private lz = 0; private mx = 0; private my = 0; private has = false;
  private pos = new THREE.BufferAttribute(new Float32Array(M * 2 * 3), 3); private tan = new THREE.BufferAttribute(new Float32Array(M * 2 * 3), 3); private dat = new THREE.BufferAttribute(new Float32Array(M * 2 * 3), 3);
  private ribbon: THREE.Mesh; private sPos = new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3); private sVel = new THREE.BufferAttribute(new Float32Array(SPARKS * 4), 4); private sDat = new THREE.BufferAttribute(new Float32Array(SPARKS * 4).fill(-99), 4); private sHead = 0; private seed = 7; private carry = 0;
  private flash: THREE.Mesh; private points: THREE.Points;
  constructor() {
    for (const a of [this.pos, this.tan, this.dat, this.sPos, this.sVel, this.sDat]) a.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', this.pos); g.setAttribute('aTan', this.tan); g.setAttribute('aDat', this.dat);
    const I: number[] = []; for (let i = 0; i < M - 1; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(I);
    this.ribbon = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, uniforms: this.uni, vertexShader: /* glsl */`
      attribute vec3 aTan,aDat;varying vec4 vD;uniform vec3 uTier;
      void main(){ // aTan: yön xy, kenar ±1 ; aDat: yaş 0..1, hız, yol
        float a=aDat.x,sp=aDat.y;float w=(.0045+.017*sp)*(1.+.55*uTier.x+.75*uTier.y+.35*uTier.z);
        w*=smoothstep(0.,.10,a)*.85+.15;w*=pow(1.-a,.55);
        vec3 p=position+vec3(-aTan.y,aTan.x,0.)*aTan.z*w*1.9;vD=vec4(aTan.z*1.9,a,sp,aDat.z);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`, fragmentShader: /* glsl */`
      varying vec4 vD;uniform vec3 uZone,uTier;uniform float uTime,uAlpha,uLow;${HASH}
      float ln(float v,float c,float w){float d=(v-c)/max(w,fwidth(v)*.7);return exp(-d*d);}
      void main(){
        float v=vD.x,a=vD.y,sp=vD.z,s=vD.w;float life=pow(1.-a,1.5);
        // ipek telleri: yol boyunca akan ince parlaklık
        float silk=uLow>.5?.55:.35+.9*vn(vec2(v*5.+3.,s*9.-uTime*.6))*vn(vec2(v*13.,s*3.+7.));
        float core=ln(v,0.,.16)*1.5,body=exp(-v*v*2.2)*silk*.42,halo=exp(-v*v*1.1)*.07;
        // 25+: şerit beş çizgili portreye açılır
        float open=uTier.y*smoothstep(.10,.38,a);float staff=0.;for(int i=-2;i<=2;i++)staff+=ln(v,float(i)*.62*open,.055);
        float I=mix(core+body+halo,staff*.62+body*.55+halo,open);
        // 10+: şeride serpili sim
        float gl=0.;if(uLow<.5){vec2 c=vec2(v*3.2+8.,s*70.);vec2 id=floor(c),f=fract(c)-.5;float r=h1(id.x*13.7+id.y*3.1);float tw=.5+.5*sin(uTime*(9.+20.*r)+r*40.);gl=step(.80,r)*tw*tw*smoothstep(.42,.05,length(f))*uTier.x;}
        vec3 ivory=vec3(1.,.90,.72);vec3 col=mix(ivory,uZone,smoothstep(.06,.62,a));
        col=mix(col,ivory*1.15,core*.35*(1.-a));
        // 50+: kuyrukta sıcak-soğuk salınan ikinci renk
        col=mix(col,mix(uZone.gbr,uZone,.45),uTier.z*.55*smoothstep(.3,.9,a)*(.5+.5*sin(s*11.+uTime*2.)));
        vec3 o=col*I*(.75+1.1*sp)+ivory*gl*1.6;float k=life*uAlpha*smoothstep(.0,.05,a+.02)*smoothstep(1.9,1.35,abs(v));
        gl_FragColor=vec4(o*k,1.);${TAIL}}` }));
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', this.sPos); sg.setAttribute('aVel', this.sVel); sg.setAttribute('aDat', this.sDat);
    this.points = new THREE.Points(sg, new THREE.ShaderMaterial({ ...BLEND, uniforms: this.uni, vertexShader: /* glsl */`
      attribute vec4 aVel,aDat;uniform float uTime,uPx;varying vec4 vS; // aDat: doğum, ömür, boy, tür/renk
      void main(){float t=(uTime-aDat.x),a=t/aDat.y;if(a<0.||a>1.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;vS=vec4(0.);return;}
        float d=(1.-exp(-3.2*t))/3.2;vec3 p=position+aVel.xyz*d;p.y-=.16*t*t;p.x+=sin(t*7.+aVel.w*30.)*.006;
        vec4 m=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=max(2.,aDat.z*uPx*projectionMatrix[1][1]*.5/-m.z);vS=vec4(a,aDat.w,aVel.w,t);}`, fragmentShader: /* glsl */`
      varying vec4 vS;uniform vec3 uZone;
      void main(){vec2 p=gl_PointCoord*2.-1.;p.y=-p.y;float a=vS.x;float I;
        if(vS.y>1.5){ // küçük nota
          float an=(vS.z-.5)*.9;p=mat2(cos(an),-sin(an),sin(an),cos(an))*p*1.1;vec2 h=p-vec2(-.2,-.5);h=mat2(.9,-.42,.42,.9)*h;float hd=length(h*vec2(1.,1.45))-.27;float st=max(abs(p.x-.055)-.045,abs(p.y-.12)-.62);vec2 fl=p-vec2(.23,.5+.0);float fd=max(abs(fl.y+fl.x*1.1)-.12,abs(fl.x)-.2);
          I=smoothstep(.07,-.03,min(hd,min(st,fd)))*1.1*smoothstep(1.,.55,a);
        }else{float r=length(p);float star=exp(-abs(p.x)*9.)*exp(-abs(p.y)*2.6)+exp(-abs(p.y)*9.)*exp(-abs(p.x)*2.6);float tw=.6+.4*sin(vS.w*34.+vS.z*50.);I=(star*1.1+exp(-r*r*30.)*2.)*tw*(1.-a)*smoothstep(1.,.7,r);}
        vec3 c=mix(vec3(1.,.88,.66),uZone,clamp(fract(vS.y)*1.6*smoothstep(0.,.6,a)+step(1.5,vS.y)*.45,0.,1.));gl_FragColor=vec4(c*I*1.7,1.);${TAIL}}` }));
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.ShaderMaterial({ ...BLEND, uniforms: this.uni, vertexShader: 'varying vec2 vP;void main(){vP=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: /* glsl */`
      varying vec2 vP;uniform float uFlash,uFlashT,uAlpha,uTime,uSpeed;uniform vec3 uFlashC,uZone;
      void main(){float r=length(vP);vec2 q=abs(vP);float f=uFlash*exp(-uFlashT*7.5);
        float tip=exp(-r*r*2600.)*2.4+exp(-r*r*330.)*(.32+.25*uSpeed);
        float an=.12;vec2 d=abs(mat2(cos(an),-sin(an),sin(an),cos(an))*vP);float ray=exp(-d.x*95.)*exp(-d.y*(5.+8.*uFlashT))+exp(-d.y*95.)*exp(-d.x*(5.+8.*uFlashT));vec2 e=abs(mat2(.707,-.707,.707,.707)*vP);ray+=.35*(exp(-e.x*120.)*exp(-e.y*13.)+exp(-e.y*120.)*exp(-e.x*13.));
        float rr=.10+.62*(1.-exp(-uFlashT*6.));float ring=exp(-pow((r-rr)*mix(60.,26.,min(1.,uFlashT*3.)),2.))*uFlash*exp(-uFlashT*8.);
        vec3 c=vec3(1.,.92,.76)*tip+uFlashC*(ray*1.5+exp(-r*r*70.)*1.5)*f+mix(uFlashC,uZone,.5)*ring*.22;
        gl_FragColor=vec4(c*uAlpha*smoothstep(1.,.8,r),1.);${TAIL}}` }));
    let o = 40; for (const m of [this.ribbon, this.points, this.flash]) { m.frustumCulled = false; m.renderOrder = o++; this.group.add(m); }
  }
  private rnd(): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  spark(x: number, y: number, z: number, vx: number, vy: number, spread: number, life: number, size: number, kind = 0): void {
    const i = this.sHead; this.sHead = (i + 1) % SPARKS; const a = this.rnd() * 6.2832, r = Math.sqrt(this.rnd()) * spread;
    this.sPos.setXYZ(i, x, y, z); this.sVel.setXYZW(i, vx + Math.cos(a) * r, vy + Math.sin(a) * r, (this.rnd() - 0.3) * spread * 0.4, this.rnd()); this.sDat.setXYZW(i, this.uni.uTime.value, life * (0.6 + this.rnd() * 0.7), size * (0.6 + this.rnd() * 0.8), kind + this.rnd() * 0.99);
    this.sPos.needsUpdate = this.sVel.needsUpdate = this.sDat.needsUpdate = true;
  }
  burst(x: number, y: number, z: number, n: number, power: number, kind = 0): void { for (let i = 0; i < n; i++) this.spark(x, y, z, 0, 0.12 * power, 0.75 * power, 0.75, kind ? 0.034 : 0.026, kind); }
  hit(strength: number, color: THREE.Color): void { this.uni.uFlash.value = strength; this.uni.uFlashT.value = 0; this.uni.uFlashC.value.copy(color); }
  private put(x: number, y: number, z: number, t: number, sp: number): void {
    const p = this.ring; if (this.count) { const l = ((this.head + M - 1) % M) * S; this.path += Math.hypot(x - p[l], y - p[l + 1]); }
    const o = this.head * S; p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = t; p[o + 4] = sp; p[o + 5] = this.path; this.head = (this.head + 1) % M; this.count = Math.min(M, this.count + 1);
  }
  /** life: iz ömrü (sn) */
  update(x: number, y: number, z: number, dt: number, life: number, sparkRate: number, notes: boolean): void {
    this.t += dt; const u = this.uni; u.uFlashT.value += dt; this.flash.position.set(x, y, z + 0.012);
    if (!this.has) { this.lx = x; this.ly = y; this.lz = z; this.mx = this.my = 0; this.has = true; }
    if (dt > 0) {
      const dx = x - this.lx, dy = y - this.ly, d = Math.hypot(dx, dy);
      if (d > 0.7) { this.count = 0; this.mx = this.my = 0; }            // sıçrama: izi kopar
      const sp = Math.min(1, d / dt / 2.6); u.uSpeed.value += (sp - u.uSpeed.value) * Math.min(1, dt * 18); const n = Math.max(1, Math.min(7, Math.ceil(d / 0.018))); const s0 = this.count ? this.ring[((this.head + M - 1) % M) * S + 4] : sp;
      for (let i = 1; i <= n; i++) { const k = i / n, k2 = k * k, k3 = k2 * k; const h10 = k3 - 2 * k2 + k, h01 = -2 * k3 + 3 * k2, h11 = k3 - k2; this.put(this.lx + h01 * dx + h10 * this.mx + h11 * dx, this.ly + h01 * dy + h10 * this.my + h11 * dy, this.lz + (z - this.lz) * k, this.t - dt * (1 - k), s0 + (sp - s0) * k * 0.6); }
      this.carry += sparkRate * d / 0.1 * u.uAlpha.value; while (this.carry >= 1) { this.carry -= 1; const k = this.rnd(); this.spark(this.lx + dx * k, this.ly + dy * k, z, dx / dt * 0.10, dy / dt * 0.10, 0.10, 0.7, notes && this.rnd() < 0.16 ? 0.034 : 0.015, 0); if (notes && this.rnd() < 0.14) this.spark(x, y, z, dx / dt * 0.08, 0.10, 0.12, 1.0, 0.036, 2); }
      this.mx = dx; this.my = dy; this.lx = x; this.ly = y; this.lz = z;
    }
    const P = this.pos.array as Float32Array, T = this.tan.array as Float32Array, D = this.dat.array as Float32Array, R = this.ring; let v = 0, tx = 0, ty = 1;
    for (let i = 0; i < this.count; i++) {
      const o = ((this.head + M * 2 - 1 - i) % M) * S, a = Math.min(1, (this.t - R[o + 3]) / life); const n = i + 1 < this.count ? ((this.head + M * 2 - 2 - i) % M) * S : o, b = i ? ((this.head + M * 2 - i) % M) * S : o; const ex = R[b] - R[n], ey = R[b + 1] - R[n + 1], l = Math.hypot(ex, ey); if (l > 1e-5) { tx = ex / l; ty = ey / l; }
      for (let s = -1; s <= 1; s += 2) { P[v] = R[o]; P[v + 1] = R[o + 1]; P[v + 2] = R[o + 2]; T[v] = tx; T[v + 1] = ty; T[v + 2] = s; D[v] = a; D[v + 1] = R[o + 4]; D[v + 2] = R[o + 5]; v += 3; }
      if (a >= 1) { this.count = i + 1; break; }
    }
    this.ribbon.geometry.setDrawRange(0, Math.max(0, this.count - 1) * 6); this.pos.needsUpdate = this.tan.needsUpdate = this.dat.needsUpdate = true;
  }
  dispose(): void { for (const m of [this.ribbon, this.points, this.flash]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }
}
