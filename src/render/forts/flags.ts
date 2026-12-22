// FlagsRenderer: bölge bayrakları (direk + dalgalanan kumaş + taban), karargâh bayrakları ve yerdeki mühimmat (pickups).
// Kumaş dalgası: lygia/generative/gerstnerWave.glsl'den uyarlandı — Patricio Gonzalez Vivo, Prosperity Public License 3.0.0 (yalnız ticari olmayan)
//   Contributor: Patricio Gonzalez Vivo (patriciogonzalezvivo.com) · Source Code: https://github.com/patriciogonzalezvivo/lygia
//   Değişiklik: dalga düşey kumaş düzlemine taşındı, genlik direkten uca büyüyor, hız parametreli, sarkma ve rüzgâr yönü eklendi.
// lineSDF: lygia/sdf/lineSDF.glsl — Inigo Quilez. aastep: Matt DesLauriers (MIT). Amblem tasarımları ve kalan kod bu proje için yazıldı.
import * as THREE from 'three';
import type { FactionId, MapData, SimEvent, SimView, TerrainView } from '../../core/types';
import { FACTION } from '../../core/defs';
import { toWorld } from '../../core/layout';
import { env, type FrameCtx, type RenderModule } from '../shared/env';
import { GeoBuilder } from '../shared/geo';
import { applyWorldFx, uberMaterial } from '../shared/worldfx';
import { bagGeo } from './parts';

const MAX_FLAG = 40, MAX_PICK = 96, FID: FactionId[] = ['west', 'east', 'rebel'];
const FW = 2.7, FH = 1.7, POLE = 7.2;

