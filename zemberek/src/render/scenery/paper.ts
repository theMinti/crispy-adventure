// Kâğıt tiyatro çekirdeği: çokgenden kalın karton katman (Cut → Layer), kâğıt shader'ı, sürüler, parıltılar, gök/efekt düzlemleri.
// TASARIM UZAYI: her katman, şefin gözünden bakılınca perde ağzı düzlemindeki (z=-12.6) kompozisyona TAM oturacak şekilde ölçeklenir;
// yani sahneler tek düzlemde "resim gibi" kurulur, gerçek derinlik/paralaks yine de vardır.
import * as THREE from 'three';
import { EYE, PROSCENIUM } from '../../core/layout';
import { rng, type Pt } from './shapes';

// ---- ortak uniformlar ----
export const G = {
  uTime: { value: 0 }, uBeat: { value: 0 }, uTick: { value: 0 }, uHit: { value: 0 }, uE: { value: new THREE.Vector3() }, uP: { value: 0 }, uDyn: { value: .5 }, uSway: { value: 1 },
  uLit: { value: 1 },                                         // sahne ışığı (perde kapanırken kısılır)
  uFlash: { value: new THREE.Color(0, 0, 0) },                // şimşek vb. arkadan patlama
  uPaper: { value: null as THREE.Texture | null }, uNoise: { value: null as THREE.Texture | null },
  uAp: { value: new THREE.Vector4(PROSCENIUM.w / 2 + .04, PROSCENIUM.y0 - .04, PROSCENIUM.y0 + PROSCENIUM.h + .04, PROSCENIUM.z) },
};
export const EXT = { x: -12, y: -.5, w: 24, h: 12 };            // katman maskesinin kapladığı tasarım dikdörtgeni
const MW = 512, MH = 256;
const kOf = (z: number) => (EYE.z - z) / (EYE.z - PROSCENIUM.z);
export function place(o: THREE.Object3D, z: number, dx = 0, dy = 0): void { const k = kOf(z); o.scale.set(k, k, 1); o.position.set(dx * k, EYE.y * (1 - k) + dy * k, z); }

export const PORTAL = /* glsl */`uniform vec4 uAp;
bool outside(vec3 w){vec3 d=w-cameraPosition;float t=(uAp.w-cameraPosition.z)/min(d.z,-1e-4);vec2 q=cameraPosition.xy+d.xy*t;return cameraPosition.z>uAp.w&&(abs(q.x)>uAp.x||q.y<uAp.y||q.y>uAp.z);}`;
/** Döşenebilir fbm dokusundan gürültü + "kat kat kâğıt" eşikleme. Özgün. */
export const NOISE = /* glsl */`uniform sampler2D uNoise,uPaper;
float hash1(float n){return fract(sin(n*127.1)*43758.5453);}
vec2 hash2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
vec4 nz(vec2 p){return texture2D(uNoise,p);}
float stars(vec2 d,float dens,float tw){vec2 g=d*dens,i=floor(g),h=hash2(i);vec2 f=fract(g)-.2-.6*h;float r=length(f),s=fract(h.x*17.3+h.y*5.1);float w=.5+.5*sin(uTime*(1.+s*2.5)+s*40.);float sz=mix(.05,.13,s*s*s);float sp=smoothstep(sz,.0,r)+.5*smoothstep(.3,0.,r)*smoothstep(.03,0.,min(abs(f.x),abs(f.y)))*step(.8,s);return step(.45,fract(s*7.7))*sp*mix(1.,w,tw);}
float fbm(vec2 p){return nz(p*.05).r*.7+nz(p*.17+.37).g*.3;}
/* h alanını L karton katına böler: x = kat (0..1), y = üst katın düşen gölgesi, z = kesik kenar ışığı */
vec3 strata(float h,float L,float w){float a=h*L,i=floor(a),f=a-i;return vec3(i/L,smoothstep(1.-w*3.5,1.,f),1.-smoothstep(0.,w,f));}`;

