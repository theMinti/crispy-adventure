// Paylaşılan malzeme havuzu: aynı (tür, parametre) için tek malzeme. Hiç dispose edilmez (sayı renk çeşidiyle sınırlı).
import * as THREE from 'three';
import { food } from '../food';
import type { FoodKind, FoodParams } from '../contracts';
import { env } from '../shared/env';
const pool = new Map<string, THREE.Material>();
export interface MatOpt { double?: boolean; ghost?: boolean; key?: string; tweak?: (m: THREE.MeshPhysicalMaterial) => void }
export function mat(kind: FoodKind, p: FoodParams = {}, o: MatOpt = {}): THREE.Material {
  const k = kind + JSON.stringify(p) + (o.double ? 'D' : '') + (o.ghost ? 'G' : '') + (o.key ?? ''); let m = pool.get(k); if (m) return m;
  const f = food(kind, o.ghost ? { ...p, opacity: 0.6 } : p); if (o.double) f.side = THREE.DoubleSide; o.tweak?.(f); if (o.ghost) { f.transparent = true; f.opacity = 0.6; } pool.set(k, f); return f;
}
export function gold(ghost = false): THREE.Material { const k = 'gold' + ghost; let m = pool.get(k); if (!m) { m = new THREE.MeshPhysicalMaterial({ color: 0xf2b53a, metalness: 1, roughness: 0.24, side: THREE.DoubleSide, envMapIntensity: 1.7, transparent: ghost, opacity: ghost ? 0.6 : 1 }); pool.set(k, m); } return m; }
/** Mum alevi: uTime ile titreyen, ışıması 1'in üstünde (bloom yakalar) damla. Özgün küçük shader. */
export function flame(): THREE.Material {
  let m = pool.get('flame'); if (m) return m; const f = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false });
  f.onBeforeCompile = s => {
    s.uniforms.uTime = env.uTime;
    s.vertexShader = 'uniform float uTime;varying float vH;varying float vRim;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed=position;float fh=clamp((position.y-.0605)/.02,0.,1.);vH=fh;
      float ph=0.;vec3 fn=normal;
      #ifdef USE_INSTANCING
        ph=instanceMatrix[3].x*311.+instanceMatrix[3].z*173.;fn=mat3(instanceMatrix)*fn;
      #endif
      float fl=sin(uTime*9.+ph)*.5+sin(uTime*23.7+ph*2.)*.3+sin(uTime*5.3+ph*.7)*.6;
      transformed.y+=fh*fh*.0022*fl;transformed.x+=fh*fh*.0016*sin(uTime*6.1+ph);transformed.z+=fh*fh*.0013*cos(uTime*7.7+ph*1.3);`).replace('#include <project_vertex>', `#include <project_vertex>
      vRim=abs(dot(normalize(normalMatrix*fn),normalize(-mvPosition.xyz)));`);
    s.fragmentShader = 'varying float vH;varying float vRim;\n' + s.fragmentShader.replace('#include <color_fragment>', `float core=smoothstep(.2,.95,vRim);vec3 hot=mix(vec3(1.,.36,.05),vec3(1.,.82,.42),core);hot=mix(vec3(.1,.2,.7),hot,smoothstep(.0,.25,vH));
      diffuseColor.rgb=hot*mix(1.6,4.,core);diffuseColor.a=smoothstep(.05,.6,vRim)*mix(.35,1.,smoothstep(0.,.25,vH));`);
  }; f.customProgramCacheKey = () => 'decor-flame-1'; pool.set('flame', f); return f;
}
