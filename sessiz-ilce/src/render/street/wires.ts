// Elektrik telleri: komşu direkleri bağlar, direklerin travers yönünü hatta çevirir, evlere tekil hat indirir.
// Tel, ekrana dönük şerittir; uzakta en az ~1 piksel genişler ve incelen kısmı alfa ile dengelenir (titreme olmasın). Bu proje için yazıldı.
import * as THREE from 'three';
import type { World } from '../../core/types';
import { bindEnv, WORLD_PARS_GLSL } from '../shared/worldfx';
import { CAM_D } from '../shared/env';
import { POLE_WIRES } from './road';

export interface Pole { id: number; x: number; z: number; yaw: number; links: number[] }
/** Direk ağı: en yakın çiftlerden başlayarak, derece ≤2 ve dönüş ≤~75° koşuluyla bağla. */
export function poleNetwork(P: Pole[], max = 46): [number, number][] {
  const c: [number, number, number][] = [], out: [number, number][] = []; for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const d = Math.hypot(P[i].x - P[j].x, P[i].z - P[j].z); if (d < max && d > 3) c.push([d, i, j]); } c.sort((a, b) => a[0] - b[0]);
  const dir = (a: number, b: number) => Math.atan2(P[b].z - P[a].z, P[b].x - P[a].x), ok = (a: number, b: number) => { if (P[a].links.length >= 2) return false; for (const l of P[a].links) if (Math.cos(dir(a, l) - dir(a, b)) > -.25) return false; return true; };
  for (const [, i, j] of c) if (ok(i, j) && ok(j, i)) { P[i].links.push(j); P[j].links.push(i); out.push([i, j]); }
  for (let i = 0; i < P.length; i++) { const l = P[i].links; if (l.length === 1) P[i].yaw = dir(i, l[0]); else if (l.length === 2) { const a = dir(i, l[0]), b = dir(i, l[1]) + Math.PI; P[i].yaw = Math.atan2(Math.sin(a) + Math.sin(b), Math.cos(a) + Math.cos(b)); } } return out;
}
export class Wires {
  mesh: THREE.Mesh; private mat: THREE.ShaderMaterial;
  constructor(world: World, P: Pole[], spans: [number, number][]) {
    const pos: number[] = [], tan: number[] = [], dat: number[] = [], idx: number[] = []; const SEG = 12;
    const wire = (a: THREE.Vector3, b: THREE.Vector3, sag: number, r: number, ph: number) => { const d = b.clone().sub(a), base = pos.length / 3; for (let i = 0; i <= SEG; i++) { const t = i / SEG, s = 4 * t * (1 - t); for (const e of [-1, 1]) { pos.push(a.x + d.x * t, a.y + d.y * t - sag * s, a.z + d.z * t); tan.push(d.x, d.y - sag * 4 * (1 - 2 * t), d.z); dat.push(e, s * sag, r, ph); } if (i) { const q = base + i * 2; idx.push(q - 2, q - 1, q, q, q - 1, q + 1); } } };
    const at = (p: Pole, k: number, flip: boolean) => { const w = POLE_WIRES[k], c = Math.cos(p.yaw), s = Math.sin(p.yaw), z = flip ? -w[2] : w[2], x = w[2] ? .1 : 0; return new THREE.Vector3(p.x + x * c - z * s, w[1], p.z + x * s + z * c); };
    for (const [i, j] of spans) { const A = P[i], B = P[j], L = Math.hypot(A.x - B.x, A.z - B.z), flip = Math.cos(A.yaw - B.yaw) < 0; for (let k = 0; k < POLE_WIRES.length; k++) wire(at(A, k, false), at(B, k, flip), L * (k === 5 ? .038 : .022 + (k % 3) * .004), k === 5 ? .02 : .011, i * 1.7 + k); }
    for (const b of world.buildings) { if (!b || b.type === 'shed' || b.type === 'barn') continue; let best = 17, bp: Pole | null = null, bx = 0, bz = 0; for (const p of P) { const x = Math.max(b.x0, Math.min(b.x1, p.x)), z = Math.max(b.z0, Math.min(b.z1, p.z)), d = Math.hypot(x - p.x, z - p.z); if (d < best && d > 1) { best = d; bp = p; bx = x; bz = z; } } if (bp) wire(at(bp, 5, false), new THREE.Vector3(bx, Math.min(5.8, b.wallH * b.storeys - .25), bz), best * .05, .014, b.id); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aTan', new THREE.Float32BufferAttribute(tan, 3)); g.setAttribute('aDat', new THREE.Float32BufferAttribute(dat, 4)); g.setIndex(idx); if (!pos.length) g.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uPx: { value: .001 } }, vertexShader: /* glsl */`
attribute vec3 aTan; attribute vec4 aDat; uniform float uPx, uTime; uniform vec3 uWind; varying vec3 vW; varying float vA;
void main(){ vec3 p = position; float g = sin(uTime * 1.3 + aDat.w + p.x * .05) + .5 * sin(uTime * 2.9 + aDat.w * 2.3 + p.z * .08); p += vec3(uWind.x, .12, uWind.y) * aDat.y * uWind.z * .35 * (.6 + g * .5);
  vec3 v = cameraPosition - p; float d = length(v), r = max(aDat.z, d * uPx * .62); vA = clamp(aDat.z / r, .22, 1.); p += normalize(cross(aTan, v)) * r * aDat.x; vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`, fragmentShader: /* glsl */`
varying vec3 vW; varying float vA; ${WORLD_PARS_GLSL}
void main(){ vec3 c = vec3(.012) + (uSkyColor * .035 + uSunColor * .012) * (1. - uNight * .6); c = siFow(siHaze(c, vW, cameraPosition), vW); gl_FragColor = vec4(c, vA * .9);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
    bindEnv(this.mat); this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.name = 'street-wires'; const sz = new THREE.Vector2();
    this.mesh.onBeforeRender = (r, _s, cam) => { r.getDrawingBufferSize(sz); this.mat.uniforms.uPx.value = 2 / (cam.projectionMatrix.elements[5] * sz.y) / CAM_D; };
  }
  dispose(): void { this.mesh.geometry.dispose(); this.mat.dispose(); }
}
