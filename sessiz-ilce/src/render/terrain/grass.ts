// Ot tutamları (çim, uzun kuru ot, çatlak yabani otu, saz) ve yerdeki yapraklar: yerleşim + malzeme. Bu proje için yazıldı.
import * as THREE from 'three';
import { G, type World } from '../../core/types';
import { hash } from '../../core/rng';
import { applyWorldFx } from '../shared/worldfx';
import { C } from './glsl';
import type { GroundMaps } from './maps';
import { ScatterData } from './scatter';

export const ACTORS = 12;

/** CPU değer gürültüsü 0..1 (öbekleme için) */
function vn(x: number, z: number, s: number): number { const a = Math.floor(x), b = Math.floor(z); let u = x - a, v = z - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const p = hash(a, b, s), q = hash(a + 1, b, s), r = hash(a, b + 1, s), t = hash(a + 1, b + 1, s); return p + (q - p) * u + (r - p) * v + (p - q - r + t) * u * v; }

/** Q = (kuruluk, genişlik, yatıklık, tür: 0 ot · .4 geniş yaprak · .7 başaklı · 1 saz) */
export function placeGrass(w: World, m: GroundMaps): ScatterData {
  const N = w.N, D = new ScatterData(N);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const i = z * N + x, g = w.ground[i]; if (w.bld[i] || w.block[i] === 1 || w.block[i] === 2) continue; const cx = x + 0.5, cz = z + 0.5, wall = m.at(0, cx, cz), door = m.at(1, cx, cz), lit = m.at(2, cx, cz), wd = m.hasWater ? m.water(cx, cz) : -4;
    const field = vn(x * 0.09, z * 0.09, 1) * 0.6 + vn(x * 0.31, z * 0.31, 2) * 0.4, dry = vn(x * 0.05, z * 0.05, 3); let n = 0;
    if (g === G.grass) n = (4 + 15 * Math.max(0, field - 0.3)) * (1 - door * 1.1) * (1 - lit * 0.35) + wall * 3; else if (g === G.forest) n = 0.9 + 3 * Math.max(0, field - 0.5); else if (g === G.dirt) n = 0.35 + wall * 2.5 + 2.5 * Math.max(0, field - 0.6); else if (g === G.gravel) n = 0.3 + wall * 2; else if (g === G.field) n = 0.8 + 2 * Math.max(0, field - 0.5); else if (g === G.sand) n = 0.2;
    const near = (a: number, b: number) => { const X = x + a, Z = z + b; return X < 0 || Z < 0 || X >= N || Z >= N ? g : w.ground[Z * N + X]; };
    const cnt = Math.floor(n + hash(x, z, 9));
    for (let k = 0; k < cnt; k++) {
      const r0 = hash(x, z, 20 + k * 5), r1 = hash(x, z, 21 + k * 5), r2 = hash(x, z, 22 + k * 5), r3 = hash(x, z, 23 + k * 5), X = x + r0, Z = z + r1, cl = vn(X * 0.8, Z * 0.8, 4); if (m.hasWater && m.water(X, Z) > -0.3) continue; if (cl < 0.3 && wall < 0.4) continue;
      const tall = field > 0.55 && r2 > 0.62 || wall > 0.5 && r2 > 0.45, d = Math.min(1, Math.max(0, dry * 1.3 - 0.2 + (r3 - 0.5) * 0.6)); const h = tall ? 0.34 + 0.34 * r3 : 0.12 + 0.2 * cl + 0.08 * r3; D.add(X, Z, r2 * 6.283, h, tall ? 0.55 + 0.45 * d : d, 0.45 + 0.4 * r3, 0.35 + 0.5 * r0, tall ? 0.7 : r3 > 0.93 ? 0.4 : 0);
    }
    // derz ve çatlak otları: karo çizgilerine oturur
    if (g === G.sidewalk || g === G.concrete || g === G.cobble) { const q = (g === G.sidewalk ? 0.55 : 0.28) + wall * 0.9; if (hash(x, z, 60) < q * (0.35 + field)) { const s = g === G.concrete ? 3 : 0.5, r = hash(x, z, 61), t = hash(x, z, 62), along = hash(x, z, 63); let X = x + along, Z = z + r; if (t > 0.5) X = Math.round(X / s) * s; else Z = Math.round(Z / s) * s; if (g === G.concrete && (Math.abs(X - cx) > 0.6 || Math.abs(Z - cz) > 0.6)) continue; const k = 1 + ((hash(x, z, 64) * 3) | 0); for (let j = 0; j < k; j++) D.add(X + (t > 0.5 ? 0 : (j - 1) * 0.12), Z + (t > 0.5 ? (j - 1) * 0.12 : 0), along * 6 + j * 2, 0.07 + 0.13 * hash(x, z, 65 + j) + wall * 0.12, 0.15 + 0.5 * r, 0.5, 0.75, j === 0 ? 0.4 : 0); } }
    if (g === G.asphalt) { const e = +(near(1, 0) !== G.asphalt) || +(near(-1, 0) !== G.asphalt) || +(near(0, 1) !== G.asphalt) || +(near(0, -1) !== G.asphalt); if (hash(x, z, 70) < (e ? 0.4 : 0.05) * (0.4 + field)) { const k = 1 + ((hash(x, z, 71) * 3) | 0); for (let j = 0; j < k; j++) D.add(x + hash(x, z, 72 + j), z + hash(x, z, 76 + j), j * 2.1, 0.08 + 0.12 * hash(x, z, 80 + j), 0.3 + 0.5 * dry, 0.5, 0.7, j ? 0 : 0.4); } }
    if (m.hasWater && wd > -2.2 && wd < 0.8 && g !== G.asphalt && vn(x * 0.16, z * 0.16, 7) > 0.47) for (let k = 0; k < 5; k++) { const X = x + hash(x, z, 90 + k), Z = z + hash(x, z, 96 + k), d = m.water(X, Z); if (d < -0.75 || d > 0.3) continue; D.add(X, Z, k * 1.7, 0.75 + 0.55 * hash(x, z, 102 + k), 0.35 + 0.5 * hash(x, z, 108 + k), 0.55, 0.12, 1); }
  }
  return D;
}
/** Q = (renk, kıvrım, uçuşma, koyuluk) */
export function placeLeaves(w: World, m: GroundMaps): ScatterData {
  const N = w.N, D = new ScatterData(N);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const i = z * N + x, g = w.ground[i]; if (w.bld[i] || g === G.water) continue; const lit = m.at(2, x + 0.5, z + 0.5), wall = m.at(0, x + 0.5, z + 0.5), drift = vn(x * 0.23, z * 0.23, 31);
    const gut = g === G.asphalt && (w.ground[Math.max(0, i - N)] === G.sidewalk || w.ground[Math.min(N * N - 1, i + N)] === G.sidewalk || w.ground[Math.max(0, i - 1)] === G.sidewalk || w.ground[Math.min(N * N - 1, i + 1)] === G.sidewalk);
    const n = lit * 5.5 * (0.4 + drift) + (gut ? 3.2 * drift : 0) + wall * 2.2 * drift + Math.max(0, drift - 0.55) * 2.4 + (g === G.forest ? 1.6 : 0), cnt = Math.min(9, Math.floor(n + hash(x, z, 200)));
    for (let k = 0; k < cnt; k++) { const r = (c: number) => hash(x, z, 210 + k * 6 + c); D.add(x + r(0), z + r(1), r(2) * 6.283, 0.045 + 0.055 * r(3), r(4), r(5), wall > 0.4 || gut ? 0.1 : 0.3 + 0.7 * r(3), r(1)); }
  }
  return D;
}

