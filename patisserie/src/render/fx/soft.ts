// Yumuşak (saydam) efekt malzemeleri: buhar, puf (duman/un), tane+damla, parıltı, toz zerresi, sıcak hava.
// Hepsi depthWrite:false; ton eşlemesi rengin kendisine (alfa çarpılmadan önce) uygulanır.
import * as THREE from 'three';
import { env } from '../shared/env';
import { INST, NOISE, OUT } from './glsl';
/** Çizim yüksekliği (px): alt-piksel tanecikleri en az ~1 px tutmak için */
export const uPxH = { value: 720 }, uSunny = { value: 1 };
const light = { uSunDir: env.uSunDir, uSunColor: env.uSunColor, uNight: env.uNight };
const soft = (name: string, vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, premult = false) => new THREE.ShaderMaterial({ name, vertexShader, fragmentShader, uniforms: { uTime: env.uTime, uPxH, ...uniforms }, transparent: true, depthWrite: false, premultipliedAlpha: premult, side: THREE.DoubleSide });

/** Buhar: kameraya dönük dikey tahta; gövdesi gürültüyle bükülür, içi akış gürültüsünün sırtlarından ince teller. (Teknik: yaygın "coffee smoke" fikri; kod özgün) */
export const steamMat = () => soft('fx-steam', /* glsl */ `
attribute vec4 iA; // taban konumu, güç
attribute vec4 iB; // tepe gecikmesi xz, tohum, boy çarpanı
uniform float uTime; varying vec2 vUv; varying float vK, vSeed, vSun; uniform vec3 uSunDir;
${NOISE}
void main(){
  vUv = uv; vSeed = iB.z; float size = iB.w, s = iA.w, y = uv.y;
  float h = .19*pow(size,.55)*(.72+.38*s), w = .085*size;
  vec3 toCam = normalize(cameraPosition - iA.xyz), up = normalize(vec3(0.,1.,0.) + .45*(normalize(vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])) - vec3(0.,1.,0.)));
  vec3 right = normalize(cross(up, toCam));
  float b1 = srdnoise(vec2(y*1.3 - uTime*.22, vSeed*7.3), uTime*.05).x, b2 = srdnoise(vec2(y*2.7 - uTime*.4, vSeed*3.1 + 9.), 0.).x;
  vec3 p = iA.xyz + up*(y*h) + right*((uv.x-.5)*w*(.8+.75*y) + (b1*.55 + b2*.18)*w*y);
  p.xz += iB.xy*y*y; p += toCam*.012*(1. + fract(vSeed*5.)); // yüzeye gömülmesin
  vK = s*smoothstep(.1,.35,distance(cameraPosition,p));
  vSun = pow(max(dot(-toCam, uSunDir),0.),3.);
  gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
}`, /* glsl */ `
uniform float uTime, uNight; uniform vec3 uSunColor; varying vec2 vUv; varying float vK, vSeed, vSun;
${NOISE}
void main(){
  float x = vUv.x*2.-1., y = vUv.y, t = uTime; vec2 q = vec2(x*.66 + vSeed*13.7, y*1.4 - t*.34);
  vec3 n1 = srdnoise(q, t*.09 + vSeed); q += .22*vec2(n1.z,-n1.y)*(.35+.65*y); // rotasyonel (curl) bükme
  vec3 n2 = srdnoise(q*1.45 + 4.1, -t*.13);
  float wisp = pow(1. - min(abs(n2.x)*1.1,1.), 2.1), veil = smoothstep(-.35,.85,n1.x);
  float d = mix(.42*smoothstep(-.8,.7,n1.x), wisp*(.2+.7*veil) + veil*.3, smoothstep(.02,.42,y));
  float ex = 1. - smoothstep(.12, .98, abs(x + .22*n1.x*y)), ey = smoothstep(0.,.2,y)*pow(1.-y,1.25);
  float a = d*ex*ey*vK*1.*smoothstep(1.,.86,abs(x));
  if(a < .002) discard;
  vec3 c = mix(vec3(1.35,1.42,1.5), vec3(1.8,1.78,1.7), clamp(d,0.,1.)) + uSunColor*vSun*.6;
  gl_FragColor = vec4(c*(1.-.5*uNight), min(a,.62)); ${OUT}
}`, light);

