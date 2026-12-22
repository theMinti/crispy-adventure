// Ot tutamları: dünyaya sabit ızgara, kamera odağı çevresinde pencere. Yerleşim/eleme/rüzgâr tamamen vertex shader'da; CPU yalnız odağı yazar.
import * as THREE from 'three';
import { applyWorldFx } from '../shared/worldfx';
import { HEIGHT_GLSL, SPLAT_GLSL } from './glsl';

const VPARS = /* glsl */`
precision highp sampler2D; attribute vec2 aCell; attribute vec3 aB; uniform vec4 uWin; uniform float uCap; uniform float uSnow, uUnderground; uniform sampler2D uDecal; uniform vec3 uPal[36]; varying vec3 vGc; varying float vGh;
${HEIGHT_GLSL}
${SPLAT_GLSL}
// Karma: 'Hash without Sine' uyarlaması, https://www.shadertoy.com/view/4djSRW, (c) 2014 David Hoskins, MIT
vec4 gh4(vec2 p){ vec4 q = fract(vec4(p.xyxy) * vec4(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
`;
// uWin: xy = pencere başlangıç hücresi, z = hücre boyu, w = yarıçap (hücre). aB: x sapın tutam içi açısı, y sap no, z rastgele
const VMAIN = /* glsl */`
{ vec2 cw = uWin.xy + aCell; vec4 r = gh4(cw + 200.); vec2 p = (cw + r.xy) * uWin.z; vec2 ctr = (uWin.xy + uWin.w) * uWin.z; float ed = max(abs(p.x - ctr.x), abs(p.y - ctr.y)) / (uWin.w * uWin.z); float sc = 0.; vGc = vec3(0.); vGh = 0.;
  if (p.x > .3 && p.y > .3 && p.x < uN - .3 && p.y < uN - .3 && uUnderground < .98) {
    Splat s = kSplat(p); vec4 g; vec2 dc = kDyn(p, g); vec4 D = texture2D(uDecal, p / uN); float pad = texture2D(uMisc, p / uN).a;
    float gw = s.grass * uBiome.x + (s.dirt * .10 + s.sand * .10 + s.field * .06 + s.gravel * .10 + s.conc * .02) * step(.62, r.z); float clump = smoothstep(.30, .62, s.n3.r * .6 + s.n2.b * .5 + (s.n1.r - .5) * .4);
    float keep = step(r.w, gw * (.35 + 1.1 * clump) * (1. - .5 * uSnow)); sc = keep * (1. - smoothstep(.02, .10, dc.x)) * (1. - smoothstep(.03, .12, abs(dc.y))) * (1. - smoothstep(.18, .5, D.r)) * (1. - .92 * smoothstep(.12, .42, D.g)) * (1. - smoothstep(.35, .7, D.a)) * (1. - smoothstep(.52, .7, pad)) * (1. - smoothstep(.72, 1., ed + r.z * .12));
    sc *= (.66 + .6 * r.z) * (1. - .2 * uSnow) * (.75 + .4 * clump);
    float dry = clamp(.5 + (s.n4.r - .5) * 1.9 + (s.n2.r - .5) * 1.1 + (uBiome.w - .5) * .5 + (r.y - .5) * .5, 0., 1.); dry = mix(1., dry, step(.3, s.grass)); vec3 q0 = mix(uPal[0] * vec3(.86, .98, .78), uPal[0] * vec3(1.35, 1.2, 1.), dry), q1 = mix(uPal[1] * vec3(.74, .92, .62), mix(uPal[1], uPal[2], .6), dry); float tip = position.y;
    vGc = mix(mix(q0, q1, .30), q1 * (1.12 + .55 * aB.z), sqrt(tip)); vGc = mix(vGc, uPal[2] * (.6 + .5 * tip), uSnow * .7); vGc = mix(vGc, vec3(.80, .84, .90), uSnow * smoothstep(.35, 1., tip) * .55 * step(.35, aB.z)); vGh = tip;
    float H = min(uCap * sc * (.6 + .5 * aB.z), .45); float a = aB.x + r.x * 6.2832, lean = .30 + .5 * fract(aB.z * 5.7); vec2 dir = vec2(cos(a), sin(a));
    float gu = texture2D(uNoise, p * .018 - uWind.xy * uTime * .07).r, fl = texture2D(uNoise, p * .11 - uWind.xy * uTime * .22).g; float bend = uWind.z * (smoothstep(.32, .68, gu) * 1.1 + (fl - .5) * .7 + .15) * tip * tip;
    vec2 off = dir * (uCap * .22 * fract(aB.z * 3.3) + lean * H * tip * tip) + vec2(-dir.y, dir.x) * position.x * step(.001, sc) + uWind.xy * bend * H * .95;
    transformed = vec3(p.x + off.x, 0., p.y + off.y); transformed.y = kBase(transformed.xz) + H * tip * (1. - .28 * bend) - .02; if (sc < .05) transformed = vec3(p.x, -50., p.y);
  } else transformed = vec3(p.x, -50., p.y);
}`;