const FLAG_VERT = /* glsl */`
uniform float uFlagA; attribute vec4 aFlag; // grup (-1 tarafsız), yükseklik, tohum, dalga gücü
flat varying vec2 vFl; varying vec2 vUvF; varying float vFold; vec3 gP, gN;
vec3 kuGerst(vec2 uv, vec2 dir, float steep, float wl, float sp, inout vec3 T, inout vec3 B){ // lygia gerstnerWave uyarlaması
  float k = 6.28318 / wl; vec2 d = normalize(dir); float f = k * dot(d, uv) - sp, a = steep / k;
  T += vec3(-d.x * d.x * (steep * sin(f)), d.x * (steep * cos(f)), -d.x * d.y * (steep * sin(f)));
  B += vec3(-d.x * d.y * (steep * sin(f)), d.y * (steep * cos(f)), -d.y * d.y * (steep * sin(f)));
  return vec3(d.x * (a * cos(f)), a * sin(f), d.y * (a * cos(f)));
}
void kuFlag(vec2 uv){
  float u = uv.x, st = clamp(.35 + uWind.z * .9, .3, 1.15) * aFlag.w, t = uTime * (1.4 + uWind.z * 2.2) + aFlag.z * 30.; vec2 q = vec2(u * ${FW.toFixed(1)}, (uv.y - 1.) * ${FH.toFixed(1)});
  float am = pow(u, .7) * st; vec3 T = vec3(1., 0., 0.), B = vec3(0., 0., 1.), w = vec3(0.);
  w += kuGerst(q, vec2(1., .22), .52 * am, 1.9, t * 3.1, T, B); w += kuGerst(q, vec2(1., -.45), .30 * am, 1.05, t * 4.3 + 1.7, T, B); w += kuGerst(q, vec2(.6, 1.), .14 * am, .7, t * 5.1, T, B);
  float sag = (1.15 - min(st, 1.1)) * u * u; // zayıf rüzgârda uç düşer
  vec3 p = vec3(q.x * (1. - .25 * sag) + w.x, q.y - sag * 1.1 + w.z, w.y);
  vec3 n = normalize(cross(vec3(T.x, T.z, T.y), vec3(B.x, B.z, B.y))); vFold = w.y;
  float a = uFlagA + sin(uTime * .37 + aFlag.z * 9.) * .16, c = cos(a), s = sin(a);
  gP = vec3(c * p.x - s * p.z, p.y + mix(2.35, ${(POLE - 0.25).toFixed(2)}, aFlag.y), s * p.x + c * p.z); gN = vec3(c * n.x - s * n.z, n.y, s * n.x + c * n.z);
  vFl = aFlag.xz; vUvF = uv;
}`;
const FLAG_FRAG = /* glsl */`
flat varying vec2 vFl; varying vec2 vUvF; varying float vFold; uniform vec3 uFC[3]; uniform vec3 uFD[3];
float kuAa(float th, float v){ float w = .7 * length(vec2(dFdx(v), dFdy(v))); return smoothstep(th - w, th + w, v); }
float kuIn(float d){ return 1. - kuAa(0., d); }
float kuSeg(vec2 p, vec2 a, vec2 b){ vec2 ba = b - a, pa = p - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - h * ba); } // lineSDF — Inigo Quilez (lygia)
/** Özgün geometrik amblemler: x: koyu, y: açık, z: köz */
vec3 kuEmblem(int f, vec2 p){
  if (f == 0) { // Meridyen: pusula halkası + dört uçlu iğne + çapraz meridyen çizgisi
    float r = length(p), ring = abs(r - .52) - .055, st = pow(abs(p.x), .62) + pow(abs(p.y), .62) - .72; vec2 q = mat2(.7071, -.7071, .7071, .7071) * p; float di = abs(q.x) - .035;
    return vec3(max(kuIn(ring), kuIn(max(di, r - .86)) * step(.0, r - .3)), kuIn(st), 0.);
  }
  if (f == 1) { // Voskar: üst üste üç şerit şevron
    float d = 1e3; for (int i = 0; i < 3; i++) { vec2 q = vec2(abs(p.x), p.y - .42 + float(i) * .42); d = min(d, max(abs(q.y + q.x * .62) - .105, q.x - .74 + float(i) * .16)); } return vec3(kuIn(d), 0., 0.);
  }
  float o, tri = max(abs(p.x) * .866 + (-p.y) * .5 - .4, p.y - .42); // Kül Ağı: ters üçgen + köz
  float outl = abs(tri + .07) - .06, em = length(p - vec2(0., .06)) - .15; o = max(abs(p.x + .02) - .03, abs(p.y + .98) - .22); return vec3(max(kuIn(outl), kuIn(o)), 0., kuIn(em));
}`;
const FLAG_COLOR = /* glsl */`{
  int f = int(vFl.x + .5); vec2 uv = vUvF; float weave = .94 + .06 * sin(uv.x * 420.) * sin(uv.y * 260.);
  float tn = texture2D(uNoise, vec2(uv.y * .35 + vFl.y, uv.x * .08)).g; if (uv.x > .93 + (tn - .5) * .16) discard; if (texture2D(uNoise, uv * .17 + vFl.y).b < .045 && uv.x > .35) discard; // yırtık uç, delikler
  vec3 c; if (vFl.x < -.5) c = vec3(.50, .48, .43) * (.9 + .2 * tn);
  else {
    c = uFC[f] * .86; vec2 p = (uv - vec2(.54, .5)) * vec2(${(FW / FH).toFixed(3)}, 1.) * 2.35; vec3 e = kuEmblem(f, p);
    c = mix(c, uFD[f] * .55, 1. - kuAa(.13, uv.x)); c = mix(c, vec3(.86, .82, .70), (1. - kuAa(.155, uv.x)) * kuAa(.13, uv.x));
    c = mix(c, uFD[f] * .5, e.x); c = mix(c, vec3(.93, .90, .80), e.y); c = mix(c, vec3(1., .26, .05), e.z); kulEmis = e.z * .35;
  }
  diffuseColor.rgb *= c * weave * (1. + clamp(vFold, -.3, .3) * 1.1); kulRough = .92; kulMetal = 0.;
}`;

interface FlagState { f: number; h: number }

