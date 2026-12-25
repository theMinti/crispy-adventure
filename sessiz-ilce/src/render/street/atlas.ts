// Tabela, afiş ve plaka yazıları: tek canvas atlası. Bütün adlar kurgusal; logo, bayrak, arma yok.
import * as THREE from 'three';
export type Cell = [number, number, number, number]; // uv: u0,v0,u1,v1
const S = 1024; const at = (x: number, y: number, w: number, h: number): Cell => [(x + 2) / S, 1 - (y + h - 2) / S, (x + w - 2) / S, 1 - (y + 2) / S];
export const CELLS = {
  banner0: at(0, 0, 1024, 112), banner1: at(0, 112, 1024, 112), banner2: at(0, 224, 1024, 112),
  pylon: at(0, 336, 256, 512), stop: at(256, 336, 160, 160), town: at(416, 336, 288, 160), speed: at(704, 336, 160, 160), warn: at(864, 336, 160, 160),
  durak: at(256, 496, 256, 80), check: at(512, 496, 512, 80), ambu: at(256, 576, 384, 72), itf: at(640, 576, 384, 72), jan: at(256, 648, 320, 64), route: at(576, 648, 448, 64), route2: at(256, 712, 448, 64), quar: at(704, 712, 320, 128),
  post: at(256, 776, 160, 64), gas: at(416, 776, 160, 64), route3: at(576, 776, 128, 64),
  pl0: at(0, 848, 192, 48), pl1: at(192, 848, 192, 48), pl2: at(384, 848, 192, 48), pl3: at(576, 848, 192, 48), notice: at(768, 848, 128, 176), notice2: at(896, 848, 128, 176), dial: at(0, 896, 256, 128), folk: at(256, 896, 512, 128),
};
export function makeAtlas(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!; const F = '"Arial Narrow","Liberation Sans Narrow","Roboto Condensed",Arial,sans-serif';
  const T = (s: string, x: number, y: number, px: number, col: string, max = 9999, w = 'bold') => { g.font = `${w} ${px}px ${F}`; g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y, max); };
  const R = (x: number, y: number, w: number, h: number, col: string) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  R(0, 0, S, S, '#808080');
  R(0, 0, S, 112, '#b9b09a'); T('KARAÇAM ÜZÜM VE HASAT ŞENLİĞİ', 512, 50, 60, '#6b2018', 960); T('7 – 9 EKİM · KASABA MEYDANI · HERKES DAVETLİDİR', 512, 92, 24, '#3a3a36', 900);
  R(0, 112, S, 112, '#b59a3a'); T('KARANTİNA BÖLGESİ – GİRİŞ ÇIKIŞ YASAKTIR', 512, 160, 56, '#1d1b17', 980); T('EVİNİZDE KALIN · SESSİZ OLUN · YAYINI DİNLEYİN', 512, 204, 24, '#2b261a', 900);
  R(0, 224, S, 112, '#a9aaa2'); g.save(); g.translate(512, 280); g.rotate(-.012); T('YARDIM EDİN  –  İÇERİDE 6 KİŞİYİZ', 0, 0, 66, '#5a1712', 960); g.restore();
  // akaryakıt tabelası
  R(0, 336, 256, 512, '#8f8a7a'); R(8, 344, 240, 130, '#7a3a22'); T('ÇINAR', 128, 388, 62, '#d8cfb4', 220); T('AKARYAKIT', 128, 440, 36, '#d8cfb4', 220); ['SÜPER', 'NORMAL', 'MAZOT', 'GAZYAĞI'].forEach((s, i) => { R(8, 484 + i * 88, 240, 80, '#20221f'); T(s, 72, 524 + i * 88, 28, '#b8b39c', 110); if (i !== 3) T(['4,18', '4,02', '3,3', ''][i], 184, 526 + i * 88, 46, '#c8a050', 110); });
  // trafik
  g.save(); g.beginPath(); g.rect(256, 336, 160, 160); g.clip(); R(256, 336, 160, 160, '#8a2a20'); g.restore(); T('DUR', 336, 418, 66, '#ddd8cc', 140);
  R(416, 336, 288, 160, '#c4bfae'); g.strokeStyle = '#2a2a28'; g.lineWidth = 6; g.strokeRect(426, 346, 268, 140); T('KARAÇAM', 560, 396, 52, '#22221f', 250); T('Nüfus 2.140', 560, 446, 28, '#22221f', 240, 'normal');
  R(704, 336, 160, 160, '#c9c4b6'); g.strokeStyle = '#8a2a20'; g.lineWidth = 22; g.beginPath(); g.arc(784, 416, 66, 0, 7); g.stroke(); T('50', 784, 420, 72, '#1c1c1a', 110);
  R(864, 336, 160, 160, '#c9c4b6'); g.fillStyle = '#8a2a20'; g.beginPath(); g.moveTo(944, 344); g.lineTo(1020, 488); g.lineTo(868, 488); g.fill(); g.fillStyle = '#c9c4b6'; g.beginPath(); g.moveTo(944, 378); g.lineTo(994, 474); g.lineTo(894, 474); g.fill(); T('!', 944, 436, 72, '#1c1c1a');
  R(256, 496, 256, 80, '#3a5468'); T('DURAK', 384, 538, 56, '#cfcab8', 230); R(512, 496, 512, 80, '#c0b9a4'); for (let i = 0; i < 18; i++) { g.fillStyle = i % 2 ? '#c0b9a4' : '#7e2a20'; g.beginPath(); g.moveTo(500 + i * 32, 576); g.lineTo(532 + i * 32, 576); g.lineTo(552 + i * 32, 496); g.lineTo(520 + i * 32, 496); g.fill(); } R(640, 500, 256, 72, '#c0b9a4'); T('DUR · KONTROL', 768, 538, 40, '#1f1f1c', 244);
  R(256, 576, 384, 72, '#c2bfb2'); R(256, 576, 384, 14, '#9a3a1e'); R(256, 634, 384, 14, '#9a3a1e'); T('AMBULANS', 448, 614, 44, '#9a3a1e', 330); R(640, 576, 384, 72, '#c2bfb2'); T('İTFAİYE  110', 832, 614, 50, '#7e2018', 350); R(256, 648, 320, 64, '#4a4d34'); T('JANDARMA', 416, 682, 50, '#c2bfae', 290);
  R(576, 648, 448, 64, '#1d1e1c'); T('KARAÇAM – SANAYİ', 800, 682, 42, '#c8a860', 420); R(256, 712, 448, 64, '#1d1e1c'); T('KARAÇAM – MERKEZ', 480, 746, 42, '#c9c4b6', 420); R(704, 712, 320, 128, '#b59a3a'); T('KARANTİNA', 864, 756, 54, '#1d1b17', 290); T('SAHRA SAĞLIK EKİBİ', 864, 808, 26, '#1d1b17', 290);
  R(256, 776, 160, 64, '#b08a2a'); T('POSTA', 336, 810, 44, '#1e2a3a', 140); R(416, 776, 160, 64, '#c2bfb2'); T('TÜPGAZ', 496, 810, 40, '#8a2a20', 144); R(576, 776, 128, 64, '#c9c4b6'); T('KÖY', 640, 810, 44, '#1d1e1c', 110);
  ['KÇ 142 DN', 'KÇ 087 AE', 'KÇ 511 SL', 'KÇ 030 MT'].forEach((s, i) => { R(i * 192, 848, 192, 48, '#c9c5b6'); g.strokeStyle = '#2b2b29'; g.lineWidth = 3; g.strokeRect(i * 192 + 4, 852, 184, 40); T(s, i * 192 + 96, 874, 36, '#1b1b1a', 170); });
  for (const [x, h, col] of [[768, 'KAYIP', '#7e2a20'], [896, 'DUYURU', '#22221f']] as const) { R(x, 848, 128, 176, '#bdb6a2'); T(h, x + 64, 872, 28, col, 110); R(x + 30, 892, 68, 60, '#7a756a'); g.fillStyle = '#57534b'; for (let i = 0; i < 6; i++) g.fillRect(x + 14, 964 + i * 9, 100 - (i * 37) % 40, 3); }
  R(0, 896, 256, 128, '#c6c1b0'); R(16, 910, 224, 44, '#23241f'); T('0 1 8 , 4 0', 128, 934, 36, '#c9bd90', 200); R(16, 962, 224, 44, '#23241f'); T('0 4 , 6', 128, 986, 36, '#c9bd90', 200);
  // kamyon kasası boyaması
  R(256, 896, 512, 128, '#3d5a5a'); for (let i = 0; i < 8; i++) { const x = 288 + i * 64; g.fillStyle = i % 2 ? '#a88a3a' : '#8a3a26'; g.beginPath(); g.moveTo(x, 908); g.lineTo(x + 28, 960); g.lineTo(x, 1012); g.lineTo(x - 28, 960); g.fill(); g.fillStyle = '#c0b9a0'; g.beginPath(); g.arc(x, 960, 9, 0, 7); g.fill(); } R(256, 896, 512, 6, '#a88a3a'); R(256, 1018, 512, 6, '#a88a3a');
  // yıpranma
  let s = 77; const r = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; for (let i = 0; i < 2600; i++) { const x = r() * S, y = r() * S, a = r(); g.fillStyle = a < .5 ? `rgba(40,30,20,${.04 + r() * .14})` : `rgba(190,180,160,${.05 + r() * .16})`; g.fillRect(x, y, 1 + r() * 7, 1 + r() * (a < .2 ? 46 : 5)); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
