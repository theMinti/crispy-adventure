// Vuruştan vuruşa asılı ışık teli. Dört parça (geçen, sıradaki, sonraki iki) tek geometri; tempo f ekseninde DOĞRUSAL akar. Özgün.
import * as THREE from 'three';
import { PLAY } from '../../core/layout';
import { U } from '../shared/stage';
import { PREMUL } from './marks';
const N = 44, HW = 0.042;
export type PathFn = (f: number, out: { x: number; y: number }) => void;
export class Wire {
  readonly mesh: THREE.Mesh; readonly seg = [0, 1, 2, 3].map(() => new THREE.Vector4()); readonly slot = [-1, -1, -1, -1];
  private pos = new Float32Array(4 * N * 2 * 3); private g = new THREE.BufferGeometry(); private P: THREE.BufferAttribute; private xs = new Float32Array(N); private ys = new Float32Array(N); private t = { x: 0, y: 0 };
  constructor() {
    const s = new Float32Array(4 * N * 2 * 3), ix: number[] = []; for (let k = 0; k < 4; k++) for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) { const v = (k * N + i) * 2 + j; s.set([j * 2 - 1, i / (N - 1), k], v * 3); if (i < N - 1 && j === 0) ix.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
    this.P = new THREE.BufferAttribute(this.pos, 3); this.P.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute('position', this.P); this.g.setAttribute('aS', new THREE.BufferAttribute(s, 3)); this.g.setIndex(ix);
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({
      uniforms: { ...U, uSeg: { value: this.seg } }, side: THREE.DoubleSide, ...PREMUL,
      vertexShader: `attribute vec3 aS;uniform vec4 uSeg[4];varying vec3 vS;varying vec4 vG;void main(){vS=aS;vG=uSeg[int(aS.z+.5)];gl_Position=vG.x<.004?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(position,1.);}`,
      // uSeg: x saydamlık, y kılavuzun yeri f, z telin öne çıkması 0..1
      fragmentShader: `varying vec3 vS;varying vec4 vG;uniform float uBeat;
void main(){float f=vS.y,h=vG.y,d=abs(vS.x)*${HW};float aa=fwidth(vS.x)*${HW};float ends=smoothstep(0.,.05,f)*smoothstep(1.,.95,f);
 float beads=pow(.5+.5*cos(6.28318*(f*8.)),6.);float w=.0050+.0052*beads*mix(.5,1.,vG.z)+.0028*vG.z;
 float behind=smoothstep(h+.004,h-.004,f);float tail=behind*exp(-(h-f)*9.)*vG.z;float ahead=1.-behind;
 float core=clamp((w+.006*tail-d)/aa+.5,0.,1.);
 vec3 c=vec3(1.1,.66,.24)*(.9+1.*beads)*mix(.8,1.15,vG.z)*mix(.22,1.,ahead);c+=vec3(1.9,1.6,1.1)*tail;
 float al=core*mix(.3,1.,max(ahead,tail));float halo=.82*exp(-d*d/(.023*.023))*(1.-core);
 vec4 o=vec4(c*al+vec3(1.,.66,.30)*(.16*ahead*vG.z+.55*tail)*exp(-d/.012),max(al,halo*mix(.4,1.,max(ahead,tail))));
 float edge=smoothstep(1.,.75,abs(vS.x));gl_FragColor=o*(ends*vG.x*edge);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 910;
  }
  build(k: number, path: PathFn) {
    const { xs, ys, t } = this; for (let i = 0; i < N; i++) { path(i / (N - 1), t); xs[i] = t.x; ys[i] = t.y; }
    for (let i = 0; i < N; i++) { const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1); let dx = xs[b] - xs[a], dy = ys[b] - ys[a]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; for (let j = 0; j < 2; j++) { const s = (j * 2 - 1) * HW, o = ((k * N + i) * 2 + j) * 3; this.pos[o] = PLAY.cx + (xs[i] - dy * s) * PLAY.s; this.pos[o + 1] = PLAY.cy + (ys[i] + dx * s) * PLAY.s; this.pos[o + 2] = PLAY.cz; } }
    const o = k * N * 6; this.P.addUpdateRange(o, N * 6); this.P.needsUpdate = true;
  }
  dispose() { this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
