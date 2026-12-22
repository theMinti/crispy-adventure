// Prosedürel gökyüzü (yansıma ortamı) + harita altındaki koyu "masa". (Özgün kod.)
import * as THREE from 'three';
import { env } from '../shared/env';
import type { Look } from './presets';

/** Eşdikdörtgen HDR gökyüzü. three bunu ilk kullanımda PMREM'e çevirir (scene.environment). */
export function makeSkyTexture(L: Look, sunDir: THREE.Vector3): THREE.DataTexture {
  const W = 128, H = 64, d = new Float32Array(W * H * 4), nz = env.uNoise.value.image as { data: Uint8Array; width: number };
  const smp = (u: number, v: number) => { const n = nz.width, x = ((u % 1) + 1) % 1 * n, y = ((v % 1) + 1) % 1 * n, i = x | 0, j = y | 0, fx = x - i, fy = y - j, g = (a: number, b: number) => nz.data[(((b % n) * n) + (a % n)) * 4] / 255; return (g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fy) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fy; };
  const zen = L.sky.clone().multiplyScalar(0.62), hor = L.haze.clone().lerp(L.sky, 0.35).multiplyScalar(1.15), gnd = L.ground.clone().multiplyScalar(0.5), sun = L.sun, k = L.sunI / 3.2, c = new THREE.Color(), cl = L.sky.clone().lerp(L.sun, 0.35);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const v = (j + 0.5) / H, u = (i + 0.5) / W, y = Math.sin((v - 0.5) * Math.PI), r = Math.sqrt(1 - y * y), a = (u - 0.5) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (y >= 0) {
      c.copy(hor).lerp(zen, Math.pow(y, 0.55));
      const n = smp(x / (y + 0.35) * 0.35, z / (y + 0.35) * 0.35), t = THREE.MathUtils.smoothstep(n, 1 - L.cloudCover - 0.1, 1 - L.cloudCover + 0.2); c.lerp(cl, t * 0.55 * Math.min(1, y * 4));
      const m = Math.max(0, x * sunDir.x + y * sunDir.y + z * sunDir.z), clear = 1 - 0.75 * Math.max(0, L.cloudCover - 0.45) / 0.2;
      const g = (Math.pow(m, 350) * 16 * clear + Math.pow(m, 24) * 1.2 + Math.pow(m, 4) * 0.22) * k; c.r += sun.r * g; c.g += sun.g * g; c.b += sun.b * g;
    } else c.copy(hor).multiplyScalar(0.6).lerp(gnd, Math.min(1, -y * 5));
    const o = (j * W + i) * 4; d[o] = c.r; d[o + 1] = c.g; d[o + 2] = c.b; d[o + 3] = 1;
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.colorSpace = THREE.LinearSRGBColorSpace; t.needsUpdate = true; return t;
}

/** Haritanın oturduğu koyu masa: ışık havuzu, temas gölgesi, silik pafta çizgileri. Harita alanının içi boş (tünel görünümü kapanmasın). */
export function makeTable(size: number, y: number, L: Look): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const m = new THREE.ShaderMaterial({
    uniforms: { uSize: { value: size }, uTable: { value: L.table.clone() }, uVoid: { value: L.void.clone() }, uSunDir: env.uSunDir, uNoise: env.uNoise, uUg: env.uUnderground, uSunTint: { value: L.sun.clone() } },
    vertexShader: 'varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }',
    fragmentShader: /* glsl */`
varying vec3 vP; uniform float uSize, uUg; uniform vec3 uTable, uVoid, uSunDir, uSunTint; uniform sampler2D uNoise;
float sdBox(vec2 p, vec2 b){ vec2 d = abs(p) - b; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
float lineAA(vec2 p, float s, float w){ vec2 q = p / s, f = fwidth(q), g = abs(fract(q - .5) - .5); vec2 l = 1. - smoothstep(f * w, f * (w + 1.), g); return max(l.x, l.y) * clamp(1.4 - max(f.x, f.y) * 5., 0., 1.); }
void main(){
  vec2 p = vP.xz - uSize * .5; float h = uSize * .5, d = sdBox(p, vec2(h)); if (d < -.05) discard;
  float pool = exp(-max(d, 0.) / (uSize * .30));
  vec2 off = -uSunDir.xz / max(uSunDir.y, .25) * 2.6;                 // maketin masaya düşen gölgesi
  float sh = 1. - .72 * (1. - smoothstep(-1., 5., sdBox(p - off, vec2(h)))); sh *= 1. - .6 * exp(-max(d, 0.) / 1.6);
  vec3 c = mix(uVoid, uTable, pool);
  float n = texture2D(uNoise, vP.xz * .013).r * .6 + texture2D(uNoise, vP.xz * .11).g * .4; c *= .82 + .36 * n;
  float side = dot(normalize(p + 1e-3), normalize(uSunDir.xz + 1e-4)); c += uSunTint * .010 * pool * smoothstep(-.6, 1., side);
  float g = lineAA(p, 16., .5) * .35 + (1. - smoothstep(0., fwidth(d) * 1.5, abs(d - 3.))) * .8; c += (uTable * .9 + .012) * g * pool * .55;
  gl_FragColor = vec4(c * sh * (1. - .55 * uUg), 1.);
}`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size * 7, size * 7).rotateX(-Math.PI / 2), m); mesh.position.set(size / 2, y, size / 2); mesh.name = 'post:table'; mesh.renderOrder = -5; return mesh;
}
