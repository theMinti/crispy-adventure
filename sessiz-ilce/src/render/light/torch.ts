// Fener: tek SpotLight (çerezli, gölgeli) + hacimsel koni + lazer.
// Koni: @react-three/drei SpotLightMaterial (MIT, "react-spring / Poimandres"; bakış açısı üssü + mesafe sönümü ile sahte hacim) fikrinden başlayıp
//   ışın–koni kesişimli kısa yürüyüşe genişletildi. Evre: Henyey-Greenstein, lygia/lighting/common/henyeyGreenstein.glsl
//   (Copyright (c) 2021 Patricio Gonzalez Vivo, Prosperity Public License 3.0.0, https://github.com/patriciogonzalezvivo/lygia).
import * as THREE from 'three';
import type { ItemInst, SimView } from '../../core/types';
import { ITEMS } from '../../data/items';
import { gunStat } from '../../data/weapons';
import { clamp, lerp, smooth } from '../../core/math';
import { env, type FrameCtx } from '../shared/env';
import type { Occluders } from './occl';

const LEN = 22, ANG = 0.46, HITS = 9;
/** Mercek çerezi: sıcak merkez, yansıtıcı halkaları, kenarda soluk taç, cam tozu. */
function cookie(): THREE.DataTexture {
  const n = 128, d = new Uint8Array(n * n * 4); let s = 77; const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; const dust = Array.from({ length: 16 }, () => [rnd() * 2 - 1, rnd() * 2 - 1, 0.03 + rnd() * 0.09, 0.08 + rnd() * 0.16]);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) / n * 2 - 1, y = (j + 0.5) / n * 2 - 1, a = Math.atan2(y, x), r = Math.hypot(x, y) * (1 + 0.012 * Math.sin(a * 5 + 1) + 0.008 * Math.sin(a * 11));
    let v = 0.3 + 0.7 * Math.exp(-r * r * 9) + 0.12 * Math.exp(-(((r - 0.52) / 0.05) ** 2)) + 0.05 * Math.sin(r * 46) * (1 - r) + 0.16 * Math.exp(-(((r - 0.84) / 0.05) ** 2)); for (const q of dust) v *= 1 - q[3] * Math.exp(-((x - q[0]) ** 2 + (y - q[1]) ** 2) / (q[2] * q[2])); v *= 1 - smooth(0.86, 0.99, r);
    const k = (j * n + i) * 4, w = smooth(0.45, 0.95, r); d[k] = 255 * clamp(v, 0, 1); d[k + 1] = 255 * clamp(v * lerp(1, 0.93, w), 0, 1); d[k + 2] = 255 * clamp(v * lerp(1, 0.8, w), 0, 1); d[k + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}

