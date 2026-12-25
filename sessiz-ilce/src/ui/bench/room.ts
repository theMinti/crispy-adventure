// Tezgâhın çevresi: ağaç tabla, mengene, delikli pano ve asılı aletler, sallanan lamba. Tek seferlik geometri; ışık yalnız bu küçük sahneye ait.
import * as THREE from 'three';
import { GeoBuilder } from '../../render/shared/geo';
import { benchProps, benchWood, dustMotes, lampBeam } from './shaders';

const STEEL = { c: 0x6d6f6d, metal: .85, rough: .42 }, IRON = { c: 0x3b3d3c, metal: .8, rough: .55 }, GREEN = { c: 0x3f4d3c, metal: .35, rough: .6 }, RED = { c: 0x6a2620, metal: .3, rough: .55 }, WOOD = { c: 0x6a4a2c, metal: 0, rough: .8 }, BRASS = { c: 0xa07a35, metal: .9, rough: .35 };
export const BEAM = .62; // koni yarı açısı (rad)

function vise(g: GeoBuilder): void {
  g.push(-.78, 0, .16, .15); g.set(GREEN).cyl(.085, .1, .03, 14, 0, .015, 0).box(.1, .07, .1, 0, .065, 0).box(.24, .05, .075, .03, .115, 0).box(.045, .085, .15, -.06, .165, 0).box(.045, .085, .15, .065, .165, 0);
  g.set(STEEL).box(.012, .05, .15, -.034, .19, 0).box(.012, .05, .15, .037, .19, 0).cyl(.014, .014, .17, 8, .17, .115, 0, { rz: Math.PI / 2 }).cyl(.006, .006, .19, 6, .25, .115, 0, { rx: .5 }).ball(.011, 1, .25, .2, .045).ball(.011, 1, .25, .03, -.045); g.pop();
}
/** Tezgâhın önü: çekmeceler ve ayaklar (uzak planda boşluk kalmasın). */
function front(g: GeoBuilder): void {
  g.set({ c: 0x33241a, metal: 0, rough: .85 }).box(3, .95, .04, 0, -.53, .49); for (let r = 0; r < 3; r++) for (let i = -2; i <= 2; i++) { const x = i * .56, y = -.17 - r * .25; g.set({ c: [0x4a3524, 0x523b28, 0x443021][(i + r + 5) % 3], metal: 0, rough: .8 }).box(.52, .22, .022, x, y, .515); g.set(IRON).box(.1, .012, .012, x, y + .02, .545).box(.008, .012, .024, x - .046, y + .02, .535).box(.008, .012, .024, x + .046, y + .02, .535); }
}
function clutter(g: GeoBuilder): void {
  // çalışma keçesi: silahın altındaki yağlı yeşil örtü
  g.set({ c: 0x2c3a2f, metal: 0, rough: 1 }).box(1.02, .005, .4, 0, .0025, .1, { jitter: .003 }); g.set({ c: 0x202b23 }).box(1.02, .006, .012, 0, .0032, -.09).box(1.02, .006, .012, 0, .0032, .29);
  // fişek kutusu ve dökülmüş fişekler
  g.push(.46, 0, -.2, -.3); g.set({ c: 0x7d6a45, metal: 0, rough: .95 }).box(.15, .05, .09, 0, .025, 0); g.set({ c: 0x1a1712 }).box(.14, .004, .08, 0, .0505, 0); for (let i = 0; i < 24; i++) if (i % 7 !== 3) g.set(BRASS).cyl(.0052, .0052, .016, 7, -.058 + (i % 8) * .0165, .056, -.025 + Math.floor(i / 8) * .025); g.pop();
  const lay = [[.29, -.16, .4], [.32, -.13, 1.3], [.26, -.2, 2.4], [.36, -.09, .1], [-.3, -.17, 1.9], [.57, -.07, 2.9], [.22, -.15, .9]]; for (const [x, z, r] of lay) { g.push(x, .0055, z, r); g.set(BRASS).cyl(.0052, .0052, .03, 8, 0, 0, 0, { rz: Math.PI / 2 }); g.set({ c: 0x8a5a36, metal: .7, rough: .45 }).cyl(.0012, .0045, .014, 8, .022, 0, 0, { rz: -Math.PI / 2 }); g.pop(); }
  // yağdanlık, tel fırça, tornavida, anahtar, bez, parça tepsisi, kupa
  g.push(-.47, 0, -.2); g.set(RED).cyl(.03, .042, .075, 14, 0, .038, 0); g.set(STEEL).cyl(.012, .03, .025, 12, 0, .087, 0).beam([0, .095, 0], [.07, .175, 0], .003, 6); g.pop();
  g.push(-.33, 0, -.22, .5); g.set(WOOD).box(.13, .016, .026, 0, .008, 0); g.set({ c: 0xb09a5a, metal: .5, rough: .6 }).box(.06, .018, .02, -.03, .024, 0); g.pop();
  g.push(.36, .008, .34, .25); g.set({ c: 0x7a1f19, metal: 0, rough: .4 }).cyl(.011, .013, .085, 8, -.05, .005, 0, { rz: Math.PI / 2 }); g.set(STEEL).cyl(.0032, .0032, .12, 6, .05, .002, 0, { rz: Math.PI / 2 }); g.pop();
  g.push(-.42, .006, .33, -.35); g.set(STEEL).box(.17, .008, .02, 0, 0, 0).box(.032, .009, .044, .09, 0, 0).box(.028, .009, .036, -.09, 0, 0); g.set({ c: 0x101010 }).box(.02, .0095, .016, .1, .0003, 0).box(.018, .0095, .013, -.099, .0003, 0); g.pop();
  g.push(.74, 0, .12, -.2); g.set({ c: 0x8c8474, metal: 0, rough: 1 }).box(.17, .012, .12, 0, .006, 0, { jitter: .008 }).box(.13, .014, .09, .01, .019, .01, { jitter: .01, ry: .5 }); g.set({ c: 0x2a2621 }).box(.05, .004, .04, .02, .028, .01, { jitter: .006 }); g.pop();
  g.push(-.12, 0, -.24); g.set(IRON).box(.2, .006, .12, 0, .003, 0).box(.2, .018, .005, 0, .012, .058).box(.2, .018, .005, 0, .012, -.058).box(.005, .018, .12, .098, .012, 0).box(.005, .018, .12, -.098, .012, 0); g.set(STEEL); for (let i = 0; i < 9; i++) g.cyl(.004 + (i % 3) * .0015, .004 + (i % 3) * .0015, .007 + (i % 2) * .012, 6, -.07 + (i * .053) % .14, .011, -.035 + (i * .031) % .07, { rx: i, rz: i * 2 }); g.pop();
  g.push(.68, 0, -.24); g.set({ c: 0x9a9688, metal: 0, rough: .35 }).cyl(.034, .031, .08, 16, 0, .04, 0, { smooth: true }); g.set({ c: 0x1c0f08, rough: .2 }).cyl(.03, .03, .002, 14, 0, .0805, 0); g.set({ c: 0x9a9688, rough: .35 }).beam([.034, .06, 0], [.056, .05, 0], .005).beam([.056, .05, 0], [.052, .025, 0], .005).beam([.052, .025, 0], [.032, .018, 0], .005); g.pop();
}
function wall(g: GeoBuilder): void {
  g.set({ c: 0x262c29, metal: .1, rough: .8 }).box(3.4, 1.7, .03, 0, .75, -.6); g.set({ c: 0x0a0c0b, metal: 0, rough: 1 }); for (let y = 0; y < 11; y++) for (let x = 0; x < 29; x++) g.box(.013, .013, .004, -1.4 + x * .1, .28 + y * .1, -.5835);
  g.set({ c: 0x3a2b1c, metal: 0, rough: .9 }).box(3.4, .05, .05, 0, .18, -.57).box(1.1, .025, .15, 1.05, .52, -.51).box(1.1, .025, .15, -1.1, .52, -.51);
  const at = (x: number, y: number, rz: number, f: () => void) => { g.push(x, y, -.565, 0, 0, rz); f(); g.pop(); };
  at(-.36, .62, .12, () => { g.set(WOOD).box(.026, .26, .02, 0, -.1, 0); g.set(IRON).box(.115, .034, .034, 0, .045, 0); });
  at(-.2, .6, -.04, () => { g.set(STEEL).box(.022, .24, .008, 0, -.04, 0).box(.05, .036, .01, 0, .09, 0).box(.04, .03, .01, 0, -.17, 0); });
  at(-.09, .6, .05, () => { g.set(STEEL).box(.017, .19, .008, 0, -.02, 0).box(.04, .03, .01, 0, .08, 0).box(.033, .025, .01, 0, -.12, 0); });
  at(.05, .6, 0, () => { g.set(RED).box(.014, .12, .012, -.02, -.09, 0, { rz: .16 }).box(.014, .12, .012, .02, -.09, 0, { rz: -.16 }); g.set(IRON).box(.036, .07, .012, 0, .005, 0, { taper: [.5, 1] }); });
  at(.3, .64, -.1, () => { g.set({ c: 0x7b7d78, metal: .7, rough: .5 }).extrude([[-.16, .03], [.16, .015], [.16, -.012], [-.16, -.055]], .004); g.set(WOOD).box(.08, .1, .02, -.2, -.012, 0); });
  // raflar: kutu, kavanoz, teneke
  const box = (x: number, w: number, h: number, c: number, y = .533) => g.set({ c, metal: 0, rough: .95 }).box(w, h, .1, x, y + h / 2, -.51); box(.65, .13, .09, 0x6b5a3c); box(.8, .11, .14, 0x4a5242); box(1.02, .16, .07, 0x5d3a2a); box(-.7, .15, .1, 0x54503f); box(-1.05, .13, .12, 0x6a4030);
  g.set({ c: 0x5a6a64, metal: .1, rough: .2 }).cyl(.034, .034, .09, 12, -.86, .578, -.51).cyl(.03, .03, .08, 12, .92, .573, -.5); g.set(IRON).cyl(.035, .035, .012, 12, -.86, .628, -.51).cyl(.031, .031, .012, 12, .92, .618, -.5);
}

