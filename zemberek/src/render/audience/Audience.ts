import * as THREE from 'three';
import type { FrameCtx, GameEvent, RenderModule } from '../../core/types';
import { HOUSE_SEATS, HORSE } from '../hall/seating';
import { PAL, U, toyMaterial } from '../shared/stage';
import { KINDS, bakePool, chairGeo, roseGeo, type Pool } from './models';
import { figureMaterial, stageGlow } from './figure';
import { confettiMaterial, roseMaterial } from './rain';

const STRIDE = 34;   // matrix16 + iA4 + iB4 + iC3 + iD3 + iE4
const CAP = [20, 100, 560];   // LOD kapasiteleri
const ROSES = 36, PETALS = 2200;
const rnd = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const copy = (a: Float32Array, i: number, b: THREE.TypedArray, j: number, n: number) => { for (let k = 0; k < n; k++) b[j + k] = a[i + k]; };
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

interface Batch { mesh: THREE.InstancedMesh; attrs: THREE.InstancedBufferAttribute[]; chair: THREE.InstancedMesh; n: number; c: number }
const ATTR: [string, number, number][] = [['iA', 4, 16], ['iB', 4, 20], ['iC', 3, 24], ['iD', 3, 27], ['iE', 4, 30]];

/**
 * Kurmalı oyuncak seyirciler. En çok 8 çizim çağrısı: figür ×3 LOD, koltuk ×3 LOD, gül, kâğıt yaprak.
 * setMood 0..1: düşükse uyuklarlar; applaud 0..3: yok, nazik, coşkulu, ayakta (şapkalar havaya).
 */
export class Audience implements RenderModule {
  private u = { uVT: { value: null as THREE.Texture | null }, uVN: { value: 0 }, uMoodV: { value: .7 }, uClap: { value: 0 }, uClapW: { value: 0 }, uStand: { value: 0 }, uHat0: { value: 1e6 }, uHat1: { value: -1e6 }, uCalm: { value: 1 }, uFoot: { value: new THREE.Color() }, uHouse: { value: new THREE.Color() }, uRain0: { value: 1e6 }, uRain1: { value: -1e6 } };
  private mood = .7; private level = 0; private standT = 0; private glow = 1; private foot = .35;
  private group = new THREE.Group(); private batches: Batch[] = []; private people = new Float32Array(0); private chairs = new Float32Array(0); private nP = 0; private nC = 0;
  private dist = new Float32Array(0); private sorted = new Float32Array(0); private box = new THREE.Box3();
  private frustum = new THREE.Frustum(); private pv = new THREE.Matrix4(); private sphere = new THREE.Sphere(new THREE.Vector3(), 1.5); private lastPos = new THREE.Vector3(1e9, 0, 0); private lastQ = new THREE.Quaternion(); private lastProj = 0; private lastLow = false;
  private rose!: THREE.InstancedMesh; private petals!: THREE.InstancedMesh; private rA!: THREE.InstancedBufferAttribute; private rB!: THREE.InstancedBufferAttribute; private rI = 0; private roseUntil = -1; private bowOn = false; private time = 0; private throwers: number[] = []; private r = rnd(77);

  setMood(m: number): void { this.mood = Math.min(1, Math.max(0, m || 0)); }
  applaud(level: 0 | 1 | 2 | 3): void {
    if (level >= 3 && this.level < 3) { this.u.uHat0.value = this.time + 2.4; this.u.uHat1.value = 1e6; } else if (level < 3 && this.level >= 3) this.u.uHat1.value = this.time;
    this.level = level;
  }
  /** Sahneden yüzlere vuran yapay ışığın çarpanı (ışık modülü salonu zaten aydınlatıyorsa kıs) */
  setGlow(k: number): void { this.glow = k; }