export class Grass {
  meshes: THREE.Mesh[] = []; private mats: THREE.Material[] = []; private wins: THREE.Vector4[] = [];
  constructor(scene: THREE.Scene, u: Record<string, THREE.IUniform>, level: number) {
    if (level < 0) return;
    // [hücre boyu, kenar hücre sayısı, sap sayısı, sap genişliği, tepe yüksekliği]
    const L: [number, number, number, number, number][] = [[[0.72, 80, 7, 0.036, 0.42]], [[0.46, 118, 9, 0.028, 0.43], [1.0, 118, 8, 0.052, 0.45]], [[0.36, 172, 9, 0.026, 0.43], [0.85, 150, 9, 0.048, 0.45]]][level] as any;
    for (const [cell, n, bl, wd, cap] of L) {
      const g = new THREE.InstancedBufferGeometry(), P: number[] = [], B: number[] = [], I: number[] = [];
      for (let i = 0; i < bl; i++) { const a = i / bl * Math.PI * 2 + i * 0.7, z = (i * 0.618 + 0.17) % 1, o = P.length / 3; P.push(-wd, 0, 0, wd, 0, 0, 0, 1, 0); B.push(a, i, z, a, i, z, a, i, z); I.push(o, o + 1, o + 2); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 3)); const nr = new Float32Array(P.length); for (let i = 1; i < nr.length; i += 3) nr[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); g.setIndex(I);
      const c = new Float32Array(n * n * 2); for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++) { c[k++] = i; c[k++] = j; } g.setAttribute('aCell', new THREE.InstancedBufferAttribute(c, 2)); g.instanceCount = n * n;
      const win = new THREE.Vector4(0, 0, cell, n / 2); this.wins.push(win); // derinlik yazmaz: ince saplar AO geçişinde siyah benek üretiyordu; opakların en sonunda çizilir
      const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, depthWrite: false });
      applyWorldFx(m, { grime: 0, weather: false, uniforms: { ...u, uWin: { value: win }, uCap: { value: cap } }, key: 'kulgrass', vertPars: VPARS, vertMain: VMAIN, fragPars: 'varying vec3 vGc; varying float vGh;', fragColor: 'diffuseColor.rgb = vGc * (1. - .32 * uWet); kulEmis = 0.; if (uUnderground > .5) discard;' });
      const base = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => {
        base.call(m, sh, r);
        // applyWorldFx (uber:false) Lambert'te tanımsız roughness/metalness kullanıyor
        sh.fragmentShader = sh.fragmentShader.replace('kulRough = roughness; kulMetal = metalness;', 'kulRough = 1.; kulMetal = 0.;').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);').replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= .72 + .5 * vGh; reflectedLight.directDiffuse *= .8 + .4 * vGh;');
      };
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.receiveShadow = true; mesh.castShadow = false; mesh.name = 'grass'; scene.add(mesh); this.meshes.push(mesh); this.mats.push(m);
    }
  }
  update(fx: number, fz: number, vis: boolean): void { for (let i = 0; i < this.meshes.length; i++) { this.meshes[i].visible = vis; const w = this.wins[i]; w.x = Math.floor(fx / w.z) - w.w; w.y = Math.floor(fz / w.z) - w.w; } }
  dispose(): void { for (const m of this.meshes) { m.removeFromParent(); m.geometry.dispose(); } for (const m of this.mats) m.dispose(); this.meshes.length = 0; }
}
