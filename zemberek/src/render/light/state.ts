// StageLight yazar, Post okur: iki sınıf ana oturumda ayrı ayrı kurulduğu için ortak durum burada durur. (özgün)
import * as THREE from 'three';
export const LOOK_STATE = {
  exposure: 1, sat: 1, contrast: 1, vignette: .3, bloom: .5,
  gain: new THREE.Color(1, 1, 1),       // açıkların tonu
  shadow: new THREE.Color(0, 0, 0),     // gölgelere eklenen ton (AgX uzayında)
  haze: 1,                              // hacimsel ışının karışım gücü
  glow: 0,                              // 50+ seri: sıcak ışıltı 0..1
  miss: 0,                              // kaçan vuruş darbesi 0..1
};
/** Yalnız hacimsel ışınları içeren ayrı sahne: Post yarım çözünürlükte çizer, ana sahneyi ve AO'yu kirletmez. */
export const ATMOS = { scene: new THREE.Scene(), depth: { value: null as THREE.Texture | null }, camZ: { value: new THREE.Vector3() }, nearFar: { value: new THREE.Vector2(.05, 120) }, res: { value: new THREE.Vector2(1, 1) } };
ATMOS.scene.background = new THREE.Color(0);
