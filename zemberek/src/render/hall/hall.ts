import * as THREE from 'three';
import type { FrameCtx, GameEvent, RenderModule } from '../../core/types';
import { buildFloor, buildGears, buildShell, buildWood } from './stageParts';
import { buildChandelier, buildHouse } from './houseParts';
import { CHANDELIERS, LAMPS, glowPoints } from './lamps';
import { HU, floorMaterial, gearMaterial, hallMaterial, initTextures } from './material';

/** Sahne + salon mimarisi. 7 çizim çağrısı. */
export class Hall implements RenderModule {
  readonly group = new THREE.Group();
  private house!: THREE.Mesh; private chand!: THREE.InstancedMesh; private mats: THREE.Material[] = [];
  private acc = 0; private last = NaN; private kick = 0; private speed = 1; private first = true; private fwd = new THREE.Vector3();
  init(scene: THREE.Scene): void {
    initTextures(); LAMPS.length = 0;
    const mat = hallMaterial(), add = (g: THREE.BufferGeometry, m: THREE.Material, cast = false) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.castShadow = cast; o.matrixAutoUpdate = false; this.group.add(o); return o; };
    const floor = floorMaterial(), gear = gearMaterial(); this.mats = [mat, floor, gear];
    add(buildFloor(), floor).name = 'hall-floor'; add(buildWood(), mat, true).name = 'hall-wood'; add(buildShell(), mat).name = 'hall-shell'; const gm = add(buildGears(), gear); gm.name = 'hall-gears'; gm.receiveShadow = false;
    this.house = add(buildHouse(), mat); this.house.name = 'hall-house'; this.house.receiveShadow = false;
    const ch = buildChandelier(), c = this.chand = new THREE.InstancedMesh(ch.geo, mat, CHANDELIERS.length), o = new THREE.Object3D(); c.name = 'hall-chandeliers'; CHANDELIERS.forEach((q, i) => { o.position.set(q.x, q.y, q.z); o.scale.setScalar(q.s); o.updateMatrix(); c.setMatrixAt(i, o.matrix); for (const l of ch.lamps) LAMPS.push({ x: q.x + l[0] * q.s, y: q.y + l[1] * q.s, z: q.z + l[2] * q.s, size: 1.05 * q.s, k: .3 }); }); c.computeBoundingSphere(); this.group.add(c);
    this.group.add(glowPoints()); scene.add(this.group);
  }
  update(ctx: FrameCtx): void {
    const dt = Math.min(.1, ctx.dt || 0), sp = THREE.MathUtils.clamp(ctx.spring ?? 1, 0, 1);
    // --- dişliler: vuruşun yarısında bir tık; zemberek düşünce ağırlaşır ve titrer ---
    let d = Number.isFinite(this.last) ? ctx.beat - this.last : 0; this.last = ctx.beat; if (!(d > 0 && d < 1)) d = dt * .8;   // başa sarma / müzik dururken boşta tıkırtı
    const want = ctx.phase === 'broken' ? 0 : .12 + .88 * THREE.MathUtils.smoothstep(sp, .02, .5); this.speed += (want - this.speed) * Math.min(1, dt * 2.5);
    this.acc += d * this.speed; const s = this.acc * 2, i = Math.floor(s), f = s - i; const u = Math.min(1, f / .34), ease = 1 - Math.exp(-u * 6) * Math.cos(u * 9);   // hızlı adım, küçük geri tepme
    this.kick += (0 - this.kick) * Math.min(1, dt * 1.6);
    HU.uGear.value = (i + ease) * .3142 + this.kick; const calm = ctx.reducedMotion ? .2 : 1, weak = THREE.MathUtils.smoothstep(.45 - sp, 0, .45);
    HU.uShake.value = weak * calm * .035 * (Math.sin(ctx.time * 41) + .6 * Math.sin(ctx.time * 67 + 1)); HU.uSwing.value = Math.sin(this.acc * Math.PI * 2) * (.35 + 1.1 * sp) * (ctx.phase === 'broken' ? this.speed : 1);
    // --- ışıklar: çalarken salon kararır, menü ve selamda yanar; zemberek azalınca lambalar cılızlaşır ---
    const h = ctx.phase === 'play' || ctx.phase === 'wind' ? .4 : ctx.phase === 'broken' ? .55 : ctx.phase === 'tune' ? .7 : 1; HU.uHouse.value = this.first ? h : HU.uHouse.value + (h - HU.uHouse.value) * Math.min(1, dt * 1.3);
    HU.uLamp.value = (1 - .3 * weak) * (1 - weak * calm * .16 * Math.max(0, Math.sin(ctx.time * 9) * Math.sin(ctx.time * 23.7))) * (1 + .06 * ctx.energy.low * calm); this.first = false;
    // --- görünmeyen yarıyı çizme ---
    ctx.camera.getWorldDirection(this.fwd); const back = ctx.camera.position.z < 2.2 && this.fwd.z < -.8; this.house.visible = !back;
  }
  onEvent(e: GameEvent): void { if (e.k === 'wind') this.kick += THREE.MathUtils.clamp(e.amount ?? 0, -1, 1) * 1.2; }
  dispose(): void { this.group.removeFromParent(); this.group.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); }); for (const m of this.mats) m.dispose(); for (const u of [HU.uPanel, HU.uDamask, HU.uRosette, HU.uAO]) u.value?.dispose(); }
}
