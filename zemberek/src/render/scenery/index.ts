// Oyuncak tiyatro: her esere bir kâğıt düş sahnesi. export: Scenery
import * as THREE from 'three';
import type { FrameCtx, GameEvent, PieceId, RenderModule } from '../../core/types';
import { Curtain } from './curtain';
import { G, initTextures, type Beat, type Diorama } from './paper';
import { clamp } from './shapes';
import { SCENES } from './scenes';

const FALL = .55, RISE = .85;                                    // sn: perde iner / kalkar (toplam ≤ 1.5)
export class Scenery implements RenderModule {
  root = new THREE.Group(); private curtain!: Curtain; private cur: Diorama | null = null; private curId: PieceId | null = null; private want: PieceId | null = null; private wait = 0; private ready = true; private renderer!: THREE.WebGLRenderer; private scene!: THREE.Scene;
  private marks = 0; private vb = 0; private lastBeat = 0; private p = 0;
  private b: Beat = { beat: 0, tick: 0, hit: 0, bar: 0, p: 0, dt: 0, time: 0, dyn: .5, all: 0, low: 0, high: 0, brass: 0, wind: 0, str: 0, drum: 0, calm: false, hi: true, mark: 0, markT: 99, nMarks: 1 };
  init(scene: THREE.Scene, renderer: THREE.WebGLRenderer): void { this.scene = scene; this.renderer = renderer; initTextures(); this.root.name = 'scenery'; scene.add(this.root); this.curtain = new Curtain(); this.curtain.build(); this.root.add(this.curtain.root); }
  /** Dekoru değiştirir; perde kapalıyken takas edilir. null = kapalı yıldızlı perde ve kurmalı ay. */
  setPiece(id: PieceId | null): void { this.want = id && SCENES[id] ? id : null; }
  get piece(): PieceId | null { return this.want; }
  private swap(ctx: FrameCtx): void {
    this.cur?.dispose(); this.cur = null; this.curId = this.want; const make = this.curId && SCENES[this.curId]; this.b.mark = 0; this.b.markT = 99; this.p = 0; this.marks = 0; G.uFlash.value.setRGB(0, 0, 0); if (!make) return;
    this.cur = make(); this.cur.build(); this.cur.chain(); this.cur.sync(); this.root.add(this.cur.root); this.wait = .3; this.ready = false; const me = this.cur;
    void this.renderer.compileAsync(this.cur.root, ctx.camera, this.scene).then(() => { if (me === this.cur) this.ready = true; }, () => { this.ready = true; });
  }
  update(ctx: FrameCtx): void {
    const b = this.b, dt = ctx.dt, playing = ctx.phase === 'play' && !!ctx.piece;
    // oyun dışında dekor kendi kendine, sakin bir tempoda tıkırdar; geçişte sıçrama olmasın diye fark biriktirilir
    if (playing) { const d = ctx.beat - this.lastBeat; this.vb += d > 0 && d < 2 ? d : 0; } else this.vb += dt * (ctx.phase === 'broken' ? .25 : 1.1); this.lastBeat = ctx.beat;
    const frac = playing ? ctx.beat - Math.floor(ctx.beat) : this.vb % 1, whole = this.vb - (playing ? 0 : frac), B = playing ? this.vb : whole + frac; const f = frac; b.beat = B; b.tick = B - f + 1 - Math.exp(-f * 8) * Math.cos(f * 15); b.hit = Math.exp(-f * 5) * (playing ? 1 : .35); b.dt = dt; b.time = ctx.time;
    const target = playing ? clamp(ctx.q / Math.max(1, ctx.piece!.length)) : ctx.phase === 'bow' ? 1 : ctx.phase === 'menu' ? .5 : ctx.phase === 'broken' ? this.p : 0; this.p += (target - this.p) * (Math.abs(target - this.p) > .2 && b.markT > 90 && this.curtain.open < .1 ? 1 : 1 - Math.exp(-dt * 2.5)); b.p = this.p;
    const a = ctx.activity, k = 1 - Math.exp(-dt * 10), mx = Math.max; b.dyn += (ctx.dyn - b.dyn) * k * .4; b.all += (ctx.energy.all - b.all) * k; b.low += (ctx.energy.low - b.low) * k; b.high += (ctx.energy.high - b.high) * k; b.brass += (mx(a.hn, a.tp, a.tb, a.tu) - b.brass) * k; b.wind += (mx(a.fl, a.ob, a.cl, a.bn) - b.wind) * k; b.str += (mx(a.vln1, a.vln2, a.vla, a.vc) - b.str) * k; b.drum += (mx(a.timp, a.perc) - b.drum) * k * 1.5; b.calm = ctx.reducedMotion; b.hi = ctx.quality !== 'low'; b.markT += dt; b.nMarks = Math.max(1, ctx.piece?.marks?.length ?? 1);
    G.uTime.value = ctx.time; G.uBeat.value = b.beat; G.uTick.value = b.tick; G.uHit.value = b.hit; G.uE.value.set(b.all, b.low, b.high); G.uP.value = b.p; G.uDyn.value = b.dyn; G.uSway.value = (b.calm ? .4 : 1) * (.55 + .9 * b.all);
    const c = this.curtain; if (this.want !== this.curId) { c.open = Math.max(0, c.open - dt / FALL); if (c.open <= 0) this.swap(ctx); }
    else if (this.cur) { this.wait -= dt; if (this.ready || this.wait <= 0) c.open = Math.min(1, c.open + dt / RISE); } else c.open = Math.max(0, c.open - dt / FALL);
    G.uLit.value = .15 + .85 * clamp(c.open * 1.6) * (.6 + .4 * clamp(ctx.spring * 2.5)); const fl = G.uFlash.value; fl.multiplyScalar(Math.exp(-dt * 9));
    if (this.cur) { this.cur.root.visible = c.open > .01; this.cur.update(b); this.cur.sync(); } c.update(b);
  }
  onEvent(e: GameEvent, ctx: FrameCtx): void {
    if (e.k === 'mark') { this.b.mark = e.index; if (this.marks++ > 0 || e.index > 0) { this.b.markT = 0; this.cur?.mark?.(e.index, this.b); } }
    else if (e.k === 'note') { if (this.cur && ctx.level[e.section] > .3) this.cur.note?.(e.section, e.vel / 127, e.dur, e.midi, this.b); }
  }
  dispose(): void { this.cur?.dispose(); this.curtain.dispose(); this.root.removeFromParent(); }
}
