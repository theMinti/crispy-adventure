// Tek çizimlik "kemikli yığın": bütün figürlerin rijit parçaları tek indeksli geometride; kemik matrisleri + yüz/parmak değerleri RGBA32F dokuda. Özgün.
import * as THREE from 'three';
import { GeoBuilder } from '../shared/geo';
import { toyMaterial } from '../shared/stage';

/** Doku düzeni (satır = figür): 0..56 kemikler (19 × 3 texel, satır-öncelikli 3×4), sonra F0 (bakışX, bakışY, kapak, kaş) F1 sol parmaklar F2 sağ parmaklar F3 (parıltı rgb, yanak) S0 (kaş rgb, kirpik) S1 (iris rgb, ruj) S2 (gülüş, allık, -, açık ağız) */
export const B = { seat: 0, pelvis: 1, thL: 2, thR: 3, shL: 4, shR: 5, torso: 6, head: 7, uaL: 8, uaR: 9, faL: 10, faR: 11, haL: 12, haR: 13, key: 14, inst: 15, tool: 16, toolL: 17, slide: 18 } as const;
export const BONES = 19, F0 = 57, TEX_W = 64;
/** vertex canlandırma kanalı: 1..4 sol parmak, 5..8 sağ parmak, 9 yanak */
export type AnimFn = (x: number, y: number, z: number) => [number, number];

/** Bir kez kurulan, tekilleştirilmiş, renk yuvalı parça. */
export interface Part { n: number; pos: Float32Array; nor: Float32Array; col: Float32Array; mat: Float32Array; slot: Uint8Array; anim: Uint8Array; idx: Uint32Array; }

/** GeoBuilder + üçgen tasarruflu küre: det 0 → 32, 1 → 80, 2 → 224, 3 → 396 üçgen (hepsi yumuşak normalli) */
export class ToyBuilder extends GeoBuilder {
  override ball(r: number, det = 1, x = 0, y = 0, z = 0, o: Parameters<GeoBuilder['ball']>[5] = {}): this { if (r < .02) det = 0; return this.add(r < .0085 ? new THREE.OctahedronGeometry(r, 0) : det <= 0 ? new THREE.OctahedronGeometry(r, 1) : det === 1 ? new THREE.IcosahedronGeometry(r, 1) : det === 2 ? new THREE.SphereGeometry(r, 14, 9) : new THREE.SphereGeometry(r, 18, 12), x, y, z, o); }
}
/** Yuva: 0 = renk olduğu gibi; diğerleri figür paletiyle çarpılır. */
export class PartBuilder {
  private list: { g: THREE.BufferGeometry; slot: number; anim?: AnimFn }[] = [];
  add(slot: number, f: (g: ToyBuilder) => void, anim?: AnimFn): this { const g = new ToyBuilder().set({ c: 0xffffff, rough: .6 }); f(g); this.list.push({ g: g.build(), slot, anim }); return this; }
  geo(g: THREE.BufferGeometry): this { this.list.push({ g, slot: 0 }); return this; }
  build(): Part {
    let n = 0; for (const l of this.list) n += l.g.index ? l.g.index.count : l.g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), mat = new Float32Array(n * 4), slot = new Uint8Array(n), anim = new Uint8Array(n * 2), idx = new Uint32Array(n);
    let size = 1; while (size < n * 2) size <<= 1; const table = new Int32Array(size).fill(-1), K = new Int32Array(13); const keys = new Int32Array(n * 13); let u = 0, w = 0;
    for (const { g, slot: sl, anim: af } of this.list) {
      const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, M = g.attributes.aMat, I = g.index; const cnt = I ? I.count : P.count;
      for (let k = 0; k < cnt; k++) {
        const i = I ? I.getX(k) : k; const x = P.getX(i), y = P.getY(i), z = P.getZ(i); const a = af ? af(x, y, z) : null;
        K[0] = Math.round(x * 2e4); K[1] = Math.round(y * 2e4); K[2] = Math.round(z * 2e4); K[3] = Math.round(N.getX(i) * 50); K[4] = Math.round(N.getY(i) * 50); K[5] = Math.round(N.getZ(i) * 50);
        K[6] = C ? Math.round(C.getX(i) * 4e3) : 4000; K[7] = C ? Math.round(C.getY(i) * 4e3) : 4000; K[8] = C ? Math.round(C.getZ(i) * 4e3) : 4000; K[9] = M ? Math.round(M.getX(i) * 100) * 1000 + Math.round(M.getY(i) * 100) : 0; K[10] = M ? Math.round(M.getZ(i) * 100) * 1000 + Math.round(M.getW(i) * 100) : 0; K[11] = sl; K[12] = a ? a[0] * 256 + Math.round(a[1] * 255) : 0;
        let h = 2166136261; for (let j = 0; j < 13; j++) h = Math.imul(h ^ K[j], 16777619) ^ (h >>> 13); h = (h ^ (h >>> 15)) & (size - 1);
        let f = -1; for (; ;) { const e = table[h]; if (e < 0) break; let same = true; for (let j = 0; j < 13; j++) if (keys[e * 13 + j] !== K[j]) { same = false; break; } if (same) { f = e; break; } h = (h + 1) & (size - 1); }
        if (f < 0) { f = u++; table[h] = f; keys.set(K, f * 13); pos[f * 3] = x; pos[f * 3 + 1] = y; pos[f * 3 + 2] = z; nor[f * 3] = N.getX(i); nor[f * 3 + 1] = N.getY(i); nor[f * 3 + 2] = N.getZ(i); for (let j = 0; j < 3; j++) col[f * 3 + j] = K[6 + j] / 4e3; mat[f * 4] = M ? M.getX(i) : .6; mat[f * 4 + 1] = M ? M.getY(i) : 0; mat[f * 4 + 2] = M ? M.getZ(i) : 0; mat[f * 4 + 3] = M ? M.getW(i) : 0; slot[f] = sl; if (a) { anim[f * 2] = a[0]; anim[f * 2 + 1] = Math.round(a[1] * 255); } }
        idx[w++] = f;
      }
      g.dispose();
    }
    return { n: u, pos: pos.slice(0, u * 3), nor: nor.slice(0, u * 3), col: col.slice(0, u * 3), mat: mat.slice(0, u * 4), slot: slot.slice(0, u), anim: anim.slice(0, u * 2), idx: idx.slice(0, w) };
  }
}

