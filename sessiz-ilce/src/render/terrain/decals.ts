// Yol çıkartmaları: tek mesh, Canvas'ta çizilen küçük atlas + yaya geçidi shader'da. Bu proje için yazıldı.
import * as THREE from 'three';
import { G, type World } from '../../core/types';
import { Rng } from '../../core/rng';
import { applyWorldFx } from '../shared/worldfx';
import { C, HASH_GLSL, WEATHER_GLSL } from './glsl';

type K = World['roadDecals'][number]['kind'];
/** tür → [shader no, atlas hücresi, boy (yaw boyunca), en] */
const DEF: Record<K, [number, number, number, number]> = { crosswalk: [0, 0, 2.6, 7], arrow: [1, 1, 3.4, 1.3], stop: [1, 2, 3.4, 2.8], manhole: [2, 3, .8, .8], crack: [3, 4, 4, 4], skid: [4, 5, 7.5, 2], blood: [5, 6, 2.2, 2.2] };
const CELL = 256;

/** Atlas: R kapsama, G ayrıntı (yükseklik/ton). Hücrede yukarı = yaw yönü, sağ = sürücünün sağı. */
function atlas(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = CELL * 4; c.height = CELL * 2; const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); const r = new Rng(404);
  const cell = (i: number, fn: () => void) => { g.save(); g.translate((i % 4) * CELL, ((i / 4) | 0) * CELL); g.beginPath(); g.rect(3, 3, CELL - 6, CELL - 6); g.clip(); fn(); g.restore(); }; g.lineCap = 'butt'; g.lineJoin = 'round';
  cell(1, () => { g.fillStyle = '#f00'; g.fillRect(104, 118, 48, 128); g.beginPath(); g.moveTo(128, 8); g.lineTo(222, 128); g.lineTo(34, 128); g.fill(); });
  // DUR yazısı (altta) + dur çizgisi (üstte)
  cell(2, () => { g.fillStyle = '#f00'; g.fillRect(6, 8, 244, 34); g.strokeStyle = '#f00'; g.lineWidth = 15; const T = 92, B = 240; g.beginPath(); g.moveTo(26, T); g.lineTo(26, B); g.moveTo(19, T + 7); g.lineTo(46, T + 7); g.quadraticCurveTo(76, T + 10, 76, (T + B) / 2); g.quadraticCurveTo(76, B - 10, 46, B - 7); g.lineTo(19, B - 7); g.moveTo(103, T); g.lineTo(103, B - 40); g.quadraticCurveTo(103, B - 7, 128, B - 7); g.quadraticCurveTo(153, B - 7, 153, B - 40); g.lineTo(153, T); g.moveTo(184, B); g.lineTo(184, T); g.moveTo(177, T + 7); g.lineTo(206, T + 7); g.quadraticCurveTo(234, T + 9, 234, T + 38); g.quadraticCurveTo(234, T + 70, 206, T + 72); g.lineTo(184, T + 72); g.moveTo(208, T + 72); g.lineTo(236, B); g.stroke(); });
  cell(3, () => { g.fillStyle = '#f30'; g.beginPath(); g.arc(128, 128, 122, 0, 7); g.fill(); g.fillStyle = '#fa0'; g.beginPath(); g.arc(128, 128, 104, 0, 7); g.fill(); g.fillStyle = '#f40'; for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (Math.hypot(x, y) < 4.3) { g.save(); g.translate(128 + x * 22, 128 + y * 22); g.rotate((x + y) % 2 ? .785 : -.785); g.fillRect(-9, -2.5, 18, 5); g.restore(); } g.fillStyle = '#f00'; g.fillRect(40, 122, 18, 12); g.fillRect(198, 122, 18, 12); });
  cell(4, () => { g.strokeStyle = '#f00'; const walk = (x: number, y: number, a: number, n: number, w: number) => { for (let i = 0; i < n; i++) { g.lineWidth = Math.max(1.6, w * (1 - i / n)); g.beginPath(); g.moveTo(x, y); a += r.r(-.55, .55); x += Math.cos(a) * 12; y += Math.sin(a) * 12; g.lineTo(x, y); g.stroke(); if (n > 5 && r.ok(.22)) walk(x, y, a + r.r(.6, 1.2) * (r.ok(.5) ? 1 : -1), n >> 1, w * .7); } }; for (let k = 0; k < 5; k++) walk(128 + r.r(-14, 14), 128 + r.r(-14, 14), k * 1.256 + r.r(-.3, .3), 12, 4.5); });
  cell(5, () => { for (const x of [52, 204]) for (let k = 0; k < 90; k++) { const y = r.f() * 250, w = r.r(1, 5), a = .16 + .5 * Math.sin(Math.PI * Math.min(1, y / 250 + .12)); g.fillStyle = `rgba(255,0,0,${a * .5})`; g.fillRect(x + r.r(-22, 18) + Math.sin(y * .012) * 6, y, w, r.r(30, 90)); } });
  cell(6, () => { const blob = (x: number, y: number, q: number, a: number) => { g.fillStyle = `rgba(255,${(a * 90) | 0},0,1)`; g.beginPath(); for (let i = 0; i <= 22; i++) { const t = i / 22 * 6.283, R = q * (1 + .16 * Math.sin(t * 3 + x) + .12 * Math.sin(t * 5 + y)); g.lineTo(x + Math.cos(t) * R, y + Math.sin(t) * R); } g.fill(); }; blob(116, 134, 58, .2); blob(150, 116, 36, .4); for (let k = 0; k < 70; k++) { const a = r.f() * 6.283, d = 60 + r.f() * r.f() * 64; blob(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, r.r(1.5, 6.5) * (1.3 - d / 130), .5); } });
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 4; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
/** Yönün dikine asfalt genişliği ve ortası */
function span(w: World, x: number, z: number, yaw: number): [number, number] { const s = Math.sin(yaw), c = Math.cos(yaw), on = (d: number) => { const X = Math.floor(x - s * d), Z = Math.floor(z + c * d); return X >= 0 && Z >= 0 && X < w.N && Z < w.N && w.ground[Z * w.N + X] === G.asphalt; }; let a = 0, b = 0; while (a < 9 && on(-a - .25)) a += .25; while (b < 9 && on(b + .25)) b += .25; return [a + b, (b - a) / 2]; }

