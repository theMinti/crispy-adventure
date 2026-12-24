import * as THREE from 'three';
/** Yarıçap profili [[y,r],...] (y artan) → r(y) */
export const radius = (p: [number, number][]) => (y: number) => { if (y <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (y <= p[i][0]) { const [a, ra] = p[i - 1], [b, rb] = p[i]; return ra + ((rb - ra) * (y - a)) / (b - a || 1); } return p[p.length - 1][1]; };
const NA = 28, NR = 9, NC = 7, TAU = Math.PI * 2;
/** Kap içindeki sıvı/toz: kap eğilince yüzey düz kalır (kap ekseni boyunca yükseklik alanı). Eğim z ekseni etrafında, dökülen yan +x. */
export class LiquidBody {
  mesh: THREE.Mesh; geo = new THREE.BufferGeometry(); private last = NaN; private nrm: Float32Array; private pos: Float32Array;
  constructor(private R: (y: number) => number, private y0: number, private fill: number, private top: number, mat: THREE.Material, /** tümsek */ private mound = 0, /** durma açısı (rad) */ private repose = 0) {
    const n = (NA + 1) * (NR + NC + 2), ix: number[] = []; this.pos = new Float32Array(n * 3); this.nrm = new Float32Array(n * 3);
    const grid = (o: number, r: number) => { for (let j = 0; j < r; j++) for (let i = 0; i < NA; i++) { const a = o + j * (NA + 1) + i, b = a + NA + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); } }; grid(0, NR); grid((NA + 1) * (NR + 1), NC);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.geo.setAttribute('normal', new THREE.BufferAttribute(this.nrm, 3)); this.geo.setIndex(ix); this.mesh = new THREE.Mesh(this.geo, mat); if (mat.transparent) this.mesh.userData.dof = 'scene'; this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.set(0, 0); this.geo.computeBoundingSphere(); this.geo.boundingSphere!.radius *= 1.7;
  }
  /** tilt: kabın eğimi (rad); pour 0..1: yüzey ağız hizasına yaklaşır; wob: çalkantı eğimi */
  set(tilt: number, pour: number, wob = 0) {
    const key = tilt * 7 + pour * 13 + wob * 31; if (Math.abs(key - this.last) < 1e-4) return; this.last = key;
    const { R, y0, top, pos: P, nrm: N } = this, sl = Math.min(1.42, Math.max(0, Math.abs(tilt) - this.repose)), k = Math.tan(sl) * (tilt < 0 ? -1 : 1) + wob, lip = top - R(top) * Math.abs(k) - 0.0015, lo = Math.min(this.fill, lip), h = lo + (lip - lo) * pour, m = this.mound * (1 - Math.min(1, sl * 3));
    const wall = (c: number) => { let y = h; for (let q = 0; q < 4; q++) y = Math.min(top, Math.max(y0, h + k * R(y) * c)); return y; }; let o = 0;
    for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) { const a = (i / NA) * TAU, c = Math.cos(a), s = Math.sin(a), y = y0 + ((wall(c) - y0) * j) / NR, r = R(y); P[o] = c * r; P[o + 1] = y; P[o + 2] = s * r; N[o] = c; N[o + 1] = 0; N[o + 2] = s; o += 3; }
    for (let j = 0; j <= NC; j++) for (let i = 0; i <= NA; i++) { const a = (i / NA) * TAU, c = Math.cos(a), s = Math.sin(a), f = 1 - j / NC, rw = R(wall(c)), r = rw * f; P[o] = c * r; P[o + 1] = Math.min(top, Math.max(y0, h + k * r * c)) + m * (1 - f * f) + m * 0.5 * Math.sin(a * 3 + f * 9) * f * (1 - f); P[o + 2] = s * r; const q = (2 * m * f) / (rw || 1), nx = -k + q * c, nz = q * s, l = 1 / Math.hypot(nx, 1, nz); N[o] = nx * l; N[o + 1] = l; N[o + 2] = nz * l; o += 3; }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.normal.needsUpdate = true;
  }
}
