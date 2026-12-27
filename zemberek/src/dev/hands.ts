// Eller tezgâhı. ?view=poses → pozların yakın planı (&set=ad,ad) ; yoksa oyun görünümü.
import * as THREE from 'three';
import { harness, q } from './harness';
import { buildHand, mirrorHand } from '../render/hands/handMesh'; import { HandRig } from '../render/hands/rig'; import { POSES, type PoseName } from '../render/hands/poses';
if (q.get('view') === 'poses') {
  const names = (q.get('set')?.split(',') ?? Object.keys(POSES)) as PoseName[];
  harness({ modules: [{
    init(s) {
      const R = buildHand(), L = mirrorHand(R); const cols = Math.min(names.length, +(q.get('cols') ?? 5)), rows = Math.ceil(names.length / cols) * 2;
      names.forEach((n, i) => { for (let v = 0; v < 2; v++) { const rig = new HandRig(q.has('left') ? L : R, q.has('left')); const x = (i % cols - (cols - 1) / 2) * .22, y = 1.8 - ((Math.floor(i / cols) * 2 + v) - (rows - 1) / 2) * .25 - .09; const h = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - .35, v ? Math.PI - .5 : .5, 0, 'YXZ')); rig.pose(new THREE.Vector3(x, y, -1.5), h, h, 1, POSES[n]); s.add(rig.mesh); } });
    }, update(c) { const cols = Math.min(names.length, +(q.get('cols') ?? 5)); const w = cols * .22, d = Math.max(w / 2 / Math.tan(.2) / c.camera.aspect, Math.ceil(names.length / cols) * .5 / 2 / Math.tan(.2)); c.camera.fov = 23; c.camera.updateProjectionMatrix(); c.camera.position.set(0, 1.8, -1.5 + d); c.camera.lookAt(0, 1.8, -1.5); }
  }] });
}
else {
  // oyun görünümü. &combo= &lift= &zone=tiz&ev=cue|cut (çekimden &ago= sn önce) &wind=toplam &x= &y= (bageti sabitle) &rest &tips (uç doğruluğu)
  const { Hands } = await import('../render/hands'); const hands = new Hands(); const n = (k: string, d: number) => q.has(k) ? +q.get(k)! : d; const T = n('t', 1), ago = n('ago', .15); let fired = false;
  const hi = hands.init.bind(hands); hands.init = (a, b) => { const t = performance.now(); hi(a, b); console.warn('hands init ms', performance.now() - t); };
  const lit = q.has('light') ? [new (await import('../render/light')).StageLight()] : [], more = q.has('all') ? [new (await import('../render/hall')).Hall(), new (await import('../render/musicians')).Musicians((await import('../render/instruments')).buildInstrument), new (await import('../render/cues')).Cues()] : [];
  const res = await harness({ noLights: lit.length > 0, modules: [...lit, ...more, { init(s) { const f = new THREE.Mesh(new THREE.CircleGeometry(13, 48), new THREE.MeshStandardMaterial({ color: 0x5a3521 })); f.rotation.x = -Math.PI / 2; s.add(f); if (q.has('tips')) { const m = new THREE.Mesh(new THREE.RingGeometry(.012, .014, 24), new THREE.MeshBasicMaterial({ color: 0xff00ff, depthTest: false })); m.renderOrder = 99; s.add(m); this.m = m; } },
    update(c) { const l = c.input.left, r = c.input.right; c.combo = n('combo', 12); if (q.has('lift')) l.lift = n('lift', 0); l.y = -.55 + 1.2 * l.lift; l.x = -.95; l.active = !q.has('rest'); l.fist = q.has('fist'); if (q.has('x')) { r.x = n('x', 0); r.y = n('y', 0); } this.m?.position.set(r.x * .62, 1.8 + r.y * .62, -1.5);
      if (q.has('wind')) hands.onEvent({ k: 'wind', amount: n('wind', .2) / T * c.dt }, c);
      if (!fired && c.time >= T - ago && q.has('ev')) { fired = true; hands.onEvent({ k: 'judge', what: q.get('ev') as 'cue', grade: 'parlak', x: 0, y: 0, zone: (q.get('zone') ?? 'tahta') as 'tahta', combo: 1, early: false }, c); } } } as { m?: THREE.Mesh } & import('../core/types').RenderModule, hands] });
  (window as unknown as { __g: unknown }).__g = res;
}
