// Dükkâna özgü malzemeler: balıksırtı meşe zemin, bombeli vitrin camı (Fresnel), opal küre, yaprak, kumaş.
import * as THREE from 'three';
import { brass, kitNoise, marble, paint, plaster, wood } from '../kitchen/materials';

/** Balıksırtı (herringbone) meşe parke: dünya xz'sinde, 45° döndürülmüş, tahta 9×54 cm; her tahtanın lifi, tonu ve yatıklığı ayrı */
function herringbone() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.4 }); m.envMapIntensity = 0.45;
  m.onBeforeCompile = s => {
    s.uniforms.uKNoise = { value: kitNoise() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHP;').replace('#include <project_vertex>', '#include <project_vertex>\nvHP = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      varying vec3 vHP; uniform sampler2D uKNoise;
      float hh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      const float HW = .09, HN = 6.; vec2 hp = mat2(.70711, .70711, -.70711, .70711) * vHP.xz / HW, hc = floor(hp);
      float hk = mod(hc.x - hc.y, 2. * HN); bool hz = hk < HN; vec2 h0 = hz ? vec2(hc.x - hk, hc.y) : vec2(hc.x, hc.y - (2. * HN - 1. - hk));
      vec2 hl = hp - h0; if (!hz) hl = hl.yx; // hl.x boyuna 0..N, hl.y enine 0..1
      float r1 = hh(h0 + (hz ? 0. : 51.3)), r2 = hh(h0.yx * 1.7 + 9.1), r3 = hh(h0 + 77.7);
      vec2 huv = hl * HW; float hpx = max(length(fwidth(hp)) * HW * .7, 1e-5), hd = min(min(hl.x, HN - hl.x), min(hl.y, 1. - hl.y)) * HW;
      float hg = (1. - smoothstep(.0007 - hpx * .5, .0010 + hpx, hd)) * min(1., .0028 / hpx), hb = 1. - smoothstep(0., .004 + hpx, hd);
      vec2 ho = huv + vec2(r1 * 9., r2 * 7.);
      float big = texture2D(uKNoise, ho * vec2(.55, 1.6)).r, ring = .5 + .5 * cos((big * 5. + ho.y * 16.) * 6.283);
      float fib = texture2D(uKNoise, ho * vec2(2.1, 13.)).b * .6 + texture2D(uKNoise, ho * vec2(4.6, 31.)).b * .4;
      float t = clamp(ring * .42 + (fib - .5) * 1.1 + .12, 0., 1.);
      vec3 hcol = mix(vec3(.62, .385, .19), vec3(.33, .175, .075), t * .72); hcol *= .82 + r1 * .36; hcol = mix(hcol, hcol * vec3(1.10, .97, .84), r3);
      float wear = texture2D(uKNoise, vHP.xz * .19).g;
      diffuseColor.rgb = hcol * (1. - hg * .72) * (.94 + wear * .12);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(.33 + (wear - .5) * .22 + (fib - .5) * .18 + hg * .35 + r2 * .07, .08, 1.);')
      .replace('#include <normal_fragment_maps>', /* glsl */`{ vec2 a = hz ? vec2(.70711, -.70711) : vec2(.70711, .70711), b = hz ? vec2(.70711, .70711) : vec2(.70711, -.70711);
        float ey = hl.y > .5 ? 1. : -1.; vec2 dn = a * (r2 - .5) * .012 + b * ((r3 - .5) * .022 + (fib - .5) * .03 + ey * hb * .10 * step(min(hl.y, 1. - hl.y), min(hl.x, HN - hl.x)));
        normal = normalize(normal + (viewMatrix * vec4(dn.x, 0., dn.y, 0.)).xyz); }`);
  };
  m.customProgramCacheKey = () => 'shop-herringbone'; return m;
}
/** Cam: gövde neredeyse görünmez, kenarda (Fresnel) ve parlamada opaklaşır. Yansıma alfaya bölünür: normal karışımda hem HDR hem doğrudan ekranda aynı durur */
export function clearGlass(tint = 0xdff2ea, base = 0.012) {
  const m = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.03, metalness: 0, transparent: true, opacity: base, depthWrite: false, side: THREE.DoubleSide }); m.envMapIntensity = 0.5;
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', /* glsl */`
      float gF = pow(1. - clamp(abs(dot(normalize(vViewPosition), normal)), 0., 1.), 4.); float gA = clamp(diffuseColor.a + gF * .14, 0., 1.);
      vec3 gS = totalSpecular * .5; gS /= 1. + .6 * max(gS.r, max(gS.g, gS.b)); // geniş yansıma ürünü örtmesin, parıltı kalsın
      float gO = clamp(gA + dot(gS, vec3(.07)), .001, .9); outgoingLight = (totalDiffuse * gA + gS) / gO; gl_FragColor = vec4(outgoingLight, gO);`); };
  m.customProgramCacheKey = () => 'shop-glass'; return m;
}
function globe() {
  const m = new THREE.MeshStandardMaterial({ color: 0xfff6e6, roughness: 0.18, emissive: 0xffdca6, emissiveIntensity: 1.2 });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= mix(.42, 1.15, pow(clamp(dot(normalize(vViewPosition), normalize(vNormal)), 0., 1.), .8));'); };
  m.customProgramCacheKey = () => 'shop-globe'; return m;
}
export function shopMats(board: THREE.Texture, prints: THREE.Texture) {
  const V = { vertexColors: true };
  return {
    floor: herringbone() as THREE.Material, wall: plaster(0xffffff, V), paint: paint(0xffffff, { ...V, rough: 0.36 }), brass: brass(), marble: marble(), wood: wood(0xb98552, V), woodY: wood(0xb98552, { ...V, grain: 'y' }),
    enamel: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.08 }), leaf: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }),
    glass: clearGlass(), globe: globe(), led: new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffe3b5, emissiveIntensity: 3 }), board: new THREE.MeshStandardMaterial({ map: board, roughness: 0.92, envMapIntensity: 0.5 }), prints: new THREE.MeshStandardMaterial({ map: prints, roughness: 0.75 }),
  };
}
export type MatKey = keyof ReturnType<typeof shopMats>;