let ready = false;
/** kâğıt lifi (RG eğim, B yükseklik, A leke) ve döşenebilir fbm dokuları */
export function initTextures(): void {
  if (ready) return; ready = true;
  const N = 256, r = rng(7);
  const vnoise = (oct0: number, octs: number, seed: number) => { // döşenebilir değer gürültüsü
    const out = new Float32Array(N * N), rr = rng(seed); let amp = 1, sum = 0;
    for (let o = 0; o < octs; o++) { const c = oct0 << o, g = Float32Array.from({ length: c * c }, () => rr()); const cell = N / c; for (let y = 0; y < N; y++) { const fy = y / cell, iy = fy | 0; let v = fy - iy; v = v * v * (3 - 2 * v); const r0 = iy * c, r1 = ((iy + 1) % c) * c; for (let x = 0; x < N; x++) { const fx = x / cell, ix = fx | 0; let u = fx - ix; u = u * u * (3 - 2 * u); const j = (ix + 1) % c; out[y * N + x] += amp * ((g[r0 + ix] * (1 - u) + g[r0 + j] * u) * (1 - v) + (g[r1 + ix] * (1 - u) + g[r1 + j] * u) * v); } } sum += amp; amp *= .5; }
    let lo = 9, hi = -9; for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo); return out;
  };
  const ch = [vnoise(6, 5, 11), vnoise(6, 5, 23), vnoise(4, 4, 31), vnoise(12, 4, 47)], half = new Uint16Array(N * N * 4);
  for (let i = 0; i < N * N; i++) for (let c = 0; c < 4; c++) half[i * 4 + c] = THREE.DataUtils.toHalfFloat(ch[c][i]);
  const nt = new THREE.DataTexture(half, N, N, THREE.RGBAFormat, THREE.HalfFloatType); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.magFilter = nt.minFilter = THREE.LinearFilter; nt.needsUpdate = true; G.uNoise.value = nt;
  // kâğıt: rastgele lifler + öğütülmüş hamur
  const M = 512, cv = document.createElement('canvas'); cv.width = cv.height = M; const x = cv.getContext('2d', { willReadFrequently: true })!; x.fillStyle = '#808080'; x.fillRect(0, 0, M, M);
  for (let i = 0; i < 1500; i++) { const px = r() * M, py = r() * M, a = r() * 6.28, l = 8 + r() * 34, b = (r() - .5) * 1.2; x.strokeStyle = `rgba(${r() < .55 ? '255,255,255' : '0,0,0'},${.05 + r() * .16})`; x.lineWidth = .6 + r() * 1.6; for (const ox of [0, px > M / 2 ? -M : M]) for (const oy of [0, py > M / 2 ? -M : M]) { x.beginPath(); x.moveTo(px + ox, py + oy); x.quadraticCurveTo(px + ox + Math.cos(a) * l * .5, py + oy + Math.sin(a) * l * .5, px + ox + Math.cos(a + b) * l, py + oy + Math.sin(a + b) * l); x.stroke(); } }
  const im = x.getImageData(0, 0, M, M).data, H = new Float32Array(M * M); for (let i = 0; i < M * M; i++) H[i] = im[i * 4] / 255 + (r() - .5) * .09;
  const d = new Uint8Array(M * M * 4); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const k = j * M + i, h = H[k]; const gx = H[j * M + (i + 1) % M] - H[j * M + (i + M - 1) % M], gy = H[((j + 1) % M) * M + i] - H[((j + M - 1) % M) * M + i]; d[k * 4] = 128 + gx * 260; d[k * 4 + 1] = 128 + gy * 260; d[k * 4 + 2] = h * 255; d[k * 4 + 3] = ch[2][(j >> 1) * N + (i >> 1)] * 255; }
  const pt = new THREE.DataTexture(d, M, M); pt.wrapS = pt.wrapT = THREE.RepeatWrapping; pt.magFilter = THREE.LinearFilter; pt.minFilter = THREE.LinearMipmapLinearFilter; pt.generateMipmaps = true; pt.anisotropy = 4; pt.needsUpdate = true; G.uPaper.value = pt;
}

