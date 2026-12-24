import * as THREE from 'three'; import type { StreetModule } from '../contracts'; import type { Weather } from '../../core/types'; import type { Ctx, Quality } from '../shared/env';
import { Builder, Panes } from './builder'; import { Flora } from './flora'; import { uberMaterial, groundMaterial, foliageMaterial, awningMaterial, paneMaterial, glassMaterial } from './materials'; import { opposite } from './houses'; import { facade, awningGeometry, SIGN_Y } from './facade'; import { props } from './props'; import { createSign, chalkTexture } from './sign'; import { Atmos, createSky } from './sky'; import { createPrecip, createHalos } from './weather'; import { createLife } from './life'; import { U, hook } from './glsl';
/** Sokak: dükkân cephesi, komşular, gök, hava. env.uWet/uSnow/uNight buradan yazılır. Karşı sıra yalnız kamera dükkândayken görünür. */
export function createStreet(): StreetModule {
  const group = new THREE.Group(); group.name = 'street'; const uber = uberMaterial(), leafM = foliageMaterial(), paneM = paneMaterial(), glassM = glassMaterial(), groundM = groundMaterial(); const add = <T extends THREE.Object3D>(o: T, cast = false, recv = true, to: THREE.Object3D = group) => { o.castShadow = cast; o.receiveShadow = recv; to.add(o); return o; };
  // ön cephe + yakın sokak
  const near = { b: new Builder(), p: new Panes(), f: new Flora() }; facade(near); props(near); const NB = near.b;
  // kaldırım taşı ve bordür
  for (const [z0, z1] of [[7.98, 8.14], [11.74, 11.9]]) for (let x = -14; x < 18; x += 0.9) NB.span(x + 0.004, x + 0.896, -0.2, 0.004, z0, z1, 0xb4aea2, { r: 0.75, k: 6 }, 0.018);
  add(new THREE.Mesh(NB.build(), uber), true).name = 'street:near'; add(new THREE.Mesh(near.p.build(), paneM), false, false); near.f.build(leafM).forEach(m => group.add(m));
  // karşı sıra
  const far = new THREE.Group(); far.name = 'street:opposite'; const fk = { b: new Builder(), p: new Panes(), f: new Flora() }; opposite(fk); add(new THREE.Mesh(fk.b.build(), uber), false, true, far); add(new THREE.Mesh(fk.p.build(), paneM), false, false, far); fk.f.build(leafM).forEach(m => { m.castShadow = false; far.add(m); }); far.visible = false; group.add(far);
  // zemin
  const gg = (x0: number, x1: number, z0: number, z1: number, y: number) => new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2); const ground = new THREE.Group(); for (const g of [gg(-14, 18, 6.0, 8, 0), gg(-14, 18, 8, 11.8, -0.12), gg(-14, 18, 11.8, 18, 0)]) add(new THREE.Mesh(g, groundM), false, true, ground); group.add(ground);
  // tente, camlar, tabela, tahta
  add(new THREE.Mesh(awningGeometry(), awningMaterial(0xe0788c, 0xfdf3e0)), true); const gp = new Panes(), gb = new Builder(); gp.add(gb, -1.84, 0.0, 0.6, 2.56, 6.12, 1); gp.add(gb, 0.06, 1.94, 0.6, 2.56, 6.12, 2); gp.add(gb, 2.0, 3.84, 0.6, 2.56, 6.12, 3); gp.add(gb, -3.5, -2.5, 2.27, 2.74, 6.12, 4); const glass = add(new THREE.Mesh(gp.build(), glassM), false, false); glass.renderOrder = 5; glass.name = 'street:glass';
  const sign = createSign(); sign.mesh.position.set(0.05, SIGN_Y, 6.275); group.add(sign.mesh); sign.set('Vanilya Sokağı'); const ch = add(new THREE.Mesh(new THREE.PlaneGeometry(0.47, 0.66), hook(new THREE.MeshStandardMaterial({ map: chalkTexture(), roughness: 0.95 }), 'chalk', {})), false); ch.position.set(-2.02, 0, 6.98); ch.rotation.set(-0.16, 0.3, 0, 'YXZ'); ch.translateY(0.48); ch.translateZ(0.004);
  const atmos = new Atmos(), sky = createSky(); group.add(sky); const pr = createPrecip(); group.add(pr.rain, pr.snow, pr.leaves, createHalos([[-1.9, 3.88, 6.95, 0.4, 0.7], [0.3, 3.88, 6.95, 0.4, 0.7], [2.5, 3.88, 6.95, 0.4, 0.7]])); let inside = false; const life = createLife(uber, () => inside); group.add(life.group);
  const mod: StreetModule = {
    group, setSign: n => sign.set(n), setWeather(w: Weather) { atmos.weather = w; }, setQuality(q: Quality) { pr.uAmt.value = q === 'low' ? 0.4 : q === 'med' ? 0.7 : 1; },
    update(ctx) { if (ctx.weather) atmos.weather = ctx.weather; atmos.step(ctx.hour, ctx.dt); inside = ctx.camera.position.z < 6; far.visible = inside; pr.rain.visible = U.uRain.value > 0.02; pr.snow.visible = U.uFlake.value > 0.02; pr.leaves.visible = !pr.rain.visible && !pr.snow.visible; life.update(ctx, U.uWet.value, U.uFlake.value); },
  }; return mod;
}