/** Puf: gürültüyle aşınan, sahte küre normaliyle aydınlanan hacim. iS=(tohum, alfa, yükselme m/s, büyüme) */
export const puffMat = () => soft('fx-puff', /* glsl */ `${INST}
varying vec2 vUv; varying vec3 vC, vL; varying float vAge, vA, vSeed; uniform vec3 uSunDir;
void main(){
  float t = uTime - iP.w, age = t/iV.w; vUv = position.xy*2.; vC = iC.rgb; vAge = age; vSeed = iS.x; vA = iS.y; vL = normalize((viewMatrix*vec4(uSunDir,0.)).xyz);
  if(t < 0. || age >= 1.){ gl_Position = vec4(2.,2.,2.,1.); return; }
  float e = 1.-exp(-4.5*t); vec3 p = iP.xyz + iV.xyz*e/4.5; p.y += iS.z*t; p.x += sin(t*1.7 + iS.x*40.)*.012*t;
  float sz = iC.w*(.3 + .7*e) + iS.w*t; vec4 mv = viewMatrix*vec4(p,1.); float r = (fxH(iS.x)-.5)*(6. + 1.2*t), c = cos(r), s = sin(r);
  vL.xy = mat2(c,-s,s,c)*vL.xy; mv.xy += mat2(c,s,-s,c)*position.xy*2.*sz; mv.z += sz*.35;
  vA *= smoothstep(.08,.3,-mv.z); gl_Position = projectionMatrix*mv;
}`, /* glsl */ `
uniform float uTime, uNight; uniform vec3 uSunColor; varying vec2 vUv; varying vec3 vC, vL; varying float vAge, vA, vSeed;
${NOISE}
void main(){
  float r2 = dot(vUv,vUv); if(r2 > 1.) discard;
  vec2 q = vUv*1.25 + vSeed*31.; vec3 a = srdnoise(q, uTime*.1 + vSeed); vec3 b = srdnoise(q*2.3 + a.yz*.12, -uTime*.16);
  float n = a.x*.62 + b.x*.38, d = smoothstep(0., .95, (1.-r2)*1.3 + n*.55 - .16 - vAge*.8);
  float al = d*smoothstep(1.,.45,r2)*smoothstep(0.,.07,vAge)*pow(1.-vAge,.8)*vA; if(al < .003) discard;
  vec3 N = normalize(vec3(vUv*1.1 - .28*(a.yz*.6 + b.yz*.5), sqrt(1.-r2) + .25));
  float k = clamp(dot(N,vL)*.5+.5,0.,1.), rim = pow(1.-d,2.);
  vec3 c = vC*(vec3(.74,.78,.84) + uSunColor*1.0*k*k + .22*rim);
  gl_FragColor = vec4(c*(1.-.5*uNight), al); ${OUT}
}`, light);

/** Tane + damla: hız yönünde uzayan küre taklidi. iS=(tohum, tür 0 mat tane / 1 ıslak damla, yerçekimi, sürtünme) */
export const dropMat = () => soft('fx-drop', /* glsl */ `${INST}
varying vec2 vUv; varying vec3 vC, vL; varying float vA, vWet; varying vec2 vDir; uniform vec3 uSunDir; uniform float uPxH;
void main(){
  float t = uTime - iP.w, age = t/iV.w; vUv = position.xy*2.; vC = iC.rgb; vWet = iS.y; vL = normalize((viewMatrix*vec4(uSunDir,0.)).xyz);
  if(t < 0. || age >= 1.){ gl_Position = vec4(2.,2.,2.,1.); return; }
  float k = max(iS.w,.01), e = exp(-k*t), vt = iS.z/k; vec3 v = vec3(iV.x*e, (iV.y+vt)*e - vt, iV.z*e);
  vec3 p = iP.xyz + vec3(iV.x,iV.y+vt,iV.z)*(1.-e)/k; p.y -= vt*t;
  if(vWet < .5) p += .006*t*vec3(sin(t*3.+iS.x*50.), 0., cos(t*2.6+iS.x*80.));
  vec4 mv = viewMatrix*vec4(p,1.); vec3 vv = (viewMatrix*vec4(v,0.)).xyz; float sp = length(vv.xy); vDir = sp > 1e-4 ? vv.xy/sp : vec2(0.,1.);
  float px = -mv.z*2./(projectionMatrix[1][1]*uPxH), r0 = iC.w*(vWet > .5 ? smoothstep(1.,.8,age) : 1.), r = max(r0, px*.7);
  vA = min(1.,(r0*r0)/(r*r)*1.6)*(vWet > .5 ? 1. : smoothstep(1.,.45,age)*.95);
  if(vWet > .5) vA *= smoothstep(-.03,-.012, p.y-iP.y);
  float st = 1. + min(sp*(vWet > .5 ? .9 : .5), 1.3);
  mv.xy += vDir*vUv.y*r*st + vec2(vDir.y,-vDir.x)*vUv.x*r; gl_Position = projectionMatrix*mv;
}`, /* glsl */ `
uniform float uNight; uniform vec3 uSunColor; varying vec2 vUv, vDir; varying vec3 vC, vL; varying float vA, vWet;
void main(){
  float r2 = dot(vUv,vUv); if(r2 > 1.) discard; vec2 e = vDir*vUv.y + vec2(vDir.y,-vDir.x)*vUv.x; vec3 N = vec3(e, sqrt(1.-r2));
  float k = clamp(dot(N,vL)*.5+.5,0.,1.), aa = fwidth(r2), a = vA*(1.-smoothstep(1.-max(aa*1.5,.12),1.,r2));
  vec3 c = vC*(vec3(.42,.45,.5) + uSunColor*.85*k*k);
  if(vWet > .5){ vec3 H = normalize(vL+vec3(0.,0.,1.)); float f = pow(1.-N.z,3.); c = c*(1.+.35*(1.-N.z)*max(-e.y,0.)) + uSunColor*(2.4*pow(max(dot(N,H),0.),90.)) + vec3(.8,.9,1.)*f*.45; }
  gl_FragColor = vec4(c*(1.-.5*uNight), a); ${OUT}
}`, light);

