// Salonun lamba listesi: emissive küreler + tek çağrıda parıltı noktaları (Points). Işık modülü yerleri buradan okuyabilir.
import * as THREE from 'three';
import { HU } from './material';
export interface Lamp { x: number; y: number; z: number; /** parıltı çapı (m) */ size: number; k: number }
/** Dekorun önünde değil; init sırasında dolar */
export const LAMPS: Lamp[] = [];
export const CHANDELIERS: { x: number; y: number; z: number; s: number; top: number }[] = [
  { x: 0, y: 8.5, z: -4.6, s: 1, top: 11.4 },       // orkestra üstü
  { x: 0, y: 8.7, z: 13.5, s: 1.3, top: 14.7 },     // salon kubbesi
];
export function glowPoints(): THREE.Points {
  const n = LAMPS.length, p = new Float32Array(n * 3), a = new Float32Array(n * 3); LAMPS.forEach((l, i) => { p.set([l.x, l.y, l.z], i * 3); a.set([l.size, l.k, (i * .618) % 1], i * 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aG', new THREE.BufferAttribute(a, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uHouse: HU.uHouse, uLamp: HU.uLamp, uRes: { value: 720 } },
    vertexShader: /* glsl */`attribute vec3 aG;uniform float uHouse,uLamp,uRes;varying float vK;void main(){vec4 v=modelViewMatrix*vec4(position,1.);v.xyz*=1.-min(.18,.18/max(.2,-v.z));gl_Position=projectionMatrix*v;gl_PointSize=clamp(aG.x*uRes*.5*projectionMatrix[1][1]/max(.3,-v.z),2.,420.);vK=aG.y*uLamp*(position.z>2.6?uHouse:1.);}`,
    fragmentShader: /* glsl */`varying float vK;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;float c=exp(-r*r*70.)*2.2+exp(-r*r*9.)*.22+pow(1.-r,3.)*.05;gl_FragColor=vec4(vec3(1.,.66,.33)*c*vK,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 5; o.onBeforeRender = r => { m.uniforms.uRes.value = r.getRenderTarget()?.height ?? r.domElement.height; }; return o;
}
