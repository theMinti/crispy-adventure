// El iskeleti: ileri kinematik, yarım açılı ara kemikler (eklem çökmesini önler) ve eldiven malzemesi. Özgün.
import * as THREE from 'three';
import { toyMaterial } from '../shared/stage';
import { BONES, bone, type HandGeo } from './handMesh';
import type { Pose } from './poses';
const D = Math.PI / 180, _q = new THREE.Quaternion(), _h = new THREE.Quaternion(), _id = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _m = new THREE.Matrix4(), _w = new THREE.Matrix4(), _t = new THREE.Matrix4(), _o = new THREE.Vector3();

/** Ferace dikişleri: sırtta üç kabartma "point", parmak yanlarında çift dikiş, eklemlerde ince kırışık. */
export function gloveMaterial(side: number): THREE.MeshPhysicalMaterial {
  return toyMaterial({
    key: 'hands-glove', sheen: 0.55, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffe6c4), hook: s => {
      s.uniforms.uSide = { value: side };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aSeam;varying vec3 vSeam,vBn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeam=aSeam;vBn=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>
        varying vec3 vSeam,vBn;uniform float uSide;
        // x: uzaklık, y: çizgi boyu (mm)
        vec2 gSeg(vec2 p,vec2 a,vec2 b){vec2 e=b-a;float l=length(e);e/=l;float t=dot(p-a,e);return vec2(length(p-a-e*clamp(t,0.,l)),t);}
        float gPuff;float gHeight(vec3 o){
          vec2 p=vec2(o.x*uSide,o.z)*1000.;float up=smoothstep(.25,.6,vBn.y);
          vec2 a=gSeg(p,vec2(-15.,-76.),vec2(-7.,-24.)),b=gSeg(p,vec2(5.,-79.),vec2(3.,-20.)),c=gSeg(p,vec2(23.5,-70.),vec2(12.5,-24.));
          vec2 d=a.x<b.x?a:b;d=d.x<c.x?d:c;
          float ridge=exp(-d.x*d.x*.55)-.55*exp(-(d.x-2.4)*(d.x-2.4)*.9);ridge*=up;ridge*=.88+.12*sin(d.y*2.6);
          float e=abs(abs(vSeam.x)-2.6);float sd=smoothstep(.55,.25,abs(vBn.y))*vSeam.z*step(-6.,vSeam.y);float ln=exp(-e*e*3.)*sd;
          gPuff=ln*.38+up*exp(-(d.x-2.1)*(d.x-2.1)*1.1)*step(0.,d.x)*.62;
          float cr=(zn(vec3(p.x*.12,vBn.y*2.,p.y*.55))-.5)*.35+(zn(o*vec3(420.,420.,900.))-.5)*.12;
          return ridge*.75-ln*.22+cr*.5;}
        vec3 gBump(vec3 P,vec3 N,float h,float f){vec2 dh=vec2(dFdx(h),dFdy(h))*.001;vec3 sx=dFdx(P),sy=dFdy(P),r1=cross(sy,N),r2=cross(N,sx);float det=dot(sx,r1)*f;vec3 g=sign(det)*(dh.x*r1+dh.y*r2);return normalize(abs(det)*N-g);}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          float gFade=1.-smoothstep(.0008,.0026,fwidth(vObj.x)+fwidth(vObj.z));float gH=gHeight(vObj);normal=gBump(-vViewPosition,normal,gH*gFade,faceDirection);`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          diffuseColor.rgb*=1.-gPuff*.42;`)
        // ince kumaş/deri: ışık geçirgenliği hissi, soğuk petrol gölge yerine ılık ara ton
        .replace('#include <opaque_fragment>', `float gN=saturate(dot(normalize(vNormal),normalize(vViewPosition)));outgoingLight+=diffuseColor.rgb*vec3(1.,.72,.5)*(.035+.10*pow(1.-gN,2.));
          #include <opaque_fragment>`);
    },
  });
}

