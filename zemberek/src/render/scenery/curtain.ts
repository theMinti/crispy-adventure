// Yıldızlı petrol perde + kurmalı ay (menü sahnesi) ve sahne geçişi. Özgün.
import * as THREE from 'three';
import { PAL } from '../shared/stage';
import { Cut, Diorama, G, NOISE, PORTAL, look, place, type Beat, type Layer } from './paper';
import { arc, clamp, cloud, ell, gear, rect, spokes, star, strip, type Pt } from './shapes';
import { BR, BRD, cog, rope } from './rig';

export class Curtain extends Diorama {
  lk = look(0xffe2b4, 0xffb978, 0x4f7f84, PAL.petrol, 0xffd08a, 1.0, .7, .42); private cm!: THREE.Mesh; private cmat!: THREE.ShaderMaterial; private moon!: Layer; private back!: Layer; open = 0;
  build(): void {
    const g = new THREE.PlaneGeometry(19.8, 9.2, 132, 26); g.translate(0, 5.2, 0);
    this.cmat = new THREE.ShaderMaterial({ uniforms: { ...G, uO: { value: 0 } }, side: THREE.DoubleSide,
      vertexShader: `uniform float uO,uTime,uHit;varying vec2 q;varying vec3 vW;varying float vF,vG;float F(float x,float y){float w=mix(1.,1.25,uO);return sin(x*2.7*w+sin(x*.9)*1.1+.25*sin(y*.5+uTime*.35))*.62+sin(x*6.1+y*.12)*.2;}
void main(){vec3 p=position;q=p.xy;float top=9.8,h=(top-p.y)/9.2;float x=p.x;
/* kalkış: ip dikişlerinden toplanan (Avusturya) perde: dikiş aralarında sarkar */
float seg=abs(sin(x*.6614));float sag=mix(.05,1.25,uO)*seg*uO*(1.-uO*.35);float L=mix(9.2,1.05,uO);p.y=top-h*L-sag*h+.0;p.y-=.05*sin(x*2.7+uTime*.6)*h*(1.-uO);
float puff=sin(h*mix(1.,22.,uO)*1.57)*uO*.14;float A=mix(.35,1.,h);float f=F(x,p.y);p.z+=f*.13*A+puff;vF=f;vG=(F(x+.03,p.y)-f)/.03*.13*A;
vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `varying vec2 q;varying vec3 vW;varying float vF,vG;uniform float uO,uTime,uHit;${PORTAL}${NOISE}
/* beş köşeli yıldız: açı katlama ile kenar uzaklığı */
float st(vec2 p,float r){float a=atan(p.x,p.y),s=1.2566;a=abs(mod(a+s*.5,s)-s*.5);vec2 k=length(p)*vec2(sin(a),cos(a));vec2 e=vec2(sin(.6283),cos(.6283))*r*.42-vec2(0.,r);vec2 w=k-vec2(0.,r);return (w.x*(-e.y)+w.y*e.x)/length(e);}
void main(){if(outside(vW))discard;vec3 n=normalize(vec3(-vG*1.6,-.1,1.));float pile=nz(q*1.7).r*.5+nz(q*vec2(9.,2.1)).g*.5;
vec3 c=mix(vec3(.0025,.016,.020),vec3(.012,.066,.074),smoothstep(-.8,.9,vF));c*=.7+.6*pile;
float l=max(0.,dot(n,normalize(vec3(-.5,.45,.75))));float foot=max(0.,dot(n,normalize(vec3(.35,-.5,.7))))*exp(-(vW.y-.9)*.32);
float fr=pow(1.-n.z,1.6);vec3 L=vec3(1.1,1.,.85)*l*1.5+vec3(1.5,.95,.5)*foot*1.3+fr*vec3(.5,1.1,1.1);
/* sırma yıldızlar */
vec2 gd=q*vec2(1.02,1.02);gd.x+=.5*mod(floor(gd.y),2.);vec2 id=floor(gd),h=hash2(id+3.7),f=fract(gd)-.5-(h-.5)*.45;float big=step(.72,h.x);float d=st(f,mix(.055,.15,big*(.6+.4*h.y)+(1.-big)*h.y*.35));
float dn=smoothstep(5.8,1.2,abs(q.x)*.0+abs(q.y-5.3)*.0);float inS=smoothstep(.012,-.012,d);float tw=.65+.35*sin(uTime*(.7+h.x*1.6)+h.y*40.);float thread=.75+.25*sin((q.x+q.y)*90.);
vec3 gold=vec3(.72,.38,.09)*thread;vec3 col=c*L;col=mix(col,gold*(l*1.1+foot*1.1+.12)*(1.+tw*.5),inS*.92);col+=vec3(1.,.72,.36)*tw*.05*exp(-max(0.,d)*22.)*(1.-inS);
/* etek: pirinç şerit ve saçak */
float y=q.y-.62;float band=smoothstep(.02,.0,abs(y-.62)-.05)+smoothstep(.02,.0,abs(y-.86)-.022);float fringe=step(y,.5)*(.55+.45*sin(q.x*46.));col=mix(col,gold*1.1*(l+foot),clamp(band+fringe,0.,1.));
col*=1.-.5*smoothstep(6.5,10.,abs(q.x));col*=.8+.2*smoothstep(.8,4.,q.y);gl_FragColor=vec4(col,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
    this.cm = new THREE.Mesh(g, this.cmat); this.cm.frustumCulled = false; this.root.add(this.cm); place(this.cm, -12.98);
    // kurmalı ay
    const mx = 0, my = 5.35, b = new Cut(); for (const [x, y] of [[-1.7, 6.6], [1.7, 6.6]] as Pt[]) rope(b, x, y, 12, -.02);
    // güneş saçağı gibi dönen ışınlar
    const R: Pt[] = []; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832, r = i % 2 ? 2.62 : 2.98; for (const [f, q] of [[-.09, 2.15], [0, r], [.09, 2.15]] as Pt[]) R.push([mx + Math.cos(a + f) * q, my + Math.sin(a + f) * q]); }
    b.add(R, { c: 0x9a6a2a, c2: 0xe0b060, an: [1, mx, my, 0], ab: [.0654], t: .05, bev: .02 });
    b.add(ell(mx, my, 2.22, 2.22, 64), { c: 0x0c2a35, c2: 0x15505a, dz: .06, t: .08, bev: .04, holes: [] }); b.add(ell(mx, my, 2.22, 2.22, 64), { c: BRD, c2: BR, dz: .14, t: .05, bev: .03, holes: [ell(mx, my, 2.06, 2.06, 64)] });
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; b.add(rect(-.03, 0, .03, i % 3 ? .12 : .24).map(([x, y]) => { const r = 1.98 - y; return [mx + Math.cos(a) * r - Math.sin(a) * x, my + Math.sin(a) * r + Math.cos(a) * x] as Pt; }), { c: BR, dz: .14, t: .03 }); }
    cog(b, mx + 1.02, my + .62, .72, .5236, 18, .16, 0xb98a3a); cog(b, mx + 1.2, my - .52, .47, -.7854, 12, .16, 0x8f6a30, .13); cog(b, mx + .28, my - 1.12, .5, .5236, 12, .2, 0xa87a34, .1);
    this.back = this.layer(b, -12.86, { rim: .5 });
    const m = new Cut(), cr: Pt[] = [...arc(mx - .12, my, 1.72, 1.72, 48, 312, 44)];
    // iç kenar: alın, kaş, burun, dudaklar, çene (profil)
    const prof: Pt[] = [[.52, -1.14], [.24, -1.02], [.12, -.86], [.2, -.72], [.32, -.62], [.26, -.52], [.08, -.46], [.24, -.38], [.3, -.28], [.1, -.2], [.06, -.1], [.38, .06], [.36, .16], [.04, .42], [-.02, .62], [.06, .84], [.3, 1.08], [.62, 1.22]]; for (const q of prof) cr.push([mx - .1 + q[0] * .95, my + q[1]]);
    m.add(cr, { c: 0xd9b27a, c2: 0xf0dcb4, t: .14, bev: .05 });
    const F = (p: Pt[], c: number, dz = .14, t = .03): void => { m.add(p.map(([x, y]) => [x + mx, y + my] as Pt), { c, dz, t, bev: .01 }); };
    F(strip(arc(-.42, .2, .2, .13, 200, 345, 8), .05), 0x3a2418); F(strip(arc(-.4, .36, .3, .17, 40, 150, 8), .045), 0x5a3521); for (const a of [215, 245, 275, 305]) F(strip([[-.42 + .2 * Math.cos(a * .01745), .2 + .13 * Math.sin(a * .01745)], [-.42 + .29 * Math.cos(a * .01745), .2 + .24 * Math.sin(a * .01745)]], .03), 0x3a2418);
    F(ell(-.52, -.3, .24, .2, 18), 0xe58a78, .14, .02); F(strip([[-.02, -.55], [-.16, -.6], [-.3, -.53]], .04), 0x8a3a34);
    for (const [x, y, r] of [[-1.35, .5, .16], [-1.45, -.35, .1], [-1.05, -1.0, .13], [-1.02, 1.05, .1]] as [number, number, number][]) F(ell(x, y, r, r, 14), 0xcda468, .14, .02);
    // kurma anahtarı (ayın sırtında)
    const kx = mx - 1.92, ky = my; m.add(rect(kx - .12, ky - .06, kx + .16, ky + .06), { c: BRD, c2: BR, dz: .02 }); const key: Pt[] = [...arc(kx - .32, ky + .3, .26, .28, -60, 240, 12), ...arc(kx - .32, ky - .3, .26, .28, 120, 420, 12)]; m.add(key, { c: BRD, c2: 0xe0b45a, dz: 0, t: .08, holes: [ell(kx - .32, ky + .3, .12, .14, 12), ell(kx - .32, ky - .3, .12, .14, 12)] , an: [5, kx - .32, ky, 0], ab: [.7854] });
    // asılı yıldızlar ve kâğıt bulutlar
    for (const [x, y, r, s] of [[-4.6, 6.5, .42, 1], [-6.9, 5.2, .3, 2], [4.5, 6.9, .34, 3], [6.6, 5.7, .46, 4], [-3.3, 7.7, .24, 5], [3.4, 4.4, .22, 6], [8.3, 7.1, .26, 7], [-8.5, 7.3, .3, 8]] as [number, number, number, number][]) { const an: [number, number, number, number] = [2, x, 10.5, s * 1.3], ab: [number, number] = [.02 + .004 * s, .5]; rope(m, x, y + r * .8, 11, -.01, .03, 0xc9a060, an, ab); m.add(star(x, y, r, r * .45, 5), { c: 0xc98f3a, c2: 0xf2cc7a, dz: 0, t: .07, bev: .03, an, ab }); }
    for (const [x, y, w, h, s] of [[-2.5, 3.55, 2.7, 1.1, 3], [2.6, 3.4, 3.1, 1.25, 5], [-6.2, 3.7, 1.9, .8, 9], [6.3, 3.9, 1.7, .7, 12]] as [number, number, number, number, number][]) { const an: [number, number, number, number] = [3, 0, 0, s], ab: [number, number, number] = [.1, .03, .25]; m.add(cloud(x, y, w, h, s, 9), { c: 0x1b5a60, c2: 0x5fa39c, dz: .1, t: .08, bev: .04, an, ab }); m.add(cloud(x + .25, y - .16, w * .66, h * .62, s + 7, 7), { c: 0x2b6d70, c2: 0x9fc9bd, dz: .24, t: .06, bev: .035, an, ab }); }
    this.moon = this.layer(m, -12.7, { rim: .35, double: true }); this.back.under(this.moon);
  }
  update(b: Beat): void {
    const o = clamp(this.open), e = o * o * (3 - 2 * o); this.cmat.uniforms.uO.value = e; const up = e * 10.5; this.back.move(0, up + .05 * Math.sin(b.time * .5)); this.moon.move(.04 * Math.sin(b.time * .7), up + .05 * Math.sin(b.time * .5 + .4)); this.back.mesh.visible = this.moon.mesh.visible = o < .85; this.sync(); this.moon.mat.uniforms.uLit.value = this.back.mat.uniforms.uLit.value = 1;
  }
}
