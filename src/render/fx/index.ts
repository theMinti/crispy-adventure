import * as THREE from 'three';
import { env, type FrameCtx, type Quality, type RenderModule } from '../shared/env';
import { TICK, VEHICLE, WEAPON } from '../../core/defs';
import { TUNNEL_Y } from '../../core/layout';
import { Surface, type MapData, type SimEvent, type SimView, type Unit, type VehicleType, type WeaponId } from '../../core/types';
import { PuffAtlas } from './bake';
import { Pool } from './pool';
import { CHUNK_FRAG, CHUNK_VERT, DECAL_FRAG, DECAL_VERT, GLOW_FRAG, GLOW_VERT, PUFF_FRAG, PUFF_VERT } from './shaders';

type C3 = readonly [number, number, number];
const lin = (h: number): C3 => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const mixC = (o: number[], a: C3, b: C3, t: number): number[] => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; };
const cl = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;

const DUST: Record<number, C3> = {
  [Surface.Grass]: lin(0x9a8762), [Surface.Dirt]: lin(0xa58b62), [Surface.Mud]: lin(0x6f5c43), [Surface.Road]: lin(0xa09c92), [Surface.Concrete]: lin(0xaaa79e), [Surface.Sand]: lin(0xcdb27e),
  [Surface.Water]: lin(0xd5dfe2), [Surface.Field]: lin(0x9c8259), [Surface.Rubble]: lin(0xa39d92), [Surface.Floor]: lin(0xa8a298),
};
const SOIL: Record<number, C3> = {
  [Surface.Grass]: lin(0x4d3d2a), [Surface.Dirt]: lin(0x5b4831), [Surface.Mud]: lin(0x3c3022), [Surface.Road]: lin(0x55534e), [Surface.Concrete]: lin(0x77746c), [Surface.Sand]: lin(0x9b8354),
  [Surface.Water]: lin(0xc4d4da), [Surface.Field]: lin(0x57442e), [Surface.Rubble]: lin(0x6e6960), [Surface.Floor]: lin(0x6e685e),
};
const SOOT: C3 = [0.021, 0.019, 0.017], SMOKE: C3 = [0.15, 0.127, 0.1], WHITE: C3 = [0.72, 0.74, 0.75], PLASTER = lin(0xb9b1a2), SNOW: C3 = [0.78, 0.82, 0.88], BLOOD = lin(0x3a1512), WOODC = lin(0x9a7a50), EXHAUST: C3 = [0.07, 0.068, 0.066];
const FIRE: C3 = [1, 0.42, 0.11], HOT: C3 = [1, 0.66, 0.31], MUZ: C3 = [1, 0.58, 0.2], METAL = lin(0x2e2c29);
const TRACER: Record<string, C3> = { west: [1, 0.55, 0.22], east: [0.55, 1, 0.42], rebel: [1, 0.34, 0.16] };

/** Duman puf biçemleri (kare başı tahsis olmasın diye sabit nesneler) */
interface Style { kind?: number; drag: number; rise: number; op: number; cool?: number; wind: number; turb: number; grow: number; fade?: number; leak?: boolean; loop?: boolean; bias?: number; spin?: number; low?: boolean; /** 0.4 keskin … 1.4 tül gibi */ soft?: number }
const S = {
  fire: { drag: 6, rise: 1.3, op: 0.95, cool: 0.4, wind: 0.5, turb: 0.8, grow: 0.14, leak: true, spin: 1.1, bias: 0.3 },
  cap: { drag: 1.15, rise: 0.9, op: 0.95, cool: 0.9, wind: 0.6, turb: 1.1, grow: 0.7, leak: true, spin: 0.9, bias: 0.2 },
  stem: { drag: 0.9, rise: 0.7, op: 0.92, cool: 0.7, wind: 0.5, turb: 0.8, grow: 1.1, fade: 0.1, leak: true, spin: 0.7, bias: 0.4, soft: 0.8 },
  jet: { drag: 0.95, rise: -10.4, op: 0.92, wind: 0.1, turb: 0.15, grow: 0.3, spin: 0, bias: 0.8 },
  finger: { drag: 2.2, rise: -0.6, op: 0.7, cool: 0.16, wind: 0.5, turb: 0.35, grow: 0.3, spin: 0.6, low: true },
  ring: { drag: 4.2, rise: 0.18, op: 0.55, wind: 0.35, turb: 0.4, grow: 0.45, spin: 0.5, soft: 1.3 },
  linger: { drag: 1.7, rise: 0.55, op: 0.5, wind: 0.85, turb: 1.3, grow: 1.3, fade: 0.35, spin: 0.35, low: true, soft: 1.2 },
  screen: { drag: 1.0, rise: 0.02, op: 0.96, wind: 0.05, turb: 0.55, grow: 1.5, fade: 0.5, loop: true, spin: 0.3, soft: 0.9 },
  dust: { drag: 2.4, rise: 0.3, op: 0.5, wind: 0.6, turb: 0.5, grow: 0.7, fade: 0.05, spin: 0.5, low: true, soft: 1.2 },
  small: { drag: 5, rise: 0.25, op: 0.6, wind: 0.5, turb: 0.25, grow: 0.16, spin: 0.7, low: true, soft: 1 },
  splash: { drag: 0.8, rise: -11, op: 0.75, wind: 0.1, turb: 0.1, grow: 0.25, spin: 0 },
  column: { drag: 0.9, rise: 3.1, op: 0.9, cool: 0.26, wind: 0.62, turb: 1.1, grow: 3.6, fade: 0.2, spin: 0.35, soft: 0.8 },
  exhaust: { drag: 2, rise: 0.8, op: 0.3, wind: 0.9, turb: 0.4, grow: 0.5, spin: 0.6, low: true, soft: 1.1 },
  trail: { drag: 3, rise: 0.12, op: 0.62, cool: 0.07, wind: 0.6, turb: 0.55, grow: 0.7, spin: 0, soft: 1 },
  back: { drag: 3.4, rise: 0.4, op: 0.66, cool: 0.1, wind: 0.6, turb: 0.7, grow: 0.35, spin: 0.7 },
  flame: { kind: 1, drag: 1, rise: 0.5, op: 1, cool: 9, wind: 0.15, turb: 0.15, grow: 0.2, fade: 0.1, leak: true, bias: 0.5 },
  fall: { drag: 1.3, rise: 0.35, op: 0.88, wind: 0.45, turb: 1.2, grow: 1.3, fade: 0.12, spin: 0.35, soft: 1.1 },
} satisfies Record<string, Style>;

const KIND: Record<string, { fire: number; soot: number; dirt: number; spark: number; smoke: number }> = {
  frag: { fire: 0.55, soot: 0.45, dirt: 0.9, spark: 0.7, smoke: 0.7 }, he: { fire: 0.95, soot: 0.55, dirt: 1.25, spark: 0.8, smoke: 1 }, at: { fire: 1.05, soot: 0.85, dirt: 0.55, spark: 1.7, smoke: 0.9 },
  ied: { fire: 0.85, soot: 0.6, dirt: 1.7, spark: 0.7, smoke: 1.2 }, fpv: { fire: 1.15, soot: 0.95, dirt: 0.5, spark: 1.4, smoke: 0.9 }, bomb: { fire: 1.25, soot: 0.75, dirt: 1.3, spark: 1, smoke: 1.2 },
  missile: { fire: 1.45, soot: 0.8, dirt: 1.35, spark: 1.2, smoke: 1.3 }, cookoff: { fire: 1.35, soot: 1, dirt: 0.2, spark: 1.9, smoke: 1.1 },
};
/** namlu alevi: [yıldız yarıçapı, alev boyu, isabet gücü, ışık] */
const FLASH: Partial<Record<WeaponId, [number, number, number, number]>> = {
  rifle_w: [0.4, 0.7, 1, 12], rifle_e: [0.44, 0.75, 1, 12], rifle_r: [0.46, 0.8, 1, 13], smg: [0.34, 0.5, 0.85, 9], lmg: [0.5, 0.95, 1.1, 16], coax: [0.5, 1, 1.1, 16], dmr: [0.55, 1.15, 1.3, 18], hmg: [0.7, 1.5, 1.6, 26], autocannon: [1, 2.5, 2.3, 48],
};
const MAXL = 48, LS = 12, Q: Record<Quality, number> = { low: 0.5, medium: 0.75, high: 1, ultra: 1.2 };
const TC = [0, 0, 0], TD = [0, 0, 0];

export class FxRenderer implements RenderModule {
  /** Ana oyun bağlar: birimin gerçek namlu ucunu verir. */
  muzzle?: (unitId: number, out: THREE.Vector3) => boolean;
  /** Mermi/roket gövdesi + motor alevi. Oyunda ProjectilesRenderer (vehicles) çizdiği için kapalı; tek başına kullanımda aç. */
  drawProjectiles = false;
  /** Balistik için ekran beyazlaması 0..1 */
  flash = 0;
  /** Son işlem için isteğe bağlı ekran bükme kaynakları (sabit 4 nesne; strength=0 → kapalı). r: anlık halka yarıçapı (m) */
  distortion = [0, 1, 2, 3].map(() => ({ x: 0, y: 0, z: 0, r: 0, strength: 0 }));
  /** Güneş/gökyüzü kazancı; sahnedeki DirectionalLight/HemisphereLight otomatik bulunur. */
  sunGain = 1.2; skyGain = 1;