  init(scene: THREE.Scene): void {
    this.seat();
    const gu = this.u as Record<string, { value: unknown }>; 
    const cm = toyMaterial({ key: 'audience-chair', hook: s => stageGlow(s, gu) });
    const mk = (pool: Pool, cap: number, lod: number) => {
      // position/normal yalnız köşe sayısını taşır; gerçek veri dokudan çekilir
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Uint8Array(pool.verts * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(pool.verts * 3), 3)); 
      const mat = figureMaterial({ ...gu, uVT: { value: pool.tex }, uVN: { value: pool.verts } }); const mesh = new THREE.InstancedMesh(g, mat, cap); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const attrs = ATTR.map(([k, n]) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; });
      const chair = new THREE.InstancedMesh(chairGeo(lod), cm, cap); chair.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      for (const m of [mesh, chair]) { m.frustumCulled = false; m.receiveShadow = true; m.count = 0; this.group.add(m); }
      this.batches.push({ mesh, attrs, chair, n: 0, c: 0 });
    };
    CAP.forEach((c, l) => mk(bakePool(l), c, l)); this.group.name = 'audience'; scene.add(this.group);
    // güller
    const I = new THREE.Matrix4(); const rg = roseGeo(); this.rA = new THREE.InstancedBufferAttribute(new Float32Array(ROSES * 4).fill(-1e6), 4); this.rB = new THREE.InstancedBufferAttribute(new Float32Array(ROSES * 4), 4); rg.setAttribute('iS', this.rA); rg.setAttribute('iT', this.rB);
    this.rose = new THREE.InstancedMesh(rg, roseMaterial(gu), ROSES); const pg = new THREE.PlaneGeometry(1, 1, 2, 1); const ps = new Float32Array(PETALS * 4); for (let i = 0; i < ps.length; i++) ps[i] = this.r(); pg.setAttribute('iP', new THREE.InstancedBufferAttribute(ps, 4));
    this.petals = new THREE.InstancedMesh(pg, confettiMaterial(gu), PETALS);
    for (const m of [this.rose, this.petals]) { for (let i = 0; i < m.count; i++) m.setMatrixAt(i, I); m.frustumCulled = false; m.visible = false; scene.add(m); }
  }

  /** kim nereye oturuyor: bir kez hesaplanır */
  private seat(): void {
    const S = HOUSE_SEATS, r = this.r, N = S.length; this.people = new Float32Array(N * STRIDE); this.chairs = new Float32Array(N * 16); const o = new THREE.Object3D(), c = new THREE.Color();
    const cloth = [0x1f6f72, 0x6b2f50, 0x2d4a7c, 0x35603f, 0x8a5a2c, 0x7d3f2c, 0x4b3f78, 0x2b3c40, 0x8c5a68], gowns = [0x3fa098, 0xc9788a, 0x8a6bb5, 0xd9a94a, 0x5e88b8, 0xd8c9a8, 0xb4553f, 0x5c8f5a], acc = [PAL.coral, PAL.sea, PAL.sun, PAL.lilac, PAL.ivory, 0xb8413a, PAL.brass];
    const skins: [number, number][] = [[0xf6e3d0, 3], [0xf1d9c0, 3], [0xe9c49c, 3], [0xb97a4c, .75], [0x8a5632, .75], [0xd9a066, .8]];
    const furs: Record<string, number[]> = { tilki: [0xe07a30, 0xc9602a], baykus: [0xa97a4c, 0x8a6a50, 0xc9b08a], kedi: [0x9a9aa0, 0xe8dcc6, 0x3a3436, 0xd9924a], ayi: [0x8a5630, 0x6b4226, 0xb98850], tavsan: [0xe6dccb, 0xb8a48c, 0xf2ece0] };
    // önden görünen sıralar için tür torbası: insan ~%58, hayvan ~%42, komşu tekrar yok
    const bag = [0, 2, 5, 3, 1, 8, 2, 6, 0, 7, 4, 9, 1, 2, 5, 3, 0, 7, 6, 2, 8, 1, 4, 9]; let bi = 0, prev = -1; let pairOpen = -1, pairHash = 0;
    for (let i = 0; i < N; i++) {
      const s = S[i]; let fx = Math.sin(s.ry), fz = Math.cos(s.ry); if (fx * -s.x + fz * (-4 - s.z) < 0) { fx = -fx; fz = -fz; }
      const parterre = s.y < 1.5; const ax = Math.abs(s.x); const boxFront = s.box && ax < HORSE.ax + 1.1; let railD = 9;
      if (!parterre && !s.box) { const e = s.x * s.x / HORSE.ax ** 2, k = (s.z - HORSE.z0) / HORSE.bz; railD = Math.sqrt(e + k * k) < 1.115 && !(Math.abs(s.y - 3.32) < .05 || Math.abs(s.y - 6.72) < .05) ? .75 : 9; }
      let x = s.x, z = s.z, ry = Math.atan2(fx, fz), rail = 0;
      if (boxFront) { const sx = -Math.sign(s.x); fx = fx + sx * .75; const l = Math.hypot(fx, fz); fx /= l; fz /= l; ry = Math.atan2(fx, fz); rail = 1; } else if (railD < 1) { x += fx * .13; z += fz * .13; rail = 1; }
      o.position.set(x, s.y, z); o.rotation.y = ry; o.scale.setScalar(1); o.updateMatrix(); o.matrix.toArray(this.chairs, this.nC++ * 16);
      const front = parterre && Math.hypot(s.x, s.z + 10) < 18.8; if (!front && r() < (parterre ? .07 : .13)) { pairOpen = -1; prev = -1; continue; }
      let k = bag[bi++ % bag.length]; if (r() < .25) k = Math.floor(r() * 10); if (k === prev) k = (k + 3) % 10; prev = k; const kind = KINDS[k];
      const lady = kind === 'hanim' || kind === 'nine' || kind === 'cocuk' || kind === 'kedi', animal = k >= 5; const kid = kind === 'cocuk'; const sc = (kid ? .82 : .97 + r() * .12) * (kind === 'ayi' ? 1.06 : 1); o.scale.setScalar(sc); o.rotation.y = ry + (r() - .5) * .14; o.updateMatrix();
      const p = this.nP++ * STRIDE, A = this.people; o.matrix.toArray(A, p);
      A[p + 16] = r(); A[p + 17] = k; A[p + 18] = rail && r() < .8 ? 1 : 0; A[p + 19] = .5 / sc - .5 + .005;
      const prop = kind === 'hanim' || kind === 'cocuk' || kind === 'kedi' ? 2 : r() < .75 ? 1 : 3; A[p + 20] = prop === 3 ? 1 : prop;
      // çift: önceki koltukla
      const next = S[i + 1]; if (pairOpen === i) { A[p + 21] = -(1 + pairHash); pairOpen = -1; } else if (next && Math.hypot(next.x - s.x, next.z - s.z) < .75 && r() < .3) { pairOpen = i + 1; pairHash = r() * .98; A[p + 21] = 1 + pairHash; }
      if (pairOpen === i + 1) { /* yön: komşu yerel +X'te mi */ const dx = next.x - s.x, dz = next.z - s.z; const lx = dx * fz - dz * fx; if (lx < 0) A[p + 21] = -A[p + 21]; this.pairSign = -Math.sign(A[p + 21]); } else if (A[p + 21] !== 0) A[p + 21] = Math.abs(A[p + 21]) * this.pairSign;
      A[p + 22] = Math.min(1, Math.max(0, (s.z - 5) / 17) * .75 + (parterre ? 0 : .15)); A[p + 23] = kind === 'tavsan' || kind === 'hanim' || kind === 'nine' || kind === 'cocuk' ? 0 : 1;
      c.set((lady ? gowns : cloth)[Math.floor(r() * (lady ? gowns : cloth).length)]).offsetHSL((r() - .5) * .03, 0, (r() - .5) * .05).toArray(A, p + 24); c.set(acc[Math.floor(r() * acc.length)]).toArray(A, p + 27);
      if (animal) { const f = furs[kind]; c.set(f[Math.floor(r() * f.length)]).toArray(A, p + 30); A[p + 33] = .55; } else { const f = skins[Math.floor(r() * r() * 1.6 * skins.length) % skins.length]; c.set(f[0]).toArray(A, p + 30); A[p + 33] = f[1]; }
      if (rail) this.throwers.push(p); this.box.expandByPoint(o.position);
    }
    this.box.expandByScalar(1.2); this.box.max.y += 1.2; this.dist = new Float32Array(this.nP + this.nC); this.sorted = new Float32Array(this.nP + this.nC);
  }
  private pairSign = 1;

  /** Kamera kıpırdayınca: görüş alanındakileri üç LOD'a dağıt */
  private partition(cam: THREE.PerspectiveCamera, low: boolean): void {
    const { people: A, chairs: C, dist, sorted, sphere, frustum, batches: B } = this, P = cam.position, k = low ? .5 : 1, n0 = CAP[0] * k, n1 = CAP[1] * k; let m = 0; sorted.fill(1e9);
    for (let i = 0; i < this.nP; i++) { const p = i * STRIDE; sphere.center.set(A[p + 12], A[p + 13] + .9, A[p + 14]); if (!frustum.intersectsSphere(sphere)) { dist[i] = -1; continue; } dist[i] = sphere.center.distanceToSquared(P); sorted[m++] = dist[i]; }
    sorted.sort(); const d0 = Math.min(sorted[Math.min(n0, m - 1)] ?? 0, 144), d1 = Math.min(sorted[Math.min(n0 + n1, m - 1)] ?? 0, 256), c0 = Math.min(d0, 36), c1 = Math.min(d1, 81); for (const t of B) t.n = t.c = 0;
    for (let i = 0; i < this.nP; i++) { const d = dist[i]; if (d < 0) continue; const t = d < d0 && B[0].n < CAP[0] ? B[0] : d < d1 && B[1].n < CAP[1] ? B[1] : B[2], p = i * STRIDE, n = t.n++; copy(A, p, t.mesh.instanceMatrix.array, n * 16, 16); for (let a = 0; a < 5; a++) { const [, sz, off] = ATTR[a]; copy(A, p + off, t.attrs[a].array, n * sz, sz); } }
    for (let i = 0; i < this.nC; i++) { const p = i * 16; sphere.center.set(C[p + 12], C[p + 13] + .5, C[p + 14]); if (!frustum.intersectsSphere(sphere)) continue; const d = sphere.center.distanceToSquared(P), t = d < c0 && B[0].c < CAP[0] ? B[0] : d < c1 && B[1].c < CAP[1] ? B[1] : B[2]; copy(C, p, t.chair.instanceMatrix.array, t.c++ * 16, 16); }
    for (const t of B) { t.mesh.count = t.n; t.chair.count = t.c; t.mesh.visible = t.n > 0; t.chair.visible = t.c > 0; t.mesh.instanceMatrix.needsUpdate = t.chair.instanceMatrix.needsUpdate = true; for (const x of t.attrs) x.needsUpdate = true; }
  }

  update(ctx: FrameCtx): void {
    const u = this.u, dt = ctx.dt, low = ctx.quality === 'low'; this.time = ctx.time;
    u.uMoodV.value = damp(u.uMoodV.value, this.mood, .8, dt); u.uClap.value = damp(u.uClap.value, this.level, 1.6, dt); u.uClapW.value += Math.sign((this.level > 0 ? 1 : 0) - u.uClapW.value) * Math.min(Math.abs((this.level > 0 ? 1 : 0) - u.uClapW.value), dt / (this.level > 0 ? 1.1 : 2));
    const sT = this.level >= 3 ? 1 : 0; this.standT += Math.sign(sT - this.standT) * Math.min(Math.abs(sT - this.standT), dt / 3.2); u.uStand.value = this.standT; u.uCalm.value = ctx.reducedMotion ? 0 : 1;
    const bow = ctx.phase === 'bow'; this.foot = damp(this.foot, bow ? 1.1 : ctx.phase === 'broken' ? .3 : .75, 1.1, dt); u.uFoot.value.set(0xffd2a0).lerp(U.uMood.value, .25).multiplyScalar(this.foot * this.glow); u.uHouse.value.set(0x5f9ea0).multiplyScalar((bow ? .2 : .42) * this.glow);
    const cam = ctx.camera; cam.updateMatrixWorld(); this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const vis = this.frustum.intersectsBox(this.box); this.group.visible = vis;
    if (vis && (this.lastPos.distanceToSquared(cam.position) > .16 || this.lastQ.angleTo(cam.quaternion) > .03 || Math.abs(this.lastProj - cam.projectionMatrix.elements[0]) > .02 || this.lastLow !== low)) { this.partition(cam, low); this.lastPos.copy(cam.position); this.lastQ.copy(cam.quaternion); this.lastProj = cam.projectionMatrix.elements[0]; this.lastLow = low; }
    if (this.bowOn && !bow) { this.bowOn = false; u.uRain1.value = ctx.time; } else if (bow) this.bowOn = true;
    if (bow && this.level >= 3 && ctx.phaseTime > 1.5) this.rain(ctx.time, 1);
    this.petals.visible = ctx.time < u.uRain1.value + 9 && u.uRain0.value < ctx.time; this.petals.count = low ? 720 : PETALS; this.rose.visible = bow && this.roseUntil > 0; if (!bow) this.roseUntil = -1;
  }
  private rain(t: number, dur: number): void { const u = this.u; if (t > u.uRain1.value + 9) u.uRain0.value = t; u.uRain1.value = Math.max(u.uRain1.value, t + dur); }

  onEvent(e: GameEvent, ctx: FrameCtx): void {
    if (e.k === 'phase' && (e.phase === 'play' || e.phase === 'menu')) this.applaud(0);
    if (e.k !== 'rose' || ctx.phase !== 'bow') return; const r = this.r, A = this.rA.array as Float32Array, B = this.rB.array as Float32Array;
    if (this.roseUntil < 0) A.fill(-1e6);
    for (let j = 0; j < 6; j++) {
      const i = this.rI++ % ROSES, p = this.throwers[Math.floor(r() * this.throwers.length)] ?? 0, P = this.people;
      A[i * 4] = P[p + 12] * .93; A[i * 4 + 1] = P[p + 13] + 1.3; A[i * 4 + 2] = P[p + 14] - .2; A[i * 4 + 3] = ctx.time + r() * 1.1;
      const s = r() < .5 ? -1 : 1; B[i * 4] = s * (.55 + r() * 3.2); B[i * 4 + 1] = .05; B[i * 4 + 2] = r() < .75 ? .9 + r() * 1.3 : -.9 - r() * 1.2; B[i * 4 + 3] = r();
    }
    this.rA.needsUpdate = this.rB.needsUpdate = true; this.roseUntil = ctx.time; this.rain(ctx.time, 5);
  }
  /** tezgâh için: görünen çizim çağrısı / üçgen */
  stats(): string { let c = 0, t = 0; for (const m of [...this.batches.flatMap(b => [b.mesh, b.chair]), this.rose, this.petals]) if (m.visible && (m.parent !== this.group || this.group.visible)) { c++; const g = m.geometry; t += (g.index ? g.index.count : g.attributes.position.count) / 3 * m.count; } return `${c} çağrı, ${t} üçgen, ${this.nP} kişi`; }
  dispose(): void { this.group.removeFromParent(); this.rose?.removeFromParent(); this.petals?.removeFromParent(); for (const b of this.batches) { b.mesh.geometry.dispose(); b.chair.geometry.dispose(); } }
}
