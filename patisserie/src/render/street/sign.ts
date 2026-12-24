// Varak harfli tabela ve kara tahta (canvas doku)
import * as THREE from 'three'; import { signMaterial } from './materials'; import { onLang, tx } from '../../core/i18n'; import { RIVAL } from '../../data/rivals';
const W = 2048, H = 176; export const SIGN = { w: 6.2, h: (6.2 * H) / W } as const; const FONT = '"Sansita Swashed","Georgia",serif';
const cv = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export function createSign() {
  const [a, b, o] = [cv(W, H), cv(W, H), cv(W, H)], tex = [a, b, o].map(c => { const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; }); tex[0].colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(SIGN.w, SIGN.h), signMaterial(tex[0], tex[1], tex[2])); mesh.receiveShadow = true; let name = 'Vanilya Sokağı';
  const draw = () => {
    const [A, B, O] = [a, b, o].map(c => c.getContext('2d')!); const text = name.trim() || 'Pastane'; let px = 132; const font = () => `700 ${px}px ${FONT}`; A.font = font(); const maxW = W - 420; const w0 = A.measureText(text).width; if (w0 > maxW) px = Math.max(46, (px * maxW) / w0); A.font = font(); const tw = Math.min(A.measureText(text).width, maxW + 60);
    const g0 = A.createLinearGradient(0, 0, 0, H); g0.addColorStop(0, '#12392f'); g0.addColorStop(0.5, '#184a3c'); g0.addColorStop(1, '#0f3229'); A.fillStyle = g0; A.fillRect(0, 0, W, H); A.globalAlpha = 0.06; for (let i = 0; i < 260; i++) { A.fillStyle = i % 2 ? '#fff' : '#000'; A.fillRect(0, Math.random() * H, W, 1); } A.globalAlpha = 1;
    B.fillStyle = '#000'; B.fillRect(0, 0, W, H); O.fillStyle = 'rgb(0,110,0)'; O.fillRect(0, 0, W, H);
    const gold = A.createLinearGradient(0, H * 0.14, 0, H * 0.88); gold.addColorStop(0, '#fff0b8'); gold.addColorStop(0.42, '#eebb55'); gold.addColorStop(0.55, '#c98d2e'); gold.addColorStop(0.75, '#f0c66a'); gold.addColorStop(1, '#a8701f');
    const shape = (c: CanvasRenderingContext2D, fill: string | CanvasGradient, grow = 0) => { // yazı + iki yan süs + ince çerçeve
      c.fillStyle = fill; c.strokeStyle = fill; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(); c.lineJoin = 'round'; c.lineCap = 'round'; const y = H * 0.53; if (grow) { c.lineWidth = grow * 2; c.strokeText(text, W / 2, y, maxW + 60); } c.fillText(text, W / 2, y, maxW + 60);
      for (const s of [-1, 1]) { const x = W / 2 + s * (tw / 2 + 62); c.save(); c.translate(x, H / 2); c.scale(s, 1); c.lineWidth = 4 + grow * 2; c.beginPath(); c.moveTo(0, 6); c.bezierCurveTo(30, -26, 66, 30, 118, 0); c.stroke(); for (let i = 0; i < 5; i++) { const t = i / 5; c.beginPath(); c.ellipse(14 + t * 88, (i % 2 ? 13 : -13) + 1, 11 + grow - t * 4, 4.6 + grow - t * 1.6, i % 2 ? 0.7 : -0.7, 0, 7); c.fill(); } c.beginPath(); c.arc(126, 0, 5 + grow, 0, 7); c.fill(); c.restore(); }
      c.lineWidth = 3.5 + grow; c.beginPath(); c.roundRect(14, 14, W - 28, H - 28, 16); c.stroke(); };
    A.save(); A.shadowColor = 'rgba(0,0,0,.75)'; A.shadowOffsetX = 5; A.shadowOffsetY = 7; A.shadowBlur = 7; shape(A, '#3a2408', 3.5); A.restore(); shape(A, gold);
    B.filter = 'blur(5px)'; shape(B, '#777', 1); B.filter = 'blur(2px)'; B.globalAlpha = 0.6; shape(B, '#fff'); B.filter = 'none'; B.globalAlpha = 1; shape(O, 'rgb(0,72,235)', 1); tex.forEach(t => (t.needsUpdate = true));
  };
  const set = (n: string) => { name = n || name; draw(); const f = (document as any).fonts; if (f?.load) f.load(`700 100px ${FONT}`, name + 'ğışçöüİĞŞґєії').then(draw, () => {}); };
  return { mesh, set, draw };
}
export function chalkTexture() {
  const c = cv(384, 560), g = c.getContext('2d')!; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const draw = () => { g.fillStyle = '#26302c'; g.fillRect(0, 0, 384, 560); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(235,240,230,${Math.random() * 0.035})`; g.beginPath(); g.ellipse(Math.random() * 384, Math.random() * 560, 90 * Math.random() + 20, 14, Math.random() * 3, 0, 7); g.fill(); }
    g.textAlign = 'center'; const T = (s: string, y: number, px: number, col: string) => { g.font = `700 ${px}px ${FONT}`; g.fillStyle = col; g.fillText(s, 192, y, 340); }; T(tx('Günaydın!', 'Good morning!'), 104, 62, '#fff4dc'); g.strokeStyle = '#ffd35c'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(70, 128); g.quadraticCurveTo(192, 148, 314, 128); g.stroke();
    g.save(); g.translate(0, 14);
    g.lineWidth = 6; g.strokeStyle = '#f7b7c6'; g.beginPath(); g.moveTo(110, 240); g.bezierCurveTo(84, 196, 140, 176, 150, 190); g.bezierCurveTo(160, 146, 226, 146, 236, 190); g.bezierCurveTo(262, 176, 300, 206, 274, 240); g.closePath(); g.stroke(); g.strokeStyle = '#fff4dc'; g.beginPath(); g.moveTo(118, 242); g.lineTo(138, 318); g.lineTo(246, 318); g.lineTo(266, 242); g.moveTo(160, 244); g.lineTo(167, 316); g.moveTo(192, 244); g.lineTo(192, 316); g.moveTo(224, 244); g.lineTo(217, 316); g.stroke(); g.fillStyle = '#e8455a'; g.beginPath(); g.arc(193, 146, 14, 0, 7); g.fill(); g.restore();
    T(tx('sıcak çörek', 'warm buns'), 392, 50, '#ffd35c'); T(tx('limonlu tart', 'lemon tart'), 450, 50, '#bfe0ea'); T(tx('taze kahve', 'fresh coffee'), 508, 50, '#f7b7c6'); t.needsUpdate = true; };
  draw(); (document as any).fonts?.load?.(`700 60px ${FONT}`, 'Günaydın Добрий').then(draw, () => {}); onLang(() => { draw(); (document as any).fonts?.load?.(`700 60px ${FONT}`, 'Добрий ранок').then(draw, () => {}); }); return t;
}

/** Karşı kaldırımdaki rakibin tabelası: düz boya, dükkânın kendi renkleri */
export function rivalSign(id: string, w: number): THREE.Mesh {
  const R = RIVAL[id], c = cv(768, 96), g = c.getContext('2d')!, t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const draw = () => { const s = tx(R.name); g.fillStyle = R.color; g.fillRect(0, 0, 768, 96); g.strokeStyle = g.fillStyle = R.color2; g.lineWidth = 4; g.strokeRect(9, 9, 750, 78); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 58px ${FONT}`; g.fillText(s, 384, 52, 700); t.needsUpdate = true; };
  const load = () => { draw(); (document as any).fonts?.load?.(`700 58px ${FONT}`, tx(R.name)).then(draw, () => {}); }; load(); onLang(load);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, w / 8, 0.05), new THREE.MeshStandardMaterial({ map: t, roughness: 0.55 })); m.name = 'rival:' + id; return m;
}
