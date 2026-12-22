// Su yüzeyi: hücrelerden kurulan tek mesh; çift fazlı akış normali (teknik: A. Vlachos'un akış haritası yöntemi, kod bu proje için yazıldı).
import * as THREE from 'three';
import { applyWorldFx } from '../shared/worldfx';
import { Surface, type MapData } from '../../core/types';
import type { GroundMaps } from './maps';
import { HEIGHT_GLSL, SPLAT_GLSL } from './glsl';

export function buildWater(map: MapData, gm: GroundMaps, u: Record<string, THREE.IUniform>): THREE.Mesh | null {
  if (!gm.hasWater) return null; const N = map.size, W = N + 1, S = map.surface, Y = gm.waterY, F = gm.flow; const use = new Uint8Array(N * N), isV = new Uint8Array(W * W);
  for (let k = 0; k < N * N; k++) if (S[k] === Surface.Water) { const x = k % N, z = (k / N) | 0; for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) isV[(z + b) * W + x + a] = 1; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (x + a >= 0 && z + b >= 0 && x + a < N && z + b < N) use[(z + b) * N + x + a] = 1; }
  // kıyı dışına seviyeyi taşı
  const y = Float32Array.from(Y), fl = Float32Array.from(F); let cur = isV; for (let it = 0; it < 3; it++) { const nx = cur.slice(); for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const v = j * W + i; if (cur[v]) continue; let s = 0, n = 0, a = 0, b = 0; for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const I = i + p, J = j + q; if (I < 0 || J < 0 || I >= W || J >= W) continue; const e = J * W + I; if (cur[e]) { s += y[e]; a += fl[e * 2]; b += fl[e * 2 + 1]; n++; } } if (n) { y[v] = s / n; fl[v * 2] = a / n; fl[v * 2 + 1] = b / n; nx[v] = 1; } } cur = nx; }
  const id = new Int32Array(W * W).fill(-1), P: number[] = [], A: number[] = [], I: number[] = []; const vi = (i: number, j: number) => { const v = j * W + i; if (id[v] < 0) { id[v] = P.length / 3; P.push(i, y[v], j); A.push(fl[v * 2], fl[v * 2 + 1]); } return id[v]; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (use[j * N + i]) { const a = vi(i, j), b = vi(i + 1, j), c = vi(i, j + 1), d = vi(i + 1, j + 1); I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(A, 2)); const nr = new Float32Array(P.length); for (let i = 1; i < nr.length; i += 3) nr[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); g.setIndex(I);
  const m = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.08, metalness: 0, envMapIntensity: 0.4, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  applyWorldFx(m, {
    grime: 0, weather: false, uniforms: u, key: 'kulwater', vertPars: 'attribute vec2 aFlow; varying vec2 vFl;', vertMain: 'vFl = aFlow;',
    fragPars: /* glsl */`varying vec2 vFl; uniform float uRain; uniform vec3 uPal[36]; vec3 wN; float wDeep, wFoam, wIce;
${HEIGHT_GLSL}
${SPLAT_GLSL}
// Karma: 'Hash without Sine' uyarlaması, https://www.shadertoy.com/view/4djSRW, (c) 2014 David Hoskins, MIT
float whh(vec2 p){ p = fract(p * vec2(.1031, .1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.77); }
vec2 wRip(vec2 p, float t){ vec2 i = floor(p), f = fract(p) - .5; float h = whh(i), q = fract(t * .9 + h * 7.); vec2 d = f - (vec2(whh(i + 3.1), whh(i + 7.7)) - .5) * .5; float r = length(d), w = r - q * .42; return d / max(r, 1e-3) * sin(w * 46.) * smoothstep(.09, .0, abs(w)) * (1. - q); }
vec2 wv(vec2 p){ return (texture2D(uNoise, p * .021, 1.5).gb + texture2D(uNoise, p * .047 + .4, 1.5).bg - vec2(.92)) * 1.3; }`,
    fragColor: /* glsl */`{ if (uUnderground > .5) discard; vec2 p = vWfx.xz; Splat s = kSplat(p); float w = texture2D(uSplat1, (p + s.warp * .8) / uN).b; float bed = kHeight(p); float dep = vWfx.y - bed; float de = max(dep, (w - .42) * 1.9);
  float a = smoothstep(.30, .44, w) * smoothstep(-.02, .10, de); if (a < .01) discard; vec2 fl = vFl * .9 + uWind.xy * uWind.z * .10; float t = uTime * .45, f0 = fract(t), f1 = fract(t + .5); vec2 n0 = wv(p - fl * f0 * 2.2), n1 = wv(p - fl * f1 * 2.2 + 3.7); vec2 n = mix(n0, n1, abs(f0 * 2. - 1.));
  n += wv(p * 2.3 + uWind.xy * uTime * .25) * .35; n *= .16 + .16 * uWind.z + length(vFl) * .10; if (uRain > .01) n += (wRip(p * 2.2, uTime) + wRip(p * 3.7 + 5., uTime * 1.1)) * .2 * uRain;
  wDeep = 1. - exp(-de * 1.05); vec3 sh = mix(uPal[6], uPal[7], .45) * vec3(.72, .86, .68), dk = vec3(.006, .017, .016) + uPal[0] * .10; vec3 c = mix(sh, dk, wDeep);
  float edge = 1. - smoothstep(.0, .20, de - .03 - (s.n3.r - .5) * .2), pul = .5 + .5 * sin(uTime * 1.1 - de * 26. + s.n1.r * 14.); wFoam = clamp(edge * (.22 + .3 * pul) * smoothstep(.40, .66, s.n3.r * .5 + texture2D(uNoise, p * .16 + n * .4).g * .5) + smoothstep(.56, .78, texture2D(uNoise, p * .05 - fl * uTime * .05, 1.).g) * length(vFl) * .10, 0., 1.); c = mix(c, vec3(.52, .53, .47), wFoam * .75);
  wIce = uSnow * smoothstep(.95, .45, de + (s.n1.r - .5) * 1.1); wIce = smoothstep(.25, .45, wIce); c = mix(c, mix(vec3(.42, .52, .58), vec3(.78, .82, .87), smoothstep(.4, .65, s.n3.r)), wIce * .85); n *= 1. - wIce * .9;
  wN = normalize(vec3(-n.x, 1., -n.y)); diffuseColor.rgb = c; diffuseColor.a = a * mix(clamp(.42 + wDeep * .62 + wFoam * .4, 0., .97), .96, wIce); kulRough = mix(.1, .5, max(wFoam, wIce)); kulMetal = 0.; kulEmis = 0.; }`,
    fragLit: /* glsl */`{ vec3 V = normalize(cameraPosition - vWfx), R = reflect(-V, wN); float fr = .04 + .96 * pow(1. - max(dot(V, wN), 0.), 5.); float cl = textureLod(uNoise, vWfx.xz * .010 + wN.xz * .10 + uWind.xy * uTime * .003, 2.5).r; vec3 sky = mix(uGroundColor * .4, uSkyColor * (.35 + .75 * smoothstep(.36, .66, cl)), smoothstep(-.05, .45, R.y)); float k = (fr * 2. + .03) * (1. - .8 * wIce) * (1. - wFoam);
  outgoingLight = mix(outgoingLight, sky, clamp(k, 0., .85)); outgoingLight += uSunColor * (pow(max(dot(R, uSunDir), 0.), 180.) * 2.5 + pow(max(dot(R, uSunDir), 0.), 18.) * .12) * kulCloud(vWfx) * (1. - wIce * .7); }`,
  });
  const base = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { base.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wN, 0.)).xyz);'); };
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.name = 'water'; mesh.renderOrder = -5; g.computeBoundingSphere(); return mesh;
}