// ---- katman kurucu ----
/** Köşe canlandırmaları (GLSL'de): an=[tür, pivotX, pivotY, faz], ab=[4 parametre]
 *  1 çark: açı = uTick*ab.x + faz | 2 salınım: açı = ab.x*sin(uBeat*PI*ab.y+faz)*uSway | 3 zıplama: ab.xy*sin(uBeat*PI*ab.z+faz)
 *  4 açılış: uG, faz eşiğini geçince pivotdan büyür (ab.x süre) + ab.y salınım genliği | 5 dönme dolap (müzik kutusu): x daralarak döner, ab.x hız
 *  6 düşüş: önce ab.y genlikle sarkaç (uQ.w ek sallantı); uQ.z faz'ı geçince ab.x dönmesi ve ab.z ivmesiyle düşer | 7 bandda yürüyen: x += uG*ab.x, ab.y..ab.z arasında sarar, ab.w zıplama
 *  8 yelpaze dilimi: açı = ab.x * uG (pivot çevresinde) + faz | 9 krank: yarıçap ab.x çemberde öteleme, açı uTick*ab.y+faz | 10 kayan parça: uQ.xy kadar öteleme * ab.xy | 11 etek: pivot altı dalgalanır (ab: hız, genişleme, savrulma, dalga) */