/** Parıltı: ince dört kollu yıldız + toz. iS=(tohum, tür 0 yıldız / 1 toz, yükselme, -). Ön çarpımlı: kısmen örter, kısmen ekler; açık zeminde de görünür. */
export const sparkMat = () => soft('fx-spark', /* glsl */ `${INST}
varying vec2 vUv; varying vec3 vC; varying float vI, vDust; uniform float uPxH;
void main(){
  float t = uTime - iP.w, age = t/iV.w; vUv = position.xy*2.; vC = iC.rgb; vDust = iS.y;
  if(t < 0. || age >= 1.){ gl_Position = vec4(2.,2.,2.,1.); return; }
  float e = 1.-exp(-5.*t); vec3 p = iP.xyz + iV.xyz*e/5.; p.y += iS.z*t; vec4 mv = viewMatrix*vec4(p,1.);
  float env_ = sin(3.14159*pow(age,.6)), tw = .72 + .28*sin(t*17. + iS.x*60.); vI = env_*mix(1.,tw,.7);
  float px = -mv.z*2./(projectionMatrix[1][1]*uPxH), sz = max(iC.w*(vDust > .5 ? 1. : .35+.65*env_), px*(vDust > .5 ? 1.2 : 5.)), a = (fxH(iS.x)-.5)*.5 + t*.35, c = cos(a), s = sin(a);
  mv.xy += mat2(c,s,-s,c)*vUv*sz; mv.z += .01; gl_Position = projectionMatrix*mv;
}`, /* glsl */ `
varying vec2 vUv; varying vec3 vC; varying float vI, vDust;
void main(){
  vec2 q = abs(vUv); float r = length(vUv), I, core;
  if(vDust > .5){ I = smoothstep(1.,.1,r); core = smoothstep(.5,0.,r); }
  else { vec2 ta = pow(max(1.-q,0.),vec2(1.6)); // kollar uca doğru incelir
    float ry = exp(-q.x/(.012+.05*ta.y*ta.y))*ta.y, rx = exp(-q.y/(.012+.05*ta.x*ta.x))*ta.x;
    float glow = exp(-r*r*16.)*.55*smoothstep(1.,.5,r); core = clamp(exp(-r*r*120.) + (rx+ry)*.75,0.,1.); I = clamp(rx+ry+glow,0.,1.2); }
  float a = clamp(I*vI,0.,1.); if(a < .004) discard;
  gl_FragColor = vec4(mix(vC*1.25, vec3(1.7,1.6,1.42), core*core*.9), 1.); ${OUT}
  gl_FragColor.rgb *= a; gl_FragColor.a = a*.78;
}`, {}, true);

