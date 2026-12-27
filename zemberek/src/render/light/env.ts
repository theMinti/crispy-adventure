// Salon ortam haritası: sıcak avize halkası + soğuk petrol duvarlar. PMREMGenerator (three, MIT) ile süzülür; sahne içeriği özgün.
import * as THREE from 'three';
export function makeHallEnv(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const s = new THREE.Scene(), geos: THREE.BufferGeometry[] = [], mats: THREE.Material[] = [];
  const glow = (g: THREE.BufferGeometry, c: number, k: number, x: number, y: number, z: number, side: THREE.Side = THREE.FrontSide) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side }); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); s.add(o); geos.push(g); mats.push(m); return o; };
  // oda: aşağısı sıcak ceviz, yukarısı petrol; düşey geçiş köşe renginden
  const room = new THREE.BoxGeometry(28, 16, 40, 1, 6, 1), P = room.attributes.position, col = new Float32Array(P.count * 3), a = new THREE.Color(0x3a2114).multiplyScalar(.55), b = new THREE.Color(0x1f6168).multiplyScalar(.62), t = new THREE.Color(0x0b2a2e).multiplyScalar(.6), c = new THREE.Color();
  for (let i = 0; i < P.count; i++) { const h = P.getY(i) / 16 + .5; c.copy(a).lerp(b, THREE.MathUtils.smoothstep(h, .05, .45)).lerp(t, THREE.MathUtils.smoothstep(h, .6, 1)); c.toArray(col, i * 3); }
  room.setAttribute('color', new THREE.BufferAttribute(col, 3)); const rm = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }); const r = new THREE.Mesh(room, rm); r.position.set(0, 4.5, 4); s.add(r); geos.push(room); mats.push(rm);
  // avize: iki halka + ampuller (keskin parıltı verniğe can verir)
  const ring = glow(new THREE.TorusGeometry(2.6, .16, 6, 28), 0xffb866, 9, 0, 9.5, 5); ring.rotation.x = Math.PI / 2; const ring2 = glow(new THREE.TorusGeometry(1.3, .14, 6, 20), 0xffc37a, 9, 0, 10.4, 5); ring2.rotation.x = Math.PI / 2;
  const bulb = new THREE.SphereGeometry(.24, 8, 6); for (let i = 0; i < 12; i++) { const an = i / 12 * Math.PI * 2; glow(bulb, 0xffd9a0, 34, Math.cos(an) * 2.6, 9.75, 5 + Math.sin(an) * 2.6); }
  // balkon aplikleri, ön sıra sahne lambaları, dekordan gelen soğuk pano, seyirci kapıları
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) glow(bulb, 0xffbe78, 20, sx * 12.6, 4.4, i * 6 - 4);
  for (let i = -3; i <= 3; i++) glow(bulb, 0xffcf95, 12, i * 2.4, .1, 4.5);
  glow(new THREE.PlaneGeometry(14, 6), 0x8fd3da, 1.5, 0, 5, -14, THREE.DoubleSide);
  glow(new THREE.PlaneGeometry(4, 5), 0xffd8a8, 5.5, -7, 8.5, 12, THREE.DoubleSide).lookAt(0, 1, -5);
  const g = new THREE.PMREMGenerator(renderer), tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  const rt = g.fromScene(s, .02, .1, 60); renderer.toneMapping = tm; g.dispose(); geos.forEach(x => x.dispose()); mats.forEach(x => x.dispose()); return rt as unknown as THREE.WebGLRenderTarget;
}
