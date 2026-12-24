import * as THREE from 'three';
import { ING } from '../../data/ingredients';
import { hash, lerp, mulberry, smooth } from '../../core/rng'; import { tx } from '../../core/i18n';
import { lathe, merge, rbox, roundProfile } from '../shared/geo';
import { COL, foodMat, glassTint } from './mats';
import { card, catOf, kraft, pattern } from './labels';
import { piece } from './pieces';
import { LiquidBody } from './liquid';
import { GL, M, S, TAU, core, flatLabel, mtx, pieceFill, place, pourMat, print, ring, scoop, stowed, surf, t, tubeG, vesselG, wrapLabel, inst, type G, type Parts, type V2 } from './build';
const DS = { side: THREE.DoubleSide } as const;
/** Kâğıt çuval / ayaklı paket: tek yüzey (süperelips kesit), kırışıklık + dışa kıvrık ağız */
export function sack(id: string, a: number, b: number, H: number, kr: boolean, base: string, withScoop: boolean): Parts {
  const ph = mulberry(hash(id))() * 9, cuff = H * (kr ? 0.15 : 0.09), fill = H * 0.88, k = catOf(id);
  // u∈[0,1] dört yüz; ön yüz u∈[0,.25], soldan sağa
  const sec = (u: number, y: number, o: number[], grow: number) => {
    const an = u * TAU - Math.PI * 0.75, c = Math.cos(an), s = Math.sin(an), v = y / H, n = lerp(7, 3.4, smooth(0, 1, v)), A = a * (1 + 0.04 * Math.sin(v * 3.1)) + grow, B = b * (1 + 0.14 * Math.sin(v * 3)) + grow, r = Math.pow(Math.abs(c) ** n + Math.abs(s) ** n, -1 / n);
    let x = c * r * A, z = -s * r * B; x *= 1 - Math.abs(c) ** 10 * 0.09 * smooth(0.1, 0.9, v); const w = 0.0011 * Math.sin(y * 150 + c * 5 + ph) * Math.sin(an * 3 + y * 60) + 0.0013 * Math.sin(y * 73 + s * 4 + ph * 2) + 0.0009 * Math.sin(an * 9 + y * 210); x += c * w * 1.2; z -= s * w * 1.6; o[0] = x; o[1] = y; o[2] = z;
  };
  const texU = (u: number) => { const q = Math.min(3, Math.floor(u * 4)), f = (u * 4 - q - 0.5) * (Math.PI / 2); return (q + 0.5 + 0.5 * Math.tan(f)) / 4; };
  const outer = surf(72, 26, (u, v, o) => { const e = Math.min(1, v / 0.06), y = v < 0.06 ? 0.003 * e * e : 0.003 + ((H - 0.003) * (v - 0.06)) / 0.94; sec(u, y, o, 0); const q = 0.3 + 0.7 * Math.sqrt(e); o[0] *= q; o[2] *= q; o[3] = texU(u); o[4] = y / H; }, true);
  const inner = surf(72, 14, (u, v, o) => { if (v < 0.35) sec(u, lerp(fill * 0.95, H, v / 0.35), o, -0.0014); else if (v < 0.6) { const q = ((v - 0.35) / 0.25) * Math.PI; sec(u, H, o, -0.0014 + 0.0045 * (1 - Math.cos(q))); o[1] = H + 0.0045 * Math.sin(q); } else { const q = (v - 0.6) / 0.4; sec(u, H, o, 0.0076 + 0.0025 * (0.5 + 0.5 * Math.sin(u * 25)) * q); o[1] = H - q * cuff * (1 + 0.1 * Math.sin(u * TAU * 2 + ph) + 0.05 * Math.sin(u * TAU * 7)); } }, true);
  const mat = print(`sack:${id}`, 1536, Math.round((H * 384) / (2 * a)), (c, w, h) => {
    const q = w / 4, bh = h * (kr ? 0.11 : 0.16); kraft(c, 0, 0, w, h, base, id, kr ? 0.09 : 0.03); if (!kr) pattern(c, 0, 0, w, h - bh, id, q * 0.07); pattern(c, 0, h - bh, w, bh, id, q * 0.075, true); c.fillStyle = k.c; c.fillRect(0, h - bh - h * 0.022, w, h * 0.012);
    const cw = q * 0.82, ch = Math.min(h * 0.64, cw * 1.22); for (const X of [q * 0.5, q * 2.5]) card(c, X - cw / 2, h * (kr ? 0.2 : 0.16), cw, ch, id); }, 0.86, DS);
  const top = surf(44, 7, (u, v, o) => { const f = 1 - v; sec(u, fill, o, -0.002); o[0] *= f; o[2] *= f; o[1] = fill - 0.003 + (1 - f * f) * b * 0.44 + 0.008 * Math.sin(u * TAU * 2 + 1) * f * (1 - f); }); top.deleteAttribute('uv');
  const extra = withScoop ? place(scoop(0.075, kr ? 1.05 : 0.8), a * 0.3, fill + b * 0.44 + 0.012, -b * 0.1, 0.3, 0.5, -0.5) : [];
  return { body: [M(outer, mat), S(t(inner, new THREE.Color(base).lerp(new THREE.Color('#fff4dc'), 0.3), 0.9, 0, 'kraft')), M(top, pourMat(id)), ...(extra.length ? [stowed(...extra)] : [])], mouth: [a * 0.97, H, 0], tilt: 1.42 };
}
/** Yaylı kapaklı kavanoz */
export function jar(id: string): Parts {
  const big = ['sugar', 'walnut', 'hazelnut'].includes(id), r = big ? 0.052 : 0.046, H = big ? 0.148 : 0.128, nk = r * 0.86, v = vesselG(roundProfile([[r * 0.8, 0], [r, 0.004], [r, H * 0.78], [nk, H * 0.9], [nk, H - 0.004], [nk + 0.0022, H - 0.0035], [nk + 0.0022, H]], 0.012), 0.0028, 0.007), fill = H * 0.79, wy = H * 0.885;
  const lm = new THREE.Matrix4().makeTranslation(0, H + 0.004, -nk - 0.006).multiply(new THREE.Matrix4().makeRotationX(-1.92)).multiply(new THREE.Matrix4().makeTranslation(0, 0, nk + 0.004)), lid = lathe([[0, 0], [nk + 0.002, 0], [nk + 0.004, 0.003], [nk + 0.003, 0.007], [nk * 0.6, 0.011], [0, 0.012]], 36).applyMatrix4(lm);
  const steel = [ring(nk + 0.0022, 0.0011, wy), tubeG([[-0.012, wy, -nk - 0.002], [-0.013, H, -nk - 0.007], [0, H + 0.006, -nk - 0.009], [0.013, H, -nk - 0.007], [0.012, wy, -nk - 0.002]], 0.0011, 20, 6), tubeG([[-nk - 0.003, wy, 0.004], [-nk * 0.8, wy - 0.022, nk * 0.78], [0, wy - 0.03, nk + 0.014], [nk * 0.8, wy - 0.022, nk * 0.78], [nk + 0.003, wy, 0.004]], 0.0011, 28, 6), ring(nk + 0.003, 0.0011, 0.0045).applyMatrix4(lm)];
  const fit = [t(ring(nk + 0.0028, 0.002, H - 0.001), ['sugar-brown', 'semolina', 'hazelnut', 'almond'].includes(id) ? COL.pista : '#e2603c', 0.7), ...steel.map(g => t(g, COL.steel, 0.25, 1))], lab = wrapLabel(id, v.R, H * 0.09, H * 0.67), glassM = GL(v.g, lid);
  if (ING[id]?.pour === 'pieces') { const p = piece(id); return { body: [M(core(v.Rin, 0.0075, fill, id === 'almond' ? 0.93 : 0.86, 0.006), foodMat(p.mat.food.kind, { color: new THREE.Color(ING[id].color).multiplyScalar(0.6).getStyle() })), pieceFill(id, v.Rin, 0.008, fill, 0.008), S(...fit), lab, glassM], mouth: [nk, H, 0], tilt: 1.38 }; }
  const L = new LiquidBody(v.Rin, 0.0075, fill, H, pourMat(id), 0.006, 0.5); return { body: [L.mesh, S(...fit), stowed(...place(scoop(0.06), 0.006, fill + 0.016, -0.004, 0.45, 0.4, -0.32)), lab, glassM], mouth: [nk, H, 0], tilt: 1.38, liquid: L };
}
/** Bal ve reçel: vidalı kavanoz, kapak yanda */
export function screwJar(id: string): Parts {
  const honey = id === 'honey', r = honey ? 0.042 : 0.039, H = honey ? 0.105 : 0.112, nk = r * 0.8, v = vesselG(honey ? roundProfile([[r * 0.72, 0], [r * 0.92, 0.004], [r, H * 0.38], [r * 0.96, H * 0.66], [nk, H * 0.82], [nk, H]], 0.018) : roundProfile([[r * 0.8, 0], [r, 0.004], [r, H * 0.72], [nk, H * 0.84], [nk, H]], 0.01), 0.0026, 0.007), L = new LiquidBody(v.Rin, 0.0072, H * 0.8, H, pourMat(id), 0, honey ? 0.12 : 0.5);
  const lidR = nk + 0.003, lid = S(t(lathe(roundProfile([[0, 0], [lidR, 0], [lidR, 0.013], [0, 0.0135]], 0.0025), 40), honey ? COL.brass : COL.cherry, honey ? 0.3 : 0.35, honey ? 1 : 0.2)); lid.position.set(r * 0.72, 0.032, -r * 0.95); lid.rotation.set(-1.15, 0, -0.25);
  const ext: G[] = [0.9, 0.95].map(f => t(ring(nk + 0.0006, 0.0009, H * f, 36), honey ? COL.brass : '#dfeae6', 0.2, honey ? 1 : 0));
  let dip: THREE.Object3D[] = []; if (honey) { const d = [0.006, 0.0085, 0.0095, 0.0085, 0.006].map((q, i) => t(ring(q, 0.0024, -0.012 - i * 0.006, 20), COL.oak, 0.55, 0, 'wood')); d.push(t(new THREE.CylinderGeometry(0.004, 0.006, 0.04, 10).translate(0, -0.022, 0), COL.oak, 0.55, 0, 'wood'), t(new THREE.CapsuleGeometry(0.0036, 0.08, 3, 8).translate(0, 0.038, 0), COL.oak, 0.55, 0, 'wood')); dip = [stowed(...place(d, -0.004, H * 0.86, 0, -0.3, 0, 0.32))]; } else ext.push(t(ring(nk + 0.0016, 0.0013, H * 0.865, 36), '#c79a62', 0.9));
  return { body: [L.mesh, S(...ext), ...dip, wrapLabel(id, v.R, H * 0.08, H * 0.66), GL(v.g)], rest: [lid], mouth: [nk, H, 0], tilt: honey ? 1.3 : 0.45, liquid: L };
}
/** Üçgen çatılı karton; sağ ucu açılmış ağız */
export function carton(id: string): Parts {
  const a = 0.035, h = 0.158, ry = 0.205, cream = id === 'cream', main = cream ? '#e0728c' : catOf(id).c, FH = 640 / 768, p: number[] = [], uv: number[] = []; type P = number[]; type R4 = [number, number, number, number];
  const quad = (A: P, B: P, C: P, D: P, [u0, v0, u1, v1]: R4) => { p.push(...A, ...B, ...C, ...A, ...C, ...D); uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1); }, tri = (A: P, B: P, C: P) => { p.push(...A, ...B, ...C); uv.push(0.1, 0.95, 0.4, 0.95, 0.25, 0.9); };
  const fr: R4 = [0, 0, 0.5, FH], sd: R4 = [0.5, 0, 1, FH], sl: R4 = [0, FH + 0.03, 0.5, 1]; quad([-a, 0, a], [a, 0, a], [a, h, a], [-a, h, a], fr); quad([a, 0, -a], [-a, 0, -a], [-a, h, -a], [a, h, -a], fr); quad([a, 0, a], [a, 0, -a], [a, h, -a], [a, h, a], sd); quad([-a, 0, -a], [-a, 0, a], [-a, h, a], [-a, h, -a], sd);
  const V = [-0.004, ry, 0], T = [a + 0.017, h + 0.036, 0], Up = [0.018, ry - 0.002, 0.015], Um = [0.018, ry - 0.002, -0.015], Vl = [-a, ry, 0], FL = [-a, h, a], FR = [a, h, a], BL = [-a, h, -a], BR = [a, h, -a], f = 0.017, e = 0.0007;
  quad(FL, FR, Up, V, sl); tri(FL, V, Vl); tri(FR, T, Up); quad(BR, BL, V, Um, sl); tri(BL, Vl, V); tri(BR, Um, T); tri(FR, BR, T); tri(BL, FL, [-a * 0.35, ry - 0.012, 0]);
  quad([-a, ry, e], [-0.004, ry, e], [-0.004, ry + f, e], [-a, ry + f, e], sl); quad([-0.004, ry, -e], [-a, ry, -e], [-a, ry + f, -e], [-0.004, ry + f, -e], sl); quad(V, Up, [0.018, ry + 0.012, 0.017], [-0.004, ry + f, 0], sl); quad(Um, V, [-0.004, ry + f, 0], [0.018, ry + 0.012, -0.017], sl);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  const mat = print(`carton:${id}`, 512, 768, (c, w, H) => {
    const y0 = H * (1 - FH); c.fillStyle = '#fbfcf8'; c.fillRect(0, 0, w, H); c.fillStyle = main; c.fillRect(0, 0, w, y0 + 4); for (let i = 0; i < 12; i++) { c.beginPath(); c.arc((i + 0.5) * (w / 12), y0 + 3, w / 24, 0, Math.PI); c.fill(); }
    const wave = (x: number, y: number, al: number) => { c.globalAlpha = al; c.beginPath(); c.moveTo(x, H); for (let i = 0; i <= 40; i++) c.lineTo(x + (256 * i) / 40, y + Math.sin((i / 40) * TAU) * 14); c.lineTo(x + 256, H); c.fill(); c.globalAlpha = 1; }; for (const x of [0, 256]) { wave(x, H * 0.7, 0.35); wave(x, H * 0.77, 1); }
    card(c, 18, y0 + 58, 220, 276, id); c.save(); c.translate(384, y0 + 190); c.rotate(-Math.PI / 2); c.textAlign = 'center'; c.font = '800 46px "Sansita Swashed", serif'; c.fillText(cream ? tx('%35 yağlı', '35% fat') : tx('Günlük', 'Fresh daily'), 0, 16); c.restore(); }, 0.42, DS);
  const milk = new THREE.PlaneGeometry(2 * a - 0.002, 2 * a - 0.002).rotateX(-Math.PI / 2).translate(0, h, 0); milk.deleteAttribute('uv'); return { body: [M(g, mat), M(milk, pourMat(id), false)], mouth: [T[0], T[1], 0], tilt: 1.12 };
}
export function bottle(id: string): Parts {
  if (id === 'oil') { const H = 0.25, r = 0.036, v = vesselG(roundProfile([[r * 0.86, 0], [r, 0.004], [r, H * 0.6], [0.013, H * 0.82], [0.0125, H * 0.965], [0.0145, H * 0.97], [0.0145, H]], 0.022), 0.0024, 0.007), L = new LiquidBody(v.Rin, 0.0075, H * 0.72, H, pourMat(id)); L.mesh.renderOrder = 1;
    const sp = [t(new THREE.CylinderGeometry(0.0105, 0.009, 0.02, 16).translate(0, H + 0.001, 0), COL.cork, 0.8, 0, 'wood'), t(tubeG([[0, H + 0.008, 0], [0.001, H + 0.024, 0], [0.008, H + 0.036, 0], [0.02, H + 0.045, 0]], 0.0036, 14, 10), COL.steel, 0.2, 1), t(lathe([[0.004, 0], [0.011, 0.001], [0.011, 0.003], [0.004, 0.004]], 20).translate(0, H + 0.01, 0), COL.steel, 0.2, 1)];
    return { body: [L.mesh, S(...sp), wrapLabel(id, v.R, H * 0.1, H * 0.5), GL(v.g)], mouth: [0.021, H + 0.046, 0], tilt: 1.75, liquid: L }; }
  if (id === 'vanilla') { const H = 0.106, r = 0.0215, v = vesselG(roundProfile([[r * 0.86, 0], [r, 0.003], [r, H * 0.62], [0.0085, H * 0.8], [0.0085, H * 0.95], [0.0105, H * 0.955], [0.0105, H]], 0.009), 0.002, 0.005); glassTint(v.g, '#93522a'); const L = new LiquidBody(v.Rin, 0.0055, H * 0.66, H, pourMat(id)); L.mesh.renderOrder = 1;
    const pods = [0, 1, 2].map(i => t(tubeG([[-0.006 + i * 0.006, 0.008, -r - 0.0045], [-0.008 + i * 0.008, 0.06, -r - 0.004], [-0.016 + i * 0.014, 0.112, -r - 0.001], [-0.03 + i * 0.024, 0.136 - i * 0.004, 0.002]], 0.0021, 18, 6), '#2c160b', 0.5)), cork = S(t(new THREE.CylinderGeometry(0.0095, 0.0075, 0.018, 16).rotateZ(1.5708).translate(0.036, 0.0085, 0.012), COL.cork, 0.85, 0, 'wood'));
    return { body: [L.mesh, S(...pods, t(ring(r + 0.0012, 0.001, H * 0.65, 30).scale(1, 1, 1.16), '#c79a62', 0.9)), wrapLabel(id, v.R, H * 0.05, H * 0.59), GL(v.g)], rest: [cork], mouth: [0.0105, H, 0], tilt: 1.62, liquid: L }; }
  // gıda boyası: üç küçük damlalık; öndeki (pembe) kalkar
  const mini = (c: string) => [t(lathe(roundProfile([[0, 0], [0.0165, 0], [0.0165, 0.04], [0.007, 0.049], [0.007, 0.054]], 0.003), 24), c, 0.16), t(lathe([[0.0074, 0.05], [0.0078, 0.051], [0.007, 0.058], [0.0024, 0.074], [0.0012, 0.0745], [0, 0.074]], 18), '#fbfbf8', 0.3)];
  return { body: [S(...mini('#e4447c')), wrapLabel(id, () => 0.0166, 0.003, 0.038)], rest: [S(...place(mini('#3fa7c9'), -0.03, 0, -0.02), ...place(mini('#ffc933'), 0.03, 0, -0.022))], mouth: [0.0008, 0.0745, 0], tilt: 2.5 };
}
/** Tereyağı: folyosu açılmış, ucu küp küp kesik blok */
export function butter(id: string): Parts {
  const L = 0.118, h = 0.052, d = 0.062, x0 = -0.066, xc = x0 + L, lift = 0.003, geo = piece(id).geo, cube = (x: number, y: number, z: number, r: number) => geo.clone().rotateY(r).translate(x, y, z), rnd = mulberry(5), jag = Array.from({ length: 41 }, () => rnd());
  const bl = [rbox(L, h, d, 0.003, 2).translate(x0 + L / 2, h / 2 + lift, 0), cube(xc + 0.018, 0.012, 0.017, 0.3), cube(xc + 0.021, 0.012, -0.011, -0.4), cube(xc + 0.019, 0.0302, 0.004, 0.9), cube(xc + 0.002, 0.012, 0.045, 0.7)].map(g => { g.deleteAttribute('uv'); return g; });
  const sleeve = surf(40, 14, (u, v, o) => { const an = -u * TAU, c = Math.cos(an), s = Math.sin(an), r = Math.pow(Math.abs(c) ** 9 + Math.abs(s) ** 9, -1 / 9), e = Math.max(0, 0.12 - v) / 0.12, i = Math.round(u * 40) % 40, fl = smooth(0.82, 1, v) * 0.007 * (0.3 + jag[(i * 7) % 40]), k = 1 - e * e * 0.96; o[0] = x0 - 0.0015 + (0.064 + 0.012 * jag[i]) * Math.max(0, v - 0.06) / 0.94; o[1] = h / 2 + lift + s * r * (h / 2 + 0.0013 + (s > 0 ? fl : 0) + 0.0006 * Math.sin(v * 40 + u * 60)) * k; o[2] = c * r * (d / 2 + 0.0013 + fl + 0.0007 * Math.sin(v * 33 + u * 80)) * k; }, true);
  const sheet = surf(26, 20, (u, v, o) => { const x = lerp(-0.03, 0.088, u), z = lerp(0.066, -0.064, v), ed = Math.max(smooth(0.72, 1, u), smooth(0.36, 0.5, Math.abs(v - 0.5))); o[0] = x; o[2] = z; o[1] = 0.0006 + ed * 0.013 * (0.5 + 0.5 * Math.sin(x * 130 + z * 90)) + 0.0008 * (1 + Math.sin(x * 310) * Math.sin(z * 270)) * smooth(0.55, 0.75, u + Math.abs(v - 0.5)); });
  const lab = flatLabel(id, 0.058, 0.04, true); lab.position.set(x0 + 0.031, h / 2 + 0.003, d / 2 + 0.0042); const top = flatLabel(id, 0.06, 0.046, true); top.rotation.x = -Math.PI / 2; top.position.set(x0 + 0.031, h + 0.0062, 0);
  return { body: [M(merge(bl), piece(id).mat), S(t(sleeve, '#ecd89c', 0.34, 0.75, 'foil'), t(sheet, '#e6e4de', 0.36, 0.8, 'foil')), lab, top], mouth: [0.085, 0.006, 0], tilt: 0.62 };
}
/** Kuvertür: tahtada iki tablet (üstteki kâğıt kılıflı, köşesi kırık) + kırıklar */
export function choco(id: string): Parts {
  const mat = piece(id).mat, W = 0.142, D = 0.084, T = 0.0095, rnd = mulberry(hash(id));
  const bar = (cut: boolean) => { const g: G[] = [rbox(W * (cut ? 0.84 : 1), T * 0.6, D, 0.0015, 1).translate(cut ? -W * 0.08 : 0, T * 0.3, 0)]; for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { if (cut && (i === 5 || (i === 4 && j === 3))) continue; const c = new THREE.CylinderGeometry(0.0128, 0.0148, T * 0.5, 4, 1).rotateY(Math.PI / 4).scale(1.02, 1, 0.9).translate(-W / 2 + (i + 0.5) * (W / 6), T * 0.8, -D / 2 + (j + 0.5) * (D / 4)).toNonIndexed(); c.computeVertexNormals(); g.push(c); } return g; };
  const T2 = [-0.004, T + 0.0135, -0.006, 0.27, 0.09, 0.02] as const, ch: G[] = []; for (let i = 0; i < 10; i++) ch.push(...place([piece(id).geo.clone()], W * 0.52 + rnd() * 0.024, 0.006 + (i > 6 ? 0.009 : 0), -0.032 + ((i * 3) % 10) * 0.0072, rnd() * 0.5, rnd() * 6, rnd() * 0.4));
  const all = [...bar(false), ...place(bar(true), ...T2), ...ch].map(g => { g.deleteAttribute('uv'); return g.translate(0, 0.011, 0); });
  const sl = surf(28, 1, (u, v, o) => { const an = -u * TAU + 0.785, c = Math.cos(an), s = Math.sin(an), r = Math.pow(Math.abs(c) ** 10 + Math.abs(s) ** 10, -0.1); o[2] = c * r * (D / 2 + 0.0016); o[1] = T * 0.55 + s * r * (T * 0.55 + 0.0012); o[0] = -W * 0.52 + v * W * 0.62; }), col = { 'choc-dark': '#7a2436', 'choc-milk': '#d9a45e', 'choc-white': '#a9cda4' }[id] ?? COL.green;
  const lab = flatLabel(id, 0.084, 0.06, true); lab.position.set(-W * 0.21, T * 1.1 + 0.0022, 0); lab.rotation.x = -Math.PI / 2; const hold = new THREE.Group(); hold.add(lab); hold.position.set(T2[0], T2[1] + 0.011, T2[2]); hold.rotation.set(T2[3], T2[4], T2[5]);
  return { body: [M(merge(all), mat), S(t(rbox(0.186, 0.011, 0.106, 0.004, 2).translate(0.006, 0.0055, 0), COL.oak, 0.55, 0, 'wood'), ...place([t(sl, col, 0.6)], T2[0], T2[1] + 0.011, T2[2], T2[3], T2[4], T2[5])), hold], mouth: [0.099, 0.012, 0], tilt: 0.72 };
}
/** Plastik kap: krem peynir, mascarpone, yoğurt, beyaz peynir */
export function tub(id: string): Parts {
  const yo = id === 'yogurt', feta = id === 'feta', r0 = yo ? 0.044 : 0.048, r1 = yo ? 0.053 : 0.055, H = yo ? 0.098 : id === 'mascarpone' ? 0.06 : 0.068, k = catOf(id), top = H - 0.011, R = (y: number) => lerp(r0, r1, y / H) + 0.0004;
  const wrap = surf(56, 3, (u, v, q) => { const a = (u - 0.5) * TAU, y = lerp(0.006, H - 0.006, v); q[0] = Math.sin(a) * R(y); q[1] = y; q[2] = Math.cos(a) * R(y); }, true), W = 1024, Hh = Math.round((W * (H - 0.012)) / (Math.PI * (r0 + r1)));
  const mat = print(`tub:${id}`, W, Hh, (c, w, h) => { c.fillStyle = '#fcfdfa'; c.fillRect(0, 0, w, h); pattern(c, 0, h * 0.2, w, h * 0.6, id, w * 0.02); pattern(c, 0, 0, w, h * 0.2, id, w * 0.02, true); pattern(c, 0, h * 0.8, w, h * 0.2, id, w * 0.02, true); const ch = h * 0.86, cw = yo ? ch * 0.95 : ch * 1.5; for (const x of [0.5, 0, 1]) card(c, w * x - cw / 2, h * 0.07, cw, ch, id, { seal: false }); }, 0.32);
  const body: THREE.Object3D[] = [S(t(lathe([[0, 0], [r0 * 0.94, 0], [r0, 0.004], [r1, H - 0.004], [r1 + 0.0035, H - 0.003], [r1 + 0.0035, H], [r1 - 0.001, H], [r1 - 0.0025, H - 0.008], [r0 - 0.001, 0.006], [0, 0.005]], 56), '#fbfbf8', 0.35)), M(wrap, mat)];
  const lid = S(t(lathe(roundProfile([[0, 0], [r1 + 0.004, 0], [r1 + 0.004, 0.006], [r1 - 0.004, 0.0055], [r1 - 0.006, 0.0035], [0, 0.0035]], 0.0015), 44), k.c, 0.35)); lid.position.set(r1 * 0.5, r1 * 0.94, -r1 - 0.026); lid.rotation.x = -1.25;
  if (feta) { const rin = (y: number) => lerp(r0, r1, y / H) - 0.003; body.push(M(lathe([[rin(top), top - 0.012], [0, top - 0.011]], 30), foodMat('liquid', { color: '#f1f0df', gloss: 0.9 })), pieceFill(id, rin, top - 0.02, top - 0.008, 0.012)); }
  else { const g = surf(56, 14, (u, v, q) => { const an = u * TAU, r = 1 - v, ph = an + r * 7.5; q[0] = Math.sin(an) * r * (r1 - 0.0025); q[2] = Math.cos(an) * r * (r1 - 0.0025); q[1] = top + (yo ? 0.0014 : 0.0034) * Math.sin(ph * 2) * Math.min(1, r * 3) * (1 - smooth(0.7, 1, r)) + (yo ? 0.001 : 0.005) * (1 - r) ** 2 + 0.0008 * Math.sin(ph * 6) * (1 - r) * r; }, true); g.deleteAttribute('uv'); body.push(M(g, pourMat(id))); }
  return { body, rest: [lid], mouth: [r1, H, 0], tilt: feta ? 1.15 : 0.42 };
}
/** Kakao tenekesi */
export function tin(id: string): Parts {
  const r = 0.0415, H = 0.112, fill = H * 0.86, body = surf(56, 2, (u, v, o) => { const a = (u - 0.5) * TAU; o[0] = Math.sin(a) * r; o[1] = lerp(0.005, H - 0.006, v); o[2] = Math.cos(a) * r; }, true);
  const mat = print(`tin:${id}`, 1024, 400, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#6a3220'); g.addColorStop(1, '#4a2012'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.strokeStyle = '#d9b26a'; c.globalAlpha = 0.55; c.lineWidth = 2; for (let i = 0; i < 32; i++) for (const s of [0, 1]) { c.beginPath(); c.moveTo(((i + s) * w) / 32, h * 0.15); c.lineTo(((i + 1 - s) * w) / 32, h * 0.85); c.stroke(); } c.globalAlpha = 1; pattern(c, 0, 0, w, h * 0.13, id, 22, true); pattern(c, 0, h * 0.87, w, h * 0.13, id, 22, true); c.lineWidth = 5; for (const y of [0.15, 0.85]) { c.beginPath(); c.moveTo(0, h * y); c.lineTo(w, h * y); c.stroke(); } for (const x of [0.5, 0, 1]) card(c, w * x - 146, h * 0.05, 292, h * 0.9, id); }, 0.34, { metalness: 0.3 });
  const parts = [...[0.003, H - 0.003].map(y => t(ring(r, 0.0024, y, 48), COL.brass, 0.28, 1)), t(lathe([[r - 0.0008, H - 0.001], [r - 0.0014, H * 0.5], [r - 0.0014, 0.004], [0, 0.004]], 40), '#d8c9a6', 0.35, 0.9)];
  const lid = S(t(lathe(roundProfile([[0, 0], [r - 0.0015, 0], [r + 0.0015, 0.0015], [r + 0.0015, 0.012], [r * 0.62, 0.012], [r * 0.56, 0.014], [0, 0.014]], 0.0016), 44), COL.brass, 0.3, 1)); lid.position.set(r * 0.62, r * 0.92, -r - 0.026); lid.rotation.x = 1.3; const L = new LiquidBody(() => r - 0.0022, 0.006, fill, H, pourMat(id), 0.008, 0.55);
  return { body: [M(body, mat), S(...parts), stowed(...place(scoop(0.06, 0.95, true), 0.004, fill + 0.015, 0, 0.4, 0.4, -0.35)), L.mesh], rest: [lid], mouth: [r, H, 0], tilt: 1.4, liquid: L };
}
/** Tuzluk, tarçınlık, susamlık */
export function shaker(id: string): Parts {
  const salt = id === 'salt', ses = id === 'sesame', r = salt ? 0.026 : ses ? 0.03 : 0.0265, H = salt ? 0.082 : ses ? 0.094 : 0.086, o: V2[] = salt ? roundProfile([[r * 0.94, 0], [r * 1.12, 0.004], [r * 0.88, H * 0.8], [r * 0.82, H]], 0.006) : roundProfile([[r * 0.85, 0], [r, 0.003], [r, H * 0.88], [r * 0.86, H * 0.95], [r * 0.86, H]], 0.005), v = vesselG(o, 0.002, 0.006, salt ? 10 : 36); if (salt) { v.g = v.g.toNonIndexed(); v.g.computeVertexNormals(); }
  const cr = o[o.length - 1][0] + 0.0022, dome = salt ? 0.016 : 0.002, cH = salt ? 0.01 : 0.013, y0 = H - 0.009, cy = y0 + cH + dome, cap = lathe(roundProfile([[cr, y0], [cr, y0 + cH], [cr * 0.86, y0 + cH + dome * 0.62], [cr * 0.42, cy], [0, cy]], salt ? 0.006 : 0.0015), 36), [cc, cr2, cm] = salt ? ([COL.steel, 0.18, 1] as const) : ses ? ([COL.brass, 0.28, 1] as const) : ([COL.green, 0.42, 0] as const), g: G[] = [t(cap, cc, cr2, cm)];
  for (let i = 0; i < 9; i++) { const a = ((i - 1) / 8) * TAU, q = i ? cr * (salt ? 0.36 : 0.52) : 0; g.push(t(new THREE.CircleGeometry(ses ? 0.0024 : 0.0013, 10).rotateX(-Math.PI / 2).translate(Math.cos(a) * q, cy + 0.0004, Math.sin(a) * q), '#2a2622', 0.9)); }
  if (!salt) for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; g.push(t(new THREE.BoxGeometry(0.0014, cH - 0.004, 0.0018).rotateY(-a).translate(Math.cos(a) * cr, y0 + cH / 2, Math.sin(a) * cr), cc, cr2, cm)); }
  const hi = H * 0.78, c = lathe([[0, 0.0065], ...[0, 0.33, 0.66, 1].map(k => { const y = lerp(0.0065, hi, k); return [v.Rin(y) * (salt ? 0.94 : 0.985), y] as V2; }), [v.Rin(hi) * 0.5, hi + 0.002], [0, hi + 0.001]], salt ? 20 : 30); c.deleteAttribute('uv');
  return { body: [M(c, pourMat(id)), S(...g), wrapLabel(id, v.R, H * 0.08, H * 0.76), GL(v.g)], mouth: [cr * 0.3, cy, 0], tilt: 2.45 };
}
/** Küçük poşetler: karton stantta yedekler, öndeki ağzı yırtık */
export function sachet(id: string): Parts {
  const w = 0.07, h = 0.09, k = catOf(id), pil = (u: number, v: number) => Math.max(0, 1 - (2 * u - 1) ** 4) * Math.max(0, 1 - (2 * v - 1) ** 6);
  const mat = print(`sachet:${id}`, 320, 412, (c, W, H) => { pattern(c, 0, 0, W, H, id, 20, true); c.fillStyle = 'rgba(255,255,255,.55)'; for (const y of [0, H - 26]) for (let i = 0; i < 40; i++) c.fillRect(i * 8, y, 3, 26); card(c, 20, 36, W - 40, H - 72, id); }, 0.42, DS);
  const make = (torn: boolean) => merge([1, -1].map(s => surf(12, 16, (u, v, o) => { const x = s > 0 ? u : 1 - u, tear = torn ? 0.012 * smooth(0.35, 1, x) + 0.0016 * Math.sin(x * 60) * smooth(0.3, 0.5, x) : 0; o[0] = (x - 0.5) * w; o[1] = v * h - tear * (v > 0.93 ? 1 : v * 0.3); o[2] = s * (0.0004 + 0.006 * pil(u, v) + (torn ? 0.0035 * smooth(0.75, 1, v) * smooth(0.4, 0.7, x) * (1 - smooth(0.85, 1, x)) : 0)) + 0.0007 * Math.sin(x * 14 + v * 21); o[3] = x; })));
  const back = [0, 1, 2].map(i => make(false).applyMatrix4(mtx((i - 1) * 0.004, 0.006, -0.02 - i * 0.0105, -0.12 + i * 0.03, 0, (i - 1) * 0.035))), bw = 0.08, b = (x: number, y: number, z: number, X: number, Y: number, Z: number) => t(rbox(x, y, z, 0.0006, 1).translate(X, Y, Z), k.c, 0.7);
  const box = [b(bw, 0.04, 0.0016, 0, 0.02, -0.0125), b(bw, 0.056, 0.0016, 0, 0.028, -0.0525), b(bw, 0.0016, 0.041, 0, 0.0008, -0.0325), ...[-1, 1].map(s => t(surf(1, 1, (u, v, o) => { o[0] = (s * bw) / 2; o[2] = lerp(-0.0125, -0.0525, u); o[1] = v * lerp(0.04, 0.056, u); }), k.c, 0.7))];
  const front = new THREE.Group(); front.add(M(make(true), mat)); front.position.set(-0.006, 0.0008, 0.012); front.rotation.set(-0.2, 0.05, 0.03); return { body: [front], rest: [M(merge(back), mat), S(...box)], mouth: [w * 0.5 - 0.008, h * 0.92, 0], tilt: 1.75 };
}
export function ladyfingers(id: string): Parts {
  const W = 0.132, H = 0.068, D = 0.052, col = catOf(id).c, mat = print(`box:${id}`, 640, 330, (c, w, h) => { pattern(c, 0, 0, w, h, id, 30, true); card(c, w * 0.15, h * 0.07, w * 0.7, h * 0.86, id); }, 0.5), face = new THREE.PlaneGeometry(W, H);
  const parts = [...[-1, 1].map(s => t(rbox(0.0014, H, D, 0.0005, 1).translate((s * W) / 2, H / 2, 0), col, 0.55)), t(rbox(W, 0.0014, D, 0.0005, 1).translate(0, 0.0007, 0), col, 0.55), ...[-1, 1].map(s => t(rbox(W, H, 0.001, 0.0004, 1).translate(0, H / 2, s * (D / 2 - 0.0009)), '#f3ead6', 0.8)), t(rbox(W, 0.0012, 0.022, 0.0004, 1).translate(0, 0, -0.011).rotateX(-0.6).translate(0, H, -D / 2), '#f3ead6', 0.8)];
  const mm: THREE.Matrix4[] = [], rnd = mulberry(6), p = piece(id); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) mm.push(mtx((i - 1.5) * 0.03, 0.05 + (rnd() - 0.3) * 0.009, (j - 0.5) * 0.02, Math.PI / 2 + (rnd() - 0.5) * 0.12, 0, (rnd() - 0.5) * 0.14));
  return { body: [M(merge([face.clone().translate(0, H / 2, D / 2), face.clone().rotateY(Math.PI).translate(0, H / 2, -D / 2)]), mat), S(...parts), inst(p.geo, p.mat, mm, p.vary, rnd)], mouth: [W / 2, H, 0], tilt: 1.35 };
}
/** Sürahi: su, kahve (ahşap yakalı cam demlik), limon suyu */
export function jug(id: string): Parts {
  const water = id === 'water', cof = id === 'coffee', H = water ? 0.2 : cof ? 0.15 : 0.112, r = water ? 0.052 : cof ? 0.056 : 0.04, sp = water ? 0.017 : 0.013, o: V2[] = cof ? roundProfile([[r * 0.8, 0], [r, 0.006], [r * 0.98, H * 0.3], [r * 0.56, H * 0.72], [r * 0.56, H * 0.82], [r * 0.7, H]], 0.03, 7) : roundProfile([[r * 0.78, 0], [r * 0.92, 0.004], [r, H * 0.35], [r * 0.8, H * 0.74], [r * 0.82, H * 0.88], [r * 0.96, H]], 0.04, 7), v = vesselG(o, 0.0024, 0.007, 48), a = v.g.attributes.position, rt = o[o.length - 1][0];
  for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); if (Math.hypot(x, z) < 0.01) continue; const k = smooth(H * 0.8, H, y) * Math.exp(-((Math.atan2(z, x) / 0.34) ** 2)); a.setXYZ(i, x + k * sp, y + k * 0.003, z * (1 - k * 0.45)); } v.g.computeVertexNormals();
  const L = new LiquidBody(v.Rin, 0.0075, H * (cof ? 0.5 : 0.68), H, pourMat(id)); if (!cof) L.mesh.renderOrder = 1; const ext: G[] = [], han = cof ? [] : [tubeG([[-rt + 0.002, H * 0.88, 0], [-rt - 0.024, H * 0.86, 0], [-rt - 0.032, H * 0.6, 0], [-r * 0.86 - 0.016, H * 0.34, 0], [-r * 0.86 - 0.006, H * 0.3, 0]], water ? 0.0055 : 0.0042, 26, 12)];
  if (cof) ext.push(t(lathe(roundProfile([[r * 0.57, H * 0.66], [r * 0.66, H * 0.68], [r * 0.64, H * 0.86], [r * 0.57, H * 0.88]], 0.002), 40), COL.oak, 0.5, 0, 'wood'), t(ring(r * 0.655, 0.0014, H * 0.77, 36), '#5a3320', 0.7), t(tubeG([[r * 0.655, H * 0.77, 0.003], [r * 0.72, H * 0.7, 0.008], [r * 0.8, H * 0.62, 0.006]], 0.0013, 8, 6), '#5a3320', 0.7), t(new THREE.SphereGeometry(0.0055, 12, 8).translate(r * 0.8, H * 0.6, 0.006), COL.cherry, 0.35));
  if (id === 'lemon-juice') { const wd = [t(new THREE.CylinderGeometry(0.0215, 0.0215, 0.004, 28), '#ffd93b', 0.45), t(new THREE.CylinderGeometry(0.0195, 0.0195, 0.0044, 28), '#fdf6d8', 0.5)]; for (const s of [-1, 1]) for (let i = 0; i < 8; i++) wd.push(t(new THREE.CircleGeometry(0.0178, 4, (i / 8) * TAU + 0.07, TAU / 8 - 0.14).rotateX((-s * Math.PI) / 2).translate(0, s * 0.0025, 0), '#ffe14f', 0.2)); ext.push(...place(wd, -0.012, H + 0.002, rt * 0.9, 1.35, 0, 0.1)); }
  const parts: THREE.Object3D[] = [L.mesh, GL(v.g, ...han), wrapLabel(id, v.R, H * (cof ? 0.06 : 0.12), H * (cof ? 0.46 : 0.62), cof)]; if (ext.length) parts.push(S(...ext)); return { body: parts, mouth: [rt + sp, H + 0.002, 0], tilt: cof ? 1.25 : 1.15, liquid: L };
}