/** Tutam: her sap 5 köşe / 3 üçgen (lod=1 → tek üçgen). position = (yan −1..1, boy 0..1, sap rastgelesi), aB = sap no oranı */
export function tuftGeometry(blades: number, lod: number): THREE.BufferGeometry {
  const P: number[] = [], B: number[] = [], I: number[] = []; for (let i = 0; i < blades; i++) { const o = P.length / 3, z = (i * 0.618034 + 0.13) % 1, a = i / blades; if (lod) { P.push(-1, 0, z, 1, 0, z, 0, 1, z); B.push(a, a, a); I.push(o, o + 1, o + 2); } else { P.push(-1, 0, z, 1, 0, z, -0.72, 0.55, z, 0.72, 0.55, z, 0, 1, z); B.push(a, a, a, a, a); I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3, o + 2, o + 3, o + 4); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 1)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(I); return g;
}
/** Ortadan kırık baklava yaprak: 4 köşe */
export function leafGeometry(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 0.1, 0.35, 0.56, 0.1, 0.35, -0.56, 1, 0.12, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 3, 0, 3, 2]); return g; }

const lambert = (m: THREE.MeshLambertMaterial, lit: string) => { const base = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { base.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('siRough = roughness; siMetal = metalness;', 'siRough = 1.; siMetal = 0.;').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(vGn, 0.)).xyz);').replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + lit); }; return m; };

