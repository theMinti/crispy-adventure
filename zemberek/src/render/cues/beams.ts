// Giriş verilecek müzisyenlerin üstüne inen ışık sütunu + yer halkası (tek örneklenmiş çizim) ve kombo dalgası. Özgün.
import * as THREE from 'three';
import { SEATS, ZONES, ZONE_OF } from '../../core/layout';
import { SECTIONS } from '../../core/types';
import { U } from '../shared/stage';
const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide } as const;
export class Beams {
  readonly mesh: THREE.Mesh; readonly level = new Float32Array(16); readonly close = new Float32Array(16);
  constructor() {
    const g = new THREE.InstancedBufferGeometry(); // köşe: x,y ∈ -1..1, z = 0 sütun / 1 halka
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1]), 3)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    const s = new Float32Array(SEATS.length * 4), c = new Float32Array(SEATS.length * 3), k = new THREE.Color(); SEATS.forEach((p, i) => { s.set([p.x, p.y, p.z, SECTIONS.indexOf(p.section)], i * 4); k.set(ZONES[ZONE_OF[p.section]].color); c.set([k.r, k.g, k.b], i * 3); });
    g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(c, 3)); g.instanceCount = SEATS.length;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...U, uL: { value: this.level }, uN: { value: this.close } }, ...ADD,
      vertexShader: /* glsl */`attribute vec4 aS;attribute vec3 aC;uniform float uL[16],uN[16];varying vec3 vP;varying vec3 vC;varying float vL,vN;
void main(){int k=int(aS.w+.5);vL=uL[k];vN=uN[k];vP=position;vC=aC;if(vL<.004){gl_Position=vec4(2.,2.,2.,1.);return;}
 vec3 w=aS.xyz;if(position.z<.5){vec3 d=cameraPosition-w;vec2 r=normalize(vec2(d.z,-d.x));float top=position.y*.5+.5;w.xz+=r*position.x*mix(.46,.17,top);w.y+=.02+top*3.4;w+=normalize(vec3(d.x,0.,d.z))*.12;}
 else{w.xz+=position.xy*.72;w.y+=.035;}
 gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: /* glsl */`varying vec3 vP;varying vec3 vC;varying float vL,vN;uniform float uTime;
void main(){vec3 c;if(vP.z<.5){float y=vP.y*.5+.5;float a=pow(max(0.,1.-vP.x*vP.x),1.6)*smoothstep(1.,.25,y)*smoothstep(0.,.10,y);a*=.86+.14*sin(vP.x*9.+uTime*.9);c=vC*vC*a*.42;}
 else{float r=length(vP.xy);float R=mix(.95,.48,vN);float d=abs(r-R);float f=smoothstep(.035,.012,d)+.35*exp(-d*14.);f+=.16*smoothstep(.55,0.,r);c=vC*vC*f*1.1*smoothstep(1.,.95,r);}
 gl_FragColor=vec4(c*vL,0.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 60; this.mesh.visible = false;
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
/** Kombo eşiğinde kürsüden sahne arkasına yayılan tek ışık dalgası */
export class Wave {
  readonly mesh: THREE.Mesh; private t0 = -99; private p = new THREE.Vector4(); private c = new THREE.Color();
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 96, 1, true), new THREE.ShaderMaterial({
      uniforms: { ...U, uW: { value: this.p }, uCol: { value: this.c } }, ...ADD,
      vertexShader: `uniform vec4 uW;varying vec2 vP;varying float vA;void main(){vP=uv;vA=atan(position.x,position.z);float h=position.y+.5;vec3 w=vec3(position.x*(uW.x-h*.5),.05+h*uW.y,position.z*(uW.x-h*.5));gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: `uniform vec4 uW;uniform vec3 uCol;varying vec2 vP;varying float vA;void main(){float y=vP.y;float f=exp(-y*5.)+.9*smoothstep(.035,.0,abs(y-.05));float st=.72+.28*sin(vA*70.+sin(vA*23.)*3.);f+=uW.w*.35*smoothstep(.02,.0,abs(y-.30+.06*sin(vA*14.)))+max(0.,uW.w-1.)*.3*smoothstep(.02,.0,abs(y-.48+.06*cos(vA*14.)));gl_FragColor=vec4(uCol*f*st*uW.z*smoothstep(1.,.7,y),0.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 61; this.mesh.visible = false;
  }
  fire(t: number, tier: number) { this.t0 = t; this.p.w = tier; this.c.setRGB(1, .72, .34); }
  update(t: number, calm: boolean) { const u = (t - this.t0) / 1.9; this.mesh.visible = u >= 0 && u < 1; if (!this.mesh.visible) return; const e = 1 - (1 - u) ** 2; this.p.x = 1.8 + e * 11; this.p.y = 1.1 + e * 2.2; this.p.z = (calm ? .4 : 1) * Math.min(1, u * 8) * (1 - u) ** 1.2 * 1.3; }
  reset() { this.t0 = -99; }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
