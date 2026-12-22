import * as THREE from 'three';
import { env } from './env';

/** Tüm dünya yüzeylerinin paylaştığı GLSL: savaş sisi, bulut gölgesi, pus, yeraltı karartması. */
export const WORLD_PARS_GLSL = /* glsl */`
uniform float uTime, uMapSize, uFowOn, uWet, uSnow, uDust, uUnderground;
uniform sampler2D uNoise, uFow;
uniform vec3 uSunDir, uSunColor, uSkyColor, uGroundColor, uWind, uHazeColor;
uniform vec4 uCloud; uniform vec2 uHaze;
float kulCloud(vec3 p){
  vec2 q = (p.xz - uSunDir.xz * p.y / max(uSunDir.y, .2)) * uCloud.x + uWind.xy * uTime * uCloud.y * .35;
  float n = texture2D(uNoise, q).r * .65 + texture2D(uNoise, q * 2.3 + .37).r * .35;
  return 1. - uCloud.w * smoothstep(1. - uCloud.z - .12, 1. - uCloud.z + .16, n);
}
vec3 kulFow(vec3 c, vec3 p){
  vec2 f = mix(vec2(1.), texture2D(uFow, p.xz / uMapSize).rg, uFowOn);
  float l = dot(c, vec3(.299, .587, .114));
  vec3 hidden = mix(vec3(l), c, .35) * vec3(.34, .38, .46);
  vec3 unseen = vec3(.018, .022, .028) + hidden * .17;
  return mix(mix(unseen, hidden, f.g), c, f.r);
}
vec3 kulHaze(vec3 c, vec3 p, vec3 cam){
  float d = 1. - exp(-uHaze.x * max(0., distance(p, cam) - 40.)) ; d *= exp(-max(p.y, 0.) * uHaze.y);
  return mix(c, uHazeColor, clamp(d, 0., .85));
}`;

export function bindEnv(shader: { uniforms: Record<string, THREE.IUniform> }): void { for (const k in env) shader.uniforms[k] = (env as any)[k]; }

export interface WorldFxOpts {
  /** 'uber' malzeme: aMat(rough, metal, emissive, paint) vertex niteliği + kir/ıslaklık/kar */
  uber?: boolean;
  cloud?: boolean; fow?: boolean; haze?: boolean;
  grime?: number;                 // 0..1 kir gürültüsü
  weather?: boolean;              // kar/ıslaklık birikimi
  objectNoise?: boolean;          // gürültü yerel koordinatta (hareketli nesneler için true)
  /** ek GLSL enjeksiyonları */
  vertPars?: string; vertMain?: string;      // vertMain: `transformed` ve `objectNormal` hazırken (begin_vertex sonrası)
  fragPars?: string; fragColor?: string;     // fragColor: diffuseColor hazır (color_fragment sonrası); roughness için kulRough, kulMetal, kulEmis değişkenleri
  fragLit?: string;                          // outgoingLight hazır, fow'dan önce
  uniforms?: Record<string, THREE.IUniform>;
  key?: string;                              // enjeksiyon farklıysa benzersiz anahtar
}

/** MeshStandard/Physical/Lambert malzemeye dünya efektlerini enjekte eder. vWfx: dünya konumu, vWn: dünya normali, vObj: yerel konum. */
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
float kulRough, kulMetal, kulEmis;
${WORLD_PARS_GLSL}
${o.fragPars ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
kulRough = ${uber ? 'vMat.x' : 'roughness'}; kulMetal = ${uber ? 'vMat.y' : 'metalness'}; kulEmis = ${uber ? 'vMat.z' : '0.'};
{ vec3 np = ${objectNoise ? 'vObj' : 'vWfx'}; vec3 an = abs(vWn); vec2 uvn = an.y > .6 ? np.xz : (an.x > an.z ? np.zy : np.xy);
  vec4 n1 = texture2D(uNoise, uvn * .09), n2 = texture2D(uNoise, uvn * .55 + .3);
  float g = (n1.r - .5) * .55 + (n2.g - .5) * .35;
  diffuseColor.rgb *= 1. + g * ${(grime * 0.9).toFixed(3)}; kulRough = clamp(kulRough + g * .25, .05, 1.);
  ${weather ? `float up = smoothstep(.45, .85, vWn.y);
  float dst = uDust * up * smoothstep(.35, .7, n1.r + n2.g * .3); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .5, .36), dst * .6);
  diffuseColor.rgb *= 1. - .32 * uWet * (.5 + .5 * up); kulRough = mix(kulRough, kulRough * .42, uWet * (.35 + .65 * up));
  float sn = uSnow * smoothstep(.38, .62, vWn.y + (n2.r - .5) * .5); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .89, .94), sn); kulRough = mix(kulRough, .85, sn); kulMetal *= 1. - sn;` : ''}
}
${o.fragColor ?? ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = kulRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = kulMetal;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * kulEmis * 4.;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
${cloud ? '{ float cl = kulCloud(vWfx); reflectedLight.directDiffuse *= cl; reflectedLight.directSpecular *= cl; }' : ''}`)
      .replace('#include <opaque_fragment>', `${o.fragLit ?? ''}
${haze ? 'outgoingLight = kulHaze(outgoingLight, vWfx, cameraPosition);' : ''}
${fow ? 'outgoingLight = kulFow(outgoingLight, vWfx);' : ''}
#include <opaque_fragment>`);
    sh.fragmentShader = f;
  };
  const key = `kul|${uber}|${cloud}|${fow}|${haze}|${grime}|${weather}|${objectNoise}|${o.key ?? ''}`;
  mat.customProgramCacheKey = () => key;
  return mat;
}

/** Varsayılan vertex-renkli malzeme. GeoBuilder çıktısıyla çalışır. */
export function uberMaterial(o: WorldFxOpts & { params?: THREE.MeshStandardMaterialParameters } = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, ...o.params });
  return applyWorldFx(m, { uber: true, ...o });
}
