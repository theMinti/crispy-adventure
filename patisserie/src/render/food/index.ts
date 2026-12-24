// Yemek malzemeleri: tek ana shader (MeshPhysicalMaterial + onBeforeCompile), 3 program grubu; desen seçimi uniform ile (yeniden derleme yok).
import * as THREE from 'three';
import type { FoodKind, FoodMaterial, FoodParams } from '../contracts'; import type { Quality } from '../shared/env';
import { KINDS } from './kinds'; import { noiseUniforms } from './noise'; import { FRAG_AO, FRAG_COLOR, FRAG_LIGHT, FRAG_MAIN, FRAG_PARS, VERT_MAIN, VERT_PARS } from './shader';
const uFQ = { value: 2 };
/** low: parıltı ve ince gölge örneği kısılır (yeniden derleme yok) */
export function setFoodQuality(q: Quality) { uFQ.value = q === 'low' ? 0 : q === 'med' ? 1 : 2; }
const DIR = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]';
const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace(DIR, 'fLit = directLight.color * ( receiveShadow ? fThin( directionalShadowMap[ i ], vDirectionalShadowCoord[ i ], directionalShadowMatrix[ i ] ) : 1.0 );\n\t\t' + DIR);
function patch(s: THREE.WebGLProgramParametersWithUniforms, g: number) {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <fog_vertex>', '#include <fog_vertex>\n' + VERT_MAIN);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n#define FOOD_G ${g}\n${FRAG_PARS}`)
    .replace('#include <color_fragment>', FRAG_COLOR).replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + FRAG_LIGHT)
    .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n' + FRAG_MAIN)
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\n material.clearcoat *= fCC;\n#endif')
    .replace('#include <lights_fragment_begin>', LIGHTS).replace('#include <aomap_fragment>', FRAG_AO);
}
export function food(kind: FoodKind, p: FoodParams = {}): FoodMaterial {
  const k = KINDS[kind] ?? KINDS.dough, m = new THREE.MeshPhysicalMaterial({ color: k.c, roughness: k.r }) as FoodMaterial, last: FoodParams = {};
  m.shadowSide = THREE.FrontSide; // gölge haritasında ön yüz: fThin gerçek kalınlığı görsün (varsayılan arka yüzdür, kalın pasta da ışık geçirir görünür)
  if (k.g === 2) { m.clearcoat = k.cc ?? 0.5; m.clearcoatRoughness = k.ccr ?? 0.2; }
  const u = { ...noiseUniforms(), uFQ, uFA: { value: new THREE.Vector4(k.bake ?? (k.raw ? 0 : 0.5), k.raw ?? 0, 0, 1) }, uFB: { value: new THREE.Vector4(0, k.sss, k.crack ?? 0, k.top ?? 0) }, uFC: { value: new THREE.Vector4(k.depth ?? 0, k.glint ?? 0, 0, 0) }, uC2: { value: new THREE.Color(k.c2) }, uDC: { value: new THREE.Color('#fffdf8') }, uTint: { value: new THREE.Color(k.tint) }, uPat: { value: k.p } };
  const A = u.uFA.value, B = u.uFB.value;
  m.food = { kind, set(q) {
    Object.assign(last, q);
    if (q.color !== undefined) m.color.set(q.color); if (q.color2 !== undefined) u.uC2.value.set(q.color2); if (q.dustColor !== undefined) u.uDC.value.set(q.dustColor);
    if (q.bake !== undefined) A.x = Math.min(1, Math.max(0, q.bake)); if (q.scale !== undefined) A.w = Math.max(0.01, q.scale); if (q.seed !== undefined) u.uFC.value.z = (q.seed * 0.61803) % 7;
    if (q.gloss !== undefined) { A.z = q.gloss; if (k.g === 2) { m.clearcoat = Math.min(1, Math.max(0.02, (k.cc ?? 0.5) + (q.gloss - 0.5) * 0.9)); m.clearcoatRoughness = Math.max(0.02, (k.ccr ?? 0.2) * (1.6 - 1.2 * q.gloss)); } }
    if (q.dust !== undefined) B.x = q.dust; if (q.sss !== undefined) B.y = q.sss; if (q.crack !== undefined) B.z = q.crack;
    if (q.opacity !== undefined) { m.opacity = q.opacity; if (q.opacity < 1 && !m.transparent) { m.transparent = true; m.needsUpdate = true; } }
    if (q.vertexColors !== undefined && q.vertexColors !== m.vertexColors) { m.vertexColors = q.vertexColors; m.needsUpdate = true; }
  } };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); patch(s, k.g); }; m.customProgramCacheKey = () => 'food' + k.g; m.name = 'food:' + kind;
  m.clone = (() => { const c = food(kind, last); c.side = m.side; c.color.copy(m.color); return c; }) as any;
  m.food.set({ ...(k.op ? { opacity: k.op } : {}), ...p }); return m;
}
