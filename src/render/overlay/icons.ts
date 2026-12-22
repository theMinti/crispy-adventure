import * as THREE from 'three';

/** Atlas sırası (8 sütun x 4 satır, 64 px hücre). Kırmızı kanal = örtü. */
export enum Ic { Wounded = 0, Heal, Drag, NoAmmo, Dig, Build, Suppressed, Drone, Loot, Retreat, Shell, Hold, Meter, Assault, D0 = 16 }

/** Durum simgeleri + rakamlar. Hepsi burada elle çizilir; dış dosya yok. */
export function makeIconAtlas(): THREE.CanvasTexture {
  const C = 64, cv = document.createElement('canvas'); cv.width = C * 8; cv.height = C * 4; const g = cv.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
  const at = (i: number, f: () => void) => { g.save(); g.beginPath(); g.rect((i % 8) * C, (i >> 3) * C, C, C); g.clip(); g.translate((i % 8) * C + C / 2, (i >> 3) * C + C / 2); g.lineWidth = 7; f(); g.restore(); };
  const L = (...p: number[]) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const F = (...p: number[]) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
  const O = (x: number, y: number, r: number, fill = false) => { g.beginPath(); g.arc(x, y, r, 0, 7); fill ? g.fill() : g.stroke(); };
  at(Ic.Wounded, () => { O(-17, 5, 6.5, true); L(-7, 8, 21, 8); L(21, 8, 24, -2); L(-24, 19, 24, 19); g.lineWidth = 5; L(2, -20, 2, -6); L(-5, -13, 9, -13); });
  at(Ic.Heal, () => { F(-7, -22, 7, -22, 7, -7, 22, -7, 22, 7, 7, 7, 7, 22, -7, 22, -7, 7, -22, 7, -22, -7, -7, -7); });
  at(Ic.Drag, () => { O(-15, -16, 6.5, true); L(-15, -6, -11, 9, -18, 22); L(-13, -2, 3, 6); L(3, 6, 22, 16); O(16, 4, 5, true); });
  at(Ic.NoAmmo, () => { g.beginPath(); g.moveTo(-8, 20); g.lineTo(-8, -6); g.quadraticCurveTo(-7, -20, 0, -24); g.quadraticCurveTo(7, -20, 8, -6); g.lineTo(8, 20); g.closePath(); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 15; L(-22, 20, 22, -18); g.strokeStyle = '#fff'; g.lineWidth = 6; L(-22, 20, 22, -18); });
  at(Ic.Dig, () => { L(16, -20, -6, 4); L(10, -25, 22, -14); F(-1, 5, -9, -3, -22, 8, -23, 23, -8, 21); });
  at(Ic.Build, () => { L(-16, 20, 6, -4); g.lineWidth = 13; L(-3, -15, 16, 4); g.lineWidth = 7; });
  at(Ic.Suppressed, () => { L(-18, -20, 0, -7, 18, -20); L(-18, -4, 0, 9, 18, -4); L(-22, 21, 22, 21); });
  at(Ic.Drone, () => { g.lineWidth = 6; L(-12, -12, 12, 12); L(12, -12, -12, 12); for (const [x, y] of [[-15, -15], [15, -15], [-15, 15], [15, 15]]) O(x, y, 8); O(0, 0, 6, true); });
  at(Ic.Loot, () => { g.lineWidth = 6; g.strokeRect(-19, 0, 38, 20); L(0, -24, 0, -8); L(-8, -14, 0, -6, 8, -14); L(-6, 10, 6, 10); });
  at(Ic.Retreat, () => { L(20, 14, 20, -2, 12, -10, -16, -10); L(-6, -22, -18, -10, -6, 2); });
  at(Ic.Shell, () => { g.lineWidth = 6; g.beginPath(); g.arc(0, 20, 26, -2.6, -0.55); g.stroke(); F(14, 2, 27, 2, 21, 18); });
  at(Ic.Hold, () => { g.beginPath(); g.moveTo(0, -22); g.lineTo(18, -14); g.quadraticCurveTo(18, 12, 0, 23); g.quadraticCurveTo(-18, 12, -18, -14); g.closePath(); g.stroke(); });
  at(Ic.Meter, () => { L(-20, 14, -20, -8); g.beginPath(); g.arc(-10, -1, 10, Math.PI, 0); g.lineTo(0, 14); g.stroke(); g.beginPath(); g.arc(10, -1, 10, Math.PI, 0); g.lineTo(20, 14); g.stroke(); });
  at(Ic.Assault, () => { L(-14, -20, 4, 0, -14, 20); L(4, -20, 22, 0, 4, 20); });
  // rakamlar: tek çizgiyle, şablon yazı tadında
  const D: number[][][] = [
    [[-11, -14, -3, -22, 3, -22, 11, -14, 11, 14, 3, 22, -3, 22, -11, 14, -11, -14]], [[-7, -13, 3, -22, 3, 22]], [[-11, -14, -4, -22, 4, -22, 11, -14, 11, -7, -11, 22, 11, 22]],
    [[-11, -22, 11, -22, 0, -5, 11, 4, 11, 14, 3, 22, -5, 22, -11, 16]], [[5, 22, 5, -22, -12, 10, 12, 10]], [[10, -22, -9, -22, -10, -3, 3, -5, 11, 3, 11, 14, 3, 22, -11, 20]],
    [[7, -22, -5, -14, -11, 2, -11, 14, -3, 22, 3, 22, 11, 14, 11, 6, 3, -2, -3, -2, -11, 5]], [[-11, -22, 11, -22, -3, 22]], [[-3, -2, -10, -9, -10, -15, -3, -22, 3, -22, 10, -15, 10, -9, 3, -2, -3, -2, -11, 6, -11, 15, -3, 22, 3, 22, 11, 15, 11, 6, 3, -2]],
    [[-7, 22, 5, 14, 11, -2, 11, -14, 3, -22, -3, -22, -11, -14, -11, -6, -3, 2, 3, 2, 11, -5]],
  ];
  D.forEach((s, i) => at(Ic.D0 + i, () => { g.lineWidth = 8; for (const p of s) L(...p); }));
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 1; return t;
}
