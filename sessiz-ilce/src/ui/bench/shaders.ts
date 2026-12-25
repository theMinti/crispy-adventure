// Silah tezgâhı gölgelendiricileri. Künye: docs/credits/bench.md
import * as THREE from 'three';
import { env } from '../../render/shared/env';
import { uberMaterial } from '../../render/shared/worldfx';

/**
 * Lamba huzmesi.
 * Uyarlandı: @pmndrs/vanilla `SpotLightMaterial` (drei-vanilla) — https://github.com/pmndrs/drei-vanilla — © 2023 Poimandres, MIT.
 * Alınan: tepeye uzaklıkla sönüm (vIntensity) ve kenarda `pow(dot(normal, z), anglePower)` yumuşaması.
 * Bu proje için eklendi: huzme içinde akan toz bulutu (uNoise), tabana doğru erime, lamba titremesi.
 */
export function lampBeam(color: THREE.ColorRepresentation): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { spotPosition: { value: new THREE.Vector3() }, attenuation: { value: 1.25 }, anglePower: { value: 3.2 }, lightColor: { value: new THREE.Color(color) }, opacity: { value: .2 }, uTime: { value: 0 }, uNoise: env.uNoise },
    vertexShader: /* glsl */`
      varying vec3 vNormal; varying float vIntensity; varying vec3 vW; uniform vec3 spotPosition; uniform float attenuation;
      void main() {
        vNormal = normalize(normalMatrix * normal); vec4 worldPosition = modelMatrix * vec4(position, 1.); vW = worldPosition.xyz;
        vIntensity = 1. - clamp(distance(worldPosition.xyz, spotPosition) / attenuation, 0., 1.);
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vNormal; varying float vIntensity; varying vec3 vW; uniform vec3 lightColor; uniform float anglePower, opacity, uTime; uniform sampler2D uNoise;
      void main() {
        vec3 n = normalize(vNormal); float angleIntensity = pow(abs(n.z), anglePower);
        float d1 = texture2D(uNoise, vW.xy * .55 + vec2(uTime * .006, -uTime * .011)).r, d2 = texture2D(uNoise, vec2(vW.x + vW.z, vW.y) * 1.4 + vec2(-uTime * .013, uTime * .008)).g;
        float dust = .45 + 1.1 * d1 * (.5 + d2);
        gl_FragColor = vec4(lightColor, vIntensity * vIntensity * angleIntensity * dust * opacity * smoothstep(0., .16, vW.y));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
}

/**
 * Huzmede asılı toz zerreleri.
 * Uyarlandı: @pmndrs/vanilla `Sparkles` (SparklesImplMaterial) — https://github.com/pmndrs/drei-vanilla — © 2023 Poimandres, MIT.
 * Alınan: zerre başına gürültüyle sin/cos salınımı, uzaklıkla nokta boyu, `k / uzaklık` parlama profili. Eklendi: koninin dışında sönme.
 */
export function dustMotes(count: number, lamp: THREE.Vector3, halfAngle: number): THREE.Points {
  const g = new THREE.BufferGeometry(), p = new Float32Array(count * 3), n = new Float32Array(count * 3), s = new Float32Array(count); let r = 7; const rnd = () => (r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < count; i++) { p.set([(rnd() - .5) * 1.5, .04 + rnd() * .85, (rnd() - .5) * .9], i * 3); n.set([rnd(), rnd(), rnd()], i * 3); s[i] = .35 + rnd() * rnd() * 1.3; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('noise', new THREE.BufferAttribute(n, 3)); g.setAttribute('size', new THREE.BufferAttribute(s, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: { value: 0 }, pixelRatio: { value: 1 }, uLamp: { value: lamp }, uCone: { value: Math.tan(halfAngle) } },
    vertexShader: /* glsl */`
      uniform float pixelRatio, time, uCone; uniform vec3 uLamp; attribute float size; attribute vec3 noise; varying float vOpacity;
      void main() {
        vec4 modelPosition = modelMatrix * vec4(position, 1.);
        modelPosition.y += sin(time * .11 + noise.x * 40.) * .06 - mod(time * .006 * (.4 + noise.y), .1); modelPosition.z += cos(time * .09 + noise.y * 40.) * .05; modelPosition.x += cos(time * .13 + noise.z * 40.) * .07;
        vec4 viewPosition = viewMatrix * modelPosition; gl_Position = projectionMatrix * viewPosition; gl_PointSize = size * 11. * pixelRatio / -viewPosition.z;
        float h = max(uLamp.y - modelPosition.y, .001), r = length(modelPosition.xz - uLamp.xz) / (h * uCone);
        vOpacity = (1. - smoothstep(.55, 1.05, r)) * (.35 + .65 * sin(time * (.3 + noise.x * .5) + noise.z * 30.) * sin(time * .21 + noise.y * 30.)) * smoothstep(1.1, .2, h);
      }`,
    fragmentShader: /* glsl */`
      varying float vOpacity;
      void main() { float distanceToCenter = distance(gl_PointCoord, vec2(.5)); float strength = .05 / distanceToCenter - .1; gl_FragColor = vec4(vec3(1., .78, .5), clamp(strength * vOpacity, 0., 1.) * .55);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; return o;
}