export interface CutOpts { c: THREE.ColorRepresentation; /** üst renk (dikey geçiş) */ c2?: THREE.ColorRepresentation; dz?: number; t?: number; bev?: number; holes?: Pt[][]; glow?: number; an?: [number, number, number, number]; ab?: [number, number?, number?, number?]; mask?: boolean; }
const _a = new THREE.Color(), _b = new THREE.Color(), V2 = (p: Pt) => new THREE.Vector2(p[0], p[1]);
export class Cut {
  p: number[] = []; n: number[] = []; c: number[] = []; an: number[] = []; ab: number[] = [];
  items: { pts: Pt[]; holes: Pt[][]; h: number }[] = [];
  add(pts: Pt[], o: CutOpts): this {
    const holes = (o.holes ?? []).map(h => THREE.ShapeUtils.isClockWise(h.map(V2)) ? h : h.slice().reverse()); if (THREE.ShapeUtils.isClockWise(pts.map(V2))) pts = pts.slice().reverse();
    const dz = o.dz ?? 0, t = o.t ?? .1, bev = o.bev ?? .035, zf = dz + t, glow = o.glow ?? 0, an = o.an ?? [o.mask === false ? 12 : 0, 0, 0, 0]  /* 12: durağan ama maskesiz → kenar ışığı/öz gölge yok */, ab = o.ab ?? [0]; _a.set(o.c); _b.set(o.c2 ?? o.c);
    let y0 = Infinity, y1 = -Infinity; for (const q of pts) { if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; } const iy = 1 / Math.max(1e-4, y1 - y0);
    const v = (x: number, y: number, z: number, nx: number, ny: number, nz: number, k = 1) => { this.p.push(x, y, z); this.n.push(nx, ny, nz); const f = (y - y0) * iy; this.c.push((_a.r + (_b.r - _a.r) * f) * k, (_a.g + (_b.g - _a.g) * f) * k, (_a.b + (_b.b - _a.b) * f) * k, glow); this.an.push(an[0], an[1], an[2], an[3]); this.ab.push(ab[0], ab[1] ?? 0, ab[2] ?? 0, ab[3] ?? 0); };
    const all = [pts, ...holes].flat(); for (const f of THREE.ShapeUtils.triangulateShape(pts.map(V2), holes.map(h => h.map(V2)))) for (const i of f) v(all[i][0], all[i][1], zf, 0, 0, 1);
    if (t > .025) for (const R of [pts, ...holes]) { const m = R.length; const off: Pt[] = R.map((q, i) => { const a = R[(i + m - 1) % m], b = R[(i + 1) % m]; let ax = q[0] - a[0], ay = q[1] - a[1], bx = b[0] - q[0], by = b[1] - q[1]; const la = Math.hypot(ax, ay) || 1, lb = Math.hypot(bx, by) || 1; ax /= la; ay /= la; bx /= lb; by /= lb; let nx = ay + by, ny = -ax - bx; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; const s = bev / Math.max(.5, nx * ay - ny * ax); return [q[0] + nx * s, q[1] + ny * s]; });
      for (let i = 0; i < m; i++) { const j = (i + 1) % m, A = R[i], B = R[j], C = off[i], D = off[j]; let nx = B[1] - A[1], ny = A[0] - B[0]; const l = Math.hypot(nx, ny); if (l < 1e-5) continue; nx /= l; ny /= l; const zb = zf - bev, s = .72;
        for (const [P, z] of [[A, zf], [C, zb], [D, zb], [A, zf], [D, zb], [B, zf]] as [Pt, number][]) v(P[0], P[1], z, nx * s, ny * s, s, 1.12);
        for (const [P, z] of [[C, zb], [C, dz], [D, dz], [C, zb], [D, dz], [D, zb]] as [Pt, number][]) v(P[0], P[1], z, nx, ny, 0, .8); } }
    if (o.mask !== false && an[0] === 0) this.items.push({ pts, holes, h: zf }); return this;
  }
  geometry(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(), f = (k: string, a: number[], n: number) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n)); f('position', this.p, 3); f('normal', this.n, 3); f('aC', this.c, 4); f('aN', this.an, 4); f('aB', this.ab, 4); return g; }
  /** R: dar bulanık örtü (kendi kenarı), G: geniş bulanık örtü (arka katmana gölge), B: kabartma yüksekliği */
  mask(): THREE.DataTexture {
    const cv = document.createElement('canvas'); cv.width = MW; cv.height = MH; const x = cv.getContext('2d', { willReadFrequently: true })!; x.setTransform(MW / EXT.w, 0, 0, MH / EXT.h, -EXT.x * MW / EXT.w, -EXT.y * MH / EXT.h);
    for (const it of this.items.sort((a, b) => a.h - b.h)) { x.beginPath(); for (const R of [it.pts, ...it.holes]) { R.forEach((q, i) => i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); x.closePath(); } x.fillStyle = `rgb(255,${Math.min(255, it.h * 400) | 0},0)`; x.fill('evenodd'); }
    const im = x.getImageData(0, 0, MW, MH).data, A = new Float32Array(MW * MH), Hh = new Float32Array(MW * MH); for (let i = 0; i < A.length; i++) { A[i] = im[i * 4] / 255; Hh[i] = im[i * 4 + 1] / 255; }
    const tight = blur(blur(A.slice(), 2), 2), wide = blur(blur(A, 7), 6), hh = blur(blur(Hh, 2), 2), d = new Uint8Array(A.length * 4); for (let i = 0; i < A.length; i++) { d[i * 4] = tight[i] * 255; d[i * 4 + 1] = wide[i] * 255; d[i * 4 + 2] = hh[i] * 255; d[i * 4 + 3] = 255; }
    const t = new THREE.DataTexture(d, MW, MH); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  }
}
function blur(a: Float32Array, r: number): Float32Array { const b = new Float32Array(a.length), w = 1 / (2 * r + 1); for (let y = 0; y < MH; y++) { const o = y * MW; let s = 0; for (let i = -r; i <= r; i++) s += a[o + Math.min(MW - 1, Math.max(0, i))]; for (let x = 0; x < MW; x++) { b[o + x] = s * w; s += a[o + Math.min(MW - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } } for (let x = 0; x < MW; x++) { let s = 0; for (let i = -r; i <= r; i++) s += b[Math.min(MH - 1, Math.max(0, i)) * MW + x]; for (let y = 0; y < MH; y++) { a[y * MW + x] = s * w; s += b[Math.min(MH - 1, y + r + 1) * MW + x] - b[Math.max(0, y - r) * MW + x]; } } return a; }
let _blank: THREE.DataTexture | null = null; const blank = () => _blank ??= (() => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; })();

// ---- kâğıt shader'ı (özgün) ----
const VERT = /* glsl */`attribute vec4 aC,aN,aB;
#ifdef USE_INSTANCING
attribute vec4 iC,iD;
#endif
uniform float uBeat,uTick,uSway,uG,uTime,uP,uHit;uniform vec4 uQ;varying vec2 vD;varying vec3 vN,vW;varying vec4 vC;varying float vS,vZ;
mat2 R(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
/* backOut: lygia/animation/easing/backOut (Hugh Kennedy, stackgl/glsl-easings, MIT) fikrinden sadeleştirildi */
float back(float t){t=1.-clamp(t,0.,1.);return 1.-(t*t*t-t*sin(t*3.14159)*.55);}
void main(){vec3 p=position,n=normal;vC=aC;vS=aN.x<.5?1.:0.;vZ=p.z;int ty=int(aN.x+.5);vec2 q=p.xy-aN.yz;float ph=aN.w;
if(ty==1){mat2 m=R(uTick*aB.x+ph);p.xy=aN.yz+m*q;n.xy=m*n.xy;}
else if(ty==2){mat2 m=R(aB.x*sin(uBeat*3.14159*aB.y+ph)*uSway);p.xy=aN.yz+m*q;n.xy=m*n.xy;}
else if(ty==3){p.xy+=aB.xy*sin(uBeat*3.14159*aB.z+ph);}
else if(ty==4){float k=back((uG-ph)/max(aB.x,1e-3));mat2 m=R(aB.y*sin(uBeat*1.5708+ph*40.));p.xy=aN.yz+m*q*k;vC.a*=smoothstep(.3,1.,k);}
else if(ty==5){float a=uTick*aB.x+ph;p.x=aN.y+q.x*cos(a);p.z+=q.x*sin(a)*.35;vC.rgb*=.72+.28*cos(a*2.);}
else if(ty==6){float k=max(0.,uQ.z-ph);mat2 m=R(aB.y*sin(uBeat*3.14159+ph*50.)*uSway*(1.+uQ.w)+k*aB.x);p.xy=aN.yz+m*q;n.xy=m*n.xy;p.y-=k*k*aB.z;}
else if(ty==7){float s=aB.z-aB.y;float c=mod(aN.y+uG*aB.x-aB.y,s)+aB.y;p.x=c+q.x;p.y+=aB.w*abs(sin(uBeat*3.14159+ph));}
else if(ty==8){mat2 m=R(aB.x*uG+ph);p.xy=aN.yz+m*q;n.xy=m*n.xy;}
else if(ty==9){float a=uTick*aB.y+ph;p.xy+=aB.x*vec2(cos(a),sin(a));}
else if(ty==10){p.xy+=uQ.xy*aB.xy;}
else if(ty==11){float a=uTick*aB.x+ph,h=max(0.,-q.y);p.x=aN.y+q.x*(1.+aB.y*sin(uBeat*3.14159+ph))+h*aB.z*sin(uBeat*3.14159*.5);p.y+=h*aB.w*sin(q.x*5.-a*3.);vC.rgb*=.8+.35*sin(q.x*5.-a*3.);}
#ifdef USE_INSTANCING
vC.rgb*=iC.rgb;vC.a=max(vC.a,iC.a);
FLAP
p=(instanceMatrix*vec4(p,1.)).xyz;n=mat3(instanceMatrix)*n;n.z=abs(n.z);
#endif
vD=p.xy;vN=normalize(n);
HOOK
vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const FRAG = /* glsl */`uniform sampler2D uMask,uFront;uniform vec2 uOff,uFOff;uniform vec4 uShDir;uniform vec3 uKey,uFoot,uAmb,uHaze,uBackC,uFlash,uE;uniform float uHazeA,uLit,uRim,uGlow,uTime,uSeed;
varying vec2 vD;varying vec3 vN,vW;varying vec4 vC;varying float vS,vZ;${PORTAL}
uniform sampler2D uPaper;
const vec2 E0=vec2(${EXT.x.toFixed(1)},${EXT.y.toFixed(1)}),E1=vec2(${EXT.w.toFixed(1)},${EXT.h.toFixed(1)});
void main(){if(outside(vW))discard;
vec4 a=texture2D(uPaper,vD*.23+uSeed),b=texture2D(uPaper,vD*.071+uSeed*1.7);
vec3 n=normalize(vN);n.xy+=((a.rg-.502)*1.5+(b.rg-.502)*.9)*n.z;n=normalize(n);
vec3 c=vC.rgb*(.86+.3*(a.b-.35)+.22*(b.a-.5));
vec2 uv=(vD-E0)/E1;vec4 own=texture2D(uMask,uv);
vec2 wd=vD+uOff;                                    /* ağızdaki konum */
float sh=texture2D(uFront,(wd-uFOff+uShDir.xy-E0)/E1).g*uShDir.z;
float self=vS*smoothstep(.0,.16,texture2D(uMask,uv+vec2(-.055,.085)/E1).b*.6375-vZ)*.55;
float key=max(0.,dot(n,normalize(vec3(-.42,.62,.66)))),ft=max(0.,dot(n,normalize(vec3(.1,-.72,.6))))*exp(-max(0.,wd.y-.6)*.42);
float occ=(1.-sh*.8)*(1.-self);
vec3 L=uAmb*(.55+.45*occ)+uKey*key*occ*(.55+.45*smoothstep(.5,8.,wd.y))+uFoot*ft*(1.-sh*.5);
float edge=vS*smoothstep(.98,.62,own.r)*smoothstep(.3,.9,vN.z);
vec3 col=c*L+(uBackC*(.35+.65*c)+uFlash*.8)*edge*uRim;
col=mix(col,uHaze,uHazeA*(1.-.35*smoothstep(1.,8.,wd.y)));
col*=1.-.45*smoothstep(7.2,10.2,abs(wd.x));col*=.72+.28*smoothstep(.6,3.6,wd.y);
col+=uFlash*(.12+.3*c)*(1.-uHazeA*.5);
col=max(vec3(0.),mix(vec3(dot(col,vec3(.3,.55,.15))),col,1.22));col=mix(col,col*col*1.6+col*.45,.55);
col=mix(col,vC.rgb*uGlow*4.,min(1.,vC.a));
gl_FragColor=vec4(col*uLit,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
export interface Look { key: THREE.Color; foot: THREE.Color; amb: THREE.Color; haze: THREE.Color; back: THREE.Color; }
/** Sahnenin paylaşılan ışık takımı; sahne update'inde renkleri değiştirmek bütün katmanlara işler. */
export const look = (key: number, foot: number, amb: number, haze: number, back: number, ki = 1, fi = 1, ai = 1): Look => ({ key: new THREE.Color(key).multiplyScalar(ki), foot: new THREE.Color(foot).multiplyScalar(fi), amb: new THREE.Color(amb).multiplyScalar(ai), haze: new THREE.Color(haze), back: new THREE.Color(back) });
export interface PaperOpts { haze?: number; rim?: number; hook?: string; hookHead?: string; flap?: string; /** dönen (an türü 5) parçalar için iki yüz */ double?: boolean; uniforms?: Record<string, THREE.IUniform>; }
export function paperMat(lk: Look, o: PaperOpts = {}): THREE.ShaderMaterial {
  let vs = VERT.replace('HOOK', o.hook ?? '').replace('FLAP', o.flap ?? ''); if (o.hookHead) vs = o.hookHead + '\n' + vs;
  return new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: FRAG, side: o.flap || o.double ? THREE.DoubleSide : THREE.FrontSide, uniforms: { ...G, uG: { value: 0 }, uQ: { value: new THREE.Vector4() }, uMask: { value: blank() }, uFront: { value: blank() }, uOff: { value: new THREE.Vector2() }, uFOff: { value: new THREE.Vector2() }, uShDir: { value: new THREE.Vector4(-.2, .3, 1, 0) }, uKey: { value: lk.key }, uFoot: { value: lk.foot }, uAmb: { value: lk.amb }, uHaze: { value: lk.haze }, uBackC: { value: lk.back }, uHazeA: { value: o.haze ?? 0 }, uRim: { value: o.rim ?? .5 }, uGlow: { value: 1 }, uSeed: { value: (seed = (seed * 1.618 + .137) % 1) }, ...o.uniforms } });
}
let seed = .31;
export class Layer {
  mesh: THREE.Mesh; mat: THREE.ShaderMaterial; off = new THREE.Vector2(); tex: THREE.DataTexture; front: Layer | null = null;
  constructor(parent: THREE.Object3D, cut: Cut, public z: number, lk: Look, o: PaperOpts = {}) {
    this.tex = cut.mask(); this.mat = paperMat(lk, o); this.mat.uniforms.uMask.value = this.tex; this.mesh = new THREE.Mesh(cut.geometry(), this.mat); this.mesh.frustumCulled = false; parent.add(this.mesh); place(this.mesh, z);
  }
  /** önündeki katman buna gölge düşürür; yumuşaklık/ofset aradaki mesafeyle artar */
  under(f: Layer): this { this.front = f; this.mat.uniforms.uFront.value = f.tex; const g = Math.min(2, f.z - this.z); (this.mat.uniforms.uShDir.value as THREE.Vector4).set(-.13 - .1 * g, .16 + .16 * g, .95 - .18 * g, 0); return this; }
  move(x: number, y = 0): void { this.off.set(x, y); }
  sync(): void { place(this.mesh, this.z, this.off.x, this.off.y); this.mat.uniforms.uOff.value.copy(this.off); if (this.front) this.mat.uniforms.uFOff.value.copy(this.front.off); }
  set g(v: number) { this.mat.uniforms.uG.value = v; }
  dispose(): void { this.mesh.geometry.dispose(); this.mat.dispose(); this.tex.dispose(); }
}

// ---- sürü: örneklenmiş kâğıt parçaları (duman pufu, yaprak, kuş, yürüyen) ----
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export class Swarm {
  mesh: THREE.InstancedMesh; mat: THREE.ShaderMaterial; col: THREE.InstancedBufferAttribute; dat: THREE.InstancedBufferAttribute;
  constructor(parent: THREE.Object3D, cut: Cut, public n: number, z: number, lk: Look, o: PaperOpts = {}) {
    this.mat = paperMat(lk, o); const g = cut.geometry(); this.col = new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(1), 4); this.dat = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); for (let i = 0; i < n; i++) this.col.setW(i, 0); g.setAttribute('iC', this.col); g.setAttribute('iD', this.dat);
    this.mesh = new THREE.InstancedMesh(g, this.mat, n); this.mesh.frustumCulled = false; parent.add(this.mesh); place(this.mesh, z); for (let i = 0; i < n; i++) this.hide(i);
  }
  set(i: number, x: number, y: number, z: number, s: number, rz = 0, ry = 0, rx = 0): void { this.mesh.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.setScalar(s))); this.mesh.instanceMatrix.needsUpdate = true; }
  hide(i: number): void { this.set(i, 0, -50, 0, 0.0001); }
  dispose(): void { this.mesh.geometry.dispose(); this.mat.dispose(); this.mesh.dispose(); }
}
/** Zamanla yaşayan parçacıklar için küçük havuz */
export class Pool { x: Float32Array; y: Float32Array; vx: Float32Array; vy: Float32Array; a: Float32Array; life: Float32Array; s: Float32Array; r: Float32Array; private i = 0; constructor(public n: number) { const f = () => new Float32Array(n); this.x = f(); this.y = f(); this.vx = f(); this.vy = f(); this.a = f().fill(9); this.life = f().fill(1); this.s = f(); this.r = f(); }
  emit(x: number, y: number, vx: number, vy: number, life: number, s: number): number { const i = this.i = (this.i + 1) % this.n; this.x[i] = x; this.y[i] = y; this.vx[i] = vx; this.vy[i] = vy; this.a[i] = 0; this.life[i] = life; this.s[i] = s; this.r[i] = Math.sin(i * 77.7 + x * 13) * 3.14; return i; } }