const HEAD_GLSL = /* glsl */`
attribute vec4 aSkin; uniform highp sampler2D uBones;
vec4 zB(int i){return texelFetch(uBones,ivec2(i,int(aSkin.y+.5)),0);}
vec3 zLocal(vec3 p,vec3 n){
  int a=int(aSkin.z+.5); if(a==0) return p; float w=aSkin.w/255.;
  if(a<9){vec4 f=zB(a<5?${F0 + 1}:${F0 + 2}); float v=f[(a-1)%4]*w; return p-vec3(0.,.020,.007)*v;}
  return p+n*w*zB(${F0 + 3}).w*.020;
}
vec3 zPos(vec3 p){int b=int(aSkin.x+.5)*3; vec4 q=vec4(p,1.); return vec3(dot(zB(b),q),dot(zB(b+1),q),dot(zB(b+2),q));}
vec3 zNor(vec3 n){int b=int(aSkin.x+.5)*3; return vec3(dot(zB(b).xyz,n),dot(zB(b+1).xyz,n),dot(zB(b+2).xyz,n));}
`;
// Yüz: parça gölgelendiricide analitik boya (baş yereli / .12 m). Özgün.
const FACE = /* glsl */`
if(vMatK.w>3.5&&vObj.z>-.01){
  vec3 u3=vObj/.12; vec2 u=u3.xy; float aa=fwidth(u.x)+fwidth(u.y); aa=clamp(aa*.6,.004,.09); int fig=int(vFig+.5);
  vec4 f0=texelFetch(uBones,ivec2(${F0},fig),0),s0=texelFetch(uBones,ivec2(${F0 + 4},fig),0),s1=texelFetch(uBones,ivec2(${F0 + 5},fig),0),s2=texelFetch(uBones,ivec2(${F0 + 6},fig),0);
  float sd=u.x<0.?-1.:1.; vec2 m=vec2(abs(u.x),u.y); vec3 c=diffuseColor.rgb;
  c=mix(c,vec3(.93,.30,.22),(.42+.3*s2.y)*exp(-dot(m-vec2(.52,-.27),m-vec2(.52,-.27))/.022));
  // göz
  vec2 e=m-vec2(.345,.03); vec2 hw=vec2(.165,.205); float r=length(e/hw); float ex=clamp(e.x/hw.x,-1.,1.); float arch=hw.y*sqrt(max(0.,1.-ex*ex)); float lid=clamp(f0.z,0.,1.);
  float cut=arch*(1.-2.*lid); float inE=1.-smoothstep(1.-aa*3.,1.+aa*3.,r); vec3 lidC=mix(c,vec3(.86,.55,.45),.35);
  vec2 g=vec2(e.x*sd,e.y)-vec2(f0.x,f0.y)*vec2(.075,.085); float ir=length(g);
  vec3 eye=vec3(.93,.90,.84); eye=mix(eye,s1.rgb,1.-smoothstep(.118-aa,.118+aa,ir)); eye=mix(eye,s1.rgb*.25,(1.-smoothstep(.118,.118+aa*1.5,ir))*smoothstep(.092,.118,ir)); eye=mix(eye,vec3(.008),1.-smoothstep(.062-aa,.062+aa,ir));
  eye=mix(eye,vec3(1.5),1.-smoothstep(.034-aa*.7,.034+aa*.7,length(g-vec2(-.045,.055)))); eye=mix(eye,vec3(.7),.7*(1.-smoothstep(.016-aa*.7,.016+aa*.7,length(g-vec2(.045,-.05)))));
  eye*=mix(.62,1.,smoothstep(0.,.09,cut-e.y));
  c=mix(c,mix(lidC,eye,1.-smoothstep(-aa,aa,e.y-cut)),inE);
  float ln=abs(e.y-cut)-(.020+.010*ex); float line=(1.-smoothstep(-aa,aa,ln))*(1.-smoothstep(1.,1.12,abs(e.x/hw.x)));
  if(s0.w>.5){vec2 k=e-vec2(hw.x*.92,mix(.05,-.02,lid)); float t=clamp(dot(k,vec2(.8,.6))/.10,0.,1.); line=max(line,1.-smoothstep(-aa,aa,length(k-vec2(.8,.6)*.10*t)-.018*(1.-t*.6)));}
  c=mix(c,vec3(.035,.018,.015),line*.95);
  // kaş
  float bx=(m.x-.345)/.19; float by=.355+f0.w*.09+.055*(1.-bx*bx)-.02*bx; float bt=(.030+.012*(1.-abs(bx)))*(s0.w>.5?.7:1.25);
  c=mix(c,s0.rgb,(1.-smoothstep(-aa,aa,abs(u.y-by)-bt*sqrt(max(0.,1.-bx*bx))))*step(abs(bx),1.));
  // ağız
  float mw=.155; float mx=u.x/mw; float my=-.50+s2.x*.075*mx*mx; float lipR=mix(.020,.052*(1.-.25*exp(-mx*mx*18.)),s1.w)*sqrt(max(0.,1.-mx*mx)); vec3 lipC=mix(vec3(.36,.07,.05),vec3(.72,.07,.08),s1.w);
  if(u3.z>.2) c=mix(c,lipC,(1.-smoothstep(-aa,aa,abs(u.y-my)-lipR))*step(abs(mx),1.));
  if(u3.z>.2) c=mix(c,vec3(.10,.015,.015),s1.w*(1.-smoothstep(-aa,aa,abs(u.y-my)-.008))*step(abs(mx),.9));
  // şaşkın ağız: yuvarlak açıklık
  if(u3.z>.2&&s2.w>.02){float od=length((u-vec2(0.,-.51))/vec2(.055+.02*s2.w,.03+.075*s2.w))-1.; float oa=aa*12.; c=mix(c,lipC,1.-smoothstep(-oa,oa,od-.28)); c=mix(c,vec3(.05,.008,.01),1.-smoothstep(-oa,oa,od));}
  diffuseColor.rgb=c;
}`;