export function buildDecals(w: World, u: Record<string, THREE.IUniform>): { mesh: THREE.Mesh; dispose(): void } | null {
  if (!w.roadDecals.length) return null; const P: number[] = [], U: number[] = [], M: number[] = [], I: number[] = [];
  w.roadDecals.forEach((d, i) => {
    const D = DEF[d.kind] ?? DEF.crack; let [no, cell, len, wid] = D, yaw = d.yaw, off = 0; if (no === 0) { let [s, o] = span(w, d.x, d.z, yaw); const [s2, o2] = span(w, d.x, d.z, yaw + Math.PI / 2); if (s > 14 && s2 < s) { yaw += Math.PI / 2; s = s2; o = o2; } wid = Math.max(3, s - .5); off = o; }
    const c = Math.cos(yaw), s = Math.sin(yaw), o = P.length / 3, y = .006 + (i % 7) * .0006; for (const [a, b] of [[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]]) { const l = a * len, q = b * wid + off; P.push(d.x + l * c - q * s, y, d.z + l * s + q * c); if (no === 0) U.push(l, b * wid); else U.push(((cell % 4) + b + .5) / 4, (((cell / 4) | 0) + .5 - a) / 2); M.push(no, (i * .377) % 1); } I.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(M, 2)); g.setIndex(I); g.computeBoundingSphere(); const tex = atlas();
  const mat = applyWorldFx(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), {
    grime: 0, weather: false, uniforms: { ...u, uAtlas: { value: tex } }, key: 'terrdecal', vertPars: 'attribute vec2 aUv, aK; varying vec2 vU; varying vec2 vK;', vertMain: 'vU = aUv; vK = aK;', fragPars: `varying vec2 vU; varying vec2 vK; uniform sampler2D uAtlas; ${HASH_GLSL} ${WEATHER_GLSL}`,
    fragColor: /* glsl */`{ vec2 p = vWfx.xz; int k = int(vK.x + .5); float px = max(length(dFdx(p)), length(dFdy(p))) * .8; vec4 n1 = texture2D(uNoise, p * .0193 + .21), n2 = texture2D(uNoise, p * .058 + .43), n3 = texture2D(uNoise, p * .213 + .11), n4 = texture2D(uNoise, p * .83 + .67); vec4 t = texture2D(uAtlas, vU); float a; vec3 c; float wr = smoothstep(.27, .52, n3.r * .55 + n4.r * .28 + n4.g * .17), r = .72, m = 0.;
  if (k == 0) { float d = .25 - abs(fract(vU.y / 1. + .25) - .5); a = smoothstep(-px, px, d + (n4.g - .5) * .03) * wr * .82; c = ${C(0xa9a496)}; }
  else if (k == 1) { a = t.r * wr * .8; c = ${C(0xa9a496)}; }
  else if (k == 2) { a = smoothstep(.4, .6, t.r); c = mix(${C(0x26241f)}, ${C(0x5a4636)}, t.g * .8) * (.7 + .7 * n4.g); r = .85; m = .1 * a; }
  else if (k == 3) { a = smoothstep(.25, .6, t.r) * .9; c = ${C(0x17150f)}; r = .95; }
  else if (k == 4) { a = clamp(t.r, 0., 1.) * .75 * smoothstep(.2, .5, n4.r * .5 + n3.g * .5 + .1); c = ${C(0x131313)}; r = .7; }
  else { float e = smoothstep(.3, .6, t.r + (n4.r - .5) * .4); a = e * .86; c = mix(${C(0x3b0c0a)}, ${C(0x210806)}, smoothstep(.0, .35, t.g)) * (.55 + .4 * n4.g); r = .74; }
  float sky = texture2D(uLight, p / uN).a, sn = tSnow(n2, n3, .5, -.62 * uSnow) * sky, pd = tPuddle(n1, n2, .5, 1., px) * sky; a *= 1. - sn; a *= 1. - pd * .8; diffuseColor.rgb = c * (1. - .35 * uWet * sky); diffuseColor.a = a; siRough = mix(r, max(r * .6, .45), uWet * sky); siMetal = m; siEmis = 0.; if (a < .004) discard; }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.renderOrder = -5; mesh.name = 'terrain-decals'; return { mesh, dispose() { mesh.removeFromParent(); g.dispose(); mat.dispose(); tex.dispose(); } };
}
