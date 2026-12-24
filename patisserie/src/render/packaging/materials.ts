// Paketleme malzemeleri: karton/kraft/yaldız, saten, selofan/cam, porselen-metal-kumaş. Hepsi MeshPhysicalMaterial üstüne.
import * as THREE from 'three';
import { inkOf, paperTex, patternTex, type Pattern } from './textures';
// Eğimden normal: M. S. Mikkelsen, "Bump Mapping Unparametrized Surfaces on the GPU"; three.js bumpmap_pars_fragment (MIT) biçiminden uyarlandı.
// Fark: yükseklik ekran türeviyle değil, dokudaki eğim · dFdx(uv) zincir kuralıyla gelir (2×2 blok gürültüsü yok).
const PERT = /* glsl */ `uniform sampler2D uPap; vec3 pkTilt( vec3 P, vec3 N, vec2 dH ) { vec3 sx = dFdx( P ), sy = dFdy( P ), r1 = cross( sy, N ), r2 = cross( N, sx ); float det = dot( sx, r1 ); return normalize( abs( det ) * N - sign( det ) * ( dH.x * r1 + dH.y * r2 ) ); }`;
type U = Record<string, THREE.IUniform>;
interface Patch { key: string; u: U; vp?: string; vb?: string; fp?: string; color?: string; rough?: string; normal?: string; phys?: string; opaque?: string }
function patch<T extends THREE.Material>(m: T, p: Patch): T {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, p.u, { uPap: { value: paperTex() } }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${p.vp ?? ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${p.vb ?? ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${PERT}\n${p.fp ?? ''}`).replace('#include <color_fragment>', `#include <color_fragment>\n${p.color ?? ''}`).replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${p.rough ?? ''}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${p.normal ?? ''}`).replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${p.phys ?? ''}`); if (p.opaque) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', p.opaque);
  }; m.customProgramCacheKey = () => 'pk-' + p.key; return m;
}
const cache = new Map<string, THREE.Material>(); const memo = <T extends THREE.Material>(k: string, f: () => T): T => { let m = cache.get(k) as T | undefined; if (!m) cache.set(k, (m = f())); return m; };
export const GOLD = new THREE.Color('#e0ae55');

/** Karton / kraft / ince kâğıt / baskılı teneke. Geometri: uv = metre/TILE, aPrint: 0 ham iç yüz, 1 baskılı dış yüz, 2 düz yaldız */
export interface BoardOpts { color: string; inside?: string; pattern?: Pattern; ink?: string; kraft?: number; crumple?: number; crScale?: number; fibre?: number; gloss?: boolean; twoSided?: boolean; glow?: number }
export function boardMat(o: BoardOpts) {
  return memo('board' + JSON.stringify(o), () => {
    const m = new THREE.MeshPhysicalMaterial({ roughness: o.gloss ? 0.34 : 0.74, side: o.twoSided ? THREE.DoubleSide : THREE.FrontSide, clearcoat: o.gloss ? 0.85 : 0, clearcoatRoughness: 0.12, sheen: o.gloss ? 0 : 0.25, sheenRoughness: 0.8, sheenColor: new THREE.Color('#fff4e2') });
    return patch(m, { key: `board${o.twoSided ? 2 : 1}`, u: { uCol: { value: new THREE.Color(o.color) }, uIns: { value: new THREE.Color(o.inside ?? '#f7f1e6') }, uInk: { value: o.ink ? new THREE.Color(o.ink) : inkOf(o.color) }, uFoil: { value: GOLD }, uPat: { value: patternTex(o.pattern ?? 'none') }, uK: { value: new THREE.Vector4(o.kraft ?? 0, o.crumple ?? 0, o.crScale ?? 0.5, o.fibre ?? 0.16) }, uGlow: { value: o.glow ?? 0 } },
      vp: 'attribute float aPrint; varying float vPr; varying vec2 vPv;', vb: 'vPr = aPrint; vPv = uv;',
      fp: 'uniform vec3 uCol, uIns, uInk, uFoil; uniform sampler2D uPat; uniform vec4 uK; uniform float uGlow; varying float vPr; varying vec2 vPv; float pkFoil;',
      color: /* glsl */ `vec4 pkP = texture2D( uPap, vPv * 1.7 ), pkP2 = texture2D( uPap, vPv * 0.47 + 0.3 ), pkT = texture2D( uPat, vPv ); float pkO = step( 0.5, vPr );
        ${o.twoSided ? 'pkO *= gl_FrontFacing ? 1.0 : 0.0;' : ''}
        float pkFib = ( pkP.b - 0.42 ) + ( pkP2.b - 0.42 ) * 0.7; vec3 pkC = mix( uIns, uCol, pkO ) * ( 1.0 + pkFib * uK.w ); pkC *= 1.0 - uK.x * ( pkP.a * 0.34 + pkP2.a * 0.22 ); pkC += uK.x * 0.05 * pkP2.a * pkP.b;
        pkC = mix( pkC, uInk, pkT.r * pkO * ( 0.95 - 0.5 * uK.x * pkP.b ) ); pkFoil = max( pkT.g * pkO, step( 1.5, vPr ) ); diffuseColor.rgb = mix( pkC, uFoil, pkFoil );`,
      rough: 'roughnessFactor = mix( roughnessFactor + ( pkP.b - 0.4 ) * 0.1, 0.24 + pkP.b * 0.1, pkFoil ); metalnessFactor = pkFoil;',
      normal: /* glsl */ `{ vec2 a = ( texture2D( uPap, vPv * uK.z ).rg - 0.5 ), b = ( pkP.rg - 0.5 ); vec2 q = a * uK.y + b * ( 0.005 + uK.y * 0.12 ); normal = pkTilt( - vViewPosition, normal, vec2( dot( q, dFdx( vPv ) ), dot( q, dFdy( vPv ) ) ) ); }`,
      phys: o.gloss ? '' : 'material.sheenColor *= 1.0 - pkFoil;', opaque: 'outgoingLight += diffuseColor.rgb * uGlow;\n#include <opaque_fragment>' });
  });
}
/** Saten kurdele: uv.x boyunca metre, uv.y 0..1 en. Işık bandı enine uzar (iplikler boyuna) */
export const satinMat = (color: string) => memo('satin' + color, () => patch(new THREE.MeshPhysicalMaterial({ color, roughness: 0.36, side: THREE.DoubleSide, anisotropy: 0.82, anisotropyRotation: Math.PI / 2, sheen: 0.7, sheenRoughness: 0.35, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#fff'), 0.55) }), { key: 'satin', u: {}, vp: 'varying vec2 vSv;', vb: 'vSv = uv;', fp: 'varying vec2 vSv;',
  color: /* glsl */ `float sE = min( vSv.y, 1.0 - vSv.y ), sR = 1.0 - smoothstep( 0.03, 0.075, sE ), sW = texture2D( uPap, vec2( vSv.x * 0.9, vSv.y * 2.6 ) ).b, sT = sin( vSv.y * 300.0 ) * ( 1.0 - smoothstep( 0.4, 1.4, fwidth( vSv.y * 300.0 ) ) ); diffuseColor.rgb *= ( 0.97 + 0.12 * ( sW - 0.4 ) + 0.03 * sT ) * mix( 1.0, 0.8, sR );`,
  rough: 'roughnessFactor += sR * 0.22 + ( sW - 0.4 ) * 0.1;', normal: '{ float g = ( sT * 0.00006 + ( smoothstep( 0.0, 0.03, sE ) - smoothstep( 0.05, 0.08, sE ) ) * 0.0003 ); normal = pkTilt( - vViewPosition, normal, vec2( dFdx( g ), dFdy( g ) ) ); }' }));
/** Selofan ya da cam: yayınık ışık düşük opaklıkla, yansıma tam güçle karışır (transmission yok) */
export const clearMat = (k: 'film' | 'glass') => memo('clear' + k, () => patch(new THREE.MeshPhysicalMaterial({ color: k === 'film' ? '#ffffff' : '#eaf6f2', roughness: k === 'film' ? 0.09 : 0.03, transparent: true, depthWrite: false, side: k === 'film' ? THREE.DoubleSide : THREE.FrontSide, specularIntensity: 1, ior: 1.52, envMapIntensity: 1.25 }), { key: 'clear' + k, u: { uA: { value: k === 'film' ? new THREE.Vector3(0.035, 0.1, 0.016) : new THREE.Vector3(0.04, 0.42, 0) } }, vp: 'varying vec2 vSv;', vb: 'vSv = uv;', fp: 'uniform vec3 uA; varying vec2 vSv;',
  normal: '{ vec2 q = ( texture2D( uPap, vSv * 0.31 ).rg - 0.5 ) * uA.z; normal = pkTilt( - vViewPosition, normal, vec2( dot( q, dFdx( vSv ) ), dot( q, dFdy( vSv ) ) ) ); }',
  opaque: /* glsl */ `float cF = pow( 1.0 - abs( dot( normal, normalize( vViewPosition ) ) ), 3.0 ), cD = uA.x + uA.y * cF, cA = clamp( cD + max( totalSpecular.r, max( totalSpecular.g, totalSpecular.b ) ), 0.0, 0.97 ); gl_FragColor = vec4( ( totalDiffuse * cD + totalSpecular ) / max( cA, 0.001 ), cA );` }));
/** Porselen + yaldız + çelik (tek çizim) ya da dokuma kumaş. Köşe: color, aMat (metal, pürüz) */
export const wareMat = (k: 'china' | 'cloth') => memo('ware' + k, () => patch(new THREE.MeshPhysicalMaterial({ vertexColors: true, side: k === 'cloth' ? THREE.DoubleSide : THREE.FrontSide, ...(k === 'china' ? { clearcoat: 1, clearcoatRoughness: 0.04 } : { sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffffff') }) }), { key: 'ware' + k, u: {}, vp: 'attribute vec2 aMat; varying vec2 vMt; varying vec2 vSv;', vb: 'vMt = aMat; vSv = uv;', fp: 'varying vec2 vMt; varying vec2 vSv;',
  color: k === 'cloth' ? 'vec2 wP = vSv * 640.0; float wF = 1.0 - smoothstep( 0.5, 2.0, max( fwidth( wP.x ), fwidth( wP.y ) ) ), wH = ( sin( wP.x ) * sin( wP.y ) ) * wF, wB = texture2D( uPap, vSv * 1.4 ).b; diffuseColor.rgb *= 0.97 + 0.1 * wH * ( 1.0 - vMt.x ) + ( wB - 0.4 ) * 0.12;' : '',
  rough: 'metalnessFactor = vMt.x; roughnessFactor = vMt.y;', phys: k === 'china' ? 'material.clearcoat *= 1.0 - vMt.x;' : 'material.sheenColor *= 1.0 - vMt.x;',
  normal: k === 'cloth' ? '{ float g = wH * 0.00012; vec2 q = ( texture2D( uPap, vSv * 0.7 ).rg - 0.5 ) * mix( 0.03, 0.11, vMt.x ); normal = pkTilt( - vViewPosition, normal, vec2( dFdx( g ), dFdy( g ) ) + vec2( dot( q, dFdx( vSv ) ), dot( q, dFdy( vSv ) ) ) ); }' : '', opaque: k === 'china' ? 'outgoingLight += diffuseColor.rgb * 0.035 * ( 1.0 - vMt.x );\n#include <opaque_fragment>' : undefined }));
