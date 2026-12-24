// Arka pencerenin camı ve arkasındaki bahçe: tek çizim çağrısı. Bakış ışını camın 3 m arkasındaki resim düzlemiyle kesiştirilir (gerçek paralaks), yağmurda damlalar kırar.
import * as THREE from 'three';
import { env } from '../shared/env'; import { mulberry } from './util';
/** Empresyonist bahçe: gök, uzak ağaçlar, çit, çiçekli çalılar. Bilerek yumuşak (alan derinliğinde duruyor). */
function gardenCanvas() {
  const W = 1024, H = 768, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!, R = mulberry(77);
  const sky = x.createLinearGradient(0, 0, 0, H * 0.6); sky.addColorStop(0, '#a9d6ee'); sky.addColorStop(1, '#f3f6e4'); x.fillStyle = sky; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) { const px = R() * W, py = 40 + R() * 150, r = 40 + R() * 70, g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(255,255,250,.55)'); g.addColorStop(1, 'rgba(255,255,250,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); }
  // yaprak kümesi: koyudan açığa üst üste küçük elipsler; ışık sol üstten
  const clump = (cx: number, cy: number, rx: number, ry: number, n: number, hue: number, sat: number, l0: number, l1: number, s: number) => { for (let i = 0; i < n; i++) { const a = R() * 6.283, q = Math.sqrt(R()), dx = Math.cos(a) * q, dy = Math.sin(a) * q, lit = Math.max(0, -dx * 0.45 - dy * 0.75 + 0.35), t = i / n, L = l0 + (l1 - l0) * Math.min(1, t * 0.55 + lit * 0.6) + (R() - 0.5) * 6; x.fillStyle = `hsla(${hue + (R() - 0.5) * 22 + lit * -12},${sat + (R() - 0.5) * 14}%,${L}%,.9)`; x.beginPath(); x.ellipse(cx + dx * rx, cy + dy * ry, s * (0.6 + R() * 0.8), s * (0.35 + R() * 0.4), R() * 3.14, 0, 6.283); x.fill(); } };
  for (let i = 0; i < 9; i++) clump(i * 135 - 20 + R() * 50, 300 + R() * 50, 120, 110 + R() * 60, 420, 118, 32, 34, 66, 13);
  x.fillStyle = 'rgba(238,246,222,.13)'; x.fillRect(0, 0, W, 460); // hava perspektifi
  x.fillStyle = '#6b4c34'; x.fillRect(232, 250, 26, 300); clump(240, 220, 190, 150, 1500, 100, 46, 24, 66, 12);
  x.fillStyle = '#5f4632'; x.fillRect(826, 300, 20, 250); clump(838, 270, 135, 125, 1100, 92, 48, 27, 70, 11); for (let i = 0; i < 130; i++) { const a = R() * 6.283, q = Math.sqrt(R()); x.fillStyle = `hsl(${350 + R() * 12},${70 + R() * 20}%,${78 + R() * 14}%)`; x.beginPath(); x.arc(838 + Math.cos(a) * q * 128, 262 + Math.sin(a) * q * 112, 4 + R() * 5, 0, 7); x.fill(); }
  for (let i = 0; i < 34; i++) { const px = i * 31 - 8; const g = x.createLinearGradient(px, 0, px + 24, 0); g.addColorStop(0, '#fdfbf2'); g.addColorStop(1, '#cfd3c4'); x.fillStyle = g; x.beginPath(); x.moveTo(px, 640); x.lineTo(px, 486); x.lineTo(px + 12, 468); x.lineTo(px + 24, 486); x.lineTo(px + 24, 640); x.fill(); } x.fillStyle = '#e8e8da'; x.fillRect(0, 520, W, 14); x.fillRect(0, 592, W, 14);
  for (let i = 0; i < 8; i++) clump(i * 150 + R() * 40, 640 + R() * 26, 110, 74, 620, 104, 48, 20, 58, 10);
  for (let i = 0; i < 420; i++) { const px = R() * W, k = Math.floor(px / 210), py = 590 + R() * 120, h = [348, 44, 275, 12, 330][k % 5]; x.fillStyle = `hsl(${h + R() * 14},${72 + R() * 20}%,${62 + R() * 26}%)`; x.beginPath(); x.arc(px, py, 4 + R() * 7, 0, 7); x.fill(); }
  const lawn = x.createLinearGradient(0, 700, 0, H); lawn.addColorStop(0, 'rgba(118,160,70,0)'); lawn.addColorStop(1, '#6f9a45'); x.fillStyle = lawn; x.fillRect(0, 700, W, 68);
  const s = document.createElement('canvas'); s.width = W / 4; s.height = H / 4; const y = s.getContext('2d')!; y.imageSmoothingQuality = 'high'; y.drawImage(c, 0, 0, s.width, s.height); x.imageSmoothingQuality = 'high'; x.globalAlpha = 0.6; x.drawImage(s, 0, 0, W, H); x.globalAlpha = 1; return c;
}
/** z düzleminde w×h cam; bahçe düzlemi camın gerisinde */
export function windowPane(cx: number, cy: number, w: number, h: number, z: number) {
  const tex = new THREE.CanvasTexture(gardenCanvas()); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.wrapS = THREE.MirroredRepeatWrapping;
  const m = new THREE.MeshStandardMaterial({ color: 0x050706, roughness: 0.06, metalness: 0, envMapIntensity: 0.5 }); m.name = 'kitchen:pane';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uGarden: { value: tex }, uKTime: env.uTime, uKWet: env.uWet, uKSnow: env.uSnow, uKNight: env.uNight, uKSun: env.uSunColor });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKP;').replace('#include <project_vertex>', '#include <project_vertex>\nvKP = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      varying vec3 vKP; uniform sampler2D uGarden; uniform float uKTime, uKWet, uKSnow, uKNight; uniform vec3 uKSun;
      // Damla katmanı: "Heartfelt" (shadertoy.com/view/ltffzl), Martijn Steinrucken (BigWings), CC BY-NC-SA 3.0 — sadeleştirilmiş uyarlama
      vec3 kN13(float p){ vec3 q = fract(vec3(p) * vec3(.1031,.11369,.13787)); q += dot(q, q.yzx + 19.19); return fract(vec3((q.x+q.y)*q.z, (q.x+q.z)*q.y, (q.y+q.z)*q.x)); }
      float kSaw(float b, float t){ return smoothstep(0., b, t) * smoothstep(1., b, t); }
      float kDrops(vec2 uv, float t){ vec2 UV = uv; uv.y += t * .75; vec2 a = vec2(6., 1.), gr = a * 2.; float col = floor(uv.x * gr.x); uv.y += fract(sin(col * 12345.564) * 7658.76);
        vec2 id = floor(uv * gr); vec3 n = kN13(id.x * 35.2 + id.y * 2376.1); vec2 st = fract(uv * gr) - vec2(.5, 0.); float x = n.x - .5, y = UV.y * 20.; x += sin(y + sin(y)) * (.5 - abs(x)) * (n.z - .5); x *= .7;
        float ti = fract(t + n.z); y = (kSaw(.85, ti) - .5) * .9 + .5; vec2 p = vec2(x, y); float d = length((st - p) * a.yx), mainD = smoothstep(.4, 0., d);
        float r = sqrt(smoothstep(1., y, st.y)), cd = abs(st.x - x), front = smoothstep(-.02, .02, st.y - y); y = fract(UV.y * 10.) + (st.y - .5); float dd = length(st - vec2(x, y)); return mainD + smoothstep(.3, 0., dd) * r * front * smoothstep(.2 * r, 0., cd) * n.z; }
      float kStatic(vec2 uv, float t){ uv *= 34.; vec2 id = floor(uv); uv = fract(uv) - .5; vec3 n = kN13(id.x * 107.45 + id.y * 3543.654); float d = length(uv - (n.xy - .5) * .7); return smoothstep(.3, 0., d) * fract(n.z * 10.) * kSaw(.025, fract(t + n.z)); }
      float kRain(vec2 uv, float t){ return kStatic(uv, t) * 1.4 + kDrops(uv, t) + kDrops(uv * 1.85, t); }`)
      .replace('#include <emissivemap_fragment>', /* glsl */`
        vec3 rd = normalize(vKP - cameraPosition); float zg = vKP.z - 3.0; vec2 hit = vKP.xy + rd.xy * ((zg - vKP.z) / min(rd.z, -.08));
        vec2 guv = (hit - vec2(${(cx - 3.6).toFixed(3)}, ${(cy - 2.75).toFixed(3)})) / vec2(7.2, 5.4); float bias = 0.;
        if (uKWet > .02) { vec2 u = vKP.xy * 1.15; float t = uKTime * .2; float c0 = kRain(u, t); vec2 e = vec2(.0025, 0.); vec2 n = vec2(kRain(u + e, t) - c0, kRain(u + e.yx, t) - c0) * uKWet; guv += n * .10; bias = 2.2 * uKWet * (1. - smoothstep(.05, .3, c0)); normal = normalize(normal + vec3(n * .8, 0.)); }
        vec3 gc = texture2D(uGarden, vec2(guv.x, clamp(guv.y, .005, .995)), bias).rgb; float lum = dot(gc, vec3(.3, .59, .11));
        gc = mix(gc, vec3(lum) * vec3(.86, .93, 1.), uKWet * .45); gc = mix(gc, vec3(.9, .94, 1.) * (.45 + lum), uKSnow * .5);
        gc = mix(gc * mix(vec3(1.), uKSun, .7) * 1.12, vec3(.035, .06, .12) * (.35 + lum), uKNight);
        totalEmissiveRadiance = gc;`);
  }; m.customProgramCacheKey = () => 'kitchen-pane';
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(cx, cy, z); o.castShadow = o.receiveShadow = false; o.name = 'kitchen:pane'; return o;
}