/**
 * Hayalet parça: takılsaydı nasıl dururdu; ayrıca seçili/uyarılı parçanın üstüne binen ince vurgu.
 * Uyarlandı: LYGIA `lighting/common/schlick.glsl` + `math/pow5.glsl` (Fresnel) ve `generative/random.glsl` (sinüssüz karma) —
 * https://github.com/patriciogonzalezvivo/lygia — Contributor: Patricio Gonzalez Vivo, Prosperity Public License 3.0.0 (ticari olmayan); random: © 2014 David Hoskins, MIT.
 * Bu proje için yazıldı: tarama çizgileri, soldan sağa "kopya kâğıdı" açılması, taneli kenar.
 */
export function ghostMaterial(color: THREE.ColorRepresentation, o: { fill?: number; lines?: number; overlay?: boolean } = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: !o.overlay, polygonOffset: !!o.overlay, polygonOffsetFactor: -2, polygonOffsetUnits: -2, blending: o.overlay ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uColor: { value: new THREE.Color(color) }, uFill: { value: o.fill ?? .3 }, uLines: { value: o.lines ?? 1 }, uTime: { value: 0 }, uReveal: { value: 1 }, uX: { value: new THREE.Vector2(-.5, .5) }, uK: { value: 1 } },
    vertexShader: /* glsl */`
      varying vec3 vN, vV, vL;
      void main() { vL = position; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`
      varying vec3 vN, vV, vL; uniform vec3 uColor; uniform vec2 uX; uniform float uFill, uLines, uTime, uReveal, uK;
      float pow5(float v) { float v2 = v * v; return v2 * v2 * v; }
      float schlick(float f0, float f90, float VoH) { return f0 + (f90 - f0) * pow5(1. - VoH); }
      float random(vec2 st) { vec3 p3 = fract(vec3(st.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      void main() {
        float x = (vL.x - uX.x) / max(uX.y - uX.x, 1e-3), edge = uReveal * 1.25 - x; if (edge + (random(floor(gl_FragCoord.xy * .5)) - .5) * .22 < 0.) discard;
        float f = schlick(uFill, 1., clamp(abs(dot(normalize(vN), normalize(vV))), 0., 1.)), key = .55 + .45 * vN.y;
        float ln = mix(1., .62 + .38 * smoothstep(.25, .6, abs(fract(gl_FragCoord.y / 5. + uTime * .35) - .5) * 2.), uLines);
        float front = smoothstep(.16, .0, edge) * step(uReveal, .999);
        gl_FragColor = vec4(uColor * (.55 + .75 * f) * (.7 + .3 * key) + front * .7, clamp((f * ln + front) * uK, 0., .96));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
}

/**
 * Tezgâh yüzeyi: tahta kalaslar, yağ lekesi, bıçak izleri, çekiç gömüğü.
 * `cellular` — webgl-noise `cellular2D.glsl`, © 2011 Stefan Gustavson, MIT — https://github.com/stegu/webgl-noise (GLSL ES'e uyarlandı, F1/F2 aynen).
 * Kalas, damar, leke ve çizik düzeni bu proje için yazıldı.
 */
const CELLULAR = /* glsl */`
vec3 bn289(vec3 x){ return x - floor(x * (1. / 289.)) * 289.; } vec2 bn289(vec2 x){ return x - floor(x * (1. / 289.)) * 289.; }
vec3 bnMod7(vec3 x){ return x - floor(x * (1. / 7.)) * 7.; } vec3 bnPermute(vec3 x){ return bn289((34. * x + 1.) * x); }
vec2 cellular(vec2 P){ const float K = .142857142857, Ko = .428571428571;
  vec2 Pi = bn289(floor(P)), Pf = fract(P); vec3 oi = vec3(-1., 0., 1.), of = vec3(-.5, .5, 1.5), px = bnPermute(Pi.x + oi), p = bnPermute(px.x + Pi.y + oi);
  vec3 ox = fract(p * K) - Ko, oy = bnMod7(floor(p * K)) * K - Ko, dx = Pf.x + .5 + ox, dy = Pf.y - of + oy, d1 = dx * dx + dy * dy;
  p = bnPermute(px.y + Pi.y + oi); ox = fract(p * K) - Ko; oy = bnMod7(floor(p * K)) * K - Ko; dx = Pf.x - .5 + ox; dy = Pf.y - of + oy; vec3 d2 = dx * dx + dy * dy;
  p = bnPermute(px.z + Pi.y + oi); ox = fract(p * K) - Ko; oy = bnMod7(floor(p * K)) * K - Ko; dx = Pf.x - 1.5 + ox; dy = Pf.y - of + oy; vec3 d3 = dx * dx + dy * dy;
  vec3 d1a = min(d1, d2); d2 = max(d1, d2); d2 = min(d2, d3); d1 = min(d1a, d2); d2 = max(d1a, d2); d1.xy = (d1.x < d1.y) ? d1.xy : d1.yx; d1.xz = (d1.x < d1.z) ? d1.xz : d1.zx;
  d1.yz = min(d1.yz, d2.yz); d1.y = min(d1.y, d1.z); d1.y = min(d1.y, d2.x); return sqrt(d1.xy); }`;
export function benchWood(): THREE.MeshStandardMaterial {
  return uberMaterial({
    key: 'bench-wood', grime: 0, weather: false, cloud: false, fow: false, haze: false, objectNoise: true, fragPars: CELLULAR, fragColor: /* glsl */`
{ vec2 q = vObj.xz; float pi = floor(q.y / .158), pv = fract(q.y / .158); vec4 h = texture2D(uNoise, vec2(pi * .137 + .05, .31));
  vec2 g = vec2(q.x * .32 + h.a * 7., pv * .16 + pi * .37); float warp = texture2D(uNoise, g * vec2(1.1, .5)).r;
  float rings = abs(fract((pv * 1.6 + warp * 3.2 + q.x * .12) * 2.6) - .5) * 2., fine = texture2D(uNoise, vec2(q.x * .9 + h.a, q.y * 11.)).g, pore = texture2D(uNoise, vec2(q.x * 3., q.y * 34.)).g;
  vec3 c = mix(vec3(.105, .066, .038), vec3(.25, .165, .098), smoothstep(.1, .95, rings * .45 + fine * .6)); c *= .72 + .5 * h.r + .25 * (pore - .5);
  float gap = smoothstep(.0, .022, pv) * smoothstep(1., .978, pv); c *= mix(.18, 1., gap);
  float butt = abs(q.x - (h.a - .5) * 1.5); c *= mix(.25, 1., smoothstep(.0, .0035, butt));
  float stain = smoothstep(.5, .66, texture2D(uNoise, q * .75 + .13).r + .12 * (fine - .5)), wear = smoothstep(.45, .7, texture2D(uNoise, q * vec2(.5, 1.1) + .61).r);
  c = mix(c, c * vec3(.34, .31, .28), stain * .85); c = mix(c, vec3(.36, .27, .18), wear * .28 * gap);
  vec2 cel = cellular(q * 24.); float dent = smoothstep(.17, .1, cel.x) * step(.62, texture2D(uNoise, q * 2.3).a * .4 + warp); c *= 1. - .45 * dent;
  vec2 sr = mat2(.83, .55, -.55, .83) * q; float cut = smoothstep(.985, 1., texture2D(uNoise, vec2(sr.x * .35, sr.y * 21.)).g * 1.32) + smoothstep(.985, 1., texture2D(uNoise, vec2(q.x * .4 + q.y * .3, q.y * 17. - q.x * 3.)).g * 1.3); c = mix(c, vec3(.42, .33, .23), clamp(cut, 0., 1.) * .35);
  if (vWn.y < .5) c *= .7; diffuseColor.rgb = c; siRough = clamp(.86 - .42 * stain + .1 * (1. - gap) - .12 * wear, .3, 1.); siMetal = 0.; }` });
}
/** Boyalı/paslı metal, kumaş, kutu gibi küçük parçalar: köşe renginin üstüne pas ve yağ. */
export function benchProps(): THREE.MeshStandardMaterial {
  return uberMaterial({
    key: 'bench-prop', grime: 0, weather: false, cloud: false, fow: false, haze: false, objectNoise: true, fragPars: CELLULAR, fragColor: /* glsl */`
{ vec3 an = abs(vWn); vec2 q = an.y > .6 ? vObj.xz : (an.x > an.z ? vObj.zy : vObj.xy); float a = texture2D(uNoise, q * 1.3).r, b = texture2D(uNoise, q * 6.).g; vec2 cel = cellular(q * 60.);
  float rust = smoothstep(.52, .7, a + (b - .5) * .5) * step(.3, vMat.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16, .07, .032) * (.6 + b), rust * .75); siMetal *= 1. - rust; siRough = mix(siRough, .92, rust);
  diffuseColor.rgb *= .72 + .5 * b; diffuseColor.rgb *= 1. - .25 * smoothstep(.2, .06, cel.x); siRough = clamp(siRough + (a - .5) * .3, .12, 1.); }` });
}
