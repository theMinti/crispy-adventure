import * as THREE from 'three';
import { env } from './env'; // SÖZLEŞME — salt okunur

/** Tüm dünya yüzeylerinin paylaştığı GLSL: görüş maskesi, ışık ızgarası, bulut gölgesi, pus, kamera kesiti. */
export const WORLD_PARS_GLSL = /* glsl */`
uniform float uTime, uN, uWet, uSnow, uRain, uNight, uLightK, uInBld;
uniform sampler2D uNoise, uVis, uLight;
uniform vec3 uSunDir, uSunColor, uSkyColor, uGroundColor, uWind, uHazeColor, uPlayer;
uniform vec4 uCloud, uVisRect, uCut; uniform vec2 uHaze;
/* rgb: yapay ışık, a: gökyüzü erişimi */
vec4 siLight(vec3 p, vec3 n){ return texture2D(uLight, (p.xz + n.xz * .45) / uN); }
float siCloud(vec3 p){
  vec2 q = (p.xz - uSunDir.xz * p.y / max(uSunDir.y, .2)) * uCloud.x + uWind.xy * uTime * uCloud.y * .35;
  float n = texture2D(uNoise, q).r * .65 + texture2D(uNoise, q * 2.3 + .37).r * .35;
  return 1. - uCloud.w * smoothstep(1. - uCloud.z - .12, 1. - uCloud.z + .16, n);
}
float siVis(vec3 p){ vec2 u = (p.xz - uVisRect.xy) / uVisRect.z; vec2 e = step(vec2(0.), u) * step(u, vec2(1.)); return mix(1., texture2D(uVis, u).r * e.x * e.y, uVisRect.w); }
/* görülmeyen yer: soluk, koyu gri; ama okunur */
vec3 siFow(vec3 c, vec3 p){ float l = dot(c, vec3(.299, .587, .114)); vec3 h = mix(vec3(l), c, .55) * vec3(.60, .61, .63); return mix(h, c, siVis(p)); }
/* paralel izdüşümde pus her yerde aynı kalınlıkta */
vec3 siHaze(vec3 c, vec3 p, vec3 cam){ float d = 1. - exp(-uHaze.x * 16.); d *= exp(-max(p.y, 0.) * uHaze.y); return mix(c, uHazeColor, clamp(d, 0., .9)); }
/* Görme çemberi: oyuncunun önünü kapatan (kameraya ondan yakın) ve y0'dan yüksek parçalar, ekranda oyuncunun çevresindeki dairede 0 (kalsın)..1 (at). Bayer benzeri eşikle at: if(siCut(p,1.1) > siDither(gl_FragCoord.xy)) discard; */
float siCut(vec3 p, float y0){ vec3 V = vec3(uCut.x * .866, .5, uCut.y * .866), d = p - uPlayer - vec3(0., .9, 0.); float t = dot(d, V), r = length(d - V * t);
  return uCut.w * smoothstep(y0 - .1, y0 + .25, p.y) * smoothstep(.25, .6, dot(p.xz - uPlayer.xz, uCut.xy)) * (1. - smoothstep(uCut.z * .92, uCut.z, r)); }
float siDither(vec2 c){ return fract(52.9829189 * fract(dot(floor(c), vec2(.06711056, .00583715)))); }`; // IGN: Jimenez 2014 formülü

export function bindEnv(shader: { uniforms: Record<string, THREE.IUniform> }): void { for (const k in env) shader.uniforms[k] = (env as any)[k]; }

export interface WorldFxOpts {
  /** 'uber' malzeme: aMat(rough, metal, emissive, paint) vertex niteliği + kir/ıslaklık/kar */
  uber?: boolean;
  cloud?: boolean; fow?: boolean; haze?: boolean;
  grime?: number;                 // 0..1 kir gürültüsü
  weather?: boolean;              // kar/ıslaklık birikimi
  objectNoise?: boolean;          // gürültü yerel koordinatta (hareketli nesneler için true)
  cut?: number;                   // verilirse: bu yükseklikten (m) yukarısı kamera–oyuncu arasında noktalı kesilir (ağaç, direk, duvar)
  /** ek GLSL enjeksiyonları */
  vertPars?: string; vertMain?: string;      // vertMain: `transformed` ve `objectNormal` hazırken (begin_vertex sonrası)
  fragPars?: string; fragColor?: string;     // fragColor: diffuseColor hazır (color_fragment sonrası); roughness için siRough, siMetal, siEmis değişkenleri
  fragLit?: string;                          // outgoingLight hazır, fow'dan önce
  uniforms?: Record<string, THREE.IUniform>;
  key?: string;                              // enjeksiyon farklıysa benzersiz anahtar
}