const CONE_FS = /* glsl */`
precision highp float; varying vec3 vW; uniform vec3 uA, uD, uCol; uniform float uAmt, uTime, uLen, uC0, uC1, uHit[${HITS}]; uniform sampler2D uNoise; uniform vec3 uWind;
#include <common>
float hg(float mu, float g){ float gg = g * g; return (1. / (4. * PI)) * ((1. - gg) / pow(1. + gg - 2. * g * mu, 1.5)); }
float ign(vec2 c){ return fract(52.9829189 * fract(dot(floor(c), vec2(.06711056, .00583715)))); }
float hit(float s){ float q = clamp(s * .5 + .5, 0., 1.) * float(${HITS - 1}); int i = int(q); float a = uHit[i], b = uHit[min(i + 1, ${HITS - 1})]; return abs(a - b) > 1.5 ? (fract(q) < .5 ? a : b) : mix(a, b, fract(q)); }
void main(){
  vec3 rd = normalize(vW - cameraPosition), oc = vW - uA; float cc = uC0 * uC0;
  /* |d·p|² - cos²|p|² : koninin içi >= 0 */
  float dv = dot(rd, uD), oD = dot(oc, uD), a = dv * dv - cc, b = 2. * (dv * oD - cc * dot(rd, oc)), c = oD * oD - cc * dot(oc, oc);
  float ds = max(b * b - 4. * a * c, 0.), q = sqrt(ds), t1 = a < 0. ? (-b - q) / (2. * a) : 6.;
  t1 = clamp(t1, 0., 9.); if (rd.y < 0.) t1 = min(t1, max(0., -vW.y / rd.y)); if (t1 < .01) discard;
  float st = t1 / 8., t = st * ign(gl_FragCoord.xy), L = 0.; vec2 side = normalize(vec2(-uD.z, uD.x)); float sm = sqrt(1. - cc) / uC0;
  for (int i = 0; i < 8; i++, t += st) { vec3 p = vW + rd * t, v = p - uA; float r = length(v), al = dot(v, uD), co = al / max(r, 1e-3);
    float hx = dot(v.xz, side) / max(al * sm, .02); vec2 w = p.xz * .16 + vec2(p.y * .11, -p.y * .07) - uWind.xy * uTime * .035;
    float dust = texture2D(uNoise, w).r * 1.5 * (.35 + 1.3 * texture2D(uNoise, w * 3.1 + uTime * .011).g);
    L += smoothstep(uC0, uC1, co) * (1. - smoothstep(hit(hx) - .35, hit(hx) + .1, al)) * dust / (.35 + r * .55 + r * r * .035) * (1. - smoothstep(uLen * .45, uLen, r)) * smoothstep(0., .5, r); }
  L *= st * uAmt * (.35 + 5. * hg(dv, .55)); gl_FragColor = vec4(uCol * L, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Torch {
  readonly spot: THREE.SpotLight; private cone: THREE.Mesh; private cu: Record<string, THREE.IUniform>; private laser: THREE.Mesh; private dot: THREE.Mesh; private lu: Record<string, THREE.IUniform>;
  /** entegrasyon karakter modülünden gerçek el/namlu konumunu verebilir (dünya); null → yaklaşık */ hand: THREE.Vector3 | null = null;
  on = 0; dirX = 1; dirZ = 0; hitDist = LEN; col = new THREE.Color(1, 0.9, 0.72); range = LEN;
  private yaw = 0; private pit = 0; private init = false; private lit = 0; private gk = ''; private gLight = false; private gLaser = false; private gt = 0; private drop = 0; private dropT = 0; private lamp: THREE.Vector3 = new THREE.Vector3();
  constructor(scene: THREE.Scene) {
    const s = this.spot = new THREE.SpotLight(0xffffff, 0, 34, ANG, 0.45, 1.25); s.castShadow = true; s.map = cookie(); s.shadow.mapSize.set(1024, 1024); s.shadow.camera.near = 0.25; s.shadow.bias = -0.0015; s.shadow.normalBias = 0.02; s.shadow.radius = 2.5; s.shadow.autoUpdate = false; scene.add(s, s.target);
    const g = new THREE.CylinderGeometry(0.02, Math.tan(ANG) * LEN, LEN, 28, 1, true).translate(0, -LEN / 2, 0).rotateZ(Math.PI / 2);   // tepe kökende, +X'e açılır
    this.cu = { uA: { value: new THREE.Vector3() }, uD: { value: new THREE.Vector3(1, 0, 0) }, uCol: { value: this.col }, uAmt: { value: 0 }, uTime: env.uTime, uLen: { value: LEN }, uC0: { value: Math.cos(ANG) }, uC1: { value: Math.cos(ANG * 0.35) }, uHit: { value: new Array(HITS).fill(LEN) }, uNoise: env.uNoise, uWind: env.uWind };
    this.cone = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: CONE_FS, uniforms: this.cu, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.cone.visible = false; this.cone.frustumCulled = false; this.cone.renderOrder = 20;
    // Lazer: ekranda en az ~1.2 px kalan şerit + vurduğu yerde nokta
    this.lu = { uP0: { value: new THREE.Vector3() }, uP1: { value: new THREE.Vector3() }, uK: { value: 0 }, uRes: { value: 720 }, uNoise: env.uNoise, uTime: env.uTime };
    const lm = (vs: string, fs: string) => new THREE.ShaderMaterial({ vertexShader: `varying vec2 vT; varying vec3 vW; uniform vec3 uP0, uP1; uniform float uRes; ${vs}`, fragmentShader: `precision highp float; varying vec2 vT; varying vec3 vW; uniform float uK, uTime; uniform sampler2D uNoise; ${fs}`, uniforms: this.lu, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const quad = new THREE.PlaneGeometry(1, 1); const px = 'float px = -(viewMatrix * vec4(p, 1.)).z * 2. / (projectionMatrix[1][1] * uRes);';
    this.laser = new THREE.Mesh(quad, lm(`void main(){ vec3 p = mix(uP0, uP1, uv.x); ${px} vec3 s = normalize(cross(uP1 - uP0, cameraPosition - p)); p += s * position.y * 2. * max(.006, px * .9); vT = vec2(uv.x, position.y * 2.); vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      'void main(){ float n = texture2D(uNoise, vW.xz * .7 + uTime * .02).g; float a = (1. - vT.y * vT.y) * (.18 + .5 * n * n) * (1. - .55 * vT.x) * uK; gl_FragColor = vec4(vec3(1., .045, .02) * a, 1.); }'));
    this.dot = new THREE.Mesh(quad, lm(`void main(){ vec3 p = uP1; ${px} vec4 v = viewMatrix * vec4(p, 1.); v.xy += position.xy * 2. * max(.07, px * 5.); v.z += .12; vT = position.xy * 2.; vW = p; gl_Position = projectionMatrix * v; }`,
      'void main(){ float r = length(vT); float a = (exp(-r * r * 26.) * 3.2 + exp(-r * 4.5) * .35 * (1. - smoothstep(.7, 1., r))) * uK; gl_FragColor = vec4(vec3(1., .07, .035) * a, 1.); }'));
    for (const m of [this.laser, this.dot]) { m.frustumCulled = false; m.visible = false; m.renderOrder = 21; } scene.add(this.cone, this.laser, this.dot);
  }
  private item(sim: SimView): ItemInst | null { const P = sim.player; for (const it of [P.right, P.left, P.worn.head, P.worn.belt]) { if (it && ITEMS[it.id]?.light?.cone) return it; } return null; }

  update(ctx: FrameCtx, occ: Occluders, night: number, x: number, z: number, yaw: number): void {
    const { sim, dt, time } = ctx, P = sim.player, W = sim.weather;
    this.gt -= dt; if (this.gt <= 0 || this.gk !== (P.right?.uid ?? 0) + '') { this.gt = 0.3; this.gk = (P.right?.uid ?? 0) + ''; const g = P.right?.gun; if (g && Object.keys(g.parts).length) { const s = gunStat(g); this.gLight = s.light; this.gLaser = s.laser; } else this.gLight = this.gLaser = false; }
    const it = this.item(sim), held = P.flashlight && (it !== null || !this.lanternOnly(sim)), gun = this.gLight && P.aiming, want = !P.dead && P.act !== 'sleep' && (held || gun), fill = held && !gun ? (it?.fill ?? 1) : 1, def = it && !gun ? ITEMS[it.id].light! : null;
    if (def) this.col.setHex(def.col); else this.col.setRGB(1, 0.96, 0.9); this.lit = want && fill > 0 ? 1 : 0; this.on += (this.lit - this.on) * (1 - Math.exp(-dt * 26)); if (this.on < 0.004) this.on = 0;
    // pil biterken: düzensiz kısa sönmeler + genel kısılma
    let k = this.on; if (fill < 0.1) { this.dropT -= dt; if (this.dropT <= 0) { this.drop = this.drop ? 0 : 1; this.dropT = this.drop ? 0.03 + Math.random() * 0.12 : 0.15 + Math.random() * 1.6 * (0.3 + fill * 8); } k *= (0.45 + 5 * fill) * (this.drop ? 0.12 : 1) * (0.94 + 0.06 * Math.sin(time * 47)); }
    // yön: nişandaysa imleç, değilse gövde; el gecikmesi + titreme
    const aimY = P.aiming ? Math.atan2(P.aimZ - z, P.aimX - x) : yaw, sh = (0.35 + P.panic / 55 + (P.running ? 1.6 : 0) + (100 - P.endurance) / 90) * (P.crouch ? 0.7 : 1), t = time; if (!this.init) { this.yaw = aimY; this.init = true; }
    let d = aimY - this.yaw; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; this.yaw += d * (1 - Math.exp(-dt * 15)); const mv = Math.min(1, Math.hypot(P.vx, P.vz) / 2.5);
    const yw = this.yaw + sh * (0.008 * Math.sin(t * 2.3) + 0.006 * Math.sin(t * 5.1 + 1) + 0.004 * Math.sin(t * 11.7)) + mv * 0.035 * Math.sin(P.phase * 4.2), pt = sh * (0.006 * Math.sin(t * 1.9 + 2) + 0.004 * Math.sin(t * 6.3)) + mv * 0.022 * Math.abs(Math.sin(P.phase * 4.2)); const cx = Math.cos(yw), cz = Math.sin(yw); this.dirX = cx; this.dirZ = cz;
    const front = occ.ray(x, z, cx, cz, 1.2), off = Math.min(0.62, front - 0.12), h = this.hand?.y ?? (P.crouch ? 1.0 : 1.42), A = this.lamp.set(this.hand?.x ?? x + cx * off, h, this.hand?.z ?? z + cz * off);
    this.range = def ? def.r * 1.35 : LEN; const D = this.cu.uD.value as THREE.Vector3; this.pit = lerp(-0.34, -0.155, smooth(2, 9, this.hitDist)) + pt; D.set(cx * Math.cos(this.pit), Math.sin(this.pit), cz * Math.cos(this.pit));
    // Spot: kapalıyken şiddet 0 ve gölge haritası güncellenmez; sahneden çıkmaz (gölgelendirici yeniden derlenmesin)
    const s = this.spot; s.position.copy(A); s.target.position.copy(A).addScaledVector(D, 8); s.target.updateMatrixWorld(); s.color.copy(this.col); s.intensity = 150 * k * lerp(0.55, 1, night); s.distance = this.range * 1.5; s.shadow.autoUpdate = this.on > 0;
    const vol = k * (0.11 + 0.5 * W.fog + 0.16 * W.rain + 0.1 * W.snow) * lerp(0.12, 1, night); this.cone.visible = vol > 0.004;
    const H = this.cu.uHit.value as number[], hy = (n: number) => { const a = yw + Math.atan((n / (HITS - 1) * 2 - 1) * Math.tan(ANG)); return occ.ray(A.x, A.z, Math.cos(a), Math.sin(a), LEN) * Math.cos(a - yw); };
    if (this.on > 0) { for (let i = 0; i < HITS; i++) H[i] = hy(i); this.hitDist = H[(HITS - 1) / 2]; }
    if (this.cone.visible) { (this.cu.uA.value as THREE.Vector3).copy(A); this.cu.uAmt.value = vol * 1.6; this.cone.position.copy(A); this.cone.rotation.set(0, -yw, this.pit, 'YXZ'); }
    // Lazer
    const lz = this.gLaser && P.aiming && !P.dead; this.laser.visible = this.dot.visible = lz; if (lz) {
      const p0 = this.lu.uP0.value as THREE.Vector3, p1 = this.lu.uP1.value as THREE.Vector3; if (this.hand) p0.copy(this.hand); else p0.set(x + cx * 0.75, (P.crouch ? 0.95 : 1.36), z + cz * 0.75); let L = occ.ray(p0.x, p0.z, cx, cz, 45), y1 = p0.y - 0.02 * L; let zh = false;
      for (const q of sim.zombies) { if (q.state === 'dead') continue; const a = (q.x - p0.x) * cx + (q.z - p0.z) * cz; if (a < 0.2 || a > L) continue; if (Math.abs(-(q.x - p0.x) * cz + (q.z - p0.z) * cx) < 0.26 && (q.state !== 'crawl' && q.state !== 'down')) { L = a - 0.16; zh = true; } } if (!zh && L >= 44) { L = 45; } y1 = Math.max(0.04, p0.y - 0.02 * L);
      p1.set(p0.x + cx * L, y1, p0.z + cz * L); this.lu.uK.value = lerp(0.5, 1, night) * (1 + W.fog * 2 + W.rain * 0.6); this.lu.uRes.value = innerHeight; }
  }
  private lanternOnly(sim: SimView): boolean { const P = sim.player; for (const it of [P.right, P.left, P.worn.belt]) { const l = it && ITEMS[it.id]?.light; if (l && !l.cone) return true; } return false; }
  setQuality(low: boolean): void { const n = low ? 512 : 1024; if (this.spot.shadow.mapSize.x !== n) { this.spot.shadow.mapSize.set(n, n); this.spot.shadow.map?.dispose(); this.spot.shadow.map = null; } }
  dispose(): void { this.spot.map?.dispose(); this.spot.dispose(); for (const m of [this.cone, this.laser, this.dot]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.removeFromParent(); } this.spot.removeFromParent(); this.spot.target.removeFromParent(); }
}
