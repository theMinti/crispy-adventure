// Dekor tezgâhı. ?piece=dvorak|...|yok &p=0..1 (eser ilerlemesi) &mark=2 &wall=0 (duvar maketini kapat) &heads=0
import * as THREE from 'three';
import { harness, q } from './harness';
import { PROSCENIUM as P, SEATS } from '../core/layout';
import type { FrameCtx, PieceId, RenderModule } from '../core/types';
import { PAL } from '../render/shared/stage';
import { Scenery } from '../render/scenery';
const s = new Scenery(); (window as any).scenery = s; const id = q.get('piece') ?? 'dvorak'; let marked = false;
const mod: RenderModule = {
  init(sc, r) { s.init(sc, r); s.setPiece(id === 'yok' ? null : id as PieceId);
    if (q.get('wall') !== '0') { const S = new THREE.Shape([[-14, -1], [14, -1], [14, 14], [-14, 14]].map(v => new THREE.Vector2(v[0], v[1]))); S.holes.push(new THREE.Path([[-P.w / 2, P.y0], [P.w / 2, P.y0], [P.w / 2, P.y0 + P.h], [-P.w / 2, P.y0 + P.h]].map(v => new THREE.Vector2(v[0], v[1])))); const m = new THREE.Mesh(new THREE.ShapeGeometry(S), new THREE.MeshStandardMaterial({ color: PAL.petrolDark, roughness: .8 })); m.position.z = P.z; sc.add(m); const f = new THREE.Mesh(new THREE.CircleGeometry(13, 48), new THREE.MeshStandardMaterial({ color: PAL.walnut })); f.rotation.x = -Math.PI / 2; sc.add(f); }
    if (q.get('heads') !== '0') { const g = new THREE.CapsuleGeometry(.16, .55, 4, 10), m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x6a4630 }), SEATS.length), o = new THREE.Object3D(); SEATS.forEach((p, i) => { o.position.set(p.x, p.y + (p.standing ? 1.3 : .9), p.z); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); sc.add(m); } },
  update(c: FrameCtx) { if (q.has('p') && c.piece) c.piece.length = Math.max(1, c.q) / Math.max(1e-3, +q.get('p')!); if (q.has('mark') && !marked && c.time > +(q.get('t') ?? 1) - +(q.get('dm') ?? .5)) { marked = true; s.onEvent({ k: 'mark', name: 'x', index: +q.get('mark')! }, c); } s.update(c); },
  onEvent(e, c) { s.onEvent(e, c); },
};
harness({ modules: [mod] });
