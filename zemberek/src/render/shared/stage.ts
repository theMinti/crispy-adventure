// Ortak uniformlar + boya/ahşap/kadife malzemesi. SÖZLEŞME (ana oturum düzenler).
import * as THREE from 'three';
import type { FrameCtx } from '../../core/types';
export const U = {
  uTime: { value: 0 }, uBeat: { value: 0 },      // uBeat: sürekli vuruş sayacı
  uEnergy: { value: new THREE.Vector3() },       // genel, bas, tiz
  uSpring: { value: 1 }, uDyn: { value: 0.5 },
  uMood: { value: new THREE.Color(0xffd9a8) },   // parçanın ışık rengi (ışık modülü yazar)
};
export function updateU(c: FrameCtx): void { U.uTime.value = c.time; U.uBeat.value = c.beat; U.uEnergy.value.set(c.energy.all, c.energy.low, c.energy.high); U.uSpring.value = c.spring; U.uDyn.value = c.dyn; }
/** Palet: bütün modüller buradan alsın */
export const PAL = {
  petrol: 0x0f3b40, petrolDark: 0x082226, petrolLight: 0x2b6d70, walnut: 0x5a3521, walnutDark: 0x331c12, maple: 0xc98d4f, lime: 0xe3c08a,
  brass: 0xc9963e, brassDark: 0x7d5722, ivory: 0xf1e6d0, plum: 0x4a2036, tile: 0x9fc9bd, ink: 0x14191c, coral: 0xff6f59, sea: 0x63d6b5, sun: 0xffc94d, lilac: 0xb692ff,
};
const NOISE = /* glsl */`
float zh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float zn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(zh(i),zh(i+vec3(1,0,0)),f.x),mix(zh(i+vec3(0,1,0)),zh(i+vec3(1,1,0)),f.x),f.y),mix(mix(zh(i+vec3(0,0,1)),zh(i+vec3(1,0,1)),f.x),mix(zh(i+vec3(0,1,1)),zh(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
/**
 * GeoBuilder geometrileri için (color + aMat). aMat.w: 0 düz boya, 0..1 ahşap damarı, 2 kadife, 3 porselen.
 * Damar nesne yerel uzayında (InstancedMesh'te instanceMatrix ÖNCESİ), Y ekseni boyunca akar. `hook` ile ek GLSL sokulabilir; farklı hook'a farklı key ver.
 */
export function toyMaterial(o: THREE.MeshPhysicalMaterialParameters & { key?: string; hook?: (s: THREE.WebGLProgramParametersWithUniforms) => void } = {}): THREE.MeshPhysicalMaterial {
  const { key = 'toy', hook, ...rest } = o; const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...rest });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMat;varying vec4 vMatK;varying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMatK=aMat;vObj=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vMatK;varying vec3 vObj;uniform float uTime,uBeat,uSpring,uDyn;uniform vec3 uEnergy,uMood;' + NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float wK=vMatK.w<=1.?vMatK.w:0.;
        if(wK>0.){vec3 wp=vObj*vec3(38.,3.2,38.);float w1=zn(wp+zn(vObj*7.)*2.5);float ring=.5+.5*sin((vObj.x+vObj.z*.6)*90.+w1*7.);diffuseColor.rgb*=1.-wK*(.34*w1+.16*ring*ring);diffuseColor.rgb+=wK*.02*vec3(1.,.5,.2);}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness*vMatK.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*vMatK.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vMatK.z*4.;')
      .replace('#include <opaque_fragment>', `
        if(vMatK.w>1.5&&vMatK.w<2.5){float fr=pow(1.-saturate(dot(normalize(vNormal),normalize(vViewPosition))),2.5);outgoingLight+=diffuseColor.rgb*fr*1.6*(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse+.02);}
        #include <opaque_fragment>`);
    hook?.(s);
  };
  m.customProgramCacheKey = () => key; return m;
}
