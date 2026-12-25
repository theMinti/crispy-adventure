// Dere/gölet yüzeyi: su karolarından tek mesh. Çift fazlı akış normali (yöntem: A. Vlachos, "Water Flow", SIGGRAPH 2010; kod bu proje için yazıldı).
import * as THREE from 'three';
import { G, type World } from '../../core/types';
import { applyWorldFx } from '../shared/worldfx';
import { BED_GLSL, C, HASH_GLSL, WEATHER_GLSL } from './glsl';
import { WATER_Y, type GroundMaps } from './maps';

/** Karo başına akış yönü: yerel ana eksen (kovaryans) + yayılarak hizalanmış işaret. Uzunluk = kanalın ne kadar şerit gibi olduğu. */
function flow(w: World): Float32Array {
  const N = w.N, f = new Float32Array(N * N * 2), isW = (x: number, z: number) => x >= 0 && z >= 0 && x < N && z < N && w.ground[z * N + x] === G.water, R = 6;
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { if (!isW(x, z)) continue; let n = 0, sx = 0, sz = 0, xx = 0, zz = 0, xz = 0; for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) if (isW(x + a, z + b)) { n++; sx += a; sz += b; xx += a * a; zz += b * b; xz += a * b; } sx /= n; sz /= n; const A = xx / n - sx * sx, B = zz / n - sz * sz, Cc = xz / n - sx * sz, th = 0.5 * Math.atan2(2 * Cc, A - B), d = Math.sqrt((A - B) ** 2 + 4 * Cc * Cc), an = Math.min(1, d / Math.max(A + B, 1e-3) * 1.6); f[(z * N + x) * 2] = Math.cos(th) * an; f[(z * N + x) * 2 + 1] = Math.sin(th) * an; }
  const seen = new Uint8Array(N * N), st: number[] = []; for (let s = 0; s < N * N; s++) { if (seen[s] || w.ground[s] !== G.water) continue; seen[s] = 1; st.push(s); for (let h = 0; h < st.length; h++) { const i = st[h], x = i % N, z = (i / N) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (isW(x + a, z + b)) { const j = (z + b) * N + x + a; if (seen[j]) continue; seen[j] = 1; if (f[i * 2] * f[j * 2] + f[i * 2 + 1] * f[j * 2 + 1] < 0) { f[j * 2] *= -1; f[j * 2 + 1] *= -1; } st.push(j); } } st.length = 0; }
  return f;
}