export class FlagsRenderer implements RenderModule {
  private root = new THREE.Group(); private flags = new THREE.Group(); private cloth!: THREE.InstancedMesh; private aFlag!: THREE.InstancedBufferAttribute; private base!: THREE.InstancedMesh; private pole!: THREE.InstancedMesh; private pick!: THREE.InstancedMesh; private rock!: THREE.InstancedMesh; private cdepth!: THREE.Material;
  private st: FlagState[] = []; private pickSig = -1; private seatDirty = true; private terrain!: TerrainView; private hqN = 0; private dirU = { value: 0 }; private side = 0; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s1 = new THREE.Vector3(1, 1, 1); private s2 = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0);

  init(scene: THREE.Scene, _map: MapData, sim: SimView): void {
    this.terrain = sim.terrain; const uC = { value: FID.map(f => new THREE.Color(FACTION[f].color)) }, uD = { value: FID.map(f => new THREE.Color(FACTION[f].dark)) };
    const g = new THREE.PlaneGeometry(1, 1, 20, 8); this.aFlag = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FLAG * 4), 4); this.aFlag.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aFlag', this.aFlag);
    const mat = applyWorldFx(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.92 }), { grime: 0.45, objectNoise: true, vertPars: FLAG_VERT, vertMain: 'transformed = gP;', fragPars: FLAG_FRAG, fragColor: FLAG_COLOR, uniforms: { uFC: uC, uFD: uD, uFlagA: this.dirU }, key: 'forts-flag' });
    const b0 = mat.onBeforeCompile; mat.onBeforeCompile = (sh, r) => { b0.call(mat, sh, r); sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', 'kuFlag(uv);\n#include <beginnormal_vertex>\nobjectNormal = gN;'); };
    const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    depth.onBeforeCompile = sh => { sh.uniforms.uTime = env.uTime; sh.uniforms.uWind = env.uWind; sh.uniforms.uFlagA = this.dirU; sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime; uniform vec3 uWind;\n${FLAG_VERT}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nkuFlag(uv); transformed = gP;'); };
    depth.customProgramCacheKey = () => 'kul-flag-depth'; this.cdepth = depth;
    this.cloth = this.inst(g, mat, MAX_FLAG, 'flag-cloth'); this.cloth.customDepthMaterial = depth; const um = uberMaterial({ grime: 0.7 });
    this.base = this.inst(this.baseGeo(true), um, MAX_FLAG, 'flag-base'); this.pole = this.inst(this.baseGeo(false), um, 8, 'hq-pole'); this.flags.add(this.cloth, this.base, this.pole);
    this.pick = this.inst(this.ammoGeo(), um, MAX_PICK, 'pickup-ammo'); this.rock = this.inst(this.rocketGeo(), um, MAX_PICK, 'pickup-rocket'); this.root.add(this.flags, this.pick, this.rock); this.root.name = 'FlagsRenderer'; scene.add(this.root);
    this.st = sim.points.map(p => ({ f: this.want(p.owner, p.capturing, sim), h: p.owner >= 0 ? 1 : 0.2 }));
  }
  private inst(g: THREE.BufferGeometry, m: THREE.Material, n: number, name: string): THREE.InstancedMesh { const i = new THREE.InstancedMesh(g, m, n); i.count = 0; i.castShadow = i.receiveShadow = true; i.frustumCulled = false; i.name = name; return i; }
  private baseGeo(full: boolean): THREE.BufferGeometry {
    const g = new GeoBuilder(), wood = 0x7a6547; g.cyl(0.05, 0.085, POLE, 7, 0, POLE / 2, 0, { c: 0x8d8a7e, metal: 0.35, rough: 0.5 }); g.ball(0.12, 1, 0, POLE + 0.06, 0, { c: 0xb59a52, metal: 0.6, rough: 0.35 }); g.cyl(0.02, 0.02, 0.4, 5, 0.1, 1.15, 0, { c: 0x2b2b2a }); g.beam([0.09, 1.1, 0], [0.06, POLE - 0.1, 0], 0.012, 3, { c: 0xcfc6a8 });
    if (!full) { g.cyl(0.3, 0.38, 0.3, 9, 0, 0.12, 0, { c: 0x8c8a82 }); return g.build(); }
    g.cyl(0.95, 1.25, 0.24, 11, 0, 0.04, 0, { c: 0x67583f, jitter: 0.05 }); for (let i = 0; i < 9; i++) { const l = i < 6 ? 0 : 1, a = l ? (i - 6) / 3 * 6.28 + 0.5 : i / 6 * 6.28; g.add(bagGeo(i), Math.cos(a) * (0.62 - l * 0.22), 0.12 + l * 0.22, Math.sin(a) * (0.62 - l * 0.22), { ry: -a - Math.PI / 2, sx: 0.68, sy: 0.25, sz: 0.4, c: new THREE.Color(0xb3a27a).multiplyScalar(0.85 + (i % 3) * 0.12), shade: 0.3, rough: 0.96 }); }
    g.beam([1.0, 0, 0.75], [1.0, 1.7, 0.75], 0.045, 5, { c: wood }); g.extrude([[-0.62, -0.17], [0.42, -0.17], [0.66, 0], [0.42, 0.17], [-0.62, 0.17]], 0.05, 1.02, 1.45, 0.78, { ry: -0.5, c: 0x9a8560 }); g.extrude([[-0.5, -0.14], [0.45, -0.14], [0.45, 0.14], [-0.5, 0.14], [-0.68, 0]], 0.05, 0.98, 1.06, 0.72, { ry: 0.55, c: 0x86724f }); g.box(0.5, 0.05, 0.06, 1.0, 1.46, 0.81, { ry: -0.5, c: 0x2c281f }); g.box(0.4, 0.05, 0.06, 0.96, 1.06, 0.75, { ry: 0.55, c: 0x2c281f });
    g.box(0.62, 0.34, 0.42, -0.95, 0.2, 0.7, { ry: 0.5, c: 0x6a6848, shade: 0.3 }); g.box(0.65, 0.05, 0.45, -0.95, 0.38, 0.7, { ry: 0.5, c: 0x54533a }); return g.build();
  }
  private ammoGeo(): THREE.BufferGeometry {
    const g = new GeoBuilder(); g.box(0.52, 0.24, 0.34, 0, 0.12, 0, { c: 0x5e6340, shade: 0.3 }); g.box(0.46, 0.03, 0.28, 0, 0.235, 0, { c: 0x1b1a15 }); g.box(0.52, 0.03, 0.32, -0.02, 0.36, -0.26, { rx: -1.05, c: 0x6d724b }); g.box(0.2, 0.1, 0.345, 0, 0.13, 0, { c: 0xe0b548, emis: 0.06 });
    for (let i = 0; i < 4; i++) g.box(0.055, 0.17, 0.12, -0.16 + i * 0.105, 0.28, 0.02 + (i % 2) * 0.05, { rx: 0.2, c: 0x2a2c2d, metal: 0.4, rough: 0.5 }); for (let i = 0; i < 3; i++) g.box(0.06, 0.05, 0.2, 0.34 + i * 0.07, 0.03 + (i === 1 ? 0.045 : 0), 0.1 - i * 0.12, { ry: 0.6 + i * 0.8, c: 0x2e3031, metal: 0.4, rough: 0.5 }); for (let i = 0; i < 4; i++) g.cyl(0.014, 0.014, 0.1, 5, -0.32 - (i % 2) * 0.07, 0.02, -0.05 + i * 0.07, { rz: Math.PI / 2, ry: i, c: 0xc79a3c, metal: 0.8, rough: 0.3 }); return g.build();
  }
  private rocketGeo(): THREE.BufferGeometry {
    const g = new GeoBuilder(); for (let i = 0; i < 3; i++) { g.push(0.05 * i, 0.08 + (i === 2 ? 0.13 : 0), (i === 2 ? 0 : i ? 0.1 : -0.1) - 0.42, 0.12 * (i - 1)); g.cyl(0.05, 0.05, 0.62, 7, 0, 0, 0, { rz: Math.PI / 2, c: 0x5b5f3c }); g.cyl(0.085, 0.06, 0.16, 7, 0.38, 0, 0, { rz: -Math.PI / 2, c: 0x4b4f33 }); g.cyl(0, 0.085, 0.2, 7, 0.56, 0, 0, { rz: -Math.PI / 2, c: 0x4b4f33 }); g.cyl(0.055, 0.055, 0.05, 7, 0.12, 0, 0, { rz: Math.PI / 2, c: 0xe0b548 }); g.pop(); } return g.build();
  }
  private want(owner: number, cap: number, sim: SimView): number { const p = owner >= 0 ? owner : cap; return p >= 0 && sim.players[p] ? FID.indexOf(sim.players[p].faction) : -1; }
  private put(i: THREE.InstancedMesh, k: number, x: number, y: number, z: number, yaw = 0, s = 1): void { this.q.setFromAxisAngle(this.up, -yaw); i.setMatrixAt(k, this.m.compose(this.p.set(x, y, z), this.q, this.s2.set(s, s, s))); }

  update(ctx: FrameCtx): void {
    const sim = ctx.sim; this.flags.visible = !ctx.underground; this.picks(ctx); if (ctx.underground) return;
    this.face(ctx); const pts = sim.points, n = Math.min(pts.length, MAX_FLAG - 8), T = this.terrain, A = this.aFlag; let k = 0;
    for (let i = 0; i < n; i++) {
      const p = pts[i], s = this.st[i] ??= { f: -1, h: 0.2 }, w = this.want(p.owner, p.capturing, sim), tgt = w < 0 ? 0.2 : p.owner >= 0 ? 0.12 + 0.88 * Math.min(1, p.progress / 0.98) : 0.12 + 0.88 * p.progress;
      if (w !== s.f) { s.h -= ctx.dt * 1.1; if (s.h <= 0.02) { s.h = 0.02; s.f = w; } } else s.h += Math.sign(tgt - s.h) * Math.min(Math.abs(tgt - s.h), ctx.dt * 0.55);
      A.setXYZW(k, s.f, s.h, (i * 0.618) % 1, p.contested ? 1.15 : 1); if (this.seatDirty) { const y = T.heightAt(p.x, p.z); this.put(this.cloth, k, p.x, y, p.z); this.put(this.base, i, p.x, y, p.z, 0.8 + i * 1.7); } k++;
    }
    let h = 0; for (let i = 0; i < sim.structures.length && h < 8; i++) { // karargâh bayrakları
      const s = sim.structures[i]; if (s.type !== 'hq' || !s.alive || !(ctx.reveal || sim.structureVisible(ctx.viewer, s))) continue;
      const w = toWorld(s.x, s.z, s.yaw, 4.7, 0.9), y = T.heightAt(s.x, s.z) + 0.12; this.put(this.cloth, k, w.x, y, w.z); this.put(this.pole, h++, w.x, y, w.z); A.setXYZW(k++, s.faction ? FID.indexOf(s.faction) : -1, Math.max(0.05, 1 - s.damage * 0.6), s.seed, 1);
    }
    if (h || this.hqN || this.seatDirty) { this.cloth.instanceMatrix.needsUpdate = this.pole.instanceMatrix.needsUpdate = true; if (this.seatDirty) this.base.instanceMatrix.needsUpdate = true; } this.hqN = h; this.seatDirty = false; this.cloth.count = k; this.base.count = n; this.pole.count = h; A.needsUpdate = true;
  }
  /** Okunurluk: kumaş rüzgârla savrulur ama kameraya hiçbir zaman tam yandan dönmez (sahiplik uzaktan seçilsin). Taraf, histerezisle değişir. */
  private face(ctx: FrameCtx): void {
    const c = ctx.camera.position, w = env.uWind.value, v = Math.atan2(ctx.focus.z - c.z, ctx.focus.x - c.x), r = Math.atan2(w.y, w.x) - v, sn = Math.sin(r), first = this.side === 0; if (first || (sn * this.side < 0 && Math.abs(sn) > 0.18)) this.side = sn < 0 ? -1 : 1;
    const to = v + Math.atan2(this.side * Math.max(0.8, Math.abs(sn)), Math.cos(r) * 0.6); let d = to - this.dirU.value; d -= Math.round(d / 6.28318) * 6.28318; this.dirU.value += d * (first ? 1 : 1 - Math.exp(-ctx.dt * 2.5));
  }
  private picks(ctx: FrameCtx): void {
    const P = ctx.sim.pickups, lay = ctx.underground ? 1 : 0, fog = ctx.reveal ? null : ctx.sim.fog(ctx.viewer), N = ctx.sim.map.size; let sig = lay + 7; const ok = (i: number) => { const p = P[i]; return p.alive && p.layer === lay && (!fog || fog[(p.z | 0) * N + (p.x | 0)] === 2); };
    for (let i = 0; i < P.length; i++) if (ok(i)) sig = (Math.imul(sig, 31) + P[i].id * 4 + (P[i].rockets > 0 ? 2 : 0) + (P[i].ammo > 0 ? 1 : 0)) | 0; if (sig === this.pickSig) return; this.pickSig = sig;
    let a = 0, r = 0; for (let i = 0; i < P.length; i++) if (ok(i)) { const p = P[i], yaw = p.id * 2.399; if ((p.ammo > 0 || p.rockets <= 0) && a < MAX_PICK) this.put(this.pick, a++, p.x, p.y, p.z, yaw, 1.2); if (p.rockets > 0 && r < MAX_PICK) this.put(this.rock, r++, p.x, p.y, p.z, yaw, 1.2); }
    this.pick.count = a; this.rock.count = r; this.pick.visible = a > 0; this.rock.visible = r > 0; this.pick.instanceMatrix.needsUpdate = this.rock.instanceMatrix.needsUpdate = true;
  }
  onEvent(e: SimEvent): void { if ((e.t === 'terrain' && !e.tunnel) || e.t === 'crater') this.seatDirty = true; }
  dispose(): void { this.root.removeFromParent(); for (const i of [this.cloth, this.base, this.pole, this.pick, this.rock]) { i.geometry.dispose(); (i.material as THREE.Material).dispose(); i.dispose(); } this.cdepth.dispose(); }
}