const GRASS_V = /* glsl */`
{ vec2 p0 = aP.xy; vec4 t = textureLod(uTile, (floor(p0) + .5) / uN, 0.); float keep = 1. - step(.001, max(t.r, t.b)), kind = aQ.w, reed = step(.9, kind), seed = step(.6, kind) * (1. - reed), broad = step(.3, kind) * step(kind, .5);
  float tip = position.y, z = position.z, H = aP.w * (.62 + .55 * fract(z * 7.3)) * keep * (1. - .45 * uSnow * (1. - reed)); float a = aB * 6.2832 + aP.z + z, lean = aQ.z * (.35 + .75 * fract(z * 3.7)) * mix(1., .35, reed); vec2 dir = vec2(cos(a), sin(a)), sd = vec2(-dir.y, dir.x);
  float wid = (.010 + .020 * aQ.y) * mix(1., 2.1, broad) * mix(1., .8, seed) * mix(1., 1.15, reed); if (broad > .5) { H *= .75; lean = 1.1; }
  float gu = textureLod(uNoise, p0 * .021 - uWind.xy * uTime * .055, 0.).r, fl = textureLod(uNoise, p0 * .13 - uWind.xy * uTime * .24 + z * .02, 0.).g; float bend = uWind.z * (smoothstep(.34, .66, gu) * 1.15 + (fl - .5) * .8 + .12) * (1. - .4 * uSnow);
  vec2 push = vec2(0.); float fl2 = 0.; for (int i = 0; i < ${ACTORS}; i++) { vec4 q = uAct[i]; if (q.w <= 0.) continue; vec2 d = p0 - q.xy; float l = length(d), k = (1. - smoothstep(q.z * .25, q.z, l)) * q.w; push += d / max(l, .05) * k; fl2 = max(fl2, k); }
  float t2 = tip * tip; vec2 off = dir * (.05 * fract(z * 3.3) + (kind > .9 ? .10 * z : 0.) + lean * H * t2) + uWind.xy * bend * H * t2 + push * H * .85 * tip; float wv = wid * mix(1., mix(.85, 1.25, seed), step(.3, tip)) * step(.001, keep);
  transformed = vec3(p0.x + off.x + sd.x * position.x * wv, 0., p0.y + off.y + sd.y * position.x * wv); transformed.y = H * tip * (1. - .22 * bend - .25 * lean * tip) * (1. - .78 * fl2) - .015 - step(keep, .5) * 9.; if (reed > .5) transformed.y -= .12;
  float dry = aQ.x; vec3 lo = mix(${C(0x3f4529)}, ${C(0x5a5534)}, dry), hi = mix(${C(0x5d6538)}, ${C(0xa39263)}, dry); hi = mix(hi, ${C(0x8a7f52)}, step(.7, z) * .6); vec3 c = mix(lo, hi, sqrt(tip)); c = mix(c, ${C(0xa8946a)}, seed * smoothstep(.5, 1., tip) * .7); c = mix(c, mix(${C(0x575c34)}, ${C(0x6b7040)}, tip), broad * .7); c = mix(c, mix(${C(0x6a6640)}, ${C(0x9c8757)}, tip), reed * .8); c = mix(c, ${C(0x5a3f26)}, reed * step(.72, z) * smoothstep(.6, .9, tip));
  c *= .82 + .36 * fract(z * 5.1 + aP.z); c = mix(c, ${C(0xd6dbe0)}, clamp(uSnow * 1.3 - .25, 0., 1.) * smoothstep(.2, .9, tip) * step(.3, fract(z * 9.1 + aP.z)) * .8); vGc = c; vGh = tip * smoothstep(.0, .12, H) ; vGn = normalize(vec3(off.x * .8, 1., off.y * .8)); }`;