export function buildWater(w: World, m: GroundMaps, u: Record<string, THREE.IUniform>): THREE.Mesh | null {
  if (!m.hasWater) return null; const N = w.N, fl = flow(w), id = new Map<number, number>(), P: number[] = [], A: number[] = [], I: number[] = []; const isW = (x: number, z: number) => x >= 0 && z >= 0 && x < N && z < N && w.ground[z * N + x] === G.water;
  const vert = (x: number, z: number) => { const k = z * (N + 1) + x; let v = id.get(k); if (v === undefined) { v = P.length / 3; id.set(k, v); P.push(x, WATER_Y, z); let a = 0, b = 0, n = 0; for (let q = -2; q < 2; q++) for (let p = -2; p < 2; p++) if (isW(x + p, z + q)) { const i = ((z + q) * N + x + p) * 2; a += fl[i]; b += fl[i + 1]; n++; } A.push(n ? a / n : 0, n ? b / n : 0); } return v; };
  // harita kenarında yüzeyi zemin eteği kadar dışarı uzat
  const edge = (x: number, z: number) => { const q = (x0: number, z0: number, x1: number, z1: number) => { const o = P.length / 3; for (const [a, b] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) { P.push(a, WATER_Y, b); A.push(0, 0); } I.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }; if (!x) q(-70, z, 0, z + 1); if (x === N - 1) q(N, z, N + 70, z + 1); if (!z) q(x, -70, x + 1, 0); if (z === N - 1) q(x, N, x + 1, N + 70); if ((!x || x === N - 1) && (!z || z === N - 1)) q(x ? N : -70, z ? N : -70, x ? N + 70 : 0, z ? N + 70 : 0); };
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { let near = false; for (let b = -1; b <= 1 && !near; b++) for (let a = -1; a <= 1; a++) if (isW(x + a, z + b)) { near = true; break; } if (!near) continue; const a = vert(x, z), b = vert(x + 1, z), c = vert(x, z + 1), d = vert(x + 1, z + 1); I.push(a, c, b, b, c, d); if (!x || !z || x === N - 1 || z === N - 1) edge(x, z); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(A, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(I); g.computeBoundingSphere();
  const mat = applyWorldFx(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.1 }), {
    grime: 0, weather: false, uniforms: u, key: 'terrwater', vertPars: 'attribute vec2 aFlow; varying vec2 vFl;', vertMain: 'vFl = aFlow;',
    fragPars: /* glsl */`precision highp sampler2DArray; uniform sampler2DArray uMap; varying vec2 vFl; vec3 wN; float wFoam, wIce;
${HASH_GLSL}
${WEATHER_GLSL}
${BED_GLSL}
vec2 wv(vec2 p){ return (texture2D(uNoise, p * .06, .5).gb + texture2D(uNoise, p * .13 + .4, .5).bg - vec2(.9)) * 1.2; }`,
    fragColor: /* glsl */`{ vec2 p = vWfx.xz; float px = max(length(dFdx(p)), length(dFdy(p))) * .8; float d = (texture(uMap, vec3(p / uN, 2.)).g - .498) * 8.; vec4 n3 = texture2D(uNoise, p * .21), n4 = texture2D(uNoise, p * .8); float dep = vWfx.y - tBed(d) + (n3.r - .5) * .10; if (dep < -.02) discard;
  vec2 fl = vFl * .8 + uWind.xy * uWind.z * .12; float t = uTime * .5, f0 = fract(t), f1 = fract(t + .5); vec2 n = mix(wv(p - fl * f0 * 2.), wv(p - fl * f1 * 2. + 3.7), abs(f0 * 2. - 1.)); n += wv(p * 2.6 + uWind.xy * uTime * .3) * .4; n *= .10 + .12 * uWind.z + length(vFl) * .07; n += tRain(p, px) * .35;
  float mu = 1. - exp(-dep * 3.4); vec3 c = mix(${C(0x55513a)}, ${C(0x141a15)}, mu); float edge = 1. - smoothstep(.0, .13, dep - .02 - (n4.g - .5) * .06), pul = .5 + .5 * sin(uTime * 1.2 - dep * 34. + n3.r * 14.); float fx = texture2D(uNoise, (p - fl * uTime * .35) * vec2(.5)).g, streak = smoothstep(.60, .76, fx * .7 + n3.b * .3) * length(vFl);
  wFoam = clamp(edge * (.25 + .45 * pul) * smoothstep(.38, .6, fx) + streak * .22, 0., 1.); c = mix(c, ${C(0x9c9a88)}, wFoam * .7); wIce = smoothstep(.3, .55, uSnow * smoothstep(.75, .1, dep + (n3.r - .5) * .6)); c = mix(c, mix(${C(0x7f8f99)}, ${C(0xc9d2d8)}, smoothstep(.4, .62, n3.g)), wIce * .85); n *= 1. - .9 * wIce;
  wN = normalize(vec3(-n.x, 1., -n.y)); diffuseColor.rgb = c; diffuseColor.a = smoothstep(-.02, .05, dep) * clamp(.30 + mu * .68 + wFoam * .4 + wIce * .5, 0., .96); siRough = mix(.09, .6, max(wFoam, wIce)); siMetal = 0.; siEmis = 0.; }`,
    fragLit: /* glsl */`{ vec3 V = normalize(cameraPosition - vWfx), R = reflect(-V, wN); float fr = .03 + .97 * pow(1. - max(dot(V, wN), 0.), 5.); outgoingLight = mix(outgoingLight, tSky(vWfx, R, 2.), clamp((fr * 2.1 + .04) * (1. - .8 * wIce) * (1. - wFoam), 0., .85)); outgoingLight += uSunColor * pow(max(dot(R, uSunDir), 0.), 160.) * 1.6 * siCloud(vWfx) * (1. - wIce); }`,
  });
  const base = mat.onBeforeCompile; mat.onBeforeCompile = (sh, r) => { base.call(mat, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wN, 0.)).xyz);'); };
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.renderOrder = -6; mesh.name = 'terrain-water'; return mesh;
}
