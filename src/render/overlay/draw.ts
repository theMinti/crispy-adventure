// Overlay çizim çekirdeği: 3 örneklenmiş yığın (şerit, yama, pano) + arazi yükseklik dokusu. Karede tahsis yok.
import * as THREE from 'three';
import type { TerrainView } from '../../core/types';
import { TUNNEL_Y } from '../../core/layout';
import { env } from '../shared/env';
import { BOARD_FRAG, BOARD_VERT, Bd, PATCH_FRAG, PATCH_VERT, RIBBON_FRAG, RIBBON_VERT, Rib, Sh } from './shaders';
import { Ic, makeIconAtlas } from './icons';

export type Col = readonly [number, number, number];
const SEG = 32, PIECE = SEG * 0.9, TILE = 8, TAU = Math.PI * 2;

/** Örnek verisini tek ara bellekte tutan örneklenmiş geometri. */
class Batch {
  data: Float32Array; n = 0; readonly geo = new THREE.InstancedBufferGeometry(); private buf: THREE.InstancedInterleavedBuffer; private range = { start: 0, count: 0 };
  constructor(base: Float32Array, dims: number, index: number[], names: string[], readonly cap: number) {
    this.stride = names.length * 4; this.data = new Float32Array(cap * this.stride); this.buf = new THREE.InstancedInterleavedBuffer(this.data, this.stride, 1); this.buf.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', new THREE.BufferAttribute(base, dims)); this.geo.setIndex(index); names.forEach((k, i) => this.geo.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.geo.instanceCount = 0; this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); // three sıralama için ister; 2B 'position' NaN üretmesin
  }
  readonly stride: number;
  /** yeni örnek için yazma konumu; dolduysa -1 */
  next(): number { return this.n < this.cap ? this.n++ * this.stride : -1; }
  flush(): void {
    this.geo.instanceCount = this.n; if (!this.n) return;
    this.range.start = 0; this.range.count = this.n * this.stride; this.buf.updateRanges.length = 0; this.buf.updateRanges.push(this.range); this.buf.needsUpdate = true;
  }
}

/** Arazi yüksekliği dokusu: R yüzey (kazı+krater dahil), G tünel tabanı. */
class HeightTex {
  tex!: THREE.DataTexture; n = 0; private res = 2; private d!: Uint16Array; private wait = 0; private x0 = 1e9; private z0 = 1e9; private x1 = -1e9; private z1 = -1e9;
  info = new THREE.Vector4(1, 1, 1, 0);
  init(t: TerrainView): void {
    this.res = t.size > 260 ? 1 : 2; const n = this.n = t.size * this.res + 1; this.d = new Uint16Array(n * n * 2);
    this.fill(t, 0, 0, n - 1, n - 1); this.tex = new THREE.DataTexture(this.d, n, n, THREE.RGFormat, THREE.HalfFloatType); this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.needsUpdate = true;
    this.info.set(t.size, this.res, 1 / n, this.info.w);
  }
  private fill(t: TerrainView, x0: number, z0: number, x1: number, z1: number): void {
    const n = this.n, k = 1 / this.res, h = THREE.DataUtils.toHalfFloat;
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const x = i * k, z = j * k, o = (j * n + i) * 2; this.d[o] = h(t.heightAt(x, z)); this.d[o + 1] = h(t.baseHeightAt(x, z) + TUNNEL_Y); }
  }
  mark(x0: number, z0: number, x1: number, z1: number): void { this.x0 = Math.min(this.x0, x0); this.z0 = Math.min(this.z0, z0); this.x1 = Math.max(this.x1, x1); this.z1 = Math.max(this.z1, z1); }
  /** değişen dikdörtgeni en çok ~7 Hz ile yükle (yoğun topçuda her karede 0,5 MB göndermemek için) */
  update(t: TerrainView, dt: number): void {
    this.wait -= dt; if (this.x1 < this.x0 || this.wait > 0) return; this.wait = 0.14; const r = this.res, m = this.n - 1;
    this.fill(t, Math.max(0, Math.floor((this.x0 - 1) * r)), Math.max(0, Math.floor((this.z0 - 1) * r)), Math.min(m, Math.ceil((this.x1 + 2) * r)), Math.min(m, Math.ceil((this.z1 + 2) * r)));
    this.tex.needsUpdate = true; this.x0 = this.z0 = 1e9; this.x1 = this.z1 = -1e9;
  }
}

