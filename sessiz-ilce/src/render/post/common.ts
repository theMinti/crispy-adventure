// Son işlem GLSL'lerinin ortak parçaları. Kaynakların tam listesi: docs/credits/post.md
import * as THREE from 'three';

export const FS_VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }';

export const COMMON = /* glsl */`
#define sat(x) clamp(x, 0., 1.)
float lumi(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
// hash12 / hash22: Dave Hoskins, "Hash without Sine" https://www.shadertoy.com/view/4djSRW — MIT (lisans bildirimi lygia generative/random.glsl içinden doğrulandı)
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float ign(vec2 c){ return fract(52.9829189 * fract(dot(floor(c), vec2(.06711056, .00583715)))); } // Jimenez 2014 formülü
`;

/** Tam ekran üçgen geçişi: aynı üçgeni ve kamerayı bütün geçişler paylaşır. */
export class Quad {
  private tri: THREE.Mesh; private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  constructor(private r: THREE.WebGLRenderer) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false; }
  draw(m: THREE.Material, rt: THREE.WebGLRenderTarget | null): void { this.tri.material = m; this.r.setRenderTarget(rt); this.r.render(this.tri, this.cam); }
  dispose(): void { this.tri.geometry.dispose(); }
}
export const fsMat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, defines: Record<string, any> = {}) =>
  new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
export const f = (value: number) => ({ value });
export const tex = (): THREE.IUniform => ({ value: null });
