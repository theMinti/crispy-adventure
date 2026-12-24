// Başlık ve gün geçişi: tente kumaşı yukarıdan iner / kalkar. Tek tam ekran üçgen, özgün shader.
import * as THREE from 'three';
import { env } from '../shared/env';
import { NOISE } from './glsl';
export interface Transition {
  mesh: THREE.Mesh;
  /** t: örtme 0 (açık, çizilmez) → 1 (tam kapalı). Kapanış 0→1, açılış 1→0; yumuşatma içeride. color: çizgi rengi */
  set(t: number, color?: THREE.ColorRepresentation): void;
  /** Son-işlem kullanılıyorsa: mesh'i sahneye EKLEMEDEN, look.render'dan sonra bununla doğrudan ekrana çiz (ton eşleme/DoF/bloom almasın) */
  render(renderer: THREE.WebGLRenderer): void;
}
export function createTransition(): Transition {
  const uT = { value: 0 }, uVel = { value: 0 }, uAsp = { value: 1.6 }, uCol = { value: new THREE.Color(0xd6233f) }, g = new THREE.BufferGeometry(), size = new THREE.Vector2(), cam = new THREE.Camera(); let last = 0, lastTime = 0;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const m = new THREE.ShaderMaterial({ name: 'fx-awning', transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { uTime: env.uTime, uT, uVel, uAsp, uCol }, vertexShader: 'varying vec2 vP; uniform float uAsp; void main(){ vP = vec2(position.x*.5*uAsp, .5-position.y*.5); gl_Position = vec4(position.xy,0.,1.); }', fragmentShader: /* glsl */ `
uniform float uTime, uT, uVel; uniform vec3 uCol; varying vec2 vP; // x: ortadan, y: üstten aşağı; birim = ekran yüksekliği
${NOISE}
const float W = .118, R = W*.5, VAL = .085; // çizgi eni, dilim yarıçapı, etek boyu
float hemAt(float i){ return mix(-.17, 1.16, uT) + .007*sin(i*.9 + uTime*2.1) + clamp(uVel,-1.5,1.5)*.022*sin(i*1.7 + uTime*7.); }
float hash(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
// dilimli eteğin işaretli uzaklığı (içi negatif)
float awn(vec2 p){ float i = floor(p.x/W+.5), d = 1e3; for(float k=-1.;k<=1.;k++){ float H = hemAt(i+k); vec2 q = vec2(p.x-(i+k)*W, p.y-H); d = min(d, q.y > 0. ? length(q)-R : max(abs(q.x)-R, -1e3)); } return d; }
void main(){
  vec2 p = vP; float d = awn(p), px = fwidth(p.y);
  float sh = 1.-smoothstep(-.01,.075, awn(p - vec2(.012,.03))); // kumaşın sahneye düşen gölgesi
  float cov = 1.-smoothstep(-px,px,d); if(cov + sh < .004) discard;
  float i = floor(p.x/W+.5), fx = p.x/W+.5-i-.5, H = hemAt(i), up = H - p.y; // up: etek dikişinden yukarı
  float odd = mod(abs(i),2.); vec3 cream = vec3(1.,.905,.76), c = mix(uCol, cream, odd);
  // kumaş dalgası: gövdede geniş kıvrım, etekte dilim başına bombe
  vec3 n = srdnoise(vec2(p.x*2.6 + .15*uTime*.4, up*.55), uTime*.03); float fold = n.x*.55 + .45*sin(p.x*9. + n.y*.5 + uTime*.5);
  float body = smoothstep(VAL-px,VAL+px,up+R), belly = 1.-pow(abs(fx)*2.,2.);
  float sd = mix(.74 + .3*belly - .1*clamp((up+R)/VAL,0.,1.), .88 + .15*fold + .05*belly - .16*smoothstep(.25,1.3,up), body);
  sd *= 1. - .34*exp(-max(up+R-VAL,0.)*0. - abs(up+R-VAL)*150.)*(1.-body*.5); // etek katı
  sd *= 1. - .22*exp(-(.5-abs(fx))*W*330.); // çizgi dikişi
  c *= sd; c += .05*uCol*(1.-odd)*belly;
  c *= .975 + .05*hash(floor(gl_FragCoord.xy*.5)) ; // dokuma
  float stitch = (1.-smoothstep(px,px*2.2,abs(up+R-VAL-.009)))*step(.38,fract(p.x/.0135)); c = mix(c, mix(cream*.95,uCol*.8,odd), stitch*.6*step(VAL,up+R));
  // dilim kenarında biye
  float tr = (1.-smoothstep(.0095-px,.0095+px,-d))*step(-.004,p.y-H); c = mix(c, mix(cream,uCol,odd)*(.8+.22*smoothstep(0.,.005,-d)), tr);
  c *= 1.-.3*(1.-smoothstep(0.,.004,abs(-d-.0105)))*step(-.004,p.y-H);
  float a = cov + (1.-cov)*sh*.42; gl_FragColor = vec4(mix(vec3(.05,.03,.03), c, cov/max(a,1e-4)), a);
  #include <colorspace_fragment>
}` });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'fx-awning'; mesh.frustumCulled = false; mesh.renderOrder = 9999; mesh.visible = false; mesh.raycast = () => {};
  mesh.onBeforeRender = r => { r.getDrawingBufferSize(size); uAsp.value = size.x / Math.max(1, size.y); };
  return {
    mesh,
    set(t, color) { const k = Math.min(1, Math.max(0, t)), e = k * k * (3 - 2 * k), now = env.uTime.value, dt = now - lastTime; if (dt > 1e-4) { const v = dt < 0.25 ? (e - last) / dt : 0; uVel.value += (v - uVel.value) * Math.min(1, dt * 9); last = e; lastTime = now; } uT.value = e; if (color !== undefined) uCol.value.set(color); mesh.visible = k > 0.0005; },
    render(r) { if (!mesh.visible) return; const ac = r.autoClear, rt = r.getRenderTarget(); r.autoClear = false; r.setRenderTarget(null); r.render(mesh, cam); r.setRenderTarget(rt); r.autoClear = ac; },
  };
}
