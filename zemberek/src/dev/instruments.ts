// Çalgı tezgâhı. ?s=vln1,vc:0,perc:1 → yan yana (aralık &gap=1.3, dönüş &ry=derece, &a=-1..1 hareket fazı, &bare gövdesiz); ?s yoksa gerçek oturma düzeni.
import * as THREE from 'three';
import { harness, q } from './harness'; import { BODY, RISERS, SEATS } from '../core/layout'; import type { SectionId } from '../core/types'; import type { V3 } from '../core/instruments';
import { GeoBuilder } from '../render/shared/geo'; import { PAL, toyMaterial } from '../render/shared/stage'; import { buildInstrument, type InstrumentPlus } from '../render/instruments'; import { tube } from '../render/instruments/curves'; import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
const mat = toyMaterial(), v = (a: V3) => new THREE.Vector3(...a);
function limb(g: GeoBuilder, a: THREE.Vector3, b: THREE.Vector3, r: number, c: number) { g.add(tube([a.toArray(), b.toArray()], r, { seg: 7, poly: true, caps: true }), 0, 0, 0, { c }); }
function man(s: SectionId, m: InstrumentPlus, R: V3, L: V3): THREE.BufferGeometry {
  const st = s === 'cb' || s === 'timp' || s === 'perc', B = st ? BODY.stand : BODY.sit, g = new GeoBuilder().set({ c: PAL.petrolLight, rough: .7 });
  g.ball(.15, 2, 0, B.chestY, 0, { sx: 1, sy: 1.25, sz: .72, smooth: true }).cyl(.12, .14, B.chestY - B.hipY, 12, 0, (B.chestY + B.hipY) / 2, 0, { smooth: true, sz: .8 }).cyl(.045, .045, .12, 8, 0, B.neckY, 0, { c: PAL.maple });
  const h = m.head ?? [0, 0, 0]; g.push(0, B.headY, 0, h[1], h[0], h[2]).ball(BODY.headR, 3, 0, 0, 0, { c: PAL.ivory, smooth: true }).box(.02, .03, .03, 0, 0, .118, { c: PAL.coral }).box(.045, .01, .01, 0, -.052, .104, { c: 0xaa2222 }).box(.02, .02, .01, .04, .02, .108, { c: 0 }).box(.02, .02, .01, -.04, .02, .108, { c: 0 }).pop();
  for (const [sg, H] of [[1, L], [-1, R]] as [number, V3][]) {
    const S = new THREE.Vector3(sg * BODY.shoulderX, B.shoulderY, 0), T = v(H), d = T.clone().sub(S), len = d.length(), a = BODY.upperArm, b = BODY.foreArm, l = Math.min(len, a + b - 1e-3), ca = (a * a + l * l - b * b) / (2 * a * l); d.normalize();
    const pole = new THREE.Vector3(sg * .8, -1, -.35); pole.addScaledVector(d, -pole.dot(d)).normalize(); const E = S.clone().addScaledVector(d, a * ca).addScaledVector(pole, a * Math.sqrt(Math.max(0, 1 - ca * ca))); const W = S.clone().addScaledVector(d, l);
    g.ball(.06, 1, S.x, S.y, S.z, { smooth: true }); limb(g, S, E, .04, PAL.petrolLight); limb(g, E, W, .032, PAL.petrolLight); g.ball(.036, 1, W.x, W.y, W.z, { c: len > .54 ? 0xff0000 : PAL.maple, smooth: true });
    const kx = sg * (m.kneeX ?? (st ? .1 : .13)), hp = new THREE.Vector3(sg * .09, B.hipY, 0), K = new THREE.Vector3(kx, st ? .46 : .48, B.kneeZ), F = new THREE.Vector3(kx, .03, B.kneeZ); limb(g, hp, K, .062, PAL.plum); limb(g, K, F, .048, PAL.plum); g.box(.09, .06, .2, F.x, .03, F.z + .05, { c: 0x111111 });
  }
  if (!st) g.box(.42, .04, .4, 0, .4, -.02, { c: PAL.walnut }).box(.03, .4, .03, .18, .2, -.18, { c: PAL.walnut }).box(.03, .4, .03, -.18, .2, -.18, { c: PAL.walnut }); return g.build();
}
const a = +(q.get('a') ?? 0);
function rig(s: SectionId, i: number): THREE.Group {
  const m = buildInstrument(s, i) as InstrumentPlus, G = new THREE.Group(), add = (g?: THREE.BufferGeometry, p?: THREE.Vector3, d?: THREE.Vector3) => { if (!g) return; const o = new THREE.Mesh(g, mat); o.castShadow = o.receiveShadow = true; if (p) o.position.copy(p); if (d) o.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), d); G.add(o); };
  let R = v(m.right), L = v(m.left); const mo = m.motion; add(m.body); add(m.floor);
  if (mo.kind === 'bow') { R.addScaledVector(v(mo.dir), a * mo.travel / 2); add(m.tool, R, v(mo.dir)); }
  if (mo.kind === 'slide') { const o = v(mo.axis).multiplyScalar((a * .5 + .5) * mo.travel); R.add(o); add(m.slide, o); }
  if (mo.kind === 'strike') { const n = mo.points.length, iR = q.has('p') ? +q.get('p')! % n : n > 4 ? 0 : s === 'timp' ? 2 : 0, iL = q.has('p') ? iR : s === 'timp' ? 1 : n > 4 ? 2 : 1; const go = (p: V3, sg: number, H: THREE.Vector3) => { const sh = new THREE.Vector3(sg * .185, 1.0, 0), d = v(p).sub(sh); d.y = -d.length() * .35; d.normalize(); H.copy(v(p)).addScaledVector(d, -m.toolLength!); return d; }; add(m.tool, R, go(mo.points[iR], -1, R)); add(m.toolL, L, go(mo.points[iL], 1, L)); }
  if (mo.kind === 'pluck') { const o = v(mo.b).sub(v(mo.a)).multiplyScalar(a * .5 + .5); R.add(o); L.addScaledVector(o, .5); }
  if (!q.has('bare')) { const b = new THREE.Mesh(man(s, m, R.toArray(), L.toArray()), mat); b.castShadow = true; G.add(b); } return G;
}
harness({ modules: [{ init(sc, r) {
  if (!q.has('noenv')) { const p = new THREE.PMREMGenerator(r); sc.environment = p.fromScene(new RoomEnvironment(), .04).texture; sc.environmentIntensity = .35; }
  const fm = new THREE.MeshStandardMaterial({ color: PAL.walnut, roughness: .7 }), f = new THREE.Mesh(new THREE.CircleGeometry(13, 48), fm); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; sc.add(f);
  if (q.has('s')) { const L = q.get('s')!.split(','), gap = +(q.get('gap') ?? 1.3); L.forEach((e, i) => { const [s, k] = e.split(':'); const g = rig(s as SectionId, +(k ?? 1)); g.position.set((i - (L.length - 1) / 2) * gap, 0, -4); g.rotation.y = +(q.get('ry') ?? 0) * Math.PI / 180; sc.add(g); }); return; }
  const T = Math.PI / 180; for (const [r0, r1, a0, a1, y] of RISERS) { const e = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 32, 1, Math.PI / 2 - a1 * T, (a1 - a0) * T), fm); e.rotation.x = -Math.PI / 2; e.position.y = y; e.receiveShadow = true; sc.add(e); }
  for (const p of SEATS) { const g = rig(p.section, p.i); g.position.set(p.x, p.y, p.z); g.rotation.y = p.ry; sc.add(g); }
}, update() { } }] });