export class HandRig {
  readonly mesh: THREE.SkinnedMesh; private bones: THREE.Bone[] = [];
  /** ebeveyn eklemine göre bağlama dönüşümü [parmak*3+eklem] */
  private rel: THREE.Matrix4[] = []; private inv: THREE.Matrix4[] = [];
  readonly tips = Array.from({ length: 5 }, () => new THREE.Vector3());
  /** dünya: eklemler (hata ayıklama ve çözücü) [parmak*4+eklem] */
  readonly joints = Array.from({ length: 20 }, () => new THREE.Vector3());
  constructor(readonly geo: Pick<HandGeo, 'joints'> & { geometry: THREE.BufferGeometry }, readonly mirror: boolean) {
    const inverses: THREE.Matrix4[] = Array.from({ length: BONES }, () => new THREE.Matrix4());
    for (let f = 0; f < 5; f++) { let parent = new THREE.Matrix4(); for (let j = 0; j < 3; j++) { const J = geo.joints[f][j], b = J.rot.clone().setPosition(J.pos); this.rel.push(parent.clone().invert().multiply(b)); inverses[bone(f, j)] = b.clone().invert(); inverses[bone(f, j) + 1] = b.clone().invert(); parent = b; } }
    for (let i = 0; i < BONES; i++) { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; this.bones.push(b); }
    this.inv = inverses;
    this.mesh = new THREE.SkinnedMesh(geo.geometry, gloveMaterial(mirror ? -1 : 1)); this.mesh.bind(new THREE.Skeleton(this.bones, inverses), new THREE.Matrix4()); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.receiveShadow = true;
  }
  /** hand: bilek konumu + dönüş, arm: ön kol dönüşü (Z = dirseğe) */
  pose(pos: THREE.Vector3, hand: THREE.Quaternion, arm: THREE.Quaternion, scale: number, p: Pose): void {
    const B = this.bones; _s.setScalar(scale); B[0].matrixWorld.compose(pos, hand, _s); B[1].matrixWorld.compose(pos, arm, _s); _h.slerpQuaternions(arm, hand, 0.5); B[2].matrixWorld.compose(pos, _h, _s); const M = this.mirror ? -1 : 1;
    for (let f = 0; f < 5; f++) {
      _w.copy(B[0].matrixWorld);
      for (let j = 0; j < 3; j++) {
        const o = f * 5; let flex: number, abd = 0, tw = 0;
        if (f === 0) { flex = j === 0 ? p[0] : p[2 + j]; if (j === 0) { abd = p[1]; tw = p[2]; } } else { flex = p[o + j]; if (j === 0) abd = p[o + 3] * (f === 1 ? 1 : f === 2 ? 0 : -1) ; }
        // baş parmakta "açma" = avuçtan öne (karşıya) gelme
        _e.set(-flex * D, (f === 0 ? -abd : abd) * D * M, tw * D * M, 'YZX'); _q.setFromEuler(_e);
        _w.multiply(this.rel[f * 3 + j]);
        const i = bone(f, j); _h.slerpQuaternions(_id, _q, 0.5); const sw = 1 + 0.05 * Math.sin(Math.min(1.6, Math.max(0, flex * D)) * 1.0) * (j === 0 ? 0.35 : 1);
        B[i + 1].matrixWorld.copy(_w).multiply(_t.compose(_o.set(0, 0, 0), _h, _s.set(1, sw, sw)));
        _w.multiply(_m.makeRotationFromQuaternion(_q)); B[i].matrixWorld.copy(_w); this.joints[f * 4 + j].setFromMatrixPosition(_w);
      }
      const T = this.geo.joints[f][3].pos; this.tips[f].copy(T).applyMatrix4(_t.copy(_w).multiply(this.inv[bone(f, 2)])); this.joints[f * 4 + 3].copy(this.tips[f]);
    }
  }
  static readonly tmp = _p;
}