/** Güneşte süzülen toz. Mutfak ve dükkân hacmi, kenardan sarar; pencereden giren huzmenin içindeyse parlar. */
export const moteMat = () => soft('fx-mote', /* glsl */ `
attribute vec4 iM; // birim konum, tohum
attribute float iZ; // 0 mutfak, 1 dükkân
uniform float uTime, uPxH, uNight, uSunny; uniform vec3 uSunDir; varying vec2 vUv; varying float vA, vS;
float win(vec3 p, float z, vec4 r){ float d = (z-p.z)/(abs(uSunDir.z) < .02 ? .02 : uSunDir.z); if(d < 0.) return 0.; vec2 h = p.xy + uSunDir.xy*d; vec2 a = smoothstep(r.xy-.12, r.xy+.12, h)*(1.-smoothstep(r.zw-.12, r.zw+.12, h)); return a.x*a.y; }
void main(){
  vUv = position.xy*2.; vec3 lo = iZ < .5 ? vec3(-4.4,.5,-6.4) : vec3(-4.4,.3,.1), sz = iZ < .5 ? vec3(8.8,2.6,6.1) : vec3(8.8,2.8,5.8);
  float s = iM.w*6.283, t = uTime; vec3 u = fract(iM.xyz + vec3(sin(s),(-.35+.3*sin(s*3.)),cos(s*2.))*.012*t/sz*1.6);
  vec3 p = lo + u*sz + .05*vec3(sin(t*.31+s*5.), sin(t*.43+s*9.)*.7, cos(t*.27+s*7.));
  float sh = max(win(p, 6., vec4(-4.,.4,4.,2.9)), win(p, -6.5, vec4(1.3,1.15,3.1,2.45)))*uSunny*(1.-uNight);
  vec3 e = min(u,1.-u); float edge = smoothstep(0.,.06,min(e.x,min(e.y,e.z)));
  vec4 mv = viewMatrix*vec4(p,1.); float d = -mv.z, px = d*2./(projectionMatrix[1][1]*uPxH), r0 = mix(.0012,.0027,fract(iM.w*17.)), blur = r0 + .0016*abs(d-1.6)/1.6, r = max(blur, px*.85);
  vS = sh; vA = edge*(.38 + .62*sh)*(.55+.45*sin(t*.9+s*11.))*min(1.,1.5*r0/r)*smoothstep(.15,.5,d)*(1.-.75*uNight)*(.45+.55*uSunny);
  mv.xy += vUv*r; gl_Position = projectionMatrix*mv;
}`, /* glsl */ `
varying vec2 vUv; varying float vA, vS; uniform vec3 uSunColor;
void main(){ float r = length(vUv), a = smoothstep(1.,.35,r)*vA*.7; if(a < .004) discard; gl_FragColor = vec4(mix(vec3(.95,.93,.88), uSunColor*1.7, vS), 1.); ${OUT} gl_FragColor.rgb *= a; gl_FragColor.a = a*.35; }`, { ...light, uSunny }, true);

export interface HeatHaze { mesh: THREE.Mesh; /** 0..1; 0'da hiç çizilmez */ set(strength: number): void; dispose(): void }
/** Sıcak hava dalgası: ekran okumadan kırılma taklidi; yan yana açık/koyu ince şeritler yukarı akar. Düzlem alt ortadan (0,0) yukarı h, +z'ye bakar. */
export function createHeatHaze(w: number, h: number): HeatHaze {
  const uK = { value: 0 }, m = soft('fx-haze', /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`, /* glsl */ `
uniform float uTime, uK; uniform vec2 uS; varying vec2 vUv;
${NOISE}
void main(){
  vec2 p = vUv*uS/.11; float t = uTime; // ~11 cm'lik dalga boyu, düzlem boyundan bağımsız
  vec3 n = srdnoise(vec2(p.x*.9, p.y*.42 - t*.85), t*.12), m = srdnoise(vec2(p.x*2.1 + n.x*.8, p.y*.8 - t*1.5), 0.);
  float b = sin(p.x*4.2 + n.x*3.4 + m.x*1.5), hi = pow(max(b,0.),5.), lo = pow(max(-b,0.),5.);
  float e = smoothstep(0.,.22,vUv.x)*smoothstep(1.,.78,vUv.x)*smoothstep(0.,.26,vUv.y)*pow(1.-vUv.y,1.1)*(.55+.45*n.x), glow = .05*pow(1.-vUv.y,3.);
  float a = (hi*.26 + lo*.16 + glow)*max(e,0.)*uK; if(a < .002) discard;
  gl_FragColor = vec4(mix(vec3(.16,.1,.07), vec3(1.25,1.08,.86), (hi+glow)/(hi+lo+glow+1e-4)), a); ${OUT}
}`, { uK, uS: { value: new THREE.Vector2(w, h) } });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), m); mesh.name = 'fx-haze'; mesh.visible = false; mesh.renderOrder = 22; mesh.raycast = () => {};
  return { mesh, set(k) { uK.value = k; mesh.visible = k > 0.004; }, dispose() { mesh.geometry.dispose(); m.dispose(); } };
}