export class SkinBatch {
  readonly data: Float32Array<ArrayBuffer>; readonly tex: THREE.DataTexture; mesh!: THREE.Mesh; tris = 0; verts = 0; readonly by: Record<string, number> = {};
  private items: { p: Part; bone: number; fig: number; pal: THREE.Color[] }[] = [];
  constructor(readonly figs: number) {
    this.data = new Float32Array(TEX_W * figs * 4); this.tex = new THREE.DataTexture(this.data, TEX_W, figs, THREE.RGBAFormat, THREE.FloatType); this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.generateMipmaps = false;
  }
  add(p: Part, bone: number, fig: number, pal: THREE.Color[]): void { this.items.push({ p, bone, fig, pal }); }
  build(): THREE.Mesh {
    let nv = 0, ni = 0; for (const t of this.items) { nv += t.p.n; ni += t.p.idx.length; const b = Object.keys(B)[t.bone]; this.by[b] = (this.by[b] ?? 0) + t.p.idx.length / 3; } this.tris = ni / 3; this.verts = nv;
    const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), col = new Uint16Array(nv * 4), mat = new Uint16Array(nv * 4), skin = new Uint8Array(nv * 4), idx = new Uint32Array(ni); let v = 0, k = 0; const half = new Map<number, number>(); const hf = (x: number) => { let r = half.get(x); if (r === undefined) half.set(x, r = THREE.DataUtils.toHalfFloat(x)); return r; };
    for (const { p, bone, fig, pal } of this.items) {
      pos.set(p.pos, v * 3); for (let i = 0; i < p.idx.length; i++) idx[k++] = p.idx[i] + v;
      for (let i = 0; i < p.n; i++) { const o = (v + i) * 4, c = pal[p.slot[i]]; for (let j = 0; j < 3; j++) nor[o + j] = Math.round(p.nor[i * 3 + j] * 127); const s = p.slot[i]; col[o] = Math.min(65535, p.col[i * 3] * (s ? c.r : 1) * 65535); col[o + 1] = Math.min(65535, p.col[i * 3 + 1] * (s ? c.g : 1) * 65535); col[o + 2] = Math.min(65535, p.col[i * 3 + 2] * (s ? c.b : 1) * 65535); col[o + 3] = 65535; for (let j = 0; j < 4; j++) mat[o + j] = hf(p.mat[i * 4 + j]); skin[o] = bone; skin[o + 1] = fig; skin[o + 2] = p.anim[i * 2]; skin[o + 3] = p.anim[i * 2 + 1]; }
      v += p.n;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aMat', new THREE.Float16BufferAttribute(mat, 4)); g.setAttribute('aSkin', new THREE.BufferAttribute(skin, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, -5.5), 13); g.boundingBox = new THREE.Box3(new THREE.Vector3(-11, 0, -13), new THREE.Vector3(11, 3.5, 2)); this.items.length = 0;
    const uB = { value: this.tex };
    const material = toyMaterial({ key: 'zemberek-musicians', hook: s => {
      s.uniforms.uBones = uB;
      s.vertexShader = s.vertexShader.replace('attribute vec4 aMat;', 'attribute vec4 aMat;flat varying float vFig;varying vec3 vGlow;' + HEAD_GLSL)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=zNor(normal.xyz);')
        .replace('#include <begin_vertex>', 'vec3 transformed=zPos(zLocal(position,normal.xyz)); vFig=aSkin.y; vGlow=aSkin.x<.5?vec3(0.):zB(' + (F0 + 3) + ').rgb;')
        .replace('vObj=position;', 'vObj=position; if(aMat.w<=1.) vObj+=vec3(.37,.71,.53)*(aSkin.y+aSkin.x*.31);');
      s.fragmentShader = s.fragmentShader.replace('varying vec4 vMatK;', 'varying vec4 vMatK;flat varying float vFig;varying vec3 vGlow;uniform highp sampler2D uBones;')
        .replace('float roughnessFactor=roughness*vMatK.x;', FACE + '\nfloat roughnessFactor=roughness*vMatK.x;')
        .replace('#include <opaque_fragment>', `{float nv=saturate(dot(normalize(vNormal),normalize(vViewPosition))); float rim=pow(1.-nv,2.2); outgoingLight+=vGlow*rim*rim; if(vMatK.w>3.5) outgoingLight+=diffuseColor.rgb*(.05+.10*rim);}
        #include <opaque_fragment>`);
    } });
    const depth = new THREE.MeshDepthMaterial(); depth.onBeforeCompile = s => { s.uniforms.uBones = uB; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD_GLSL).replace('#include <begin_vertex>', 'vec3 transformed=zPos(position);'); }; depth.customProgramCacheKey = () => 'zemberek-musicians-depth';
    const m = this.mesh = new THREE.Mesh(g, material); m.customDepthMaterial = depth; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.name = 'musicians'; return m;
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.customDepthMaterial?.dispose(); this.tex.dispose(); }
}