export interface Room { group: THREE.Group; lamp: THREE.Group; spot: THREE.SpotLight; update(t: number, dt: number): void; dispose(): void }
export function buildRoom(shadow: number): Room {
  const group = new THREE.Group(), own: { dispose(): void }[] = [], wood = benchWood(), prop = benchProps(); own.push(wood, prop);
  const add = (g: THREE.BufferGeometry, m: THREE.Material, cast = true): THREE.Mesh => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; own.push(g); group.add(o); return o; };
  add(new GeoBuilder().set({ c: 0x6b5a42 }).box(3, .07, 1.08, 0, -.035, 0).build(), wood, false);
  const g = new GeoBuilder(); g.set(IRON).box(3, .05, .012, 0, -.03, .546); for (let i = -7; i <= 7; i++) g.set(STEEL).ball(.007, 1, i * .19, -.03, .553); front(g); vise(g); clutter(g); add(g.build(), prop); const w = new GeoBuilder(); wall(w); add(w.build(), prop, false);
  // lamba: kablo + emaye abajur + ampul; tavandaki noktadan sarkaç gibi
  const lamp = new THREE.Group(), H = 1.75, L = .87; lamp.position.set(0, H, .4); group.add(lamp); const drop = L + .07;
  const lg = new GeoBuilder().set({ c: 0x141414, metal: 0, rough: .8 }).cyl(.004, .004, L, 6, 0, -L / 2, 0).set(IRON).cyl(.02, .024, .05, 10, 0, -L - .005, 0).set({ c: 0x2f4437, metal: .3, rough: .4 }).cyl(.035, .15, .085, 24, 0, -L - .062, 0, { open: true }).build(); const shade = new THREE.Mesh(lg, prop.clone()); (shade.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide; own.push(lg, shade.material as THREE.Material); lamp.add(shade);
  const bm = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 5.6, 2.6) }), bg = new THREE.SphereGeometry(.024, 14, 10); const bulb = new THREE.Mesh(bg, bm); bulb.position.y = -drop - .012; lamp.add(bulb); own.push(bm, bg);
  const inner = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, .95, .5), side: THREE.BackSide }), ig = new THREE.CylinderGeometry(.034, .146, .08, 24, 1, true); const im = new THREE.Mesh(ig, inner); im.position.y = -L - .063; lamp.add(im); own.push(inner, ig);
  const spot = new THREE.SpotLight(0xffdfb8, 8.5, 0, 1.12, .8, 1.5); spot.position.y = -drop; spot.target.position.set(0, -drop - 1, -.42); spot.castShadow = shadow > 0; if (shadow) { spot.shadow.mapSize.set(shadow, shadow); spot.shadow.camera.near = .08; spot.shadow.camera.far = 3; spot.shadow.bias = -.0006; spot.shadow.normalBias = .004; spot.shadow.radius = 3; } lamp.add(spot, spot.target);
  const len = 1, beam = lampBeam(0xffb873), cg = new THREE.CylinderGeometry(.1, .1 + Math.tan(BEAM) * len, len, 48, 16, true).translate(0, -len / 2, 0), cone = new THREE.Mesh(cg, beam); cone.position.y = -L - .1; cone.renderOrder = 5; lamp.add(cone); own.push(beam, cg);
  const lampPos = new THREE.Vector3(0, H - drop, .4), dust = dustMotes(240, lampPos, BEAM); dust.renderOrder = 6; group.add(dust); own.push(dust.geometry, dust.material as THREE.Material);
  let amp = .05; const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion:reduce)').matches;
  return {
    group, lamp, spot, update(t, dt) {
      amp += ((still ? 0 : .02) - amp) * Math.min(1, dt * .35); lamp.rotation.z = Math.sin(t * 1.9) * amp; lamp.rotation.x = Math.sin(t * 1.43 + 1) * amp * .5; lamp.updateMatrixWorld(true); bulb.getWorldPosition(lampPos);
      const fl = 1 - .05 * Math.max(0, Math.sin(t * 13.7) * Math.sin(t * 3.1) * Math.sin(t * .77)); spot.intensity = 8.5 * fl; beam.uniforms.spotPosition.value.copy(lampPos); beam.uniforms.uTime.value = t; beam.uniforms.opacity.value = .15 * fl; (dust.material as THREE.ShaderMaterial).uniforms.time.value = t;
    }, dispose() { for (const o of own) o.dispose(); spot.dispose(); },
  };
}
