// Sahne ışığı: sabit 9 ışık (1 gölgeli ana spot, 4 bölge spotu, 1 dekor spotu, kontur, dolgu, salon). Sonradan ışık eklenmez. Özgün kod.
import * as THREE from 'three';
import type { FrameCtx, GameEvent, Phase, PieceId, RenderModule } from '../../core/types';
import { SEATS, ZONES, ZONE_IDS, ZONE_OF } from '../../core/layout';
import { U } from '../shared/stage';
import { makeHallEnv } from './env';
import { Beams, Dust } from './atmosphere';
import { MENU_MOOD, MOODS, type Mood } from './moods';
import { ATMOS, LOOK_STATE as G } from './state';

/** taban güçler (three fiziksel birim, kandela / lüks) */
const POWER = { key: 88, zone: 260, decor: 235, rim: 1.15, hemi: .4, house: 1000, env: .5 };
interface PhaseLevels { power: number; key: number; rim: number; beams: number; house: number; decor: number; zone: number; env: number; expo: number; vig: number }
const PH: Record<Phase, PhaseLevels> = {
  menu:   { power: .8, key: .5, rim: 1.35, beams: 1.35, house: .1, decor: .7, zone: .55, env: .7, expo: 1, vig: .1 },
  tune:   { power: .8, key: .85, rim: .9, beams: .8, house: .5, decor: .5, zone: .2, env: .85, expo: 1, vig: 0 },
  wind:   { power: .85, key: .8, rim: 1.1, beams: 1.15, house: .06, decor: .55, zone: .25, env: .8, expo: 1, vig: .08 },
  play:   { power: 1, key: 1, rim: 1, beams: 1, house: .05, decor: 1, zone: 0, env: 1, expo: 1, vig: 0 },
  bow:    { power: 1.1, key: 1.1, rim: .9, beams: .8, house: 1, decor: .9, zone: .5, env: 1.25, expo: 1.03, vig: -.12 },
  broken: { power: 1, key: .8, rim: .9, beams: .7, house: .02, decor: .5, zone: 0, env: .6, expo: .95, vig: .2 },
};
const COLD = new THREE.Color(0x7fb0bd), WHITE = new THREE.Color(1, 1, 1), WARM_BOW = new THREE.Color(0xffdcb0);
const NUM = ['keyI', 'rimI', 'fill', 'decorI', 'beamI', 'backI', 'fogD', 'env', 'exposure', 'sat', 'contrast', 'vignette'] as const;
const COL = ['key', 'rim', 'sky', 'ground', 'decor', 'beam', 'back', 'fog', 'gain', 'shadow'] as const;
const LV = Object.keys(PH.menu) as (keyof PhaseLevels)[];
const clamp01 = (v: number) => v < 0 ? 0 : v > 1 ? 1 : v === v ? v : 0;
const sstep = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export class StageLight implements RenderModule {
  private scene!: THREE.Scene; private key!: THREE.SpotLight; private rim!: THREE.DirectionalLight; private hemi!: THREE.HemisphereLight; private decor!: THREE.SpotLight; private house!: THREE.PointLight; private zones: THREE.SpotLight[] = [];
  private beams!: Beams; private dust!: Dust; private envRT!: THREE.WebGLRenderTarget; private fog = new THREE.FogExp2(0x0c2a2f, .012); private bg = new THREE.Color(0x0a1416);
  // yumuşatılmış ruh hâli
  private n = {} as Record<(typeof NUM)[number], number>; private c = {} as Record<(typeof COL)[number], THREE.Color>; private l = { ...PH.menu }; private keyPos = new THREE.Vector3(); private rimPos = new THREE.Vector3();
  private targets = new Map<Mood, Record<string, THREE.Color>>(); private started = false;
  private dyn = .5; private en = .4; private spring = 1; private bump = [0, 0, 0, 0]; private zl = [0, 0, 0, 0]; private swell = 0; private frame = 0; private quality: 'low' | 'high' | null = null;
  private zoneCol = ZONE_IDS.map(z => new THREE.Color(ZONES[z].color)); private v = new THREE.Vector3(); private tc = new THREE.Color(); private kc = new THREE.Color();

  init(scene: THREE.Scene, renderer: THREE.WebGLRenderer): void {
    this.scene = scene; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    this.envRT = makeHallEnv(renderer); scene.environment = this.envRT.texture; scene.environmentIntensity = POWER.env; scene.fog = this.fog; scene.background = this.bg;
    const spot = (range: number, ang: number, pen: number) => { const s = new THREE.SpotLight(0xffffff, 0, range, ang, pen, 2); scene.add(s, s.target); return s; };
    const k = this.key = spot(46, .56, 1); k.decay = 1;   // ters kare yerine doğrusal: arka sıralar ön sıralar kadar okunur
    k.target.position.set(0, .7, -5.6); k.castShadow = true; k.shadow.mapSize.set(2048, 2048); k.shadow.camera.near = 4.5; k.shadow.camera.far = 30; k.shadow.bias = -.0003; k.shadow.normalBias = .025; k.shadow.radius = 2.2; k.shadow.autoUpdate = false; k.shadow.needsUpdate = true;
    this.decor = spot(30, .92, 1); this.decor.position.set(0, 6.4, -7.4); this.decor.target.position.set(0, 4.6, -16);
    this.rim = new THREE.DirectionalLight(0xffffff, 0); this.rim.target.position.set(0, .8, -4); scene.add(this.rim, this.rim.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 0); scene.add(this.hemi);
    this.house = new THREE.PointLight(0xffc88a, 0, 0, 1.6); this.house.position.set(0, 9.5, 13); scene.add(this.house);
    this.beams = new Beams(); this.dust = new Dust(this.beams); scene.add(this.dust.points);
    // bölge spotları: koltukların ağırlık merkezine, önden-yukarıdan
    ZONE_IDS.forEach((z, i) => {
      let x = 0, y = 0, zz = 0, m = 0, r = 0; for (const s of SEATS) if (ZONE_OF[s.section] === z) { x += s.x; y += s.y; zz += s.z; m++; } x /= m; y /= m; zz /= m; for (const s of SEATS) if (ZONE_OF[s.section] === z && s.section !== 'harp') r = Math.max(r, Math.hypot(s.x - x, s.z - zz));
      const s = spot(20, .5, 1); s.color.copy(this.zoneCol[i]); s.position.set(x * .72, 8.6, zz + 3.4); s.target.position.set(x, y + .8, zz); s.angle = Math.min(.62, Math.atan((r + .7) / 8)); this.zones.push(s);
      const b = this.beams.list[4 + i]; b.p.set(x * .8, 9.4, zz + 1.2); b.d.set(x, y, zz).sub(b.p).normalize(); b.len = 10.6; b.tan = Math.tan(s.angle * .62);
    });
    const aim = (i: number, p: [number, number, number], to: [number, number, number], len: number, tan: number) => { const b = this.beams.list[i]; b.p.set(...p); b.d.set(...to).sub(b.p).normalize(); b.len = len; b.tan = tan; };
    aim(1, [-8.6, 9.6, -10.4], [.8, .2, -4.4], 14.5, .17); aim(2, [8.6, 9.6, -10.4], [-.8, .2, -4.4], 14.5, .17); aim(3, [0, 11.5, -5.6], [0, 0, -5.9], 12.5, .3); aim(8, [0, 10.8, -13.3], [0, .4, -4.6], 15, .36);
    this.beams.list[0].len = 17; this.beams.list[0].tan = .5;
    for (const m of [MENU_MOOD, ...Object.values(MOODS)]) { const o: Record<string, THREE.Color> = {}; for (const kk of COL) o[kk] = new THREE.Color(m[kk]); this.targets.set(m, o); }
    for (const kk of COL) this.c[kk] = new THREE.Color();
  }

  onEvent(e: GameEvent, ctx: FrameCtx): void {
    if (e.k === 'judge') {
      if (e.grade === 'kacti' && !ctx.reducedMotion) G.miss = Math.max(G.miss, e.what === 'beat' ? .7 : 1);
      if (e.what === 'cue' && e.zone && (e.grade === 'parlak' || e.grade === 'iyi')) { const i = ZONE_IDS.indexOf(e.zone); if (i >= 0) this.bump[i] = 1; }
      if ((e.what === 'cut' || e.what === 'hold') && e.grade === 'parlak') this.swell = 1;
    } else if (e.k === 'mark') this.swell = 1; else if (e.k === 'rose') this.swell = Math.max(this.swell, .6);
  }

  update(ctx: FrameCtx): void {
    const dt = Math.min(.1, Math.max(0, ctx.dt || 0)), first = !this.started; this.started = true;
    const ease = (tau: number) => first ? 1 : 1 - Math.exp(-dt / tau);
    const mood = ctx.phase === 'menu' ? MENU_MOOD : MOODS[(ctx.piece?.id ?? '') as PieceId] ?? MENU_MOOD, T = this.targets.get(mood)!, L = PH[ctx.phase] ?? PH.play;
    // --- yumuşak geçişler
    const km = ease(1.1), kl = ease(ctx.phase === 'bow' ? .9 : .7);
    for (const k of NUM) { const v = this.n[k]; this.n[k] = v === undefined ? mood[k] : v + (mood[k] - v) * km; }
    for (const k of COL) this.c[k].lerp(T[k], km);
    for (const k of LV) this.l[k] += (L[k] - this.l[k]) * kl;
    this.v.set(...mood.keyPos); this.keyPos.lerp(this.v, km); this.v.set(...mood.rimPos); this.rimPos.lerp(this.v, km);
    const calm = ctx.reducedMotion, n = this.n, c = this.c, l = this.l;
    this.dyn += (clamp01(ctx.dyn) - this.dyn) * ease(.55); this.en += (clamp01(ctx.energy.all) - this.en) * ease(calm ? .6 : .14); this.swell *= 1 - (first ? 0 : ease(.9)); G.miss = calm ? 0 : G.miss * Math.exp(-dt / .2); if (G.miss < .004) G.miss = 0;
    G.glow += ((ctx.combo >= 50 && ctx.phase === 'play' ? Math.min(1, .6 + (ctx.combo - 50) / 150) : 0) - G.glow) * ease(1.4);
    const playing = ctx.phase === 'play' || ctx.phase === 'wind' || ctx.phase === 'broken'; this.spring += ((playing ? clamp01(ctx.spring) : 1) - this.spring) * ease(.35);
    // --- zemberek → ampul: .35 altında titrer, soğur; 0'da söner
    const t = ctx.time, weak = 1 - sstep(.02, .38, this.spring); let life = ctx.phase === 'wind' ? .4 + .6 * this.spring : 1 - .82 * weak;
    if (weak > 0 && !calm && ctx.phase !== 'wind') { const f = Math.sin(t * 23.1) * Math.sin(t * 7.3 + 1.1) + .6 * Math.sin(t * 41.7 + 2.) * Math.sin(t * 3.1); life *= 1 - weak * .42 * clamp01(f * .9 - .05); }
    if (ctx.phase === 'broken') { const p = ctx.phaseTime; life = Math.max(.045, life * (1 - sstep(.1, 3.4, p))); if (!calm && p < 4.5) life += .22 * Math.max(0, Math.sin(p * 9.) * Math.sin(p * 2.3)) * (1 - sstep(1.2, 4.5, p)); }
    const cold = clamp01(weak * .75 + (ctx.phase === 'broken' ? sstep(0, 3, ctx.phaseTime) * .6 : 0));
    const breath = ctx.phase === 'play' ? .68 + .58 * this.dyn : 1, pulse = 1 + (this.en - .4) * (calm ? .06 : .2) + this.swell * .16, P = l.power * life * breath * pulse;
    // --- ışıklar
    this.kc.copy(c.key).lerp(COLD, cold); if (ctx.phase === 'bow') this.kc.lerp(WARM_BOW, .4);
    this.key.color.copy(this.kc); this.key.position.copy(this.keyPos); this.key.intensity = POWER.key * n.keyI * l.key * P;
    this.rim.color.copy(c.rim); this.rim.position.copy(this.rimPos); this.rim.intensity = POWER.rim * n.rimI * l.rim * (.35 + .65 * life) * (.85 + .3 * this.dyn);
    this.hemi.color.copy(c.sky); this.hemi.groundColor.copy(c.ground); this.hemi.intensity = POWER.hemi * n.fill * (.3 + .7 * life) * (.86 + .22 * this.dyn);
    this.decor.color.copy(c.decor).lerp(COLD, cold * .6); this.decor.intensity = POWER.decor * n.decorI * l.decor * (.25 + .75 * life) * (.8 + .35 * this.dyn);
    this.house.intensity = POWER.house * l.house * (.3 + .7 * life);
    this.scene.environmentIntensity = POWER.env * n.env * l.env * (.28 + .72 * life) * (.85 + .25 * this.dyn);
    this.fog.color.copy(c.fog).multiplyScalar(.25 + .75 * life); this.fog.density = n.fogD; this.bg.copy(this.fog.color).multiplyScalar(.6);
    U.uMood.value.copy(this.kc).multiplyScalar(.3 + .7 * life);
    // --- ışınlar
    const B = this.beams.list, H = n.beamI * l.beams * (.55 + .6 * this.dyn) * (1 + .35 * (this.en - .4) + this.swell * .4);
    B[0].p.copy(this.keyPos); B[0].d.set(0, .7, -5.2).sub(B[0].p).normalize(); B[0].col.copy(this.kc).multiplyScalar(.16 * P * n.beamI);
    B[1].col.copy(c.beam).lerp(COLD, cold).multiplyScalar(9 * H * life); B[2].col.copy(c.beam).lerp(c.rim, .55).multiplyScalar(8 * H * life); B[3].col.copy(this.kc).multiplyScalar(2.6 * H * life);
    B[8].col.copy(c.back).multiplyScalar(2.3 * n.backI * l.decor * (.3 + .7 * life) * (.7 + .5 * this.dyn));
    if (!calm) for (let i = 1; i < 3; i++) { const b = B[i], s = i === 1 ? 1 : -1; b.d.set(s * (.8 + Math.sin(t * .13 + i) * 1.4), .2, -4.4 + Math.cos(t * .11) * .8).sub(b.p).normalize(); }
    const kz = ease(.12), kb = first ? 0 : Math.exp(-dt / .5);
    for (let i = 0; i < 4; i++) {
      this.bump[i] *= kb; this.zl[i] += (clamp01(ctx.attention[ZONE_IDS[i]] ?? 0) - this.zl[i]) * kz; const a = this.zl[i], v = (.1 + l.zone * .5 + a * 1.25 + this.bump[i] * .7) * (.25 + .75 * life);
      this.zones[i].intensity = POWER.zone * v; B[4 + i].col.copy(this.zoneCol[i]).multiplyScalar(15 * (a * a * .9 + this.bump[i] * .5 + l.zone * .17) * (.25 + .75 * life));
    }
    this.beams.sync();
    // --- toz
    this.tc.copy(this.kc).multiplyScalar(.5 * life + .05); this.dust.u.uAmb.value.copy(this.tc); this.dust.u.uGold.value = G.glow + (ctx.phase === 'bow' ? .6 : 0); this.dust.u.uCalm.value = calm ? 1 : 0;
    this.dust.u.uPx.value = ATMOS.res.value.y > 1 ? ATMOS.res.value.x : 700;
    // --- derecelendirme
    G.exposure = n.exposure * l.expo; G.sat = n.sat * (1 - .5 * cold); G.contrast = n.contrast; G.vignette = n.vignette + l.vig + cold * .12 - this.dyn * .05; G.bloom = .42 + .1 * this.dyn; G.haze = 1;
    G.gain.copy(c.gain).lerp(WHITE, 0); G.gain.b *= 1 + cold * .05; G.gain.r *= 1 - cold * .05; G.shadow.copy(c.shadow);
    // --- kalite, gölge sıklığı
    if (ctx.quality !== this.quality) { this.quality = ctx.quality; const low = ctx.quality === 'low', sh = this.key.shadow; this.dust.setCount(low ? 500 : 1500); const sz = low ? 1024 : 2048; if (sh.mapSize.x !== sz) { sh.mapSize.set(sz, sz); sh.map?.dispose(); (sh as { map: unknown }).map = null; } sh.needsUpdate = true; }
    if (this.frame++ % (ctx.quality === 'low' ? 3 : 2) === 0) this.key.shadow.needsUpdate = true;
  }

  dispose(): void { for (const o of [this.key, this.decor, this.rim, ...this.zones]) { o.target.removeFromParent(); o.removeFromParent(); o.dispose(); } this.hemi.removeFromParent(); this.house.removeFromParent(); this.beams.dispose(); this.dust.dispose(); this.envRT.dispose(); if (this.scene.environment === this.envRT.texture) this.scene.environment = null; if (this.scene.fog === this.fog) this.scene.fog = null; }
}
