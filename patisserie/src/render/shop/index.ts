// Dükkân iç mekânı: createShop() → ShopModule. Statik her şey malzeme başına tek ağ; kapı kanadı, tabela ve çan hareketli.
import * as THREE from 'three';
import { CASE, REGISTER } from '../../core/layout';
import { damp, lerp, smooth } from '../../core/rng';
import type { ShopModule } from '../contracts';
import { at } from '../shared/geo';
import { brass, paint } from '../kitchen/materials';
import { Batch, tube } from './build';
import { counter, counterTop, register, slotPos, vitrine } from './counter';
import { bell, door, doorSign, furniture } from './furniture';
import { shopMats, type MatKey } from './mats';
import { createBoard, createPrints, PR } from './prints';
import { shell } from './shell';

export function createShop(): ShopModule {
  const group = new THREE.Group(); group.name = 'shop'; const board = createBoard(), mats = shopMats(board.texture, createPrints());
  const opt = { floor: { cast: false }, glass: { cast: false, receive: false, order: 2 }, led: { cast: false, receive: false }, globe: { cast: false, receive: false }, board: { cast: false }, prints: { cast: false } };
  const b = new Batch<MatKey>(); shell(b); counter(b); vitrine(b); register(b); counterTop(b); furniture(b); group.add(...b.build(mats, opt));
  const slots = Array.from({ length: 12 }, (_, i) => { const o = at(new THREE.Object3D(), ...slotPos(i)); o.name = `slot:${i}`; return o; }); group.add(...slots);
  // kapı: menteşe x=-3.5, içeri (-z) açılır
  const leafG = at(new THREE.Group(), -3.4925, 0, 6.075); door(b); const dm = { ...mats, paint: paint(0xffffff, { vertexColors: true, rough: 0.36, local: true }), brass: brass({ local: true }) }; leafG.add(...b.build(dm, opt)); group.add(leafG);
  const sOpen = new THREE.Mesh(doorSign(PR.open), mats.prints), sClosed = new THREE.Mesh(doorSign(PR.closed), mats.prints), sign = at(new THREE.Group(), 0.4925, 1.5, 0.026); sign.add(sOpen, sClosed); sClosed.visible = false; const cords = new THREE.Mesh(tube([[-0.11, 0.065, 0], [0, 0.17, 0], [0.11, 0.065, 0]], 0.0018, 12, 5), dm.brass); sign.add(cords); leafG.add(sign);
  const bellG = at(new THREE.Group(), -2.74, 2.17, 5.8), bellM = new THREE.Mesh(bell(), dm.brass), arm = new THREE.Mesh(tube([[0, 0.03, 0.1], [0, 0.06, 0.06], [0, 0.05, 0.01], [0, 0.0, 0]], 0.0045, 16, 6), dm.brass); bellM.castShadow = true; bellG.add(bellM, arm); bellG.scale.setScalar(1.7); group.add(bellG);
  // tıklama kutuları (çizilmez, ışın testine açık)
  const hit = (name: string, w: number, h: number, d: number, x: number, y: number, z: number) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial()); o.name = name; o.visible = false; o.position.set(x, y, z); return o; };
  const pick = [hit('shop:register', 0.46, 0.44, 0.42, REGISTER[0], REGISTER[1] + 0.22, REGISTER[2]), hit('shop:case', CASE.x1 - CASE.x0, CASE.y1 - CASE.y0, CASE.z1 - CASE.z0, (CASE.x0 + CASE.x1) / 2, (CASE.y0 + CASE.y1) / 2, (CASE.z0 + CASE.z1) / 2), hit('shop:board', 0.8, 1.2, 0.06, -4.02, 1.83, 5.98), hit('shop:tips', 0.12, 0.16, 0.12, -0.93, 1.1, 1.5)]; group.add(...pick); const dh = hit('shop:door', 1, 2.2, 0.08, 0.5, 1.1, 0); leafG.add(dh); pick.push(dh);
  let open = 0, last = 0, swing = 0, vel = 0, flip = 0; const globe = mats.globe as THREE.MeshStandardMaterial, led = mats.led as THREE.MeshStandardMaterial;
  return {
    group, slots, pick,
    setMenuBoard: (t, l) => board.set(t, l),
    setDoor(o) { open = Math.min(1, Math.max(0, o)); leafG.rotation.y = smooth(0, 1, open) * 1.58; },
    update(ctx) {
      const dt = Math.min(ctx.dt, 0.05), d = open - last; last = open; vel += d * 26 - swing * 190 * dt; vel *= Math.exp(-2.2 * dt); swing += vel * dt; bellM.rotation.z = swing; bellM.rotation.x = swing * 0.4; // yaylı çan
      sign.rotation.z = swing * 0.12; flip = damp(flip, ctx.open ? 0 : Math.PI, 7, dt); sign.rotation.y = flip; sOpen.visible = flip < Math.PI / 2; sClosed.visible = !sOpen.visible; sign.position.z = 0.026 + Math.abs(Math.sin(flip)) * 0.13;
      const night = 1 - smooth(5.5, 8.5, ctx.hour) * (1 - smooth(16.5, 19.5, ctx.hour)), grey = ctx.weather === 'sun' ? 0 : 0.35; globe.emissiveIntensity = lerp(1.0, 2.6, Math.max(night, grey)); led.emissiveIntensity = lerp(2.6, 4, night);
    },
  };
}
