// Işık halesi: yanan lamba, dörtlü, tepe lambası, köz için kameraya dönük toplamalı lekeler. Tek çizim çağrısı. Bu proje için yazıldı.
import * as THREE from 'three';
import { bindEnv, WORLD_PARS_GLSL } from '../shared/worldfx';
const MAX = 96;
export class Glow {
  mesh: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private a: THREE.InstancedBufferAttribute; private c: THREE.InstancedBufferAttribute; private n = 0; private mat: THREE.ShaderMaterial;
  constructor() {
    this.g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); this.g.setIndex([0, 1, 2, 0, 2, 3]); this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); this.a.setUsage(THREE.DynamicDrawUsage); this.c.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute('aP', this.a); this.g.setAttribute('aC', this.c); this.g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: /* glsl */`attribute vec4 aP; attribute vec3 aC; varying vec2 vQ; varying vec3 vC, vW;
void main(){ vQ = position.xy; vC = aC; vec4 v = viewMatrix * vec4(aP.xyz, 1.); v.xy += position.xy * aP.w; v.z += .35; vW = aP.xyz; gl_Position = projectionMatrix * v; }`, fragmentShader: /* glsl */`varying vec2 vQ; varying vec3 vC, vW; ${WORLD_PARS_GLSL}
void main(){ float r = length(vQ); float a = pow(max(1. - r, 0.), 2.6) * .55 + pow(max(1. - r * 3.2, 0.), 2.) * .8; vec3 c = vC * a * mix(.35, 1., siVis(vW)); gl_FragColor = vec4(c, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }); bindEnv(this.mat); this.mesh = new THREE.Mesh(this.g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false; this.mesh.name = 'street-glow';
  }
  begin(): void { this.n = 0; }
  put(x: number, y: number, z: number, r: number, cr: number, cg: number, cb: number): void { if (this.n >= MAX) return; const i = this.n++; this.a.setXYZW(i, x, y, z, r); this.c.setXYZ(i, cr, cg, cb); }
  end(): void { this.mesh.visible = this.n > 0; this.g.instanceCount = this.n; if (this.n) { this.a.needsUpdate = true; this.c.needsUpdate = true; } }
  dispose(): void { this.g.dispose(); this.mat.dispose(); }
}