// ---- parıltılar: eklemeli yumuşak noktalar, tek çizim ----
export class Glows {
  mesh: THREE.Mesh; pos: THREE.InstancedBufferAttribute; col: THREE.InstancedBufferAttribute; mat: THREE.ShaderMaterial; private c = new THREE.Color();
  constructor(parent: THREE.Object3D, public n: number, public z: number) {
    const g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(2, 2); g.index = b.index; g.setAttribute('position', b.attributes.position); g.instanceCount = n;
    this.pos = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.col = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); g.setAttribute('iP', this.pos); g.setAttribute('iK', this.col);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uAp: G.uAp, uLit: G.uLit },
      vertexShader: `attribute vec4 iP;attribute vec3 iK;varying vec2 q;varying vec3 k,vW;void main(){q=position.xy;k=iK;float s=(${EYE.z.toFixed(3)}-iP.z)/${(EYE.z - PROSCENIUM.z).toFixed(3)};vec3 w=vec3((iP.x+q.x*iP.w)*s,(iP.y+q.y*iP.w)*s+${EYE.y.toFixed(3)}*(1.-s),iP.z);vW=w;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: `varying vec2 q;varying vec3 k,vW;uniform float uLit;${PORTAL}void main(){float r=length(q);if(r>1.||outside(vW))discard;float a=1.-r;a=a*a*(.35+.65*a*a);gl_FragColor=vec4(k*a*uLit,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; parent.add(this.mesh); for (let i = 0; i < n; i++) this.pos.setXYZW(i, 0, -50, z, .001);
  }
  set(i: number, x: number, y: number, r: number, color: number, k: number, z = this.z): void { this.pos.setXYZW(i, x, y, z, k <= 0.001 ? 0 : r); this.c.set(color).multiplyScalar(k); this.col.setXYZ(i, this.c.r, this.c.g, this.c.b); this.pos.needsUpdate = this.col.needsUpdate = true; }
  dispose(): void { this.mesh.geometry.dispose(); this.mat.dispose(); }
}

