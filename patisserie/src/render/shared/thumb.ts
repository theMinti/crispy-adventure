// Nesneden saydam PNG küçük resim: arayüz simgeleri buradan gelir (elle çizim yok).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
let r: THREE.WebGLRenderer | null = null, sc: THREE.Scene, cam: THREE.PerspectiveCamera;
export function thumb(obj: THREE.Object3D, size = 192, o: { pitch?: number; yaw?: number; pad?: number } = {}): string {
  if (!r) { r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; sc = new THREE.Scene(); const pm = new THREE.PMREMGenerator(r); sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; sc.environmentIntensity = 0.75; const l = new THREE.DirectionalLight(0xfff0dc, 2.4); l.position.set(-1.5, 3, 2); sc.add(l); cam = new THREE.PerspectiveCamera(24, 1, 0.01, 50); }
  r.setSize(size, size, false); sc.add(obj); obj.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(obj), s = b.getBoundingSphere(new THREE.Sphere()); const p = o.pitch ?? 0.5, y = o.yaw ?? 0.55, d = (s.radius * (o.pad ?? 0.98)) / Math.sin(THREE.MathUtils.degToRad(12));
  cam.position.set(s.center.x + Math.sin(y) * Math.cos(p) * d, s.center.y + Math.sin(p) * d, s.center.z + Math.cos(y) * Math.cos(p) * d); cam.near = d / 20; cam.far = d * 4; cam.updateProjectionMatrix(); cam.lookAt(s.center); r.setClearColor(0, 0); r.render(sc, cam); sc.remove(obj); return r.domElement.toDataURL('image/png');
}