export class Ink {
  readonly group = new THREE.Group(); readonly height = new HeightTex();
  private rib: Batch; private pat: Batch; private brd: Batch; private mats: THREE.ShaderMaterial[] = []; private atlas = makeIconAtlas();
  readonly uT = { value: 0 }; readonly uGain = { value: 1 }; private uVp = { value: new THREE.Vector4(1280, 720, 1, 0) }; private uHgt: { value: THREE.Texture | null } = { value: null };
  /** kırpma: odak ve yarıçap (m) */
  fx = 0; fz = 0; cull = 100; /** css pikseli başına metre (odakta) */ mpp = 0.05; /** kameranın baktığı yön (ekran yukarısı) yaw */ camYaw = 0; /** simgeleri kameraya döndüren yaw (yerel +x = ekran sağı) */ glyphYaw = 0;

  constructor() {
    // şerit: SEG dilimli, iki sıralı
    const rp = new Float32Array((SEG + 1) * 4), ri: number[] = []; for (let i = 0; i <= SEG; i++) { rp.set([i / SEG, -1, i / SEG, 1], i * 4); if (i < SEG) { const k = i * 2; ri.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } }
    this.rib = new Batch(rp, 2, ri, ['iP', 'iQ', 'iC', 'iD', 'iN'], 1400);
    const G = 6, pp = new Float32Array((G + 1) * (G + 1) * 2), pi: number[] = []; for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) { const k = j * (G + 1) + i; pp[k * 2] = i / G * 2 - 1; pp[k * 2 + 1] = j / G * 2 - 1; if (i < G && j < G) pi.push(k, k + G + 1, k + 1, k + 1, k + G + 1, k + G + 2); }
    this.pat = new Batch(pp, 2, pi, ['iP', 'iT', 'iS', 'iC', 'iD'], 900);
    this.brd = new Batch(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2, [0, 1, 2, 2, 1, 3], ['iP', 'iA', 'iC', 'iB'], 900);
    const ground = (v: string, f: string, back: boolean) => {
      const m = new THREE.ShaderMaterial({ vertexShader: v, fragmentShader: f, transparent: true, depthWrite: false, side: THREE.DoubleSide, depthFunc: back ? THREE.GreaterDepth : THREE.LessEqualDepth, polygonOffset: true, polygonOffsetFactor: back ? 0 : -1, polygonOffsetUnits: back ? 0 : -2,
        uniforms: { uHgt: this.uHgt, uHgtInfo: { value: this.height.info }, uVp: this.uVp, uT: this.uT, uNoise: env.uNoise, uGain: this.uGain, uPass: { value: back ? 0.35 : 1 } } }); this.mats.push(m); return m;
    };
    const board = new THREE.ShaderMaterial({ vertexShader: BOARD_VERT, fragmentShader: BOARD_FRAG, transparent: true, depthWrite: false, depthTest: false, uniforms: { uVp: this.uVp, uT: this.uT, uGain: this.uGain, uAtlas: { value: this.atlas } } }); this.mats.push(board);
    const add = (b: Batch, m: THREE.Material, order: number) => { const o = new THREE.Mesh(b.geo, m); o.frustumCulled = false; o.renderOrder = order; o.matrixAutoUpdate = false; o.onBeforeRender = this.viewport; this.group.add(o); };
    // sıra: önce arkada kalan soluk geçiş, sonra asıl geçiş, en üstte panolar
    add(this.pat, ground(PATCH_VERT, PATCH_FRAG, true), 900); add(this.rib, ground(RIBBON_VERT, RIBBON_FRAG, true), 901);
    add(this.pat, ground(PATCH_VERT, PATCH_FRAG, false), 902); add(this.rib, ground(RIBBON_VERT, RIBBON_FRAG, false), 903); add(this.brd, board, 910);
  }
  private viewport = (r: THREE.WebGLRenderer): void => { const v = this.uVp.value; r.getCurrentViewport(v); v.set(v.z, v.w, v.w / Math.max(1, innerHeight), 0); };

  init(t: TerrainView): void { this.height.init(t); this.uHgt.value = this.height.tex; }
  dispose(): void { this.group.removeFromParent(); for (const m of this.mats) m.dispose(); this.rib.geo.dispose(); this.pat.geo.dispose(); this.brd.geo.dispose(); this.atlas.dispose(); this.height.tex?.dispose(); }
  begin(cam: THREE.PerspectiveCamera, focus: THREE.Vector3, viewRadius: number, underground: boolean): void {
    this.rib.n = this.pat.n = this.brd.n = 0; this.fx = focus.x; this.fz = focus.z; this.cull = viewRadius * 1.35 + 8; this.height.info.w = underground ? 1 : 0;
    const e = cam.matrixWorld.elements; this.camYaw = Math.atan2(-e[10], -e[8]); this.glyphYaw = this.camYaw + Math.PI / 2;
    this.mpp = 2 * cam.position.distanceTo(focus) * Math.tan(cam.fov * Math.PI / 360) / Math.max(1, innerHeight);
  }
  end(): void { this.rib.flush(); this.pat.flush(); this.brd.flush(); for (const o of this.group.children) o.visible = ((o as THREE.Mesh).geometry as THREE.InstancedBufferGeometry).instanceCount > 0; }
  near(x: number, z: number, pad: number): boolean { const dx = x - this.fx, dz = z - this.fz, r = this.cull + pad; return dx * dx + dz * dz < r * r; }

  // ---------------------------------------------------------------- şerit
  private seg(type: number, a: number, b: number, c: number, d: number, st: Rib, w: number, bias: number, col: Col, al: number, per: number, duty: number, s0: number, ex: number, n0: number, n1: number, n2: number, n3: number): void {
    const o = this.rib.next(); if (o < 0) return; const D = this.rib.data;
    D[o] = a; D[o + 1] = b; D[o + 2] = c; D[o + 3] = d; D[o + 4] = type; D[o + 5] = st; D[o + 6] = w; D[o + 7] = bias; D[o + 8] = col[0]; D[o + 9] = col[1]; D[o + 10] = col[2]; D[o + 11] = al;
    D[o + 12] = per; D[o + 13] = duty; D[o + 14] = s0; D[o + 15] = ex; D[o + 16] = n0; D[o + 17] = n1; D[o + 18] = n2; D[o + 19] = n3;
  }
  /** Yay. w>0 css piksel kalınlık, w<0 metre genişlik (r = şeridin orta yarıçapı). Uzun yaylar parçalanır, görüş dışı parçalar atılır. */
  arc(x: number, z: number, r: number, a0: number, sweep: number, col: Col, al: number, st: Rib = Rib.Solid, w = 1.6, per = 1, duty = 0.6, ex = 0): void {
    if (r <= 0 || al <= 0.004) return; const len = Math.abs(sweep) * r, k = Math.max(1, Math.ceil(len / PIECE)), da = sweep / k, bias = Math.min(0.5, 0.14 + r * 0.02), pad = len / k * 0.6 + 2;
    for (let i = 0; i < k; i++) { const am = a0 + da * (i + 0.5); if (!this.near(x + Math.cos(am) * r, z + Math.sin(am) * r, pad)) continue; this.seg(1, x, z, r, a0 + da * i, st, w, bias, col, al, per, duty, len / k * i, ex, da, 0, 0, 0); }
  }
  ring(x: number, z: number, r: number, col: Col, al: number, w = 1.6): void { this.arc(x, z, r, 0, TAU, col, al, Rib.Solid, w); }
  /** Kesik halka; dönem çevreye tam bölünür. */
  dashRing(x: number, z: number, r: number, col: Col, al: number, w: number, per: number, duty = 0.6, speed = 0): void { const C = TAU * r; this.arc(x, z, r, 0, TAU, col, al, Rib.Dash, w, C / Math.max(1, Math.round(C / per)), duty, speed); }
  /** İletki halka/yay: r dış kenar, içe doğru 'depth' m çentik; açısal adım 5°. */
  protractor(x: number, z: number, r: number, a0: number, sweep: number, col: Col, al: number, depth: number, wash = 1, stepDeg = 5): void { const rm = r - depth / 2; this.arc(x, z, rm, a0, sweep, col, al, Rib.Ticks, -depth, rm * stepDeg * Math.PI / 180, wash, 6); }
  line(ax: number, az: number, bx: number, bz: number, col: Col, al: number, st: Rib = Rib.Solid, w = 1.6, per = 1, duty = 0.6, ex = 0, s0 = 0): void {
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < 0.05 || al <= 0.004) return; const nx = -dz / L, nz = dx / L, k = Math.ceil(L / PIECE);
    for (let i = 0; i < k; i++) { const t0 = i / k, t1 = (i + 1) / k; if (!this.near(ax + dx * (t0 + t1) / 2, az + dz * (t0 + t1) / 2, L / k)) continue; this.seg(0, ax + dx * t0, az + dz * t0, ax + dx * t1, az + dz * t1, st, w, 0.3, col, al, per, duty, s0 + L * t0, ex, nx, nz, nx, nz); }
  }
  /** Gönyeli çoklu çizgi. pts: x,z ikilileri. */
  poly(pts: Float32Array, n: number, col: Col, al: number, st: Rib, w: number, per = 1, duty = 0.6, ex = 0): number {
    let s = 0, nx = 0, nz = 0;
    for (let i = 0; i < n - 1; i++) {
      const ax = pts[i * 2], az = pts[i * 2 + 1], bx = pts[i * 2 + 2], bz = pts[i * 2 + 3], L = Math.hypot(bx - ax, bz - az) || 1e-3, mx = -(bz - az) / L, mz = (bx - ax) / L;
      if (i === 0) { nx = mx; nz = mz; } let ex1 = mx, ez1 = mz;
      if (i < n - 2) { const cx = pts[i * 2 + 4], cz = pts[i * 2 + 5], M = Math.hypot(cx - bx, cz - bz) || 1e-3; let qx = mx - (cz - bz) / M, qz = mz + (cx - bx) / M; const q = Math.hypot(qx, qz) || 1; qx /= q; qz /= q; const k = 1 / Math.max(0.5, qx * mx + qz * mz); ex1 = qx * k; ez1 = qz * k; }
      if (this.near((ax + bx) / 2, (az + bz) / 2, L)) this.seg(0, ax, az, bx, bz, st, w, 0.3, col, al, per, duty, s, ex, nx, nz, ex1, ez1);
      nx = ex1; nz = ez1; s += L;
    }
    return s;
  }

  // ---------------------------------------------------------------- yama
  /** hx,hz: örtülecek yarı boy (m). Büyük yamalar karolanır. */
  patch(sh: Sh, x: number, z: number, yaw: number, hx: number, hz: number, col: Col, al: number, p0 = 0, p1 = 0, p2 = 0, p3 = 0): void {
    if (al <= 0.004) return; const nx = Math.max(1, Math.ceil(2 * hx / TILE)), nz = Math.max(1, Math.ceil(2 * hz / TILE)), tx = hx / nx, tz = hz / nz, c = Math.cos(yaw), s = Math.sin(yaw), D = this.pat.data, pad = Math.hypot(tx, tz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const lx = -hx + tx * (2 * i + 1), lz = -hz + tz * (2 * j + 1); if (!this.near(x + lx * c - lz * s, z + lx * s + lz * c, pad)) continue;
      if ((sh === Sh.Area || sh === Sh.Clock) && Math.max(0, Math.abs(lx) - tx) ** 2 + Math.max(0, Math.abs(lz) - tz) ** 2 > p0 * p0) continue;
      const o = this.pat.next(); if (o < 0) return;
      D[o] = x; D[o + 1] = z; D[o + 2] = c; D[o + 3] = s; D[o + 4] = lx; D[o + 5] = lz; D[o + 6] = tx; D[o + 7] = tz; D[o + 8] = sh; D[o + 9] = p0; D[o + 10] = p1; D[o + 11] = p2;
      D[o + 12] = col[0]; D[o + 13] = col[1]; D[o + 14] = col[2]; D[o + 15] = al; D[o + 16] = p3; D[o + 17] = 0; D[o + 18] = 0; D[o + 19] = 0;
    }
  }
  /** Kameraya dönük simge yaması; R metre, ekranda en az minPx. */
  glyph(sh: Sh, x: number, z: number, R: number, minPx: number, col: Col, al: number, p0 = 0): void { const r = Math.max(R, minPx * this.mpp); this.patch(sh, x, z, this.glyphYaw, r * 1.5, r * 1.5, col, al, p0, r); }
  area(x: number, z: number, r: number, col: Col, al: number, gap = 1.6, kind = 0): void { this.patch(Sh.Area, x, z, 0, r, r, col, al, r, gap, kind); }
  mark(x: number, z: number, px: number, kind: number, col: Col, al: number): void { const r = px * this.mpp; this.patch(Sh.Mark, x, z, this.glyphYaw, r * 1.6, r * 1.6, col, al, r, kind); }

  // ---------------------------------------------------------------- pano
  private board(x: number, y: number, z: number, oy: number, k: Bd, a: number, b: number, c: number, col: Col, al: number, d: number, e: number, f: number, g: number): void {
    const o = this.brd.next(); if (o < 0) return; const D = this.brd.data;
    D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + 3] = oy; D[o + 4] = k; D[o + 5] = a; D[o + 6] = b; D[o + 7] = c; D[o + 8] = col[0]; D[o + 9] = col[1]; D[o + 10] = col[2]; D[o + 11] = al; D[o + 12] = d; D[o + 13] = e; D[o + 14] = f; D[o + 15] = g;
  }
  /** ammo -1 → gizli. icon -1 → yok; tone: 0 kağıt 1 uyarı 2 kırmızı 3 yeşil */
  bar(x: number, y: number, z: number, oy: number, hp: number, ammo: number, supp: number, vet: number, icon: number, tone: number, width: number, col: Col, al: number): void { this.board(x, y, z, oy, Bd.Bar, hp, ammo, supp, col, al, vet, icon, width, tone); }
  dot(x: number, y: number, z: number, r: number, full: boolean, roof: boolean, col: Col, al: number): void { this.board(x, y, z, 0, Bd.Dot, r, full ? 1 : 0, roof ? 1 : 0, col, al, 0, 0, 0, 0); }
  icon(x: number, y: number, z: number, oy: number, ic: number, size: number, tone: number, pulse: boolean, al: number): void { this.board(x, y, z, oy, Bd.Icon, ic, size, 1, WHITE, al, pulse ? 1 : 0, tone, 0, 0); }
  /** Tamsayı, isteğe bağlı 'm' eki. */
  number(x: number, y: number, z: number, oy: number, v: number, size: number, col: Col, al: number, metre = false): void {
    v = Math.max(0, Math.round(v)); let k = 1; for (let t = v; t >= 10; t = Math.floor(t / 10)) k++; const adv = size * 0.52, w = (k + (metre ? 1.35 : 0)) * adv; let ox = -w / 2 + adv / 2, p = 10 ** (k - 1);
    for (let i = 0; i < k; i++, p /= 10) { this.board(x, y, z, oy, Bd.Glyph, Ic.D0 + Math.floor(v / p) % 10, size, ox, col, al, 0, 0, 0, 0); ox += adv; }
    if (metre) this.board(x, y, z, oy - size * 0.06, Bd.Glyph, Ic.Meter, size * 0.72, ox + adv * 0.2, col, al, 0, 0, 0, 0);
  }
}
const WHITE: Col = [0.8, 0.76, 0.66];