/** MeshStandard/Physical malzemeye dünya efektlerini enjekte eder. vWfx: dünya konumu, vWn: dünya normali, vObj: yerel konum. */
export function applyWorldFx<T extends THREE.Material>(mat: T, o: WorldFxOpts = {}): T {
  const { uber = false, cloud = true, fow = true, haze = true, grime = 0.5, weather = true, objectNoise = false } = o;
  mat.onBeforeCompile = (sh) => {
    bindEnv(sh); if (o.uniforms) Object.assign(sh.uniforms, o.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vWfx; varying vec3 vWn; varying vec3 vObj; ${uber ? 'attribute vec4 aMat; varying vec4 vMat;' : ''}
uniform float uTime; uniform vec3 uWind; uniform sampler2D uNoise;
${o.vertPars ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
${uber ? 'vMat = aMat;' : ''} vObj = position;
${o.vertMain ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
{ vec4 w = vec4(transformed, 1.); vec3 wn = normal;
#ifdef USE_BATCHING
w = batchingMatrix * w; wn = mat3(batchingMatrix) * wn;
#endif
#ifdef USE_INSTANCING
w = instanceMatrix * w; wn = mat3(instanceMatrix) * wn;
#endif
vWfx = (modelMatrix * w).xyz; vWn = normalize(mat3(modelMatrix) * wn); }`);
    let f = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWfx; varying vec3 vWn; varying vec3 vObj; ${uber ? 'varying vec4 vMat;' : ''}
float siRough, siMetal, siEmis;
${WORLD_PARS_GLSL}
${o.fragPars ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
siRough = ${uber ? 'vMat.x' : 'roughness'}; siMetal = ${uber ? 'vMat.y' : 'metalness'}; siEmis = ${uber ? 'vMat.z' : '0.'};
{ vec3 np = ${objectNoise ? 'vObj' : 'vWfx'}; vec3 an = abs(vWn); vec2 uvn = an.y > .6 ? np.xz : (an.x > an.z ? np.zy : np.xy);
  vec4 n1 = texture2D(uNoise, uvn * .09), n2 = texture2D(uNoise, uvn * .55 + .3);
  float g = (n1.r - .5) * .55 + (n2.g - .5) * .35;
  diffuseColor.rgb *= 1. + g * ${(grime * 0.9).toFixed(3)}; siRough = clamp(siRough + g * .25, .05, 1.);
  ${weather ? `float up = smoothstep(.45, .85, vWn.y);
  float sky = texture2D(uLight, vWfx.xz / uN).a; float wt = uWet * sky, sw = uSnow * sky;
  diffuseColor.rgb *= 1. - .32 * wt * (.5 + .5 * up); siRough = mix(siRough, siRough * .42, wt * (.35 + .65 * up));
  float sn = sw * smoothstep(.38, .62, vWn.y + (n2.r - .5) * .5); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .89, .94), sn); siRough = mix(siRough, .85, sn); siMetal *= 1. - sn;` : ''}
}
${o.cut !== undefined ? `if (siCut(vWfx, ${o.cut.toFixed(2)}) > siDither(gl_FragCoord.xy)) discard;` : ''}
${o.fragColor ?? ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = siRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = siMetal;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * siEmis * 4.;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
{ vec4 lg = siLight(vWfx, vWn); float sk = mix(.32, 1., lg.a); reflectedLight.indirectDiffuse *= sk; reflectedLight.indirectSpecular *= sk;
  reflectedLight.indirectDiffuse += diffuseColor.rgb * lg.rgb * uLightK * (.55 + .45 * vWn.y) * exp(-max(vWfx.y - 2.6, 0.) * .45);
  ${cloud ? 'float cl = mix(1., siCloud(vWfx), 1. - uNight); reflectedLight.directDiffuse *= cl; reflectedLight.directSpecular *= cl;' : ''} }`)
      .replace('#include <opaque_fragment>', `${o.fragLit ?? ''}
${haze ? 'outgoingLight = siHaze(outgoingLight, vWfx, cameraPosition);' : ''}
${fow ? 'outgoingLight = siFow(outgoingLight, vWfx);' : ''}
#include <opaque_fragment>`);
    sh.fragmentShader = f;
  };
  const key = `si|${uber}|${cloud}|${fow}|${haze}|${grime}|${weather}|${objectNoise}|${o.cut}|${o.key ?? ''}`;
  mat.customProgramCacheKey = () => key;
  return mat;
}

/** Varsayılan vertex-renkli malzeme. GeoBuilder çıktısıyla çalışır. */
export function uberMaterial(o: WorldFxOpts & { params?: THREE.MeshStandardMaterialParameters } = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, ...o.params });
  return applyWorldFx(m, { uber: true, ...o });
}
