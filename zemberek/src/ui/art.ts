// Yedi eser için kâğıt kesme afişler. Tamamı özgün, kodla çizilmiş SVG (viewBox 0 0 300 360).
// Her afiş eserin ezgisinden bir şey saklar: Neşeye Övgü'de beş teldeki kuşlar ezgiyi, Yedinci'de şemsiyeler uzun-kısa-kısa-uzun-uzun ritmini,
// Beşinci'de şimşekler üç kısa bir uzunu çizer; Gece Müziği'nin serviliklerinde keman f delikleri açılır.
import type { PieceId } from '../core/types';
const rng = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const c = (x: number, y: number, r: number, f: string, e = '') => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${f}" ${e}/>`;
const p = (d: string, f: string, e = '') => `<path d="${d}" fill="${f}" ${e}/>`;
const line = (d: string, s: string, w: number, e = '') => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" ${e}/>`;
const bg = (f: string) => `<rect width="300" height="360" fill="${f}"/>`;
const star = (x: number, y: number, r: number, f: string) => p(`M${x},${y - r}Q${x},${y} ${x + r},${y}Q${x},${y} ${x},${y + r}Q${x},${y} ${x - r},${y}Q${x},${y} ${x},${y - r}Z`, f);
const polar = (cx: number, cy: number, r: number, deg: number): [number, number] => [cx + Math.cos(deg * Math.PI / 180) * r, cy + Math.sin(deg * Math.PI / 180) * r];
const P = (v: [number, number]) => v[0].toFixed(1) + ',' + v[1].toFixed(1);

