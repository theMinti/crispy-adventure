// Malzeme kapları: tezgâha dizilim, üzerine gelme, kaldırıp eğerek dökme. Kaplar containers.ts/fresh.ts, etiketler labels.ts, akış pour.ts.
import * as THREE from 'three';
import { LINEUP, STATIONS } from '../../core/layout';
import { clamp, damp, smooth } from '../../core/rng';
import type { IngredientsModule } from '../contracts';
import { glowMat, haloMat } from './mats';
import { labelsReady } from './labels';
import { createProp, type Prop } from './props';
import { Pourer, fallTime, flowOf, type Flow } from './pour';
export { labelsReady };
/** Tek kap (küçük resim, raf, depo). Etiket yazı tipi için önce `await labelsReady`. */
export function createIngredientProp(id: string): THREE.Object3D { return createProp(id).root; }
interface Entry { p: Prop; f: Flow; home: THREE.Vector3; yaw: number; age: number; delay: number; gone: number; hov: number; /** 0 tezgâhta, 1 dökme duruşu */ s: number; top: THREE.Vector3 }
export function createIngredients(): IngredientsModule {
  const group = new THREE.Group(), map = new Map<string, Entry>(), leaving: Entry[] = [], pour = new Pourer(), target = new THREE.Vector3(), mouth = new THREE.Vector3(), cam = STATIONS.bench.p; let cur: Entry | null = null, holding = false, hovered: string | null = null, time = 0;
  const uGlow = { value: 0 }, gm = glowMat(uGlow), glow = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(new THREE.BufferGeometry(), gm); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.frustumCulled = false; m.visible = false; m.renderOrder = 6; return m; }), halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), haloMat(uGlow)); halo.visible = false; halo.renderOrder = 1; const items = new THREE.Group(); group.add(items, pour.group, halo, ...glow); let glowOf: Entry | null = null;
  const v = new THREE.Vector3(), w = new THREE.Vector3(), e = new THREE.Euler(), box = new THREE.Box3();
  const width = (x: Entry) => x.p.box.max.x - x.p.box.min.x, height = (x: Entry) => x.p.box.max.y;
  /** Uzunlar dışa, kısalar ortaya; gerçek genişliğe göre aralık, hafif yay, kameraya dönük */
  function arrange() {
    const all = [...map.values()].sort((a, b) => height(b) - height(a)), L: Entry[] = [], R: Entry[] = []; let wl = 0, wr = 0; for (const x of all) { if (wl <= wr) { L.push(x); wl += width(x); } else { R.unshift(x); wr += width(x); } } const row = [...L, ...R], sum = wl + wr, span = LINEUP.x1 - LINEUP.x0 + 0.12, gap = row.length > 1 ? clamp((span - sum) / (row.length - 1), 0.012, 0.085) : 0; let x = -(sum + gap * (row.length - 1)) / 2;
    for (const it of row) { const b = it.p.box, W = width(it), cx = x + W / 2, t = clamp(Math.abs(cx) / LINEUP.x1); x += W + gap; const z = LINEUP.z - 0.045 + 0.11 * t * t - (height(it) > 0.15 ? 0.02 : 0) + (height(it) < 0.08 ? 0.02 : 0); it.yaw = -Math.atan2(cx, cam[2] - z) * 0.7; it.home.set(cx - (b.max.x + b.min.x) / 2, LINEUP.y, z); it.top.set(cx, LINEUP.y + b.max.y, z); }
  }
  function pose(x: Entry, dt: number) {
    const { root, body } = x.p, born = clamp((x.age - x.delay) / 0.44), k = 1 - born, back = 1 + 2.2 * -k * k * k + 1.2 * k * k, sc = Math.max(0.001, x.gone >= 0 ? 1 - smooth(0, 0.18, x.gone) : back); root.visible = x.age >= x.delay; root.scale.setScalar(sc);
    root.position.x = damp(root.position.x, x.home.x, 9, dt); root.position.z = damp(root.position.z, x.home.z, 9, dt); root.position.y = x.home.y + k * k * 0.12; root.rotation.y = damp(root.rotation.y, x.yaw, 9, dt); x.hov = damp(x.hov, hovered === x.p.id && x.s <= 0 ? 1 : 0, 14, dt);
    const s = x.s, f = x.f, ky = smooth(0, 0.5, s), kz = smooth(0.08, 0.55, s), kx = smooth(0.2, 0.76, s), tk = smooth(0.52, 1, s), hv = x.hov * (1 - ky); if (f.mode === 'egg') { body.position.set(0, 0, 0); body.position.y = 0; return; }
    const sh = f.shake && x === cur && holding ? f.shake * smooth(0.9, 1, s) : 0, tilt = x.p.tilt * tk + 0.07 * sh * Math.sin(time * 47); e.set(0.12 * ky, -root.rotation.y * kz, -tilt - 0.05 * hv, 'YXZ'); body.quaternion.setFromEuler(e);
    if (s > 0) { root.updateMatrixWorld(); const off = f.mode === 'spoon' ? -0.098 : -f.vx * fallTime(f); w.set(target.x + off + 0.004 * sh * Math.sin(time * 41), target.y + f.hh + 0.007 * sh * Math.sin(time * 55), target.z); root.worldToLocal(w); v.copy(x.p.mouth).applyQuaternion(body.quaternion); w.sub(v); body.position.set(w.x * kx, w.y * ky + 0.06 * Math.sin(Math.PI * kx), w.z * kz); } else body.position.set(0, 0.02 * hv, 0);
    if (x.p.scoop) { const g = smooth(0, 0.3, s); x.p.scoop.position.y = -0.1 * g; x.p.scoop.visible = g < 0.99; }
    x.p.liquid?.set(tilt, f.mode === 'spoon' ? 0 : smooth(0.86, 1, s), s > 0.02 ? 0.05 * Math.sin(time * 9) * Math.sin(Math.PI * s) : 0);
  }
  function drawGlow() {
    const x = hovered ? map.get(hovered) ?? null : glowOf; if (x !== glowOf) { glowOf = x; let i = 0; for (const g of glow) g.visible = false; x?.p.root.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || (m as any).isInstancedMesh || i >= glow.length || (m.material as THREE.Material).alphaTest > 0) return; glow[i].geometry = m.geometry; glow[i].userData.src = m; glow[i++].visible = true; }); }
    if (!x || x.gone >= 0) { uGlow.value = 0; halo.visible = false; for (const g of glow) g.visible = false; glowOf = null; return; } uGlow.value = x.hov; if (!hovered && x.hov < 0.01) { for (const g of glow) g.visible = false; halo.visible = false; glowOf = null; return; }
    x.p.root.updateMatrixWorld(true); for (const g of glow) if (g.visible) g.matrixWorld.copy((g.userData.src as THREE.Mesh).matrixWorld); const b = x.p.box, d = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * 1.75; halo.visible = true; halo.scale.set(d, 1, d); halo.position.set(x.top.x, LINEUP.y + 0.0012, x.home.z + (b.max.z + b.min.z) / 2);
  }
  const drop = (x: Entry) => { items.remove(x.p.root); x.p.dispose(); };
  return {
    group, async init() { await labelsReady; },
    setLineup(ids) {
      const want = [...new Set(ids)].slice(0, LINEUP.max); for (const [id, x] of map) if (!want.includes(id)) { map.delete(id); if (x === cur) { cur = null; holding = false; pour.clear(); } if (hovered === id) hovered = null; x.gone = 0; leaving.push(x); }
      const fresh: Entry[] = []; for (const id of want) if (!map.has(id)) { const p = createProp(id), x: Entry = { p, f: flowOf(id), home: new THREE.Vector3(), yaw: 0, age: 0, delay: 0, gone: -1, hov: 0, s: 0, top: new THREE.Vector3() }; map.set(id, x); fresh.push(x); items.add(p.root); }
      arrange(); fresh.sort((a, b) => a.home.x - b.home.x).forEach((x, i) => { x.delay = i * 0.045; x.p.root.position.copy(x.home); x.p.root.rotation.y = x.yaw; x.p.root.visible = false; });
    },
    hover(id) { hovered = id && map.has(id) ? id : null; },
    startPour(id, tg) { const x = map.get(id); if (!x) return; target.copy(tg); if (cur === x && holding) return; cur = x; holding = true; pour.start(id, x.f, x.p, target); },
    stopPour() { holding = false; pour.stop(); },
    pick(r) { let best: string | null = null, bd = Infinity; for (const [id, x] of map) { box.copy(x.p.box).expandByScalar(0.008).translate(x.p.root.position); if (r.ray.intersectBox(box, v)) { const d = v.distanceToSquared(r.ray.origin); if (d < bd) { bd = d; best = id; } } } return best; },
    anchor(id) { return map.get(id)?.top ?? null; },
    update(ctx) {
      const dt = Math.min(ctx.dt, 0.05); time += dt; for (let i = leaving.length - 1; i >= 0; i--) { const x = leaving[i]; x.gone += dt; if (x.gone > 0.18) { drop(x); leaving.splice(i, 1); } else pose(x, dt); }
      for (const x of map.values()) { x.age += dt; const up = x === cur && holding; x.s = x.f.mode === 'egg' ? (up ? 1 : 0) : clamp(x.s + (up ? dt / 0.62 : -dt / 0.7)); pose(x, dt); }
      if (cur) { const open = cur.s > 0.985; if (cur.f.mode !== 'egg') { cur.p.body.updateWorldMatrix(true, false); mouth.copy(cur.p.mouth).applyMatrix4(cur.p.body.matrixWorld); } else cur.p.root.updateMatrixWorld(); pour.update(dt, open, mouth); } drawGlow();
    },
  };
}
