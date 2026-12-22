// Maket kaidesi: harita sınırında toprak kesiti, koyu kaide çerçevesi ve boşluk zemini.
import * as THREE from 'three';
import { env } from '../shared/env';
import { applyWorldFx, uberMaterial } from '../shared/worldfx';
import { GeoBuilder } from '../shared/geo';
import { HEIGHT_GLSL } from './glsl';
import { TILE } from './bake';

/** ground: her karede en önce çizilen kanca nesnesi; atmosfer modülünün masası yoksa boşluk zemini de olur. */
export interface EdgeParts { wall: THREE.Mesh; frame: THREE.Mesh; ground: THREE.Mesh; bottom: number }
export function buildEdge(N: number, minH: number, u: Record<string, THREE.IUniform>, hasTable: boolean): EdgeParts {
  const bottom = minH - 3.05; const P: number[] = [], M: number[] = [], V: number[] = [], I: number[] = []; const seg = N * 3;
  const side = (f: (t: number) => [number, number], nx: number, nz: number) => { const o = P.length / 3; for (let i = 0; i <= seg; i++) { const [x, z] = f(i / seg * N); for (let r = 0; r < 2; r++) { P.push(x, 0, z); M.push(nx, 0, nz); V.push(r); } } for (let i = 0; i < seg; i++) { const a = o + i * 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } };
  side(t => [N - t, 0], 0, -1); side(t => [t, N], 0, 1); side(t => [0, t], -1, 0); side(t => [N, N - t], 1, 0);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(M, 3)); g.setAttribute('aV', new THREE.Float32BufferAttribute(V, 1)); g.setIndex(I);
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide });
  applyWorldFx(m, {
    grime: 0.3, weather: false, uniforms: { ...u, uBot: { value: bottom } }, key: 'kuledge',
    vertPars: `precision highp sampler2D; attribute float aV; uniform float uBot; varying float vTop; ${HEIGHT_GLSL}`, vertMain: 'vTop = kHeight(position.xz); transformed.y = mix(uBot, vTop, aV);',
    fragPars: /* glsl */`precision highp sampler2DArray; uniform sampler2DArray uMatA, uMatB; uniform vec3 uPal[36]; varying float vTop; vec3 eN;`,
    fragColor: /* glsl */`{ vec2 q = vec2(abs(vWn.x) > .5 ? vWfx.z : vWfx.x, vWfx.y); float d = vTop - vWfx.y; vec4 n = texture2D(uNoise, vec2(q.x * .045, q.y * .02)), n2 = texture2D(uNoise, q * vec2(.13, .2)); float w = (n.r - .5) * 1.8 + (n2.r - .5) * .5;
  vec4 a = texture(uMatA, vec3(q / ${TILE[1].toFixed(1)}, 1.)), b = texture(uMatA, vec3(q / 3., 9.)), c = texture(uMatA, vec3(q / ${TILE[6].toFixed(1)}, 6.)); vec4 nb = texture(uMatB, vec3(q / ${TILE[1].toFixed(1)}, 1.)), nc = texture(uMatB, vec3(q / ${TILE[6].toFixed(1)}, 6.));
  vec3 c0 = mix(uPal[3] * .8, uPal[4] * .75, a.x), c1 = mix(uPal[27], uPal[28] * .95, a.x), c2 = mix(uPal[18] * .8, uPal[19], c.x), c3 = mix(uPal[27] * vec3(.8, .78, .8), uPal[28] * vec3(.72, .70, .72), b.x * .6 + n2.g * .4);
  float t1 = smoothstep(-.12, .12, d - .55 - w * .3 + (a.w - .5) * .3), t2 = smoothstep(-.08, .08, d - 1.7 - w * .6 + (c.w - .4) * .5), t3 = smoothstep(-.12, .12, d - 2.5 - w * .8 - (c.w - .4) * .5), t4 = smoothstep(.0, .1, d - 6.4 - w);
  vec3 col = mix(c0, c1, t1); col = mix(col, c2, t2 * (1. - t3)); col = mix(col, c3, t3); col = mix(col, uPal[18] * .55 * (.7 + .6 * b.x), t4); float ln = smoothstep(.02, .0, abs(fract(d * 1.6 + w * .8) - .5) - .02); col *= 1. - .22 * ln * t1; vec2 bn = mix(nb.xy, nc.xy, t2 * (1. - t3)) * 2. - 1.;
  float turf = smoothstep(.10, -.02, d - .10 - n2.r * .16); col = mix(col, mix(uPal[0], uPal[1], .3) * .8, turf); col *= mix(1., .45, smoothstep(2., 8., d)); col *= .72 + .5 * mix(a.z, c.z, t2 * (1. - t3)); col *= 1.7; diffuseColor.rgb = mix(col, vec3(dot(col, vec3(.3, .59, .11))) * vec3(.10, .15, .19), uUnderground); kulRough = .95; vec3 T = abs(vWn.x) > .5 ? vec3(0., 0., 1.) : vec3(1., 0., 0.); eN = normalize(vWn + (T * bn.x + vec3(0., 1., 0.) * bn.y) * 1.2); }`,
  });
  const base = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { base.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(eN, 0.)).xyz);'); };
  const wall = new THREE.Mesh(g, m); wall.frustumCulled = false; wall.receiveShadow = true; wall.name = 'terrain-edge';
  const b = new GeoBuilder().set({ c: 0x2a2622, rough: 0.55 }), t = 1.1, y0 = bottom + 0.05, h = 0.95;
  for (const [x, z, w, d] of [[N / 2, -t / 2, N + t * 2, t], [N / 2, N + t / 2, N + t * 2, t], [-t / 2, N / 2, t, N], [N + t / 2, N / 2, t, N]] as const) { b.box(w, h, d, x, y0 + h / 2, z, { taper: w > d ? [1, 0.82] : [0.82, 1], shade: 0.4 }); b.box(w + 0.16, 0.14, d + 0.16, x, y0 + 0.3, z, { c: 0x5c4c30, rough: 0.45, metal: 0.4 }); }
  const frame = new THREE.Mesh(b.build(), uberMaterial({ fow: false, weather: false, haze: false })); frame.name = 'terrain-frame';
  const pg = hasTable ? new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, -99, 0, 0, -99, 0, 0, -99, 0], 3)) : new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2).translate(N / 2, y0, N / 2);
  const ground = new THREE.Mesh(pg, new THREE.ShaderMaterial({
    uniforms: { uN: { value: N }, uNoise: env.uNoise }, vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`varying vec2 p; uniform float uN; uniform sampler2D uNoise; void main(){ vec2 q = max(max(-p, p - uN), 0.); float d = length(q); float n = texture2D(uNoise, p * .02).r * .6 + texture2D(uNoise, p * .31).g * .4; vec3 c = mix(vec3(.0125, .0120, .0115), vec3(.0022, .0025, .003), smoothstep(0., 80., d)); c *= mix(.25, 1., smoothstep(.6, 9., d)) * (.8 + .4 * n); gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })); ground.name = 'terrain-void'; ground.frustumCulled = false; ground.renderOrder = -20;
  return { wall, frame, ground, bottom };
}
