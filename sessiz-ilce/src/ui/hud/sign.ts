// Ana menü başlığı: çamurlu, mermi delikli ilçe giriş levhası. Yazı 2B tuvalde dizilir, yüzey (emaye, pas, çamur, darbe) tek seferlik
// bir WebGL2 geçişinde gölgelenir, sonuç 2B tuvale kopyalanıp bağlam bırakılır: menü açıkken kare başına maliyeti yok.
export const SIGN_W = 560, SIGN_H = 236;
const VS = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const FS = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uInk; uniform vec2 uRes; uniform vec4 uHole[7]; out vec4 o;
const vec2 S = vec2(${SIGN_W}., ${SIGN_H}.);

// ---- 2D simplex noise — kaynak: glsl-noise (npm), simplex/2d.glsl. Yazar: Ian McEwan, Ashima Arts.
// Copyright (C) 2011 Ashima Arts. MIT License. https://github.com/ashima/webgl-noise
vec3 mod289(vec3 x){ return x - floor(x * (1. / 289.)) * 289.; } vec2 mod289(vec2 x){ return x - floor(x * (1. / 289.)) * 289.; } vec3 permute(vec3 x){ return mod289(((x * 34.) + 1.) * x); }
float snoise(vec2 v){
  const vec4 C = vec4(.211324865405187, .366025403784439, -.577350269189626, .024390243902439);
  vec2 i = floor(v + dot(v, C.yy)); vec2 x0 = v - i + dot(i, C.xx); vec2 i1 = (x0.x > x0.y) ? vec2(1., 0.) : vec2(0., 1.); vec4 x12 = x0.xyxy + C.xxzz; x12.xy -= i1;
  i = mod289(i); vec3 p = permute(permute(i.y + vec3(0., i1.y, 1.)) + i.x + vec3(0., i1.x, 1.));
  vec3 m = max(.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.); m = m * m; m = m * m;
  vec3 x = 2. * fract(p * C.www) - 1.; vec3 h = abs(x) - .5; vec3 ox = floor(x + .5); vec3 a0 = x - ox; m *= 1.79284291400159 - .85373472095314 * (a0 * a0 + h * h);
  vec3 g; g.x = a0.x * x0.x + h.x * x0.y; g.yz = a0.yz * x12.xz + h.yz * x12.yw; return 130. * dot(m, g);
}
// ---- bundan sonrası bu proje için yazıldı ----
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a * snoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5; } return s; }
// Alan bükme fikri: Inigo Quilez, "domain warping" yazısı (iquilezles.org/articles/warp); kod alınmadı.
float warp(vec2 p){ vec2 q = vec2(fbm(p), fbm(p + vec2(5.2, 1.3))); return fbm(p + 1.4 * q); }
vec2 h22(vec2 p){ vec3 a = fract(p.xyx * vec3(.1031, .1030, .0973) * 3.17); a += dot(a, a.yzx + 33.33); return fract((a.xx + a.yz) * a.zy); }
float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float plate(vec2 p){ return box(p - S * .5, S * .5 - 7., 11.); }
// çamur sıçraması: hücre başına bir damla, aşağı indikçe sıklaşır; yukarı doğru uzar
float splat(vec2 p, float c, float amt){ vec2 g = p / c, id = floor(g); float r = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 k = id + vec2(x, y), n = h22(k); float hi = 1. - (k.y + .5) * c / S.y; if (n.x > amt * pow(clamp(1. - hi, 0., 1.), 4.)) continue; vec2 d = g - k - .2 - .6 * h22(k + 9.7); d.y *= .72; float w = .16 + .3 * n.y; d += .12 * vec2(snoise(p / c * 1.7), snoise(p / c * 1.7 + 4.)); r = max(r, 1. - length(d) / w); } return max(r, 0.); }
float mudAt(vec2 p){ float up = 1. - p.y / S.y; float creep = smoothstep(.02, .3, .30 + .34 * warp(p / 95.) - up * 3.1); return max(creep, max(splat(p, 24., .26), max(splat(p + 31., 11., .2), splat(p + 77., 5., .16)) * .8)); }
float dent(vec2 p){ float h = 0.; for (int i = 0; i < 7; i++){ vec4 q = uHole[i]; float d = length(p - q.xy); if (q.w > .5) h += 2.2 * exp(-pow(max(d - q.z, 0.) / (q.z * 1.3), 1.3)) - .0; else h += 1.1 * smoothstep(q.z + 1., q.z - 1., d) ; } return h; }
float ink(vec2 p){ return texture(uInk, p / S).r; }
float height(vec2 p){ float d = plate(p); float rim = 1.6 * smoothstep(-7., -4., d) - 1.8 * smoothstep(-2., 0., d); return rim - dent(p) + .9 * ink(p) + 1.1 * smoothstep(0., .35, mudAt(p)) * (.7 + .3 * snoise(p / 5.)) + .9 * snoise(p / 210. + 3.); }
void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes * S; float d = plate(p); float a = smoothstep(.6, -.6, d);
  float holeD = 1e3, bolt = 0.; for (int i = 0; i < 7; i++){ vec4 q = uHole[i]; float r = length(p - q.xy) + (q.w > .5 ? 1.1 * snoise(p / 4. + float(i)) : 0.); if (q.w > .5){ holeD = min(holeD, r - q.z); a *= smoothstep(q.z * .52 - .7, q.z * .52 + .7, r); } else { bolt = max(bolt, smoothstep(q.z + .6, q.z - .6, r)); holeD = min(holeD, r - q.z + 3.); } }
  vec4 t = texture(uInk, p / S); float n1 = fbm(p / 60.), n2 = fbm(p / 14. + 3.);
  // emaye: kirli beyaz, siyah yazı güneşte solmuş, elle atılmış bordo boya
  vec3 c = mix(vec3(.80, .79, .72), vec3(.66, .63, .52), smoothstep(-.2, .8, n1)); c *= 1. - .16 * smoothstep(-40., 0., d); c = mix(c, vec3(.075, .085, .09) + .05 * n1, t.r * (.95 - .12 * max(n2, 0.))); c = mix(c, vec3(.40, .055, .045), t.g * (.9 + .15 * n2));
  // dökülme: kenar ve delik çevresinde emaye kalkar, altından astar ve pas çıkar
  float near = max(smoothstep(-13., -1., d) * .36, exp(-max(holeD, 0.) / 9.) * .95); float chip = near + .4 * n2 + .16 * n1; float bare = smoothstep(.42, .46, chip), edge = smoothstep(.34, .42, chip) - bare;
  vec3 rust = mix(vec3(.19, .085, .045), vec3(.45, .21, .10), smoothstep(-.5, .6, fbm(p / 7.))); c = mix(c, vec3(.30, .30, .27), edge * .7); c = mix(c, rust, bare);
  // pas akıntısı: deliklerden aşağı
  float drip = 0.; for (int i = 0; i < 7; i++){ vec2 q = p - uHole[i].xy; float w = uHole[i].z * (.42 + .25 * snoise(vec2(p.y / 40., float(i) * 3.))), L = 34. + 60. * fract(float(i) * .618); if (q.y > 0.) drip = max(drip, smoothstep(w, w * .1, abs(q.x + 1.5 * snoise(vec2(p.y / 30., float(i))))) * (1. - smoothstep(0., L, q.y)) * (.55 + .45 * snoise(vec2(p.x / 1.6, p.y / 60.)))); } c = mix(c, vec3(.33, .15, .07), clamp(drip, 0., 1.) * .62);
  // yağmur izi
  c *= 1. - .13 * smoothstep(.1, .7, snoise(vec2(p.x / 9., p.y / 170.))) * smoothstep(0., 90., p.y);
  float m = mudAt(p), mk = smoothstep(.04, .2, m); vec3 mud = mix(vec3(.27, .215, .15), vec3(.155, .115, .08), smoothstep(.0, .9, m + .3 * n2)); c = mix(c, vec3(.36, .29, .21), .35 * smoothstep(.75, .1, 1. - p.y / S.y) * (.6 + n1)); c = mix(c, mud, mk * .97);
  c = mix(c, vec3(.36, .36, .34) * (.8 + .4 * n2), bolt);
  // ışık: sol üstten alçak güneş
  const float e = .8; vec3 N = normalize(vec3(height(p - vec2(e, 0.)) - height(p + vec2(e, 0.)), height(p - vec2(0., e)) - height(p + vec2(0., e)), 2. * e * 1.7)); vec3 Ld = normalize(vec3(-.55, -.62, .72)); float dif = max(dot(N, Ld), 0.) / .72; float sp = pow(max(dot(reflect(-Ld, N), vec3(0., 0., 1.)), 0.), 24.) * (1. - bare) * (1. - mk);
  c = c * (.42 + .62 * dif) * mix(vec3(1.02, 1., .95), vec3(.93, .97, 1.02), p.y / S.y) + .1 * sp;
  c *= mix(1.06, .9, p.x / S.x); o = vec4(pow(clamp(c, 0., 1.), vec3(1. / 1.12)) * a, a);
}`;
/** x, y, yarıçap, 1=mermi deliği 0=cıvata */
const HOLES = [30, 28, 5.5, 0, 530, 28, 5.5, 0, 30, 206, 5.5, 0, 530, 206, 5.5, 0, 486, 166, 6.5, 1, 513, 190, 5, 1, 512, 152, 5.5, 1];

/** Elle, fırçayla atılmış rakam ve çizik: birkaç titrek çizgi. */
function brush(g: CanvasRenderingContext2D, pts: number[][], w: number): void { g.lineCap = 'round'; g.lineJoin = 'round'; for (const k of [0, 1]) { g.lineWidth = w * (k ? .55 : 1); g.beginPath(); pts.forEach(([x, y], i) => { const j = k ? Math.sin(i * 7.3 + y) * 1.3 : 0; if (i) g.lineTo(x + j, y - j); else g.moveTo(x + j, y); }); g.stroke(); } }
function lettering(k: number, lang: 0 | 1, alive: 0 | 1): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = SIGN_W * k; c.height = SIGN_H * k; const g = c.getContext('2d')!; g.scale(k, k); g.fillStyle = '#000'; g.fillRect(0, 0, SIGN_W, SIGN_H); g.globalCompositeOperation = 'lighter';
  g.strokeStyle = g.fillStyle = '#f00'; g.lineWidth = 5; g.beginPath(); g.roundRect(19, 19, SIGN_W - 38, SIGN_H - 38, 6); g.stroke();
  const head = '"Archivo Black","Archivo Narrow",sans-serif'; g.textBaseline = 'alphabetic'; let s = 80; g.font = `${s}px ${head}`; const w = g.measureText('SESSİZ İLÇE').width; s = Math.min(80, 80 * (SIGN_W - 84) / w); g.font = `${s}px ${head}`; g.textAlign = 'center'; g.fillText('SESSİZ İLÇE', SIGN_W / 2, 118);
  g.fillRect(44, 137, SIGN_W - 88, 4); g.textAlign = 'left'; g.font = '700 31px "Archivo Narrow",sans-serif'; const y = 181;
  g.fillText(lang ? 'Elev.  1,040' : 'Rakım  1.040', 46, y); const nx = 232, a = lang ? 'Pop.' : 'Nüfus'; g.fillText(a, nx, y); const x1 = nx + g.measureText(a + '  ').width, old = lang ? '6,214' : '6.214'; g.fillText(old, x1, y); const w1 = g.measureText(old).width;
  g.strokeStyle = '#0f0'; brush(g, [[x1 - 7, y - 6], [x1 + w1 * .35, y - 12], [x1 + w1 * .6, y - 10], [x1 + w1 + 8, y - 17]], 5); const x = x1 + w1 + 22;
  if (alive) brush(g, [[x, y - 19], [x + 9, y - 28], [x + 10, y - 14], [x + 8, y + 3]], 6); else brush(g, [[x - 1, y - 21], [x + 5, y - 28], [x + 14, y - 25], [x + 14, y - 17], [x + 7, y - 11], [x + 7, y - 7]], 5.5), brush(g, [[x + 7, y + 2], [x + 7.5, y + 2.5]], 7);
  return c;
}
/** Levhayı hedef tuvale çizer. scale: css px / tasarım px. alive: kayıtlı bir sağ kalan var mı (nüfus hanesi 1 ya da ?). */
export async function drawSign(out: HTMLCanvasElement, scale: number, lang: 0 | 1, alive: 0 | 1): Promise<void> {
  try { await Promise.all([document.fonts.load('80px "Archivo Black"', 'SİÇE'), document.fonts.load('700 31px "Archivo Narrow"', 'Nüfus ı')]); } catch { /* yedek yazı tipi */ }
  const k = Math.min(3, scale * Math.min(2, devicePixelRatio || 1)), W = Math.round(SIGN_W * k), H = Math.round(SIGN_H * k), ink = lettering(Math.max(k, 1.5), lang, alive);
  out.width = W; out.height = H; const g = out.getContext('2d')!; const gc = document.createElement('canvas'); gc.width = W; gc.height = H; const gl = gc.getContext('webgl2', { antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true });
  try {
    if (!gl) throw new Error('webgl2 yok'); const pr = gl.createProgram()!; for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) { const sh = gl.createShader(t)!; gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader'); gl.attachShader(pr, sh); }
    gl.linkProgram(pr); gl.useProgram(pr); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ink); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.uniform2f(gl.getUniformLocation(pr, 'uRes'), W, H); gl.uniform4fv(gl.getUniformLocation(pr, 'uHole'), HOLES); gl.viewport(0, 0, W, H); gl.drawArrays(gl.TRIANGLES, 0, 3); g.drawImage(gc, 0, 0);
  } catch (e) { // WebGL yoksa düz levha
    console.info('levha: yalın çizim', e); g.scale(k, k); g.fillStyle = '#c4c1b1'; g.beginPath(); g.roundRect(7, 7, SIGN_W - 14, SIGN_H - 14, 11); g.fill(); const d = ink.getContext('2d')!, im = d.getImageData(0, 0, ink.width, ink.height); for (let i = 0; i < im.data.length; i += 4) { const r = im.data[i], v = im.data[i + 1]; im.data[i] = v > r ? 110 : 26; im.data[i + 1] = im.data[i + 2] = 28; im.data[i + 3] = Math.max(r, v); } d.putImageData(im, 0, 0); g.drawImage(ink, 0, 0, SIGN_W, SIGN_H);
  } finally { gl?.getExtension('WEBGL_lose_context')?.loseContext(); }
}