const VP = `attribute vec4 aP, aQ; uniform sampler2D uTile; uniform float uSnow, uN; varying vec3 vGc, vGn; varying float vGh;`;
export function grassMaterial(u: Record<string, THREE.IUniform>): THREE.MeshLambertMaterial {
  const m = applyWorldFx(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), { grime: 0, weather: false, uniforms: u, key: 'terrgrass', vertPars: `attribute float aB; uniform vec4 uAct[${ACTORS}]; ${VP}`, vertMain: GRASS_V, fragPars: 'varying vec3 vGc, vGn; varying float vGh;', fragColor: 'diffuseColor.rgb = vGc * (1. - .34 * uWet); siEmis = 0.;' });
  return lambert(m, 'float gao = .5 + .62 * vGh; reflectedLight.indirectDiffuse *= gao; reflectedLight.directDiffuse *= .72 + .42 * vGh;');
}
const LEAF_V = /* glsl */`
{ vec2 p = aP.xy; vec4 t = textureLod(uTile, (floor(p) + .5) / uN, 0.); float gu = smoothstep(.52, .72, textureLod(uNoise, p * .021 - uWind.xy * uTime * .055, 0.).r) * uWind.z * (1. - uWet), fl = sin(uTime * (7. + 5. * aQ.y) + aP.z * 5.); float keep = (1. - step(.001, max(t.r, t.b))) * (1. - smoothstep(.12 + .3 * aQ.w, .3 + .35 * aQ.w, uSnow));
  float a = aP.z + fl * gu * .25 * aQ.z, s = aP.w * keep; vec2 d = vec2(cos(a), sin(a)); vec2 l = d * position.x * s + vec2(-d.y, d.x) * position.z * s * (.75 + .4 * aQ.y); p += uWind.xy * gu * aQ.z * (.06 + .05 * fl); transformed = vec3(p.x + l.x, .006 + s * position.y * (.4 + 1.1 * aQ.y) * (1. - .6 * uWet) + gu * aQ.z * .03 * (1. + fl) * step(.05, position.x) + .004 * aQ.w - step(keep, .001) * 5., p.y + l.y);
  float h = aQ.x; vec3 c = h < .33 ? mix(${C(0x6a4023)}, ${C(0x8a5227)}, h * 3.) : h < .72 ? mix(${C(0x8a6a2e)}, ${C(0xa98a45)}, (h - .33) * 2.5) : mix(${C(0x54402a)}, ${C(0x7a5f3e)}, (h - .72) * 3.5); vGc = c * (.7 + .45 * aQ.w) * (position.z > .1 ? 1.12 : position.z < -.1 ? .8 : 1.); vGh = 1.; vGn = normalize(vec3(-d.y * position.z * .8, 1., d.x * position.z * .8)); }`;
export function leafMaterial(u: Record<string, THREE.IUniform>): THREE.MeshLambertMaterial {
  const m = applyWorldFx(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), { grime: 0, weather: false, uniforms: u, key: 'terrleaf', vertPars: `uniform float uWet; ${VP}`, vertMain: LEAF_V, fragPars: 'varying vec3 vGc, vGn; varying float vGh;', fragColor: 'diffuseColor.rgb = vGc * (1. - .42 * uWet); siEmis = 0.;' }); return lambert(m, '');
}