  private scene!: THREE.Scene; private map!: MapData; private sim!: SimView; private now = 0; private q = 1; private quality: Quality = 'high'; private nl = 8;
  private puffs!: Pool; private glows!: Pool; private chunks!: Pool; private decals!: Pool; private meshes: THREE.Mesh[] = []; private atlas!: PuffAtlas;
  private lights: THREE.PointLight[] = []; private L = new Float32Array(MAXL * LS); private order = new Int16Array(8); private score = new Float32Array(8);
  private fires = new Float32Array(40 * 8); private fireN = 0;
  private hgt!: THREE.DataTexture; private hdirty = false; private shakeAcc = 0; private seed = 9187; private V = new THREE.Vector3(); private D = new THREE.Vector3(); private focus = new THREE.Vector3();
  private body!: THREE.InstancedMesh; private bodyM = new THREE.Matrix4(); private bodyQ = new THREE.Quaternion(); private X = new THREE.Vector3(1, 0, 0); private sc = new THREE.Vector3(); private bodyC = new THREE.Color();
  private sun: THREE.DirectionalLight | null = null; private hemi: THREE.HemisphereLight | null = null; private scanT = 0;
  private pid = new Int32Array(256).fill(-1); private pp = new Float32Array(256 * 3); private dist4 = new Float32Array(4 * 4); private di = 0; private layer: 0 | 1 = 0;
  private U = {
    uT: { value: 0 }, uPx: { value: 0.001 }, uHgt: { value: null as THREE.Texture | null }, uA: { value: null as THREE.Texture | null }, uB: { value: null as THREE.Texture | null },
    uSunI: { value: new THREE.Vector3() }, uSkyI: { value: new THREE.Vector3() }, uGndI: { value: new THREE.Vector3() },
    uPL: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uPLc: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) },
    uDepth: { value: null as THREE.Texture | null }, uSoftOn: { value: 0 }, uNF: { value: new THREE.Vector2(1, 600) }, uRes: { value: new THREE.Vector2(1, 1) }, uBlend: { value: 1 },
  };

  // ------------------------------------------------------------------ kurulum
  init(scene: THREE.Scene, map: MapData, sim: SimView): void {
    this.scene = scene; this.map = map; this.sim = sim; this.now = sim.time;
    this.atlas = new PuffAtlas(128); this.U.uA.value = this.atlas.a; this.U.uB.value = this.atlas.b;
    const quad = new THREE.PlaneGeometry(2, 2); quad.deleteAttribute('normal'); quad.deleteAttribute('uv');
    const disc = new THREE.PlaneGeometry(2, 2, 22, 22); disc.deleteAttribute('normal'); disc.deleteAttribute('uv');
    const rock = new THREE.IcosahedronGeometry(1, 0); { const P = rock.attributes.position; for (let i = 0; i < P.count; i++) { const h = Math.sin(P.getX(i) * 12.9 + P.getY(i) * 78.2 + P.getZ(i) * 37.7) * 43758.5; const k = 0.75 + 0.5 * (h - Math.floor(h)); P.setXYZ(i, P.getX(i) * k, P.getY(i) * k, P.getZ(i) * k); } rock.computeVertexNormals(); rock.deleteAttribute('uv'); }
    this.puffs = new Pool(4096, quad); this.glows = new Pool(2048, quad); this.chunks = new Pool(1024, rock); this.decals = new Pool(64, disc);
    const mk = (p: Pool, v: string, f: string, o: THREE.ShaderMaterialParameters, ord: number, name: string) => {
      const m = new THREE.ShaderMaterial({ uniforms: { ...(env as unknown as Record<string, THREE.IUniform>), ...this.U, uData: { value: p.tex } }, vertexShader: v, fragmentShader: f, ...o });
      const mesh = new THREE.Mesh(p.geo, m); mesh.frustumCulled = false; mesh.renderOrder = ord; mesh.name = 'fx-' + name; mesh.matrixAutoUpdate = false; scene.add(mesh); this.meshes.push(mesh); return mesh;
    };
    const pre: THREE.ShaderMaterialParameters = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide };
    const add: THREE.ShaderMaterialParameters = { ...pre, blendDst: THREE.OneFactor, blendDstAlpha: THREE.OneFactor };
    mk(this.decals, DECAL_VERT, DECAL_FRAG, pre, 18, 'decal'); mk(this.chunks, CHUNK_VERT, CHUNK_FRAG, {}, 0, 'chunk');
    const pm = mk(this.puffs, PUFF_VERT, PUFF_FRAG, pre, 20, 'puff'); mk(this.glows, GLOW_VERT, GLOW_FRAG, add, 21, 'glow');
    // renderer init'te verilmiyor: atlas ilk çizimde (ya da prewarm ile önceden) pişirilir
    pm.onBeforeRender = (r) => { if (!this.atlas.baked) this.atlas.bake(r); };
    const bg = new THREE.CylinderGeometry(0.16, 0.5, 1, 6, 1).rotateZ(-Math.PI / 2); this.body = new THREE.InstancedMesh(bg, new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.3, flatShading: true }), 96); this.body.count = 0; this.body.frustumCulled = false; this.body.name = 'fx-proj'; this.body.setColorAt(0, this.bodyC.set(0xffffff)); scene.add(this.body);
    for (let i = 0; i < 8; i++) { const l = new THREE.PointLight(0xffaa66, 0, 10, 2); l.castShadow = false; l.name = 'fx-light' + i; scene.add(l); this.lights.push(l); } this.applyLightCount();
    const n = map.size + 1; this.hgt = new THREE.DataTexture(new Uint16Array(n * n), n, n, THREE.RedFormat, THREE.HalfFloatType); this.hgt.minFilter = this.hgt.magFilter = THREE.LinearFilter; this.U.uHgt.value = this.hgt; this.sampleHeights(0, 0, n - 1, n - 1); this.hgt.needsUpdate = true; this.hdirty = false;
  }
  /** İsteğe bağlı: yükleme ekranında çağır; atlası pişirir. (Çağrılmazsa ilk karede olur.) */
  prewarm(r: THREE.WebGLRenderer): void { this.atlas?.bake(r); }
  /** Yumuşak parçacık için sahne derinliği (yazılmakta olan hedefin dokusu OLMAMALI). null → yalnız arazi yüksekliğiyle yumuşatma. */
  setDepth(tex: THREE.Texture | null, near = 1, far = 600, w = 1, h = 1): void { this.U.uDepth.value = tex; this.U.uSoftOn.value = tex ? 1 : 0; this.U.uNF.value.set(near, far); this.U.uRes.value.set(w, h); }
  setQuality(q: Quality): void { this.quality = q; this.q = Q[q] ?? 1; this.nl = q === 'low' ? 3 : 8; this.U.uBlend.value = q === 'low' ? 0 : 1; this.applyLightCount(); }
  private applyLightCount(): void { this.lights.forEach((l, i) => { l.visible = i < this.nl; }); }
  /** Son çağrıdan beri biriken sarsıntı (0..1+), okuyunca sıfırlanır. */
  consumeShake(): number { const s = this.shakeAcc; this.shakeAcc = 0; return s; }
  /** Zeminde yanan küçük ateş. */
  addFire(x: number, y: number, z: number, dur: number, size = 0.6, layer: 0 | 1 = 0): void { const i = (this.fireN++ % 40) * 8, f = this.fires; f[i] = x; f[i + 1] = y; f[i + 2] = z; f[i + 3] = this.now; f[i + 4] = dur; f[i + 5] = size; f[i + 6] = layer; f[i + 7] = this.r(); }
  get stats(): { puffs: number; glows: number; chunks: number; decals: number } { return { puffs: this.puffs.drawn, glows: this.glows.drawn, chunks: this.chunks.drawn, decals: this.decals.drawn }; }

  private sampleHeights(x0: number, z0: number, x1: number, z1: number): void {
    const N = this.map.size, n = N + 1, d = this.hgt.image.data as unknown as Uint16Array, t = this.sim.terrain; x0 = cl(x0 | 0, 0, N); x1 = cl(Math.ceil(x1), 0, N); z0 = cl(z0 | 0, 0, N); z1 = cl(Math.ceil(z1), 0, N);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) d[j * n + i] = THREE.DataUtils.toHalfFloat(t.heightAt(i, j)); this.hdirty = true;
  }

  // ------------------------------------------------------------------ yayıcılar
  private r(): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  private rr(a: number, b: number): number { return a + (b - a) * this.r(); }
  private n(v: number): number { v *= this.q; const f = Math.floor(v); return f + (this.r() < v - f ? 1 : 0); }
  private gy(x: number, z: number, layer = this.layer): number { return this.sim.terrain.heightAt(x, z) + (layer === 1 ? TUNNEL_Y : 0); }
  private puff(st: Style, t0: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, c: readonly number[], shade = 1, heat = 0, op = 1, ax = 0, ay = 0, az = 0, stretch = 0): void {
    const p = this.puffs; if (st.low && p.fill > 0.78) return; const o = p.alloc(t0, life); if (o < 0) return; const d = p.data, b = this.rr(0.88, 1.12);
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = t0; d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = life; d[o + 8] = s0; d[o + 9] = s1; d[o + 10] = st.drag; d[o + 11] = st.rise;
    d[o + 12] = c[0] * b; d[o + 13] = c[1] * b; d[o + 14] = c[2] * b; d[o + 15] = st.op * op; d[o + 16] = this.r() * 6.283; d[o + 17] = (this.r() - 0.5) * 2 * (st.spin ?? 0); d[o + 18] = heat; d[o + 19] = st.cool ?? 0.3;
    d[o + 20] = ax; d[o + 21] = ay; d[o + 22] = az; d[o + 23] = stretch; d[o + 24] = st.wind; d[o + 25] = st.turb; d[o + 26] = shade; d[o + 27] = (st.kind ?? 0) | ((this.r() * 8 | 0) << 4) | (st.loop ? 128 : 0) | (st.leak ? 256 : 0);
    d[o + 28] = st.grow; d[o + 29] = st.fade ?? 0; d[o + 30] = Math.round((st.soft ?? 0.6) * 10) + (st.bias ?? 0); d[o + 31] = this.layer;
  }
  /** kind: 0 parıltı 1 kıvılcım 2 izli 3 yıldız 4 yönlü alev 5 kor */
  private glow(kind: number, t0: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, a: number, b: number, drag: number, rise: number, c: C3, I: number, ax = 0, ay = 0, az = 0, extra = 0, turb = 0, leak = false): void {
    const p = this.glows; if (kind === 1 && p.fill > 0.85) return; const o = p.alloc(t0, life); if (o < 0) return; const d = p.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = t0; d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = life; d[o + 8] = a; d[o + 9] = b; d[o + 10] = drag; d[o + 11] = rise; d[o + 12] = c[0]; d[o + 13] = c[1]; d[o + 14] = c[2]; d[o + 15] = I;
    d[o + 16] = this.r() * 6.283; d[o + 17] = 0; d[o + 18] = extra; d[o + 19] = 0; d[o + 20] = ax; d[o + 21] = ay; d[o + 22] = az; d[o + 23] = 0; d[o + 24] = 0.3; d[o + 25] = turb; d[o + 26] = 1; d[o + 27] = kind | (leak ? 256 : 0); d[o + 28] = 0.04; d[o + 29] = 0; d[o + 30] = 0; d[o + 31] = this.layer;
  }
  private spark(t0: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, w = 0.035, I = 5, len = 0.05): void { this.glow(1, t0, x, y, z, vx, vy, vz, life, w, len, 1.1, -8.9, FIRE, I); }
  private chunk(t0: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, sx: number, sy: number, sz: number, c: readonly number[], rest = 2.5, heat = 0): void {
    const p = this.chunks; let g = this.gy(x, z), T = this.fallT(y - g, vy); g = this.gy(x + vx * T, z + vz * T); T = this.fallT(y - g, vy); const water = this.layer === 0 && this.sim.terrain.surfaceAt(x + vx * T, z + vz * T) === Surface.Water, vi = Math.abs(vy - 9.8 * T) * 0.28, T2 = vi / 4.9;
    const life = water ? T : T + T2 + rest * this.rr(0.7, 1.3), o = p.alloc(t0, life); if (o < 0) return; const d = p.data, b = this.rr(0.75, 1.2);
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = t0; d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = life; d[o + 8] = sx; d[o + 9] = sy; d[o + 10] = sz; d[o + 11] = 0; d[o + 12] = c[0] * b; d[o + 13] = c[1] * b; d[o + 14] = c[2] * b; d[o + 15] = 1;
    d[o + 16] = this.r() * 6.283; d[o + 17] = this.rr(-14, 14); d[o + 18] = heat; d[o + 19] = 0.7; d[o + 20] = g + Math.min(sx, sy, sz) * 0.6; d[o + 21] = T; d[o + 22] = T2; d[o + 23] = vi; d[o + 24] = 0; d[o + 25] = 0; d[o + 26] = 1; d[o + 27] = 0; d[o + 28] = 1; d[o + 29] = 0; d[o + 30] = 0; d[o + 31] = this.layer;
  }
  private fallT(h: number, vy: number): number { return (vy + Math.sqrt(Math.max(0, vy * vy + 19.6 * Math.max(0, h)))) / 9.8; }
  /** kind: 0 toz halkası 1 zemin parıltısı (additif) 2 toz tabakası */
  private decal(kind: number, t0: number, x: number, z: number, life: number, r0: number, r1: number, grow: number, c: readonly number[], a: number, leak = false): void {
    const o = this.decals.alloc(t0, life); if (o < 0) return; const d = this.decals.data; d.fill(0, o, o + 32); d[o] = x; d[o + 1] = this.gy(x, z); d[o + 2] = z; d[o + 3] = t0; d[o + 7] = life; d[o + 8] = r0; d[o + 9] = r1; d[o + 12] = c[0]; d[o + 13] = c[1]; d[o + 14] = c[2]; d[o + 15] = a; d[o + 27] = kind | (leak ? 256 : 0); d[o + 28] = grow; d[o + 31] = this.layer;
  }
  private light(t0: number, x: number, y: number, z: number, I: number, range: number, life: number, pri: number, c: C3 = HOT): void {
    const L = this.L; let bi = 0, bs = Infinity; for (let i = 0; i < MAXL; i++) { const o = i * LS, dead = L[o] + L[o + 1] <= this.now, s = dead ? -1 : L[o + 2]; if (s < bs) { bs = s; bi = o; if (dead) break; } } if (bs > pri) return;
    L[bi] = t0; L[bi + 1] = life; L[bi + 2] = pri; L[bi + 3] = x; L[bi + 4] = y; L[bi + 5] = z; L[bi + 6] = c[0]; L[bi + 7] = c[1]; L[bi + 8] = c[2]; L[bi + 9] = I; L[bi + 10] = range; L[bi + 11] = this.layer;
  }
  private dustAt(x: number, z: number, o: number[]): number[] { const s = this.layer ? Surface.Dirt : this.sim.terrain.surfaceAt(x, z); mixC(o, DUST[s] ?? DUST[Surface.Dirt], SNOW, s === Surface.Water ? 0 : env.uSnow.value * 0.75); const w = 1 - 0.45 * env.uWet.value; if (s !== Surface.Water) { o[0] *= w; o[1] *= w; o[2] *= w; } return o; }
  private soilAt(surf: number, o: number[]): number[] { return mixC(o, SOIL[surf] ?? SOIL[Surface.Dirt], SNOW, surf === Surface.Water ? 0 : env.uSnow.value * 0.07); }
  private near(x: number, z: number, m = 0): boolean { const r = this.rad + m, dx = x - this.focus.x, dz = z - this.focus.z; return dx * dx + dz * dz < r * r; }
  private rad = 80;

  // ------------------------------------------------------------------ reçeteler
  private explode(kind: string, size: number, x: number, y: number, z: number, surf: number, layer: 0 | 1, t: number): void {
    this.layer = layer; const K = KIND[kind] ?? KIND.he, s = cl(size || 1, 0.4, 10.5), R = 0.45 + 1.02 * Math.pow(s, 0.96), sun = env.uSunDir.value, g = this.gy(x, z), h = y - g, air = h > 1.2 + R * 0.35, water = surf === Surface.Water && !air, grand = s >= 6.2 && !layer; const y0 = Math.max(y, g + 0.15);
    const dust = this.dustAt(x, z, TC), soil = this.soilAt(surf, TD), fk = K.fire * (water ? 0.45 : 1), dk = air ? 0.12 : K.dirt * (layer ? 0.6 : 1), cool = 0.13 + 0.042 * s, soot = [0, 0, 0]; mixC(soot, soil as unknown as C3, SOOT, cl(0.35 + 0.65 * K.soot, 0, 1)); const far = !this.near(x, z, 30 + R * 4), lod = far ? 0.35 : 1;
    // 1) parlama
    this.glow(0, t, x, y0 + R * 0.35, z, 0, 0, 0, 0.1 + 0.014 * s, R * 0.8, R * 1.45, 0, 0, HOT, 1.05 * fk, 0, 0, 0, 0, 0, true);
    this.glow(3, t, x, y0 + R * 0.25, z, 0, 0, 0, 0.07 + 0.006 * s, R * 1.05, R * 1.3, 0, 0, HOT, 1.1 * fk, 0, 0, 0, 5 + (this.r() * 4 | 0), 0, true);
    if (!air) this.decal(1, t, x, z, 0.3 + 0.09 * s, R * 1.9, R * 2.8, 0.05, FIRE, 0.5 * fk, true);
    this.light(t, x, y0 + R * 0.6, z, 30 * Math.pow(s, 1.25) * fk, 7 + 5 * s, 0.22 + 0.1 * s, 40 + s * 10);
    if (!air) this.decal(0, t, x, z, 0.4 + 0.085 * s, R * 0.4, R * 2.3, 0.14 + 0.026 * s, dust, 0.42);
    { const o = (this.di++ & 3) * 4; if (s > 2.4) { this.dist4[o] = t; this.dist4[o + 1] = R; this.dist4[o + 2] = 0.35 + 0.06 * s; const D = this.distortion[(this.di - 1) & 3]; D.x = x; D.y = y0; D.z = z; } }
    // 2) ateş topu → aynı puflar soğuyup kurum dumanına döner
    let n = Math.min(54, this.n((6 + 4.2 * s) * (0.6 + 0.4 * fk) * lod)); const k = 7.5 / Math.pow(s, 0.38); S.fire.drag = k; S.fire.cool = cool; S.fire.grow = 0.09 + 0.022 * s; S.fire.rise = 0.7 + 0.2 * s;
    for (let i = 0; i < n; i++) {
      const a = this.r() * 6.283, e = air ? this.rr(-1, 1) : Math.pow(this.r(), 0.8), c = Math.sqrt(1 - e * e), rho = R * this.rr(0.18, 0.92) * (i % 5 === 0 ? 1.25 : 1), dx = Math.cos(a) * c, dz = Math.sin(a) * c, sh = cl(0.62 + 0.5 * (dx * sun.x + e * sun.y + dz * sun.z), 0.22, 1.1), hv = rho / R;
      this.puff(S.fire, t + this.r() * 0.03 * hv, x + dx * R * 0.12, y0 + e * R * 0.12 + R * 0.1, z + dz * R * 0.12, dx * rho * k, e * rho * k * 1.12, dz * rho * k, (0.75 + 0.24 * s) * this.rr(0.65, 1.35), R * 0.22, R * this.rr(0.36, 0.64), soot, sh, fk * this.rr(0.8, 1.35) * (1.25 - 0.55 * hv), 0.98);
    }
    // 3) toprak fıskiyesi
    n = Math.min(18, this.n((3 + 1.3 * s) * dk * lod)); const jet = water ? S.splash : S.jet, jv = 7.5 + 2.1 * s;
    const js = water ? soil : [soil[0] * 0.62, soil[1] * 0.58, soil[2] * 0.54];
    for (let i = 0; i < n; i++) {
      const a = this.r() * 6.283, tl = this.rr(0.06, 0.66), v = jv * this.rr(0.6, 1.3) * (1.12 - tl * 0.5), dx = Math.cos(a) * tl, dz = Math.sin(a) * tl, dy = Math.sqrt(1 - tl * tl), sh = cl(0.55 + 0.6 * (dx * sun.x + dz * sun.z), 0.25, 1), lf = (0.5 + 0.12 * s) * this.rr(0.8, 1.25);
      for (let j = 0; j < 3; j++) { const f = 1 - j * 0.24, w = this.rr(0.08, 0.14) * (1 + j * 0.25), jx = this.rr(-0.06, 0.06), jz = this.rr(-0.06, 0.06); this.puff(jet, t + this.r() * 0.05, x + dx * R * 0.25, g + 0.1, z + dz * R * 0.25, (dx + jx) * v * f, dy * v * f, (dz + jz) * v * f, lf * this.rr(0.85, 1.15), R * 0.06, R * w, js, sh * (1 - j * 0.1), 0, 1, dx + jx, dy, dz + jz, this.rr(0.9, 2)); }
    }
    // 4) duman parmakları: gelecekte doğan puflar bir moloz yörüngesini izler
    n = this.n((1.5 + 0.75 * s) * (air ? 0.6 : 1) * lod * (kind === 'cookoff' ? 1.6 : 1));
    for (let i = 0; i < n; i++) { const a = this.r() * 6.283, el = this.rr(0.35, 1.15), v = (5.5 + 1.5 * s) * this.rr(0.7, 1.2), vx = Math.cos(a) * Math.cos(el) * v, vz = Math.sin(a) * Math.cos(el) * v, vy = Math.sin(el) * v, m = 5 + (s * 0.45 | 0), hot = kind === 'cookoff' || kind === 'missile' || kind === 'bomb' || this.r() < 0.4 * fk; for (let j = 0; j < m; j++) { const q = 0.05 + j * (0.055 + 0.006 * s), py = y0 + vy * q - 4.9 * q * q; if (py < g) break; this.puff(S.finger, t + q, x + vx * q, py, z + vz * q, vx * 0.12, vy * 0.1, vz * 0.12, (0.5 + 0.12 * s) * this.rr(0.7, 1.2) * (1 - j / m * 0.35), R * 0.06, R * 0.17 * (1.15 - j / m * 0.6), hot ? SMOKE : dust, 0.9, hot ? 0.95 - j / m * 0.5 : 0); } this.chunk(t, x, y0 + 0.2, z, vx, vy, vz, 0.05 + 0.016 * s, 0.05 + 0.014 * s, 0.04 + 0.012 * s, hot ? METAL : soil, 2.5, hot ? 0.9 : 0); }
    // 5) zeminde yayılan toz dalgası
    if (!air) { n = Math.min(40, this.n((7 + 3 * s) * lod * (0.6 + 0.4 * dk))); const v = R * 1.75 * S.ring.drag; for (let i = 0; i < n; i++) { const a = (i + this.r() * 0.9) / n * 6.283, c = Math.cos(a), sn = Math.sin(a), vv = v * this.rr(0.6, 1.12); this.puff(S.ring, t + 0.02, x + c * R * 0.3, g + R * 0.1, z + sn * R * 0.3, c * vv, R * 0.35, sn * vv, (0.75 + 0.3 * s) * this.rr(0.7, 1.3), R * 0.16, R * this.rr(0.36, 0.6), dust, cl(0.78 + 0.3 * (c * sun.x + sn * sun.z), 0.5, 1.1), 0, water ? 0.5 : 1); } }
    // 6) asılı kalan duman (küçüklerde kısa ve ince)
    n = this.n((1.6 + 1.25 * s) * K.smoke * lod); const lg = [0, 0, 0]; mixC(lg, SMOKE, dust as unknown as C3, air ? 0 : 0.35 * dk); if (grand) mixC(lg, lg as unknown as C3, SOOT, 0.45); for (let i = 0; i < n; i++) { const a = this.r() * 6.283, d = R * this.rr(0.1, 0.8), v = S.linger.drag; this.puff(S.linger, t + 0.12 + 0.04 * s, x + Math.cos(a) * d * 0.4, y0 + R * this.rr(0.2, 0.7), z + Math.sin(a) * d * 0.4, Math.cos(a) * d * v * 0.6, R * this.rr(0.3, 0.9) * v * 0.6, Math.sin(a) * d * v * 0.6, (1.1 + 1.0 * s) * this.rr(0.7, 1.3), R * 0.4, R * this.rr(0.65, 1.0), lg, this.rr(0.65, 1), 0, s < 2 ? 0.7 : 1 + 0.11 * Math.min(4, s - 2)); }
    // 7) kıvılcım + moloz
    n = this.n((5 + 5.5 * s) * K.spark * lod); for (let i = 0; i < n; i++) { const a = this.r() * 6.283, el = this.rr(0.05, 1.45), v = (8 + 2.4 * s) * this.rr(0.35, 1.25), c = Math.cos(el); this.spark(t + this.r() * 0.03, x, y0 + R * 0.12, z, Math.cos(a) * c * v, Math.sin(el) * v, Math.sin(a) * c * v, this.rr(0.25, 0.65) + 0.05 * s, 0.03 + 0.005 * s, this.rr(3, 8), 0.045); }
    if (s > 3.5) { n = this.n(s * 2.2 * fk * lod); for (let i = 0; i < n; i++) this.glow(5, t + this.r() * 0.3, x + this.rr(-1, 1) * R * 0.6, y0 + this.rr(0.2, 1.2) * R, z + this.rr(-1, 1) * R * 0.6, this.rr(-2, 2), this.rr(1, 4), this.rr(-2, 2), this.rr(1, 2.6), 0.05, 0, 0.8, -0.5, FIRE, 5, 0, 0, 0, 0, 1.6); }
    if (!water) { n = Math.min(60, this.n((3 + 4 * s) * (0.35 + 0.65 * dk) * lod)); for (let i = 0; i < n; i++) { const a = this.r() * 6.283, el = this.rr(0.5, 1.45), v = (4.5 + 1.35 * s) * this.rr(0.4, 1.2), c = Math.cos(el), w = this.rr(0.03, 0.075) * (0.8 + 0.13 * s); this.chunk(t, x + Math.cos(a) * R * 0.2, g + 0.15, z + Math.sin(a) * R * 0.2, Math.cos(a) * c * v, Math.sin(el) * v, Math.sin(a) * c * v, w * this.rr(0.8, 1.6), w, w * this.rr(0.6, 1.2), soil, 2.2 + 0.2 * s); } }
    // 8) görkemli: mantar şapkası, gövde, ikincil patlamalar, kalan yangınlar
    if (grand) {
      S.cap.cool = 0.55 + 0.05 * s; S.cap.rise = 0.55 + 0.05 * s; const kd = S.cap.drag; n = this.n(12 + s * 1.3);
      for (let i = 0; i < n; i++) { const a = (i + this.r() * 0.7) / n * 6.283, c = Math.cos(a), sn = Math.sin(a), o = R * this.rr(0.12, 0.62), up = R * this.rr(1.45, 1.95) - o * 0.45; this.puff(S.cap, t + 0.06, x + c * o * 0.4, y0 + R * 0.35, z + sn * o * 0.4, c * o * kd, up * kd, sn * o * kd, (2.6 + 0.42 * s) * this.rr(0.8, 1.25), R * 0.26, R * this.rr(0.42, 0.6), soot, cl(0.6 + 0.55 * (c * sun.x + sn * sun.z) * (o / R + 0.3) + 0.2, 0.25, 1.1), fk * this.rr(0.85, 1.15)); }
      n = this.n(20); for (let i = 0; i < n; i++) { const f = (i + 0.5) / n, a = this.r() * 6.283, up = R * this.rr(0.5, 1.25) * (1 - f * 0.35); this.puff(S.stem, t + 0.08 + f * 1.5, x + Math.cos(a) * R * 0.16, y0 + R * 0.05, z + Math.sin(a) * R * 0.16, Math.cos(a) * R * 0.1, up * S.stem.drag, Math.sin(a) * R * 0.1, (2.6 + 0.36 * s) * this.rr(0.85, 1.25), R * 0.2, R * this.rr(0.26, 0.38), soot, this.rr(0.45, 0.8), fk * 0.9 * (1 - f * 0.8)); }
      const m = s > 8 ? 4 : 2; for (let i = 0; i < m; i++) { const a = this.r() * 6.283, d = R * this.rr(0.5, 0.95), tt = t + this.rr(0.07, 0.32), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, pg = this.gy(px, pz); this.glow(0, tt, px, pg + R * 0.2, pz, 0, 0, 0, 0.12, R * 0.6, R * 1.1, 0, 0, HOT, 3, 0, 0, 0, 0, 0, true); for (let j = 0; j < 6 * this.q; j++) { const b = this.r() * 6.283, e = this.r(), rho = R * this.rr(0.1, 0.38); this.puff(S.fire, tt, px, pg + 0.3, pz, Math.cos(b) * rho * k, e * rho * k * 1.4, Math.sin(b) * rho * k, (0.8 + 0.2 * s) * this.rr(0.7, 1.2), R * 0.12, R * this.rr(0.2, 0.32), soot, 0.75, fk * this.rr(0.9, 1.2)); } }
      this.decal(2, t, x, z, 3.5 + 0.35 * s, R * 0.8, R * 3.1, 0.5, dust, 0.42);
    }
    if (!water && (grand || kind === 'cookoff' || (kind === 'fpv' && s > 1.5) || kind === 'ied')) { const m = 1 + this.n(s * 0.45); for (let i = 0; i < m; i++) { const a = this.r() * 6.283, d = R * this.rr(0.15, 0.95), fx = x + Math.cos(a) * d, fz = z + Math.sin(a) * d; this.addFire(fx, this.gy(fx, fz), fz, this.rr(2.5, 5) + s * 0.6, this.rr(0.35, 0.7) + 0.05 * s, layer); } }
    if (kind === 'cookoff') { for (let i = 0; i < 14 * this.q; i++) { const v = this.rr(7, 15), a = this.r() * 6.283, tl = this.rr(0, 0.22); this.puff(S.fire, t + 0.05 + this.r() * 0.5, x, y0 + 0.6, z, Math.cos(a) * tl * v * 3, v * 1.6, Math.sin(a) * tl * v * 3, this.rr(0.6, 1.1), 0.25, this.rr(0.6, 1.1), SOOT, 0.7, this.rr(1, 1.4)); } }
    // sarsıntı + beyazlama
    const dist = Math.hypot(x - this.focus.x, z - this.focus.z), fall = 1 / (1 + Math.pow(dist / (10 + s * 7), 2)); this.shakeAcc = Math.min(1.6, this.shakeAcc + Math.pow(s / 9, 1.25) * fall * 1.15 * (layer === (env.uUnderground.value > 0.5 ? 1 : 0) ? 1 : 0.5)); if (s > 7.5) this.flash = Math.max(this.flash, 0.85 * cl((s - 6.5) / 3, 0, 1) * (1 / (1 + Math.pow(dist / 70, 2))));
  }

  private shot(e: Extract<SimEvent, { t: 'shot' }>): void {
    this.layer = e.layer; const F = FLASH[e.weapon] ?? (WEAPON[e.weapon]?.cls === 'bullet' ? FLASH.rifle_w! : FLASH.autocannon!), V = this.V.set(e.x, e.y, e.z); if (this.muzzle) { const m = this.D; if (this.muzzle(e.unit, m) && Math.abs(m.x - e.x) + Math.abs(m.z - e.z) < 9) V.copy(m); }
    let dx = e.tx - V.x, dy = e.ty - V.y, dz = e.tz - V.z; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L; const t = this.now + this.r() * 0.035, hs = F[2]; if (!this.near(V.x, V.z, 40) && !this.near(e.tx, e.tz, 20)) return;
    if (this.near(V.x, V.z, 6)) {
      const j = this.rr(0.8, 1.25), life = 0.045 + 0.012 * hs; this.glow(3, t, V.x + dx * 0.08, V.y + dy * 0.08, V.z + dz * 0.08, 0, 0, 0, life, F[0] * j, F[0] * j, 0, 0, MUZ, 2.6, 0, 0, 0, hs > 1.4 ? 4 : 5 + (this.r() * 2 | 0)); const l = F[1] * j; this.glow(4, t, V.x, V.y, V.z, 0, 0, 0, life * 1.15, F[1] * 0.2, 0, 0, 0, MUZ, 3, dx * l, dy * l, dz * l);
      this.light(t, V.x + dx * 0.4, V.y + 0.35, V.z + dz * 0.4, F[3], 4 + F[1] * 3, 0.07, 4 + hs * 3);
      if (this.r() < 0.16 + 0.22 * (hs - 0.8)) this.puff(S.small, t, V.x + dx * 0.3, V.y, V.z + dz * 0.3, dx * 3 * hs, 0.3, dz * 3 * hs, this.rr(0.4, 0.8), 0.07 * hs, 0.3 * hs, SMOKE, 1, 0, 0.45);
      if (e.weapon === 'autocannon') { this.puff(S.back, t, V.x + dx * 0.8, V.y, V.z + dz * 0.8, dx * 7, 0.4, dz * 7, 0.7, 0.2, 0.7, SMOKE, 1, 0.3, 0.6); this.shakeAcc += 0.012; }
    }
    const spd = e.weapon === 'autocannon' ? 240 : 300; const col = TRACER[e.faction] ?? TRACER.west; this.glow(2, t, V.x, V.y, V.z, 0, 0, 0, (L + 8) / spd, e.tracer ? 0.03 + 0.016 * hs : 0.018, e.tracer ? 4.5 + 2.2 * hs : 3, spd, 0, col, e.tracer ? 2.6 : 0.45, e.tx - V.x, e.ty - V.y, e.tz - V.z);
    if (e.hit !== 'none' && this.near(e.tx, e.tz, 4)) this.impact(e.hit, t + L / spd, e.tx, e.ty, e.tz, dx, dy, dz, hs);
  }
  private impact(hit: string, t: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, h: number): void {
    const q = h > 1.5 ? 1 : this.q; switch (hit) {
      case 'armor': { this.glow(3, t, x, y, z, 0, 0, 0, 0.06, 0.3 * h, 0.3 * h, 0, 0, HOT, 3.5, 0, 0, 0, 6); const n = 3 + this.n(3.5 * h); for (let i = 0; i < n; i++) { const v = this.rr(3, 9) * (0.8 + 0.2 * h); this.spark(t, x, y, z, -dx * v * 0.5 + this.rr(-1, 1) * v * 0.7, this.rr(0, 0.9) * v, -dz * v * 0.5 + this.rr(-1, 1) * v * 0.7, this.rr(0.15, 0.4), 0.02 + 0.006 * h, 6, 0.04); } if (this.r() < 0.4 * h) this.puff(S.small, t, x, y, z, -dx, 0.6, -dz, 0.5, 0.06, 0.28 * h, SMOKE, 1, 0, 0.5); break; }
      case 'wall': { for (let i = 0; i < 2; i++) this.puff(S.small, t, x - dx * 0.1, y, z - dz * 0.1, -dx * this.rr(2, 5), this.rr(-0.5, 1.5), -dz * this.rr(2, 5) + this.rr(-1, 1), this.rr(0.5, 1) * (0.8 + 0.2 * h), 0.07 * h, this.rr(0.26, 0.42) * h, PLASTER, 1); if (this.r() < 0.45) for (let i = 0; i < 3; i++) this.spark(t, x, y, z, -dx * 3 + this.rr(-3, 3), this.rr(0, 4), -dz * 3 + this.rr(-3, 3), 0.2, 0.016, 4); if (this.r() < 0.5 * q) this.chunk(t, x - dx * 0.1, y, z - dz * 0.1, -dx * 2 + this.rr(-1, 1), this.rr(0.5, 2.5), -dz * 2 + this.rr(-1, 1), 0.04 * h, 0.03 * h, 0.03 * h, PLASTER, 1.5); break; }
      case 'flesh': this.puff(S.small, t, x, y, z, dx * 1.2, 0.2, dz * 1.2, 0.35, 0.05, 0.2 * Math.min(h, 1.4), BLOOD, 0.8, 0, 0.75); break;
      case 'water': for (let i = 0; i < 2; i++) this.puff(S.splash, t, x, y, z, this.rr(-0.4, 0.4), this.rr(3.5, 5.5) * Math.sqrt(h), this.rr(-0.4, 0.4), 0.55 * Math.sqrt(h), 0.06 * h, 0.2 * h, WHITE, 1, 0, 1, 0, 1, 0, 2.4); this.decal(0, t, x, z, 0.5, 0.1, 0.9 * h, 0.3, WHITE, 0.5); break;
      case 'wood': this.puff(S.small, t, x, y, z, -dx * 2.5, 0.6, -dz * 2.5, 0.5, 0.05, 0.24 * h, WOODC, 1, 0, 0.7); for (let i = 0; i < 2; i++) if (this.r() < q) this.chunk(t, x, y, z, -dx * 2.5 + this.rr(-1.5, 1.5), this.rr(1, 3.5), -dz * 2.5 + this.rr(-1.5, 1.5), 0.09 * h, 0.014, 0.014, WOODC, 1.5); break;
      case 'sandbag': for (let i = 0; i < 2; i++) this.puff(S.small, t, x, y, z, -dx * this.rr(1, 3) + this.rr(-0.6, 0.6), this.rr(0.5, 2), -dz * this.rr(1, 3) + this.rr(-0.6, 0.6), this.rr(0.5, 0.9), 0.06 * h, 0.32 * h, DUST[Surface.Sand], 1, 0, 0.9); break;
      default: { const c = this.dustAt(x, z, TC), so = this.soilAt(this.layer ? Surface.Dirt : this.sim.terrain.surfaceAt(x, z), TD); const jh = Math.sqrt(h); for (let i = 0; i < 2; i++) this.puff(S.jet, t, x, y + 0.03, z, dx * 1.2 + this.rr(-0.8, 0.8), this.rr(3.2, 5.6) * jh, dz * 1.2 + this.rr(-0.8, 0.8), this.rr(0.4, 0.6) * jh, 0.05 * h, this.rr(0.15, 0.22) * h, so, 1, 0, 1, dx * 0.2, 1, dz * 0.2, 1.8); this.puff(S.small, t, x, y + 0.08, z, dx * 1.5, 0.5, dz * 1.5, this.rr(0.55, 1.05) * jh, 0.1 * h, this.rr(0.34, 0.5) * h, c, 1); if (this.r() < 0.35 * q * h) this.chunk(t, x, y + 0.05, z, this.rr(-1.3, 1.3), this.rr(2, 4) * jh, this.rr(-1.3, 1.3), 0.035 * h, 0.03 * h, 0.03 * h, so, 1.2); }
    }
  }
  private launch(e: Extract<SimEvent, { t: 'launch' }>): void {
    this.layer = e.layer; if (!this.near(e.x, e.z, 20)) return; const t = this.now, V = this.V.set(e.x, e.y, e.z); if (this.muzzle && this.muzzle(e.unit, this.D) && Math.abs(this.D.x - e.x) + Math.abs(this.D.z - e.z) < 9) V.copy(this.D);
    const L = Math.hypot(e.dx, e.dy, e.dz) || 1, dx = e.dx / L, dy = e.dy / L, dz = e.dz / L, hl = Math.hypot(dx, dz) || 1, hx = dx / hl, hz = dz / hl, g = this.gy(V.x, V.z), dust = this.dustAt(V.x, V.z, TC), w = e.weapon;
    if (w === 'grenade' || w === 'smokegren' || w === 'fpvwar' || w === 'ugvbomb') return;
    if (w === 'cannon' || w === 'howitzer') {
      const k = w === 'howitzer' ? 1.35 : 1; this.glow(3, t, V.x + dx * 0.5, V.y + dy * 0.5, V.z + dz * 0.5, 0, 0, 0, 0.1, 2.1 * k, 2.6 * k, 0, 0, HOT, 5, 0, 0, 0, 5, 0, true); this.glow(4, t, V.x, V.y, V.z, 0, 0, 0, 0.12, 0.85 * k, 0, 0, 0, HOT, 6, dx * 4.6 * k, dy * 4.6 * k, dz * 4.6 * k); this.glow(0, t, V.x + dx, V.y + dy, V.z + dz, 0, 0, 0, 0.14, 3 * k, 4.4 * k, 0, 0, HOT, 1.6, 0, 0, 0, 0, 0, true);
      for (const s of [-1, 1]) this.glow(4, t, V.x - dx * 0.3, V.y - dy * 0.3, V.z - dz * 0.3, 0, 0, 0, 0.09, 0.4 * k, 0, 0, 0, HOT, 4.5, (-hz * s - hx * 0.35) * 1.8 * k, 0.1, (hx * s - hz * 0.35) * 1.8 * k); // ağız freni yan alevleri
      this.light(t, V.x + dx * 1.5, V.y + 0.5, V.z + dz * 1.5, 420 * k, 20 * k, 0.16, 45); let n = this.n(10 * k); for (let i = 0; i < n; i++) { const v = this.rr(3, 17), s = this.rr(-1, 1) * 1.6; this.puff(S.back, t, V.x + dx * 0.4, V.y, V.z + dz * 0.4, dx * v - hz * s, dy * v + this.rr(-0.2, 0.9), dz * v + hx * s, this.rr(0.7, 1.7) * k, 0.25 * k, this.rr(0.6, 1.1) * k, SMOKE, 1, this.r() < 0.6 ? 1.1 : 0, 0.9); }
      n = this.n(13 * k); for (let i = 0; i < n; i++) { const a = this.r() * 6.283, d = this.rr(0.4, 2.4) * k, px = V.x - hx * 1.2 + Math.cos(a) * d, pz = V.z - hz * 1.2 + Math.sin(a) * d; this.puff(S.ring, t + 0.02, px, this.gy(px, pz) + 0.15, pz, Math.cos(a) * 9 * k + hx * 2, 0.6, Math.sin(a) * 9 * k + hz * 2, this.rr(0.8, 1.9), 0.3, this.rr(0.8, 1.35) * k, dust, 1, 0, 0.75); }
      this.decal(0, t, V.x - hx * 0.6, V.z - hz * 0.6, 0.45, 0.8, 5.5 * k, 0.16, dust, 0.5); this.decal(1, t, V.x + hx, V.z + hz, 0.18, 4 * k, 5.5 * k, 0.04, FIRE, 1.1, true); const dist = Math.hypot(V.x - this.focus.x, V.z - this.focus.z); this.shakeAcc = Math.min(1.6, this.shakeAcc + 0.13 * k / (1 + Math.pow(dist / 30, 2))); return;
    }
    if (w === 'mortar82') { this.glow(4, t, V.x, V.y, V.z, 0, 0, 0, 0.09, 0.3, 0, 0, 0, HOT, 5, dx * 1.5, dy * 1.5, dz * 1.5); this.glow(0, t, V.x, V.y + 0.2, V.z, 0, 0, 0, 0.1, 0.9, 1.3, 0, 0, HOT, 1.8); this.light(t, V.x, V.y + 0.7, V.z, 50, 9, 0.1, 12); for (let i = 0; i < 5; i++) this.puff(S.back, t, V.x, V.y, V.z, dx * this.rr(2, 8) + this.rr(-0.6, 0.6), dy * this.rr(2, 8), dz * this.rr(2, 8) + this.rr(-0.6, 0.6), this.rr(0.6, 1.3), 0.1, this.rr(0.35, 0.6), SMOKE, 1, i < 2 ? 0.8 : 0, 0.8); for (let i = 0; i < 6; i++) { const a = i * 1.05; this.puff(S.ring, t, V.x, g + 0.1, V.z, Math.cos(a) * 5, 0.2, Math.sin(a) * 5, 0.8, 0.15, 0.55, dust, 1, 0, 0.6); } return; }
    // omuzdan/raydan roket: arkaya alev + toz
    const big = w === 'mlrs' || w === 'rocketpod' || w === 'ballistic', k = w === 'ballistic' ? 3 : big ? 1.6 : 1, bl = 2.1 * k; this.glow(4, t, V.x - dx * 0.5, V.y - dy * 0.5, V.z - dz * 0.5, 0, 0, 0, 0.14, 0.42 * k, 0, 0, 0, HOT, 6, -dx * bl, -dy * bl, -dz * bl); this.glow(0, t, V.x - dx * 0.8, V.y - dy * 0.8, V.z - dz * 0.8, 0, 0, 0, 0.16, 1.4 * k, 2.1 * k, 0, 0, HOT, 2.2, 0, 0, 0, 0, 0, big); this.glow(3, t, V.x + dx * 0.4, V.y + dy * 0.4, V.z + dz * 0.4, 0, 0, 0, 0.07, 0.7 * k, 0.8 * k, 0, 0, HOT, 3.5, 0, 0, 0, 6);
    this.light(t, V.x - dx, V.y + 0.5, V.z - dz, 110 * k, 11 * k, 0.2, 20 + k * 6); let n = this.n(9 * (big ? 1.2 : 1)); for (let i = 0; i < n; i++) { const v = this.rr(4, 17) * Math.sqrt(k), s = this.rr(-1, 1) * 0.28; this.puff(S.back, t + i * 0.006, V.x - dx * 0.6, V.y - dy * 0.6, V.z - dz * 0.6, (-dx - hz * s) * v, -dy * v * 0.7 + this.rr(-0.6, 0.8), (-dz + hx * s) * v, this.rr(0.9, 2.1) * (big ? 1.5 : 1), 0.18 * k, this.rr(0.5, 0.95) * k, i % 3 ? WHITE : dust, 1, i % 3 === 0 ? 0.9 : 0, 0.75); }
    n = this.n(6); for (let i = 0; i < n; i++) { const d = this.rr(0.8, 3) * k, px = V.x - hx * d, pz = V.z - hz * d, s = this.rr(-1, 1); this.puff(S.ring, t + 0.03, px, this.gy(px, pz) + 0.12, pz, -hx * this.rr(3, 9) - hz * s * 5, 0.5, -hz * this.rr(3, 9) + hx * s * 5, this.rr(0.9, 1.8), 0.2, this.rr(0.6, 1) * Math.sqrt(k), dust, 1, 0, 0.8); } this.shakeAcc += 0.02 * k;
  }
  private screen(x: number, y: number, z: number, r: number, dur: number): void {
    this.layer = 0; const t = this.now, sun = env.uSunDir.value, n = Math.min(52, Math.max(10, Math.round((9 + r * r * 0.62) * Math.max(0.65, this.q)))), s1 = cl(r * 0.46, 1.3, 3.8); const c = [0.42, 0.43, 0.43];
    for (let i = 0; i < n; i++) { const f = (i + 0.5) / n, a = i * 2.39996 + this.r() * 0.5, d = r * 0.86 * Math.sqrt(f), cs = Math.cos(a), sn = Math.sin(a), h = s1 * (0.3 + 0.95 * (1 - f) * this.rr(0.05, 1.1)), e = Math.sqrt(1 - f) * 0.8; const sh = cl(0.62 + 0.42 * ((cs * sun.x + sn * sun.z) * Math.sqrt(f) + e * sun.y), 0.3, 1.1); this.puff(S.screen, t + this.r() * 0.9 * (0.3 + f), x + cs * 0.3, y + 0.3, z + sn * 0.3, cs * d * S.screen.drag, h * S.screen.drag, sn * d * S.screen.drag, dur * this.rr(0.88, 1.06), 0.35, s1 * this.rr(0.85, 1.2), c, sh); }
    this.glow(0, t, x, y + 0.3, z, 0, 0, 0, 0.09, 0.8, 1.2, 0, 0, HOT, 1.6); for (let i = 0; i < 6; i++) { const a = i * 1.047 + this.r(); this.puff(S.finger, t, x, y + 0.2, z, Math.cos(a) * 9, this.rr(4, 9), Math.sin(a) * 9, 1.2, 0.15, 0.7, WHITE, 1, 0, 0.9); }
  }
  private collapse(id: number, x: number, y: number, z: number): void {
    this.layer = 0; const st = this.sim.structure(id), w = st?.w ?? 9, d = st?.d ?? 8, yaw = st?.yaw ?? 0, H = cl(Math.sqrt(w * d) * 0.55, 1.2, 9), c = Math.cos(yaw), s = Math.sin(yaw), t = this.now, sun = env.uSunDir.value, area = w * d, g = this.gy(x, z), dust = [0, 0, 0]; mixC(dust, PLASTER, DUST[Surface.Dirt], 0.55); dust[2] *= 0.88; const dark = [dust[0] * 0.5, dust[1] * 0.48, dust[2] * 0.46], sz = cl(Math.sqrt(area) * 0.26, 0.7, 3.4), kd = S.fall.drag, ls = cl(Math.sqrt(area) / 9, 0.45, 1.5);
    let n = Math.min(90, this.n(14 + area * 0.4)); for (let i = 0; i < n; i++) { const side = i & 3, u = this.rr(-1, 1), lx = side < 2 ? u * w / 2 : (side === 2 ? 1 : -1) * w / 2, lz = side < 2 ? (side ? 1 : -1) * d / 2 : u * d / 2, nx = side < 2 ? u * 0.4 : (side === 2 ? 1 : -1), nz = side < 2 ? (side ? 1 : -1) : u * 0.4, ox = nx * c - nz * s, oz = nx * s + nz * c, out = this.rr(0.5, 1.5) * sz * 1.7; this.puff(S.fall, t + this.r() * 0.5, x + lx * c - lz * s, g + this.rr(0.1, 0.5) * sz, z + lx * s + lz * c, ox * out * kd, this.rr(0, 0.6) * sz * kd, oz * out * kd, this.rr(2.6, 5.6) * ls + 0.8, sz * 0.6, sz * this.rr(1.35, 2.1), i % 4 ? dust : dark, cl(0.68 + 0.4 * (ox * sun.x + oz * sun.z), 0.35, 1.1)); }
    n = Math.min(50, this.n(8 + area * 0.24)); for (let i = 0; i < n; i++) { const lx = this.rr(-0.45, 0.45) * w, lz = this.rr(-0.45, 0.45) * d, up = H * this.rr(0.25, 1.15); this.puff(S.fall, t + this.rr(0.05, 0.6), x + lx * c - lz * s, g + H * this.rr(0.1, 0.5), z + lx * s + lz * c, this.rr(-1, 1), up * kd * 0.8, this.rr(-1, 1), this.rr(3.5, 7.5) * ls + 0.8, sz * 0.7, sz * this.rr(1.5, 2.2), i % 3 ? dust : dark, cl(0.6 + 0.45 * up / H, 0.35, 1.1)); }
    n = Math.min(80, this.n(10 + area * 0.5)); for (let i = 0; i < n; i++) { const lx = this.rr(-0.5, 0.5) * w, lz = this.rr(-0.5, 0.5) * d, a = this.r() * 6.283, v = this.rr(1, 6), k = this.rr(0.07, 0.22) * ls; this.chunk(t + this.r() * 0.35, x + lx * c - lz * s, g + H * this.rr(0.2, 1), z + lx * s + lz * c, Math.cos(a) * v, this.rr(0, 5), Math.sin(a) * v, k * this.rr(0.7, 1.8), k, k * this.rr(0.5, 1.2), i % 4 ? PLASTER : METAL, 4); }
    if (area > 20) this.decal(2, t, x, z, 5.5 * ls, Math.max(w, d) * 0.7, Math.max(w, d) * 1.7, 0.9, dust, 0.6); this.decal(0, t, x, z, 0.9, w * 0.5, Math.max(w, d) * 1.5, 0.35, dust, 0.6);
    this.shakeAcc = Math.min(1.6, this.shakeAcc + 0.35 * cl(area / 120, 0.1, 1.4) / (1 + Math.pow(Math.hypot(x - this.focus.x, z - this.focus.z) / 40, 2)));
  }

  // ------------------------------------------------------------------ olaylar
  onEvent(e: SimEvent, ctx: FrameCtx): void {
    if (!this.puffs) return; this.now = ctx.sim.time; this.focus.copy(ctx.focus); this.rad = ctx.viewRadius * 1.15 + 6; const t = this.now;
    switch (e.t) {
      case 'shot': this.shot(e); break;
      case 'launch': this.launch(e); break;
      case 'explosion': this.explode(e.kind, e.size, e.x, e.y, e.z, e.surface, e.layer, t); break;
      case 'smoke': this.screen(e.x, e.y, e.z, e.r, e.dur); break;
      case 'crater': this.sampleHeights(e.x - e.r - 2, e.z - e.r - 2, e.x + e.r + 2, e.z + e.r + 2); break;
      case 'terrain': if (!e.tunnel) this.sampleHeights(e.x0 - 1, e.z0 - 1, e.x1 + 2, e.z1 + 2); break;
      case 'collapse': this.collapse(e.structure, e.x, e.y, e.z); break;
      case 'structHit': if (this.near(e.x, e.z, 10)) { this.layer = 0; const k = e.big ? 2.6 : 1, n = this.n(e.big ? 12 : 3); for (let i = 0; i < n; i++) { const a = this.r() * 6.283, v = this.rr(1, 5) * k; this.puff(e.big ? S.linger : S.small, t, e.x, e.y, e.z, Math.cos(a) * v, this.rr(-0.5, 1) * v * 0.6, Math.sin(a) * v, this.rr(0.6, 1.4) * k * 0.8, 0.15 * k, this.rr(0.35, 0.6) * k, PLASTER, 0.9); } for (let i = 0; i < n; i++) this.chunk(t, e.x, e.y, e.z, this.rr(-3, 3), this.rr(0, 4), this.rr(-3, 3), 0.05 * k, 0.045 * k, 0.03 * k, PLASTER, 3); } break;
      case 'propDown': { const p = this.sim.props[e.prop]; if (p && this.near(p.x, p.z, 4)) { this.layer = 0; const g = this.gy(p.x, p.z), c = this.dustAt(p.x, p.z, TC); for (let i = 0; i < 7; i++) { const d = i * 0.6, px = p.x + Math.cos(p.fallYaw) * d, pz = p.z + Math.sin(p.fallYaw) * d; this.puff(S.dust, t + 0.25 + d * 0.05, px, g + 0.2, pz, this.rr(-2, 2), 0.6, this.rr(-2, 2), this.rr(0.8, 1.6), 0.2, this.rr(0.6, 1), c); } } break; }
      case 'dig': if (this.near(e.x, e.z, 2)) { const u = this.sim.unit(e.unit), y = u?.yaw ?? this.r() * 6.283; this.layer = u?.layer ?? 0; const g = this.gy(e.x, e.z), so = this.soilAt(this.layer ? Surface.Dirt : this.sim.terrain.surfaceAt(e.x, e.z), TD), a = y + (this.r() < 0.5 ? 1 : -1) * this.rr(1.1, 2); for (let i = 0; i < 7; i++) { const v = this.rr(1.6, 3.2), b = a + this.rr(-0.3, 0.3), k = this.rr(0.035, 0.075); this.chunk(t + this.r() * 0.08, e.x, g + 0.5, e.z, Math.cos(b) * v, this.rr(2.4, 3.8), Math.sin(b) * v, k, k * 0.8, k * 0.8, so, 1.6); } for (let i = 0; i < 2; i++) this.puff(S.small, t + 0.05, e.x, g + 0.5, e.z, Math.cos(a) * 3, 1.6, Math.sin(a) * 3, 0.7, 0.1, 0.38, this.dustAt(e.x, e.z, TC), 1, 0, 0.6); } break;
      case 'death': if (this.near(e.x, e.z)) { this.layer = this.sim.unit(e.unit)?.layer ?? 0; if (this.sim.unit(e.unit)?.kind === 'drone') { for (let i = 0; i < 6; i++) { this.spark(t, e.x, e.y, e.z, this.rr(-4, 4), this.rr(0, 4), this.rr(-4, 4), 0.4, 0.02, 5); this.chunk(t, e.x, e.y, e.z, this.rr(-3, 3), this.rr(-1, 3), this.rr(-3, 3), 0.08, 0.02, 0.03, METAL, 4); } this.puff(S.back, t, e.x, e.y, e.z, 0, 0.5, 0, 0.9, 0.12, 0.5, SMOKE, 1, 0.9); } else { const c = this.dustAt(e.x, e.z, TC); for (let i = 0; i < 2; i++) this.puff(S.dust, t + 0.45, e.x + this.rr(-0.5, 0.5), e.y + 0.1, e.z + this.rr(-0.5, 0.5), this.rr(-1, 1), 0.3, this.rr(-1, 1), 0.9, 0.12, 0.5, c); } } break;
      case 'wreck': if (this.near(e.x, e.z, 20)) { this.layer = 0; for (let i = 0; i < 6; i++) this.puff(S.fire, t + this.r() * 0.2, e.x + this.rr(-1, 1), e.y + 1, e.z + this.rr(-1, 1), this.rr(-3, 3), this.rr(6, 12), this.rr(-3, 3), this.rr(0.8, 1.4), 0.3, this.rr(0.7, 1.2), SOOT, 0.7, 1.1); for (let i = 0; i < 6; i++) this.chunk(t, e.x, e.y + 1, e.z, this.rr(-5, 5), this.rr(4, 10), this.rr(-5, 5), this.rr(0.08, 0.3), 0.03, this.rr(0.06, 0.2), METAL, 9, 0.8); } break;
      case 'built': { const s = this.sim.structure(e.structure); if (s && this.near(s.x, s.z)) { this.layer = 0; for (let i = 0; i < 10; i++) { const a = i * 0.628, px = s.x + Math.cos(a) * s.w * 0.55, pz = s.z + Math.sin(a) * s.d * 0.55; this.puff(S.dust, t, px, this.gy(px, pz) + 0.15, pz, Math.cos(a) * 2, 0.4, Math.sin(a) * 2, this.rr(0.7, 1.2), 0.2, 0.7, this.dustAt(px, pz, TC)); } } break; }
      case 'tunnelUse': { const s = this.sim.structure(e.structure); if (s && this.near(s.x, s.z)) { this.layer = 0; for (let i = 0; i < 3; i++) this.puff(S.dust, t, s.x + this.rr(-0.6, 0.6), this.gy(s.x, s.z) + 0.3, s.z + this.rr(-0.6, 0.6), this.rr(-1, 1), 0.8, this.rr(-1, 1), 0.9, 0.2, 0.6, this.dustAt(s.x, s.z, TC)); } break; }
    }
  }

  // ------------------------------------------------------------------ sürekli yayıcılar (durumsuz: kare hızından bağımsız sayım)
  private ticks(t: number, dt: number, rate: number, ph: number): number { return Math.min(6, Math.floor(t * rate + ph) - Math.floor((t - dt) * rate + ph)); }
  private fireAt(x: number, y: number, z: number, w: number, k: number, t: number, dt: number, ph: number, smoke: number): void {
    const wd = env.uWind.value, ws = 0.35 + wd.z; let n = this.ticks(t, dt, 9 * Math.min(1.6, 0.6 + w * 0.5) * (0.5 + 0.5 * this.q), ph); for (let i = 0; i < n; i++) { const s = this.rr(0.3, 0.62) * k; this.puff(S.flame, t - this.r() * dt, x + this.rr(-1, 1) * w, y + this.rr(-0.1, 0.25) * k, z + this.rr(-1, 1) * w, wd.x * ws * 0.4, this.rr(0.3, 1), wd.y * ws * 0.4, this.rr(0.45, 0.85), s * 0.7, s, SOOT, 1, this.rr(0.85, 1.1), 1, wd.x * ws * 0.45, 1, wd.y * ws * 0.45, 0.9); }
    n = this.ticks(t, dt, 7, ph + 0.4); for (let i = 0; i < n; i++) this.glow(0, t, x, y + 0.4 * k, z, 0, 0, 0, 0.32, 1.3 * k + w, 1.6 * k + w, 0, 0, FIRE, 0.07, 0, 0, 0, 0, 0, false); if (this.r() < dt * 5 * k * this.q) this.glow(5, t, x + this.rr(-1, 1) * w, y + 0.5, z + this.rr(-1, 1) * w, wd.x, this.rr(1.5, 3.5), wd.y, this.rr(0.8, 2), 0.035, 0, 0.6, 1.2, FIRE, 5, 0, 0, 0, 0, 1.4);
    if (smoke > 0) { n = this.ticks(t, dt, 4.6 * smoke * (0.45 + 0.55 * this.q), ph + 0.7); for (let i = 0; i < n; i++) { const s = this.rr(0.8, 1.2) * k; this.puff(S.column, t - this.r() * dt, x + this.rr(-0.6, 0.6) * w, y + 0.5 * k, z + this.rr(-0.6, 0.6) * w, 0, this.rr(1.5, 3.2), 0, this.rr(6.5, 10) * (0.45 + 0.55 * smoke), 0.45 * s + w * 0.25, 3.3 * s, SOOT, this.rr(0.6, 1), 0.75, 0.55 + 0.45 * smoke); } }
  }
  private emitUnits(ctx: FrameCtx): void {
    const t = ctx.time, dt = ctx.simDt, us = ctx.sim.units, a = ctx.alpha, wet = env.uWet.value; for (let ui = 0; ui < us.length; ui++) {
      const u = us[ui]; const moving = u.speed > 0.7, soldier = u.kind === 'soldier'; if (soldier ? !(u.alive && u.speed > 2.1 && u.layer === 0) : u.kind === 'vehicle' && u.alive && !moving && u.burning <= 0) continue; if (!this.near(u.x, u.z, soldier ? -4 : 8)) continue; if (!ctx.reveal && !ctx.sim.visible(ctx.viewer, u)) continue;
      const x = u.px + (u.x - u.px) * a, y = u.py + (u.y - u.py) * a, z = u.pz + (u.z - u.pz) * a, c = Math.cos(u.yaw), s = Math.sin(u.yaw); this.layer = u.layer;
      if (soldier) { if (this.ticks(t, dt, u.speed * 0.6 * this.q, u.seed) > 0) { const sf = this.sim.terrain.surfaceAt(x, z), soft = sf === Surface.Road || sf === Surface.Concrete || sf === Surface.Floor ? 0.35 : 1; this.puff(S.dust, t, x - c * 0.2, y + 0.06, z - s * 0.2, -c * 0.5, 0.35, -s * 0.5, this.rr(0.5, 0.9), 0.12, this.rr(0.4, 0.62), this.dustAt(x, z, TC), 1, 0, 0.75 * soft * (1 - 0.7 * wet)); } continue; }
      if (u.kind === 'drone') { if (!u.alive) continue; const h = y - this.gy(x, z); if (u.type === 'fpv' && this.ticks(t, dt, 9 * this.q, u.seed) > 0) this.puff(S.exhaust, t, x - c * 0.2, y, z - s * 0.2, 0, 0, 0, 0.45, 0.05, 0.16, SMOKE, 1, 0, 0.35, c, 0, s, 3); if (h > 0 && h < 3.6 && this.ticks(t, dt, 14 * this.q, u.seed) > 0) { const b = this.r() * 6.283, k = 1 - h / 3.6; this.puff(S.dust, t, x + Math.cos(b) * 0.3, y - h + 0.1, z + Math.sin(b) * 0.3, Math.cos(b) * 5 * k, 0.2, Math.sin(b) * 5 * k, 0.8, 0.12, 0.5, this.dustAt(x, z, TC), 1, 0, 0.8 * k * (1 - 0.7 * wet)); } continue; }
      const V = VEHICLE[u.type as VehicleType] ?? VEHICLE.truck, L = V.len / 2, W = V.wid / 2;
      if (u.alive && moving) {
        const m = u.speed * dt, sp = this.q > 0.6 ? 0.7 : 1.4, n = Math.min(4, Math.floor(u.track / sp) - Math.floor((u.track - m) / sp)), sf = this.sim.terrain.surfaceAt(x, z), hard = sf === Surface.Road || sf === Surface.Concrete ? 0.38 : sf === Surface.Water ? 0.6 : sf === Surface.Sand ? 1.35 : 1, k = cl(u.speed / 7, 0.25, 1.2) * hard * (1 - 0.75 * wet * (sf === Surface.Water ? 0 : 1)) * (1 + env.uDust.value * 0.4);
        for (let i = 0; i < n; i++) for (let sd = -1; sd <= 1; sd += 2) { const lx = -L * this.rr(0.55, 1), lz = sd * W * 0.85, px = x + lx * c - lz * s, pz = z + lx * s + lz * c; this.puff(S.dust, t - this.r() * dt, px, y + 0.15, pz, -c * u.speed * 0.15 + -s * sd * 0.6, this.rr(0.4, 1.1), -s * u.speed * 0.15 + c * sd * 0.6, this.rr(0.9, 1.9) * (0.7 + 0.3 * k), 0.4 * W, this.rr(1, 1.6) * W, this.dustAt(px, pz, TC), 1, 0, 1.2 * k); if ((V.tracked || wet > 0.3) && hard > 0.5 && this.r() < 0.22 * k + 0.4 * wet) { const q = this.rr(0.03, 0.07); this.chunk(t, px, y + 0.25, pz, -c * this.rr(1, 3) + this.rr(-0.6, 0.6), this.rr(1.2, 2.8), -s * this.rr(1, 3) + this.rr(-0.6, 0.6), q, q * 0.7, q, this.soilAt(sf, TD), 0.8); } }
        if (u.type !== 'ugv' && this.ticks(t, dt, 4 * this.q, u.seed) > 0) { const px = x - L * 0.9 * c - W * 0.5 * s * (V.tracked ? 1 : -1), pz = z - L * 0.9 * s + W * 0.5 * c * (V.tracked ? 1 : -1); this.puff(S.exhaust, t, px, y + (V.tracked ? 1.3 : 0.6), pz, -c * 1.6, 0.9, -s * 1.6, this.rr(0.6, 1.1), 0.1, this.rr(0.4, 0.62), EXHAUST, 1, 0, V.tracked ? 1 : 0.6); }
      }
      if (u.type === 'ugv') continue; const wt = t - u.wreckTime, k = u.burning > 0 ? 1 : !u.alive && wt >= 0 && wt < 60 ? 1 - cl((wt - 28) / 32, 0, 1) : 0; if (k <= 0.02) continue;
      const fy = y + (u.alive ? 1.5 : 1.05), sz = 0.7 + W * 0.28; this.fireAt(x - c * L * 0.2, fy, z - s * L * 0.2, W * 0.62, sz * (0.55 + 0.45 * k), t, dt, u.seed, u.alive ? 0.7 : 0.45 + 0.55 * k); this.steady(x, fy + 2.1, z, 40 * k * (0.75 + 0.25 * Math.sin(t * 17 + u.id) * Math.sin(t * 7.3 + u.id * 2)), 13, 14);
    }
  }
  private steady(x: number, y: number, z: number, I: number, range: number, pri: number): void { this.cand(x, y, z, FIRE[0], FIRE[1], FIRE[2], I, range, pri, this.layer); }
  private emitFires(ctx: FrameCtx): void {
    const f = this.fires, t = ctx.time; for (let i = 0; i < Math.min(40, this.fireN); i++) { const o = i * 8, u = (t - f[o + 3]) / f[o + 4]; if (u < 0 || u > 1 || !this.near(f[o], f[o + 2], 4)) continue; this.layer = f[o + 6] as 0 | 1; const k = f[o + 5] * (1 - u * u * 0.7) * cl(u * 12, 0, 1); this.fireAt(f[o], f[o + 1] + 0.05, f[o + 2], f[o + 5] * 0.45, k, t, ctx.simDt, f[o + 7], 0.35); if (f[o + 5] > 0.55) this.steady(f[o], f[o + 1] + 0.7, f[o + 2], 16 * k, 7, 5); }
  }
  private emitProjectiles(ctx: FrameCtx): void {
    const ps = ctx.sim.projectiles, a = ctx.alpha, t = ctx.time; let bn = 0; for (let i = 0; i < ps.length; i++) {
      const p = ps[i]; if (!p.alive) continue; const x = p.px + (p.x - p.px) * a, y = p.py + (p.y - p.py) * a, z = p.pz + (p.z - p.pz) * a, vx = p.vx, vy = p.vy, vz = p.vz, v = Math.hypot(vx, vy, vz) || 1, dx = vx / v, dy = vy / v, dz = vz / v, sl = p.id & 255, o = sl * 3; this.layer = p.layer;
      if (this.pid[sl] !== p.id) { this.pid[sl] = p.id; this.pp[o] = x; this.pp[o + 1] = y; this.pp[o + 2] = z; }
      const vis = this.near(x, z, p.kind === 'jet' || p.kind === 'ballistic' ? 60 : 14); let gap = 0, w0 = 0.1, w1 = 0.4, life = 1.2, op = 1, heat = 0, gl = 0, gs = 0.4, len = 0.6, rad = 0.07, col: C3 = WHITE, bc = 0x4a4a40;
      switch (p.kind) {
        case 'rocket': gap = 1.15; w0 = 0.12; w1 = 0.42; life = 1.1; heat = 0.9; gl = 3.2; gs = 0.65; len = 0.9; rad = 0.07; break;
        case 'atgm': gap = 1.05; w0 = 0.1; w1 = 0.34; life = 1.25; heat = 0.8; gl = 3; gs = 0.6; len = 1; rad = 0.08; break;
        case 'mlrs': gap = 1.9; w0 = 0.2; w1 = 0.85; life = 2.1; heat = p.age < 1.6 ? 1 : 0; gl = p.age < 1.6 ? 4 : 0; op = p.age < 1.6 ? 0.9 : 0.25; gs = 1; len = 2; rad = 0.11; break;
        case 'ballistic': gap = 2.2; w0 = 0.6; w1 = 2.2; life = 4; heat = 1.2; gl = 7; gs = 3; len = 6; rad = 0.45; bc = 0x6a6a58; break;
        case 'howitzer': gap = 4.5; w0 = 0.08; w1 = 0.3; life = 0.6; op = 0.3; len = 0.7; rad = 0.09; break;
        case 'shell': gl = 4; gs = 0.55; len = 0.6; rad = 0.06; break;
        case 'smoke': gap = 0.55; w0 = 0.06; w1 = 0.26; life = 0.8; op = 0.7; len = 0.16; rad = 0.045; break;
        case 'mortar': gap = 3.2; w0 = 0.05; w1 = 0.2; life = 0.4; op = 0.25; len = 0.4; rad = 0.05; break;
        case 'bomb': gap = 3.5; w0 = 0.08; w1 = 0.3; life = 0.7; op = 0.25; len = 2.2; rad = 0.18; bc = 0x55584a; break;
        case 'jet': gap = 3; w0 = 0.14; w1 = 0.5; life = 1.4; op = 0.45; gl = 6; gs = 1.6; len = 0; break;
        case 'grenade': len = 0.14; rad = 0.05; break;
      }
      let qx = this.pp[o], qy = this.pp[o + 1], qz = this.pp[o + 2]; if (gap > 0) { if (this.q < 0.6) gap *= 1.6; const L = Math.hypot(x - qx, y - qy, z - qz); let n = Math.floor(L / gap); if (n > 24 || !vis) { qx = x; qy = y; qz = z; n = 0; } const ex = (x - qx) / (L || 1), ey = (y - qy) / (L || 1), ez = (z - qz) / (L || 1); for (let j = 1; j <= n; j++) { qx += ex * gap; qy += ey * gap; qz += ez * gap; const tb = t - Math.hypot(x - qx, y - qy, z - qz) / v, st = Math.min(8, gap * 1.15 / (w0 + 0.25 * (w1 - w0))); if (p.kind === 'jet') { for (let sd = -1; sd <= 1; sd += 2) this.puff(S.trail, tb, qx - dz * 3.6 * sd - dx * 3, qy, qz + dx * 3.6 * sd - dz * 3, 0, 0, 0, life, w0, w1, WHITE, 1, 0, op, dx, dy, dz, st); } else this.puff(S.trail, tb, qx - dx * len, qy - dy * len, qz - dz * len, this.rr(-0.3, 0.3), this.rr(-0.2, 0.3), this.rr(-0.3, 0.3), life * this.rr(0.8, 1.2), w0, w1 * this.rr(0.85, 1.15), col, 1, heat, op, dx, dy, dz, st); } this.pp[o] = qx; this.pp[o + 1] = qy; this.pp[o + 2] = qz; }
      if (!vis) continue; if (gl > 0) { const n = !this.drawProjectiles ? 0 : this.ticks(t, ctx.simDt, 34, p.id * 0.37), bk = p.kind === 'jet' ? 6 : len * 0.6; for (let j = 0; j < n; j++) { this.glow(0, t, x - dx * bk, y - dy * bk, z - dz * bk, vx, vy, vz, 0.075, gs, gs, 0, 0, HOT, gl); if (p.kind !== 'shell') this.glow(4, t, x - dx * bk, y - dy * bk, z - dz * bk, vx, vy, vz, 0.075, gs * 0.3, 0, 0, 0, HOT, gl, -dx * gs * 2, -dy * gs * 2, -dz * gs * 2); else this.glow(1, t, x, y, z, vx, vy, vz, 0.07, 0.07, 0.05, 0.02, 0, HOT, 6); } if (gl >= 3) this.cand(x - dx * bk, y - dy * bk + 0.3, z - dz * bk, HOT[0], HOT[1], HOT[2], p.kind === 'ballistic' ? 300 : 26, p.kind === 'ballistic' ? 30 : 9, 9, p.layer); }
      const lay = ctx.underground ? 1 : 0; if (this.drawProjectiles && len > 0 && bn < 96 && p.layer === lay && (ctx.reveal || this.seen(ctx, x, z))) { this.bodyQ.setFromUnitVectors(this.X, this.D.set(dx, dy, dz)); this.bodyM.compose(this.V.set(x, y, z), this.bodyQ, this.sc.set(len, rad * 2, rad * 2)); this.body.setMatrixAt(bn, this.bodyM); this.body.setColorAt(bn++, this.bodyC.set(bc)); }
    }
    this.body.count = bn; this.body.visible = bn > 0; if (bn) { this.body.instanceMatrix.needsUpdate = true; if (this.body.instanceColor) this.body.instanceColor.needsUpdate = true; }
  }
  private seen(ctx: FrameCtx, x: number, z: number): boolean { const n = this.map.size, f = ctx.sim.fog(ctx.viewer); return f[cl(z | 0, 0, n - 1) * n + cl(x | 0, 0, n - 1)] === 2; }

  // ------------------------------------------------------------------ ışık havuzu
  private C = new Float32Array(8 * 9); private cn = 0;
  /** En iyi N adayı küçük sıralı tabloda tut */
  private cand(x: number, y: number, z: number, r: number, g: number, b: number, I: number, range: number, pri: number, layer: number): void {
    if (layer !== this.viewLayer || I < 0.5) return; const d = Math.hypot(x - this.focus.x, z - this.focus.z); if (d > this.rad + range) return; const sc = pri * (0.4 + Math.min(1.5, I / 80)) / (1 + d / this.rad); let i = this.cn; if (i === this.nl) { let m = 0; for (let j = 1; j < i; j++) if (this.score[j] < this.score[m]) m = j; if (this.score[m] >= sc) return; i = m; } else this.cn++; this.score[i] = sc; const o = i * 9, C = this.C; C[o] = x; C[o + 1] = y; C[o + 2] = z; C[o + 3] = r; C[o + 4] = g; C[o + 5] = b; C[o + 6] = I; C[o + 7] = range;
  }
  private viewLayer = 0;
  private updateLights(ctx: FrameCtx): void {
    const L = this.L, t = ctx.time; for (let i = 0; i < MAXL; i++) { const o = i * LS, a = t - L[o], u = a / L[o + 1]; if (a < 0 || u >= 1 || L[o + 1] === 0) continue; const k = (1 - u) * (1 - u); if (!ctx.reveal && !this.seen(ctx, L[o + 3], L[o + 5]) && L[o + 2] < 60) continue; this.cand(L[o + 3], L[o + 4], L[o + 5], L[o + 6], L[o + 7], L[o + 8], L[o + 9] * k, L[o + 10], L[o + 2], L[o + 11]); }
    for (let i = 0; i < 8; i++) { const l = this.lights[i], P = this.U.uPL.value[i], c = this.U.uPLc.value[i], o = i * 9, C = this.C; if (i < this.cn) { l.position.set(C[o], C[o + 1], C[o + 2]); l.color.setRGB(C[o + 3], C[o + 4], C[o + 5]); l.intensity = C[o + 6]; l.distance = C[o + 7]; P.set(C[o], C[o + 1], C[o + 2], C[o + 7]); c.set(C[o + 3], C[o + 4], C[o + 5]).multiplyScalar(C[o + 6] / Math.PI * 1.3); } else { l.intensity = 0; P.w = 0; } }
  }
  private scan(): void { this.sun = null; this.hemi = null; this.scene.traverse(o => { const d = o as THREE.DirectionalLight, h = o as THREE.HemisphereLight; if (d.isDirectionalLight && (!this.sun || d.intensity > this.sun.intensity)) this.sun = d; if (h.isHemisphereLight && !this.hemi) this.hemi = h; }); }

  // ------------------------------------------------------------------ kare
  update(ctx: FrameCtx): void {
    if (!this.puffs) return; const t = this.now = ctx.time, U = this.U; this.focus.copy(ctx.focus); this.rad = ctx.viewRadius * 1.15 + 6; this.viewLayer = ctx.underground ? 1 : 0; this.cn = 0;
    this.scanT -= ctx.dt; if (this.scanT <= 0) { this.scanT = this.sun ? 5 : 0.5; this.scan(); }
    const sI = this.sunGain * (this.sun ? this.sun.intensity : 3.2) / Math.PI, sc = this.sun ? this.sun.color : env.uSunColor.value, hI = this.skyGain * (this.hemi ? this.hemi.intensity : 1.7) / Math.PI, sk = this.hemi ? this.hemi.color : env.uSkyColor.value, gc = this.hemi ? this.hemi.groundColor : env.uGroundColor.value, ug = ctx.underground;
    U.uSunI.value.set(sc.r, sc.g, sc.b).multiplyScalar(ug ? 0.12 : sI); U.uSkyI.value.set(sk.r, sk.g, sk.b).multiplyScalar(ug ? hI * 0.5 : hI); U.uGndI.value.set(gc.r, gc.g, gc.b).multiplyScalar(hI);
    if (ctx.simDt > 0) { this.emitUnits(ctx); this.emitFires(ctx); } this.emitProjectiles(ctx); this.updateLights(ctx);
    U.uT.value = t; U.uPx.value = 2 * Math.tan(ctx.camera.fov * Math.PI / 360) / Math.max(1, innerHeight) / ctx.camera.zoom;
    const cam = ctx.camera, e = cam.matrixWorld.elements, dx = -e[8], dy = -e[9], dz = -e[10], cx = e[12], cy = e[13], cz = e[14], cd = Math.hypot(cx - ctx.focus.x, cy - ctx.focus.y, cz - ctx.focus.z), w = env.uWind.value, wk = (0.35 + w.z) * 2.6, fx = ctx.focus.x, fz = ctx.focus.z, vl = this.viewLayer, R = this.rad;
    this.puffs.collect(t, vl, fx, fz, R + 10, true, cx, cy, cz, dx, dy, dz, Math.max(1, cd - R * 1.3), cd + R * 1.3, w.x * wk, w.y * wk);
    this.glows.collect(t, vl, fx, fz, R + 60, false, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0); this.chunks.collect(t, vl, fx, fz, R + 14, false, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0); this.decals.collect(t, vl, fx, fz, R + 20, false, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0);
    if (this.hdirty) { this.hdirty = false; this.hgt.needsUpdate = true; }
    this.flash = this.flash > 0.004 ? this.flash * Math.exp(-ctx.dt * 6) : 0;
    for (let i = 0; i < 4; i++) { const o = i * 4, D = this.distortion[i], a = t - this.dist4[o], u = a / (this.dist4[o + 2] || 1); if (a < 0 || u >= 1) { D.strength = 0; continue; } D.r = this.dist4[o + 1] * (0.6 + 4.2 * (1 - Math.pow(1 - u, 2))); D.strength = (1 - u) * (1 - u); }
  }
  dispose(): void {
    if (!this.puffs) return; for (const m of this.meshes) { this.scene.remove(m); (m.material as THREE.Material).dispose(); } this.meshes.length = 0; this.puffs.dispose(); this.glows.dispose(); this.chunks.dispose(); this.decals.dispose(); this.scene.remove(this.body); this.body.geometry.dispose(); (this.body.material as THREE.Material).dispose(); this.body.dispose();
    for (const l of this.lights) this.scene.remove(l); this.lights.length = 0; this.hgt.dispose(); this.atlas.dispose(); this.sun = this.hemi = null;
  }
}
export type { Unit };