function mozart(): string {
  const r = rng(41); let s = bg('#0f2f42');
  s += c(150, 142, 142, '#143c4e') + c(150, 142, 112, '#1c5060') + c(150, 142, 82, '#f4e7bf') + p('M150,60a82,82 0 0 1 0,164a108,108 0 0 0 0,-164Z', '#e6d29b');
  for (let i = 0; i < 26; i++) { const x = r() * 300, y = r() * 200; if (Math.hypot(x - 150, y - 142) > 96) s += star(x, y, 2 + r() * 4, '#f4e7bf'); }
  s += p('M0,268C40,246 70,262 100,254S180,246 210,256S270,250 300,262V360H0Z', '#17614f') + p('M0,292C50,276 90,288 150,282S250,276 300,290V360H0Z', '#0f4a41');
  s += p('M136,284L164,284L236,360L64,360Z', '#e6d29b') + [292, 303, 317, 335].map((y, i) => line(`M${132 - (y - 284) * .94},${y}H${168 + (y - 284) * .94}`, '#b79b5c', 1.6 + i * .7)).join('');
  // havuz
  s += p('M124,284a26,7 0 0 0 52,0Z', '#9fc9bd') + p('M147,262h6v22h-6Z', '#9fc9bd') + line('M150,262C142,244 132,252 130,276M150,262C158,244 168,252 170,276M150,262C147,240 141,240 139,270M150,262C153,240 159,240 161,270', '#dff0e8', 2, 'stroke-linecap="round"');
  // f delikli serviler
  const servi = (x: number, m: number) => `<g transform="translate(${x},0) scale(${m},1)">` + p('M0,42C10,92 45,150 45,238C45,300 30,330 28,360H-28C-30,330 -45,300 -45,238C-45,150 -10,92 0,42Z', '#0b3a36') + p('M0,42C10,92 45,150 45,238C45,300 30,330 28,360H6C22,300 18,160 0,42Z', '#07292a') + line('M13,146C22,134 8,124 1,138C-7,156 11,186 6,214C2,238 -18,238 -14,222', '#ffc94d', 7, 'stroke-linecap="round"') + c(12, 147, 6.5, '#ffc94d') + c(-13, 221, 6.5, '#ffc94d') + line('M-8,182L14,178', '#ffc94d', 3, 'stroke-linecap="round"') + '</g>';
  s += servi(44, 1) + servi(256, -1);
  // fener dizisi
  s += line('M46,66Q150,176 254,66', '#07292a', 2);
  for (let i = 1; i < 8; i++) { const t = i / 8, x = 46 + 208 * t, y = 66 + 4 * 55 * t * (1 - t); const f = i % 2 ? '#ff6f59' : '#ffc94d'; s += line(`M${x},${y}v7`, '#07292a', 1.6) + `<ellipse cx="${x}" cy="${y + 17}" rx="9.5" ry="11" fill="${f}"/>` + `<ellipse cx="${x}" cy="${y + 17}" rx="4" ry="11" fill="#fff1d0" opacity=".55"/>` + `<rect x="${x - 4.5}" y="${y + 5}" width="9" height="3" fill="#07292a"/><rect x="${x - 4.5}" y="${y + 26.5}" width="9" height="3" fill="#07292a"/>`; }
  return s;
}
function carmen(): string {
  const r = rng(7); let s = bg('#ffb93b'); const X = 150, Y = 268;
  for (let i = 0; i < 24; i++) if (i % 2) s += p(`M${X},${Y}L${P(polar(X, Y, 460, -180 + i * 7.5))}L${P(polar(X, Y, 460, -172.5 + i * 7.5))}Z`, '#ffcf6b');
  // yelpaze: güneşin kendisi
  const N = 13, A0 = -172, A = 164 / N;
  for (let i = 0; i < N; i++) { const a = A0 + i * A, b = a + A, m = (a + b) / 2, k = i % 2; s += p(`M${X},${Y}L${P(polar(X, Y, 186, a))}Q${P(polar(X, Y, 214, m))} ${P(polar(X, Y, 186, b))}Z`, k ? '#fff1d6' : '#d8301f') + p(`M${P(polar(X, Y, 92, a))}L${P(polar(X, Y, 122, m))}L${P(polar(X, Y, 92, b))}L${P(polar(X, Y, 86, b))}L${P(polar(X, Y, 86, a))}Z`, k ? '#d8301f' : '#fff1d6') + c(...polar(X, Y, 160, m), 7, k ? '#ff8a3d' : '#ffb93b') + c(...polar(X, Y, 160, m), 3, k ? '#fff1d6' : '#7a1420'); }
  s += p(`M${X},${Y}L${P(polar(X, Y, 84, A0))}A84,84 0 0 1 ${P(polar(X, Y, 84, A0 + 164))}Z`, '#7a1420');
  for (let i = 0; i <= N; i++) s += line(`M${X},${Y}L${P(polar(X, Y, i === 0 || i === N ? 188 : 82, A0 + i * A))}`, '#e8a33c', i === 0 || i === N ? 5 : 3);
  // meydan
  s += p('M0,262H300V360H0Z', '#f3e0b5') + p('M0,262H300V272H0Z', '#c1502e');
  for (let i = -1; i < 8; i++) { const x = i * 42 + 6; s += p(`M${x + 6},326V298a15,15 0 0 1 30,0V326Z`, '#7a1420') + p(`M${x + 11},326V300a10,10 0 0 1 14,-9q-6,4 -6,12V326Z`, '#a42a27'); }
  s += p('M0,326H300V360H0Z', '#e5963a') + p('M0,326H300V331H0Z', '#c1502e');
  // flamalar
  for (const [x0, x1, y, d] of [[-10, 156, 14, 26], [144, 310, 14, 26]] as const) { s += line(`M${x0},${y}Q${(x0 + x1) / 2},${y + d * 2} ${x1},${y}`, '#7a1420', 1.8); for (let i = 0; i < 8; i++) { const t = (i + .5) / 8, x = x0 + (x1 - x0) * t, yy = y + 4 * d * t * (1 - t); s += p(`M${x - 8},${yy - 1}h16l-8,17Z`, ['#d8301f', '#fff1d6', '#0f6a68'][i % 3]); } }
  for (let i = 0; i < 17; i++) { const x = r() * 300, y = 70 + r() * 280, a = r() * 360, k = .7 + r() * .8; s += `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${a.toFixed(0)}) scale(${k.toFixed(2)})">` + p('M0,-8C8,-6 8,5 0,8C-6,4 -7,-5 0,-8Z', '#ff4a3a') + line('M0,-6Q3,0 0,6', '#7a1420', 1) + '</g>'; }
  return s;
}
function nese(): string {
  let s = bg('#f7a58c');
  s += p('M0,0H300V120H0Z', '#7fb4c0') + p('M0,104C60,92 120,118 180,104S280,96 300,106V170H0Z', '#c5bfae') + p('M0,150C70,138 130,164 200,148S280,146 300,152V220H0Z', '#f3bd9b');
  for (let i = 0; i < 19; i++) s += p(`M150,318L${P(polar(150, 318, 420, -180 + i * 9.47))}L${P(polar(150, 318, 420, -176.4 + i * 9.47))}Z`, '#ffe6ae', 'opacity=".5"');
  s += c(150, 318, 108, '#ffd98a') + c(150, 318, 84, '#ffc94d') + c(150, 318, 60, '#fff1c9');
  // bulutlar: kâğıt şeritler
  const cloud = (x: number, y: number, k: number, f: string) => `<g transform="translate(${x},${y}) scale(${k})">` + p('M-70,0a14,14 0 0 1 14,-14a22,22 0 0 1 40,-8a26,26 0 0 1 46,4a18,18 0 0 1 28,8a10,10 0 0 1 12,10Z', f) + '</g>';
  s += cloud(40, 268, 1.1, '#fff4e2') + cloud(262, 284, 1.25, '#fff4e2');
  s += p('M0,314a18,18 0 0 1 32,-8a26,26 0 0 1 46,-4a30,30 0 0 1 54,8a22,22 0 0 1 40,0a28,28 0 0 1 50,-8a24,24 0 0 1 42,2a20,20 0 0 1 36,6V360H0Z', '#fff4e2') + p('M0,340a20,20 0 0 1 36,-6a26,26 0 0 1 46,2a30,30 0 0 1 56,0a24,24 0 0 1 44,2a26,26 0 0 1 48,-4a24,24 0 0 1 42,4a16,16 0 0 1 28,0V360H0Z', '#f4cdb4');
  // beş tel ve ezgi: mi mi fa sol sol fa mi re do do re mi mi re re
  const Y = (k: number, x: number) => 206 - k * 27 + 11 * Math.sin(x / 300 * Math.PI) + (x - 150) * -.05;
  for (let k = 0; k < 5; k++) s += line(`M-4,${Y(k, 0).toFixed(1)}` + [50, 100, 150, 200, 250, 304].map(x => `L${x},${Y(k, x).toFixed(1)}`).join(''), '#1d3c4a', 1.7);
  [2, 2, 3, 4, 4, 3, 2, 1, 0, 0, 1, 2, 2, 1, 1].forEach((k, i) => { const x = 16 + i * 19.1, y = Y(k, x), f = i === 14 ? '#ff5a45' : '#1d3c4a', up = k < 2 ? 1 : -1; s += `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(-4)">` + p('M-8,-6C-8,-13 0,-15 3,-13C4,-19 12,-20 13,-14L18,-12L13,-11C12,-4 6,-.5 1,-.5C-4,-.5 -8,-2 -8,-6Z', f) + p('M-6,-8L-17,-3L-15,0L-4,-3Z', f) + c(9.4, -14.6, 1.1, '#fff4e2') + p('M-4,-8C0,-10 4,-8 5,-5C1,-3 -3,-4 -4,-8Z', i === 14 ? '#ffc94d' : '#4f7f8d') + line('M0,0v3M3,0v3', f, 1) + '</g>' + (up ? '' : ''); });
  return s;
}
function grieg(): string {
  const r = rng(19); let s = bg('#1b1633') + c(150, 120, 150, '#2a2049') + c(150, 120, 104, '#3a2a5f');
  const cr = (x: number, y: number, w: number, hh: number, a: number, f: string, g: string) => `<g transform="translate(${x},${y}) rotate(${a})">` + p(`M${-w},0L${-w * .8},${-hh * .7}L0,${-hh}L0,0Z`, f) + p(`M0,0L0,${-hh}L${w * .8},${-hh * .7}L${w},0Z`, g) + '</g>';
  // taç: kristaller
  s += [[104, 96, 11, 58, -26], [126, 82, 13, 74, -11], [150, 78, 16, 72, 0], [175, 82, 13, 74, 11], [197, 96, 11, 58, 26]].map(([x, y, w, k, a], i) => cr(x, y, w, k, a, i % 2 ? '#63d6b5' : '#c8f56e', i % 2 ? '#2f9c88' : '#86b93c')).join('');
  // dağ = yüz
  s += p('M150,66L206,92L246,176L300,232V360H0V232L56,174L92,92Z', '#4b3a78') + p('M150,66L206,92L246,176L300,232V360H150Z', '#382a5e') + p('M92,92L150,66L140,128L98,138Z', '#6a55a0') + p('M206,92L150,66L162,128L204,138Z', '#4f3f80') + p('M56,174L98,138L120,200L40,226Z', '#5b4790') + p('M246,176L204,138L182,200L262,226Z', '#2e224f');
  // kaşlar, burun
  s += p('M84,136L142,160L140,146L98,122Z', '#241b42') + p('M218,136L160,160L162,146L204,122Z', '#1b1433') + p('M150,140L172,216L150,232L126,216Z', '#7f69b6') + p('M150,140L172,216L150,232Z', '#5a4691') + c(139, 218, 4, '#241b42') + c(161, 218, 4, '#1b1433');
  const eye = (x: number, m: number) => `<g transform="translate(${x},166) scale(${m},1)">` + p('M-28,-6Q0,-14 24,8Q0,20 -20,10Q-28,4 -28,-6Z', '#c8f56e') + p('M-22,-4Q0,-9 18,7Q0,14 -16,7Z', '#f4ffc4') + p('M-4,-9Q5,2 0,14Q-9,3 -4,-9Z', '#1b1433') + '</g>';
  s += eye(108, 1) + eye(192, -1);
  // ağız = mağara, içinde ocak ışığı ve kaçan yolcu
  s += p('M58,360C56,290 96,252 150,252S244,290 242,360Z', '#120d24') + p('M84,360C86,312 112,286 150,286S214,312 216,360Z', '#e2571e') + p('M104,360C106,326 124,306 150,306S194,326 196,360Z', '#ffa62e') + p('M124,360C126,338 136,326 150,326S174,338 176,360Z', '#ffe27a');
  s += [[78, 292, 9, 30], [98, 270, 9, 36], [120, 258, 10, 30], [142, 252, 8, 42], [164, 253, 9, 32], [186, 261, 9, 40], [206, 274, 9, 30], [224, 296, 8, 28]].map(([x, y, w, k]) => p(`M${x - w},${y}L${x},${y + k}L${x + w},${y}Z`, '#d9cdf2') + p(`M${x},${y}V${y + k}L${x + w},${y}Z`, '#9a86c9')).join('');
  s += `<g transform="translate(150,352) scale(1.12)">` + p('M-3,-22C3,-24 6,-18 4,-12L9,-6L5,-4L2,-7L4,2L10,8L6,10L0,3L-6,9L-10,6L-4,0L-5,-10L-11,-7L-12,-10Z', '#120d24') + c(2, -27, 4.6, '#120d24') + p('M-3,-30L9,-29L3,-37Z', '#ff6f59') + '</g>';
  for (const [x, a] of [[14, -8], [36, 6], [270, -6], [290, 9]] as const) s += cr(x, 364, 9 + r() * 4, 46 + r() * 36, a, '#63d6b5', '#2f9c88');
  for (let i = 0; i < 22; i++) { const x = r() * 300, y = r() * 130; if (Math.abs(x - 150) > 74) s += star(x, y, 1.6 + r() * 2.6, '#d9cdf2'); }
  return s;
}
function yedi(): string {
  const r = rng(77); let s = bg('#6d8590') + p('M0,0H300V96H0Z', '#4c626e') + p('M0,80C80,66 160,98 300,78V150H0Z', '#5b727e');
  // uzakta kent silueti
  s += p('M0,176V132H22V118H40V140H58V96L68,82L78,96V146H104V126H128V150H150V108Q163,84 176,108V148H204V122H222V104L228,86L234,104V138H262V120H284V142H300V190H0Z', '#7e97a0');
  s += p('M0,170C90,156 200,180 300,164V360H0Z', '#8fa7ac') + p('M0,214C90,200 200,224 300,208V360H0Z', '#728b94');
  const um = (x: number, y: number, k: number, f: string, g: string, lit: string) => `<g transform="translate(${x},${y}) scale(${k})">` + p('M-15,96C-17,58 -14,42 0,40C14,42 17,58 15,96Z', '#20303a') + c(0, 32, 8.5, '#20303a') + line('M4,-2V54', '#20303a', 2.4) + p('M-48,6C-46,-30 -20,-46 0,-46S46,-30 48,6Q40,-4 32,6Q24,-5 16,6Q8,-5 0,6Q-8,-5 -16,6Q-24,-5 -32,6Q-40,-4 -48,6Z', f) + p('M0,-46C-14,-30 -17,-12 -16,6Q-24,-5 -32,6C-32,-18 -18,-38 0,-46Z M0,-46C14,-30 17,-12 16,6Q24,-5 32,6C32,-18 18,-38 0,-46Z', g, 'fill-rule="evenodd"') + line('M0,-46V-54', '#20303a', 2.4, 'stroke-linecap="round"') + c(-26, 60, 19, lit, 'opacity=".25"') + c(-26, 60, 12, lit, 'opacity=".4"') + line('M-13,48L-26,48V54', '#20303a', 1.8) + p('M-32,54h12l2,14h-16Z', lit) + '</g>';
  // uzun kısa kısa uzun uzun
  const row = (y: number, k: number, dx: number, cs: [string, string][], lit: string) => { let x = dx; [1, .62, .62, 1, 1].forEach((m, i) => { const w = 92 * m * k; s += um(x + w / 2, y + (1 - m) * 52 * k, k * m, cs[i % cs.length][0], cs[i % cs.length][1], lit); x += w * .93; }); };
  row(168, .62, 28, [['#55707b', '#4a636e'], ['#61808a', '#55717b']], '#ffe2a0');
  s += p('M0,236C90,226 200,244 300,232V360H0Z', '#5a727d', 'opacity=".55"');
  row(232, .8, -18, [['#2f4a58', '#263d4a'], ['#4a2036', '#3a182b'], ['#e9dfc8', '#cfc3a8'], ['#2f4a58', '#263d4a'], ['#ff6f59', '#d9503f']], '#ffc94d');
  s += p('M0,316C90,306 200,324 300,312V360H0Z', '#3c525e');
  for (let i = 0; i < 9; i++) { const x = 10 + i * 34; s += `<ellipse cx="${x}" cy="${330 + (i % 3) * 9}" rx="${12 + r() * 10}" ry="1.8" fill="#ffc94d" opacity=".6"/>`; }
  for (let i = 0; i < 64; i++) { const x = r() * 340 - 10, y = r() * 350, l = 14 + r() * 26; s += line(`M${x.toFixed(1)},${y.toFixed(1)}l${(-l * .28).toFixed(1)},${l.toFixed(1)}`, '#e6f0ee', .8 + r() * .7, 'opacity=".6" stroke-linecap="round"'); }
  return s;
}
function dvorak(): string {
  const r = rng(93); let s = bg('#133848');
  for (let i = 0; i < 34; i++) s += star(r() * 300, r() * 190, 1.8 + r() * 4, '#f6e6b8');
  s += p('M0,214H300V360H0Z', '#d86b34') + p('M0,196H300V222H0Z', '#f2a34a') + p('M0,184H300V200H0Z', '#7c4a52') + p('M0,224C60,214 90,232 150,224S250,216 300,228V360H0Z', '#b14f2d') + p('M0,256C60,246 110,262 150,256S260,250 300,260V360H0Z', '#8b3a2a');
  // duman: içinde yıldızlar açılmış
  const puffs: [number, number, number][] = [[150, 128, 19], [160, 108, 25], [180, 88, 32], [212, 70, 39], [250, 52, 46], [296, 40, 54], [188, 112, 16], [230, 100, 22], [270, 96, 24]];
  s += puffs.map(([x, y, k]) => c(x, y + 5, k, '#c9b892')).join('') + puffs.map(([x, y, k]) => c(x, y, k, '#f7ebcd')).join('');
  for (const [x, y, k] of [[182, 84, 9], [214, 60, 11], [252, 70, 8], [262, 36, 13], [226, 92, 6], [288, 62, 8]] as const) s += star(x, y, k, '#133848');
  // raylar
  s += [274, 286, 301, 320, 343].map((y, i) => `<rect x="${150 - (y - 214) * 1.02}" y="${y}" width="${(y - 214) * 2.04}" height="${3 + i * 1.7}" fill="#3a1b1c"/>`).join('') + p('M121,250L128,250L46,360H26Z', '#e8c98a') + p('M179,250L172,250L254,360H274Z', '#e8c98a');
  // ışık hüzmesi
  s += p('M150,196L-10,330V360H310V330Z', '#ffd98a', 'opacity=".28"');
  // lokomotif
  s += p('M138,132H162L158,168H142Z', '#14202a') + p('M132,124H168V134H132Z', '#d7a648') + p('M96,214H204V296H96Z', '#1c2c38') + c(150, 212, 57, '#14202a') + c(150, 212, 50, '#d7a648') + c(150, 212, 45, '#22394a') + p('M150,167a45,45 0 0 1 0,90Z', '#1a2d3b');
  for (let i = 0; i < 12; i++) s += c(...polar(150, 212, 39, i * 30), 2.4, '#d7a648');
  s += line('M118,232H182', '#d7a648', 3) + c(150, 200, 26, '#d7a648') + c(150, 200, 21, '#fff1c9') + c(150, 200, 12, '#ffffff');
  s += p('M82,268H218V284H82Z', '#ff6f59') + c(100, 276, 9, '#14202a') + c(200, 276, 9, '#14202a') + c(100, 276, 5, '#d7a648') + c(200, 276, 5, '#d7a648');
  s += p('M98,284H202L228,334H72Z', '#14202a'); for (let i = -4; i <= 4; i++) s += line(`M${150 + i * 9},288L${150 + i * 16},332`, '#d7a648', 2.6);
  s += c(78, 250, 7, '#ff6f59') + c(222, 250, 7, '#63d6b5') + line('M85,250H96M204,250H215', '#d7a648', 3);
  // başaklar
  for (let i = 0; i < 16; i++) { const L = i < 8, x = L ? i * 9 - 2 : 300 - (i - 8) * 9 + 2, k = 30 + r() * 30; s += line(`M${x},362Q${x + (L ? 5 : -5)},${362 - k * .6} ${x + (L ? 3 : -3)},${362 - k}`, '#f2c25c', 1.8) + `<ellipse cx="${x + (L ? 3 : -3)}" cy="${362 - k}" rx="2.8" ry="8" fill="#f2c25c"/>`; }
  return s;
}
function bes(): string {
  let s = bg('#2c2a4a') + p('M0,120C90,96 200,140 300,108V260H0Z', '#443a63') + p('M0,176C90,156 200,190 300,164V260H0Z', '#6a4f78');
  // üç kısa bir uzun
  const bolt = (x: number, k: number, w: number, f: string) => `<g transform="translate(${x},34) scale(${w},${k})">` + p('M4,0L-12,44H-1L-14,92L18,34H5L18,0Z', f) + '</g>';
  s += bolt(36, .92, 1, '#ffe27a') + bolt(84, .92, 1, '#ffe27a') + bolt(132, .92, 1, '#ffe27a') + bolt(222, 2.32, 2.1, '#fff6cf');
  // bulutlar
  s += p('M0,0H300V40a24,24 0 0 1 -42,12a30,30 0 0 1 -56,2a22,22 0 0 1 -40,-4a28,28 0 0 1 -52,2a24,24 0 0 1 -44,-2a26,26 0 0 1 -46,2a20,20 0 0 1 -20,-8Z', '#17162d') + p('M0,0H300V18a22,22 0 0 1 -40,8a28,28 0 0 1 -52,0a24,24 0 0 1 -46,2a26,26 0 0 1 -50,-4a24,24 0 0 1 -44,4a24,24 0 0 1 -44,-2a20,20 0 0 1 -24,-2Z', '#544a78');
  // kıvrılan dalgalar
  const wave = (x: number, y: number, k: number, f: string, g: string, foam: string) => `<g transform="translate(${x},${y}) scale(${k})">` + p('M-120,130C-100,60 -60,4 0,-12C34,-20 62,-4 62,20C62,36 46,42 38,32C46,34 50,26 46,18C38,4 14,12 10,36C6,72 60,96 130,96V160H-120Z', f) + p('M-88,130C-72,74 -40,30 -4,16C-14,44 -8,86 40,116L30,160H-88Z', g) + line('M-104,92C-84,40 -44,-2 0,-12C34,-20 62,-4 62,20C62,36 46,42 38,32', foam, 7, 'stroke-linecap="round"') + [[-8, -18, 5], [16, -24, 4], [38, -22, 6], [58, -10, 4.5], [72, 6, 5], [70, 24, 3.4], [30, 38, 4]].map(([a, b, q]) => c(a, b, q, foam)).join('') + '</g>';
  s += p('M0,296H300V360H0Z', '#0f5a64') + wave(236, 226, .82, '#0e5560', '#15707a', '#cfe6dc');
  // gemi
  s += `<g transform="translate(118,222) rotate(-17)">` + p('M-42,14H46C40,34 26,42 0,42S-34,34 -42,14Z', '#4a1f2a') + p('M-42,14H46L44,20H-40Z', '#ff6f59') + line('M-14,14V-54M18,14V-44', '#2a1620', 3) + p('M-34,-44C-20,-38 -6,-38 6,-46C10,-32 10,-22 6,-10C-8,-4 -22,-4 -34,-12C-30,-24 -30,-32 -34,-44Z', '#f1e6d0') + p('M8,-36C18,-32 28,-32 36,-38C40,-26 40,-16 36,-6C28,-2 18,-2 8,-8C11,-18 11,-26 8,-36Z', '#d8c7a4') + p('M-14,-56L6,-61L-14,-66Z', '#ff6f59') + line('M46,14L64,4', '#2a1620', 3) + '</g>';
  s += wave(34, 262, .95, '#127078', '#1b8d8c', '#e6f3ea') + wave(206, 288, 1.05, '#0f5a64', '#178080', '#f4fbf2') + wave(-6, 322, .9, '#0b434e', '#11626a', '#e6f3ea') + wave(120, 336, .9, '#0a3a45', '#0f5560', '#cfe6dc') + p('M230,360V349H300V360Z', '#0a3a45');
  return s;
}
const ART: Record<PieceId, () => string> = { mozart, carmen, nese, grieg, yedi, dvorak, bes };
/** Afişin zemin ve yazı rengi: künye bölümü afişin kâğıdıyla aynı renkte sürer. */
export const INK: Record<PieceId, [string, string]> = { mozart: ['#0b3a36', '#f4e7bf'], carmen: ['#d8301f', '#fff4dd'], nese: ['#fff0dc', '#1d3c4a'], grieg: ['#241b42', '#dff7a4'], yedi: ['#31454f', '#f4eedd'], dvorak: ['#f2b45c', '#2a1218'], bes: ['#0a3a45', '#fff6cf'] };
const memo = new Map<string, string>();
export function poster(id: PieceId): string { let s = memo.get(id); if (s === undefined) memo.set(id, s = (ART[id] ?? mozart)()); return s; }