// ---- tam düzlem shader (gök, yağmur, sis, ışın): main yerine `vec4 paint(vec2 d)` yaz; d = tasarım koordinatı ----
export interface FxOpts { rect?: [number, number, number, number]; add?: boolean; alpha?: boolean; order?: number; uniforms?: Record<string, THREE.IUniform>; }
export class Fx {
  mesh: THREE.Mesh; mat: THREE.ShaderMaterial;
  constructor(parent: THREE.Object3D, paint: string, public z: number, o: FxOpts = {}) {
    const [x0, y0, x1, y1] = o.rect ?? [-12, -.5, 12, 11.5], g = new THREE.PlaneGeometry(x1 - x0, y1 - y0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, 0); const tr = !!(o.add || o.alpha);
    this.mat = new THREE.ShaderMaterial({ transparent: tr, depthWrite: !tr, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { ...G, uG: { value: 0 }, uQ: { value: new THREE.Vector4() }, ...o.uniforms },
      vertexShader: `varying vec2 vD;varying vec3 vW;void main(){vD=position.xy;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `varying vec2 vD;varying vec3 vW;uniform float uTime,uBeat,uTick,uHit,uP,uDyn,uLit,uG;uniform vec3 uE,uFlash;uniform vec4 uQ;${PORTAL}${NOISE}\n${paint}\nvoid main(){if(outside(vW))discard;vec4 c=paint(vD);${tr ? '' : 'vec4 pp=texture2D(uPaper,vD*.16);c.rgb*=.9+.24*(pp.b-.4)+.1*(pp.a-.5);c.rgb*=1.-.4*smoothstep(7.4,10.4,abs(vD.x));'}${tr ? '' : 'c.rgb=max(vec3(0.),mix(vec3(dot(c.rgb,vec3(.3,.55,.15))),c.rgb,1.2));'}gl_FragColor=vec4(c.rgb*uLit,c.a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; if (tr) this.mesh.renderOrder = o.order ?? 10; parent.add(this.mesh); place(this.mesh, z);
  }
  dispose(): void { this.mesh.geometry.dispose(); this.mat.dispose(); }
}

// ---- sahne tabanı ----
export interface Beat { /** sürekli vuruş */ beat: number; /** takılıp ilerleyen (saat mekanizması) vuruş */ tick: number; /** vuruşta 1, sönümlenir */ hit: number; bar: number; /** eser ilerlemesi 0..1 */ p: number; dt: number; time: number; dyn: number; all: number; low: number; high: number; brass: number; wind: number; str: number; drum: number; calm: boolean; hi: boolean; mark: number; /** son mark'tan beri sn */ markT: number; nMarks: number; }
export abstract class Diorama {
  root = new THREE.Group(); layers: Layer[] = []; private junk: { dispose(): void }[] = [];
  abstract lk: Look; abstract build(): void; abstract update(b: Beat): void;
  note?(section: string, vel: number, dur: number, midi: number, b: Beat): void; mark?(i: number, b: Beat): void;
  layer(cut: Cut, z: number, o?: PaperOpts): Layer { const l = new Layer(this.root, cut, z, this.lk, o); this.layers.push(l); this.junk.push(l); return l; }
  /** arkadan öne sıralı katmanlar birbirine gölge düşürsün */
  chain(): void { const s = this.layers.slice().sort((a, b) => a.z - b.z); for (let i = 0; i < s.length - 1; i++) if (!s[i].front) s[i].under(s[i + 1]); }
  swarm(cut: Cut, n: number, z: number, o?: PaperOpts): Swarm { const s = new Swarm(this.root, cut, n, z, this.lk, o); this.junk.push(s); return s; }
  glows(n: number, z: number): Glows { const s = new Glows(this.root, n, z); this.junk.push(s); return s; }
  fx(paint: string, z: number, o?: FxOpts): Fx { const f = new Fx(this.root, paint, z, o); this.junk.push(f); return f; }
  sync(): void { for (const l of this.layers) l.sync(); }
  dispose(): void { for (const j of this.junk) j.dispose(); this.root.removeFromParent(); }
}
