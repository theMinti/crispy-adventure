// İnşa hayaleti: yarı saydam önizleme.
import * as THREE from 'three';
import { BUILDABLES } from '../../data/props';
import { Parts, builtPart } from './parts';
import { propGeo } from './props';

/** Kenar yapıları X boyunca, eşyalar merkezde. userData.setOk(b) yeşil/kırmızı; userData.place(x, z, rot) Cmd 'build' ile aynı karo/rot anlamıyla konumlar. */
export function ghostMesh(buildId: string): THREE.Object3D {
  const b = BUILDABLES.find(q => q.id === buildId), g = new THREE.Group(); let geo: THREE.BufferGeometry;
  if (b?.kind === 'edge') { const p = new Parts(); builtPart(p, b.fence ? 'fence' : b.door ? 'door' : (['stick', 'plank', 'metal'] as const)[b.tier ?? 1] ?? 'plank', 0); geo = p.build(); }
  else if (b?.kind === 'floor') { const p = new Parts(); for (let i = 0; i < 5; i++) p.box(.98, .03, .19, 0, .02, -.4 + i * .2); geo = p.build(); } else geo = propGeo(b?.prop ?? 'b_crate');
  const m = new THREE.MeshBasicMaterial({ color: 0x5fd07a, transparent: true, opacity: .42, depthWrite: false }), l = new THREE.LineBasicMaterial({ color: 0xa8ffb8, transparent: true, opacity: .55 }); const mesh = new THREE.Mesh(geo, m), line = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 40), l); mesh.renderOrder = line.renderOrder = 20; g.add(mesh, line);
  g.userData.setOk = (ok: boolean): void => { m.color.setHex(ok ? 0x5fd07a : 0xd0453a); l.color.setHex(ok ? 0xa8ffb8 : 0xffa090); };
  g.userData.place = (x: number, z: number, rot: number): void => { if (b?.kind === 'edge') { g.position.set(rot & 1 ? x : x + .5, 0, rot & 1 ? z + .5 : z); g.rotation.y = rot & 1 ? Math.PI / 2 : 0; } else { g.position.set(x + .5, 0, z + .5); g.rotation.y = -rot * Math.PI / 2; } };
  g.userData.dispose = (): void => { geo.dispose(); line.geometry.dispose(); m.dispose(); l.dispose(); }; return g;
}
