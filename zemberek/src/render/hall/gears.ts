// Perde ağzını çeviren dişli takımı: gerçek diş oranı ve kavrama fazı; tek çizim çağrısı, dönüş köşe gölgelendiricide (özgün).
import * as THREE from 'three';
import { GeoBuilder, type PrimOpts } from '../shared/geo';
import { PAL } from '../shared/stage';
const MOD = 0.075;                                   // diş modülü (m)
export const pitchR = (n: number): number => n * MOD / 2;
/** Dişli ana hattı + kıvrımlı kollar */
function gearShape(n: number, spokes: number): THREE.Shape {
  const r = pitchR(n), ra = r + MOD * .85, rf = r - MOD * 1.0, s = new THREE.Shape(), st = Math.PI * 2 / n;
  for (let i = 0; i < n; i++) { const a = i * st; for (const [d, q] of [[-.29, rf], [-.13, ra], [.13, ra], [.29, rf]]) { const x = Math.cos(a + d * st) * q, y = Math.sin(a + d * st) * q; i === 0 && d === -.29 ? s.moveTo(x, y) : s.lineTo(x, y); } } s.closePath();
  const ro = rf - Math.max(.05, r * .13), ri = Math.max(.07, r * .24); if (ro - ri > .08) for (let k = 0; k < spokes; k++) {      // kolları kamçı kıvrımlı boşluklar
    const a0 = k / spokes * Math.PI * 2 + .1, a1 = (k + 1) / spokes * Math.PI * 2 - .1, tw = .5, h = new THREE.Path(), N = 7, pt = (a: number, q: number) => [Math.cos(a) * q, Math.sin(a) * q] as const;
    for (let i = 0; i <= N; i++) { const p = pt(a0 + (a1 - a0) * i / N, ro); i ? h.lineTo(...p) : h.moveTo(...p); } for (let i = 1; i <= 3; i++) { const t = i / 3; h.lineTo(...pt(a1 + tw * t * t - .16 * t, ro + (ri - ro) * t)); }
    for (let i = 1; i <= 3; i++) { const t = i / 3; h.lineTo(...pt(a1 + tw - .16 + (a0 - a1 + .32) * t, ri)); } for (let i = 1; i < 3; i++) { const t = 1 - i / 3; h.lineTo(...pt(a0 + tw * t * t + .16 * t, ro + (ri - ro) * t)); } h.closePath(); s.holes.push(h); }
  return s;
}
export class GearTrain {
  g = new GeoBuilder(); private spin: number[] = []; private kind: number[] = [];
  private mark(n0: number, sp: [number, number, number, number], k: number): void { for (let i = n0; i < this.g.vertexCount; i++) { this.spin.push(...sp); this.kind.push(k); } }
  gear(n: number, x: number, y: number, z: number, ratio: number, phase: number, o: PrimOpts, spokes = n > 14 ? 6 : 4, th = .07): void {
    const v = this.g.vertexCount, geo = new THREE.ExtrudeGeometry(gearShape(n, spokes), { depth: th, bevelEnabled: false, steps: 1 }); this.g.add(geo, x, y, z, { metal: .85, rough: .34, ...o });
    const r = pitchR(n); this.g.cyl(r * .13, r * .17, th * 1.9, 12, x, y, z + th * .8, { rx: Math.PI / 2, c: PAL.brass, metal: .9, rough: .25, smooth: true }).cyl(r * .06, r * .06, th * 2.8, 8, x, y, z + th, { rx: Math.PI / 2, c: PAL.coral, metal: .2, rough: .2, smooth: true });
    this.mark(v, [x, y, ratio, phase], 0);
  }
  /** Kelebek kurma anahtarı */
  key(x: number, y: number, z: number, s: number, ratio: number, phase = 0): void {
    const v = this.g.vertexCount, sh = new THREE.Shape(); sh.absellipse(.62, 0, .5, .36, 0, Math.PI * 2, false, 0); const h = new THREE.Path(); h.absellipse(.66, 0, .27, .17, 0, Math.PI * 2, true, 0); sh.holes.push(h); const geo = new THREE.ExtrudeGeometry(sh, { depth: .1, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 1, curveSegments: 14 });
    const o: PrimOpts = { c: PAL.brass, metal: .9, rough: .24, sx: s, sy: s, sz: s }; this.g.add(geo, x, y, z, o).add(geo, x, y, z, { ...o, rz: Math.PI }).cyl(.17 * s, .2 * s, .34 * s, 14, x, y, z - .02, { rx: Math.PI / 2, c: PAL.brass, metal: .9, rough: .25, smooth: true }); this.mark(v, [x, y, ratio, phase], 0);
  }
  /** Ana yay: r0..r1 arası sarmal şerit; aSpin = (cx, cy, r0, r1) */
  mainspring(x: number, y: number, z: number, r0: number, r1: number, turns: number): void {
    const v = this.g.vertexCount, N = Math.round(turns * 22), w = .013, pos: number[] = [], idx: number[] = []; for (let i = 0; i <= N; i++) { const t = i / N, a = t * turns * Math.PI * 2, r = r0 + (r1 - r0) * t; for (const [d, zz] of [[-w, 0], [-w, .06], [w, .06], [w, 0]]) pos.push(Math.cos(a) * (r + d), Math.sin(a) * (r + d), zz); }
    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { const a = i * 4 + k, b = a + 1; idx.push(a, a + 4, b, b, a + 4, b + 4); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); const f = geo.toNonIndexed(); f.computeVertexNormals(); this.g.add(f, x, y, z, { c: 0xe9d3a2, metal: .55, rough: .25, emis: .035 }); this.mark(v, [x, y, r0, r1], 2);
  }
  /** Rakkas (denge çarkı) */
  balance(x: number, y: number, z: number, r: number): void { const v = this.g.vertexCount; this.g.add(new THREE.TorusGeometry(r, .035, 6, 28), x, y, z, { c: PAL.brass, metal: .9, rough: .22 }); for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3; this.g.beam([x, y, z], [x + Math.cos(a) * r, y + Math.sin(a) * r, z], .022, 5, { c: PAL.brass, metal: .9, rough: .25 }).ball(.06, 1, x + Math.cos(a) * r, y + Math.sin(a) * r, z, { c: PAL.brass, metal: .9, rough: .25, smooth: true }); } this.g.ball(.06, 1, x, y, z + .03, { c: PAL.coral, rough: .2, smooth: true }); this.mark(v, [x, y, 1, 0], 1); }
  /** Zincir: ilk dişliden başlayıp hedef x'lere (dikey) ya da y'lere (yatay) doğru kavrayan dişliler */
  chain(list: [number, number][], x: number, y: number, z: number, dir: 'up' | 'side', sgn: number, ratio0: number, cols: number[], skipFirst = false): { x: number; y: number; n: number; ratio: number }[] {
    const out: { x: number; y: number; n: number; ratio: number }[] = []; let ph = 0, ra = ratio0, pn = 0, px = x, py = y;
    list.forEach(([n, t], i) => { let nx = px, ny = py; if (i) { const d = pitchR(pn) + pitchR(n); if (dir === 'up') { const dx = THREE.MathUtils.clamp(t - px, -d * .92, d * .92); nx = px + dx; ny = py + Math.sqrt(d * d - dx * dx); } else { const dy = THREE.MathUtils.clamp(t - py, -d * .92, d * .92); ny = py + dy; nx = px + sgn * Math.sqrt(d * d - dy * dy); }
        const phi = Math.atan2(ny - py, nx - px); ph = phi + Math.PI - ((ph - phi) * pn + Math.PI) / n; ra = -ra * pn / n; }
      if (i || !skipFirst) this.gear(n, nx, ny, z + (i % 2) * .012, ra, ph, { c: cols[i % cols.length] }); out.push({ x: nx, y: ny, n, ratio: ra }); px = nx; py = ny; pn = n; });
    return out;
  }
  build(): THREE.BufferGeometry { const b = this.g.build(); b.setAttribute('aSpin', new THREE.Float32BufferAttribute(this.spin, 4)); b.setAttribute('aKind', new THREE.Float32BufferAttribute(this.kind, 1)); return b; }
}
