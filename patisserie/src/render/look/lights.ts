// Işık düzeneği: 1 güneş (gölgeli) + 1 yumuşak "ürün ışığı" spot (gölgeli) + 4 nokta + hemisfer. SAYI SABİT: bölge değişince ışıklar kısılıp yer değiştirir, shader yeniden derlenmez.
import * as THREE from 'three';
import { env, type Quality } from '../shared/env';
import type { Mood } from './times';
export type Zone = 'kitchen' | 'shop' | 'street';
interface Lamp { p: readonly [number, number, number]; i: number; /** gündüz payı */ day: number; d: number; c?: number }
const WARM = 0xffd6a8, SOFT = 0xffe1c0;
const LAMPS: Record<Zone, Lamp[]> = {
  kitchen: [{ p: [0.1, 1.98, -3.0], i: 2.4, day: 0.4, d: 6, c: SOFT }, { p: [-3.35, 1.95, -2.2], i: 1.8, day: 0.75, d: 4.5 }, { p: [3.35, 1.95, -1.9], i: 1.8, day: 0.75, d: 4.5 }, { p: [-1.1, 2.45, -5.0], i: 2.5, day: 0.65, d: 5, c: SOFT }],
  shop: [{ p: [-0.95, 2.35, 1.95], i: 3.4, day: 0.6, d: 6, c: SOFT }, { p: [1.45, 1.95, 2.15], i: 2.3, day: 0.6, d: 4 }, { p: [3.15, 2.0, 4.5], i: 2.6, day: 0.55, d: 5 }, { p: [-0.6, 2.5, -0.9], i: 3.4, day: 0.6, d: 5 }],
  street: [{ p: [0.2, 3.55, 7.0], i: 2.2, day: 0.0, d: 6 }, { p: [0.6, 2.4, 3.4], i: 8.5, day: 0.6, d: 7, c: SOFT }, { p: [-4.6, 3.1, 8.4], i: 7, day: 0, d: 9 }, { p: [4.8, 3.1, 8.6], i: 5, day: 0, d: 9 }],
};
/** Gölge kutusu: merkez, yarı genişlik, ışığın merkeze uzaklığı (karşı kaldırımdaki binalar gölge atmasın diye kısa) */
const BOX: Record<Zone, { c: readonly [number, number, number]; r: number; d: number; far: number }> = { kitchen: { c: [0, 1.0, -3.4], r: 4.7, d: 9, far: 18 }, shop: { c: [0, 1.1, 2.9], r: 5.3, d: 9.5, far: 19 }, street: { c: [0, 1.8, 7.4], r: 8.5, d: 13, far: 28 } };
// three'nin PCF gölgesi 5 örnekli; yumuşak yarıçapta noktalanma görünüyor → 9 örnek. (three r187 shadowmap_pars_fragment, MIT; yalnız örnek sayısı değişti. Kalıp bulunmazsa dokunulmaz.)
{ const C = THREE.ShaderChunk as unknown as Record<string, string>, src = C.shadowmap_pars_fragment, N = 9; const out = src.replace(/shadow = \(\s*(texture\( shadowMap, vec3\( shadowCoord\.xy \+ vogelDiskSample\( \d, 5, phi \) \* radius, shadowCoord\.z \) \)\s*\+?\s*){5}\) \* 0\.2;/, () => `shadow = ( ${Array.from({ length: N }, (_, i) => `texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( ${i}, ${N}, phi ) * radius, shadowCoord.z ) )`).join(' + ')} ) * ${(1 / N).toFixed(6)};`); if (out === src) console.info('look: gölge yaması uygulanmadı'); C.shadowmap_pars_fragment = out; }
// Ortam ışığı tek ve küresel: gece dükkândan bakınca sokak da iç mekân lambasıyla aydınlanıyordu. Çözüm: AmbientLight rengi "dışarısı çarpanı" olarak taşınır; ön cephenin (z>6.2) ve arka duvarın (z<-6.72)
// ötesindeki yüzeylerin dolaylı ışığı bununla çarpılır. AmbientLight yoksa (küçük resim, ışıksız dev sayfası) çarpan 1. (Özgün yama; three r187 parçaları üzerine.)
{ const C = THREE.ShaderChunk as unknown as Record<string, string>, a = 'vec3 irradiance = ambientLightColor;'; if (C.lights_pars_begin.includes(a)) { C.lights_pars_begin = C.lights_pars_begin.replace(a, 'vec3 irradiance = vec3( 0.0 );'); C.lights_fragment_maps += `
#if defined( RE_IndirectDiffuse ) || defined( RE_IndirectSpecular )
{ float lkZ = cameraPosition.z + dot( viewMatrix[2].xyz, geometryPosition ), lkS = ambientLightColor.r + ambientLightColor.g + ambientLightColor.b; vec3 lkO = mix( vec3( 1.0 ), ambientLightColor, lkS > 0.0 ? max( smoothstep( 6.16, 6.24, lkZ ), smoothstep( 6.68, 6.76, - lkZ ) ) : 0.0 );
#if defined( RE_IndirectDiffuse )
irradiance *= lkO; iblIrradiance *= lkO;
#endif
#if defined( RE_IndirectSpecular )
radiance *= lkO; clearcoatRadiance *= lkO;
#endif
}
#endif
`; } }
// Nokta/spot ışık sonsuz küçük kaynaktır; cilalı mermerde patlamış beyaz leke yapıyordu. Lambanın speküleri kısılır ve üst sınıra yumuşakça oturtulur (güneş ve pencere yansımaları aynen kalır). (Özgün yama.)
{ const C = THREE.ShaderChunk as unknown as Record<string, string>, call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );'; let src = C.lights_fragment_begin;
  const wrap = (loop: string, k: string, cap: string) => { const a = src.indexOf(loop), b = a < 0 ? -1 : src.indexOf(call, a); if (b < 0) { console.info('look: speküler yaması uygulanmadı'); return; }
    src = src.slice(0, b) + `{ vec3 lkA = reflectedLight.directSpecular; reflectedLight.directSpecular = vec3( 0.0 );
#ifdef USE_CLEARCOAT
vec3 lkC = clearcoatSpecularDirect; clearcoatSpecularDirect = vec3( 0.0 );
#endif
${call}
vec3 lkS = reflectedLight.directSpecular * ${k}; reflectedLight.directSpecular = lkA + lkS / ( 1.0 + max( lkS.r, max( lkS.g, lkS.b ) ) / ${cap} );
#ifdef USE_CLEARCOAT
lkS = clearcoatSpecularDirect * ${k}; clearcoatSpecularDirect = lkC + lkS / ( 1.0 + max( lkS.r, max( lkS.g, lkS.b ) ) / ${cap} );
#endif
}` + src.slice(b + call.length); };
  wrap('i < NUM_POINT_LIGHTS', '0.16', '0.22'); wrap('i < NUM_SPOT_LIGHTS', '0.40', '0.60'); C.lights_fragment_begin = src; }
const RAD = Math.PI / 180, damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

export class Rig {
  readonly group = new THREE.Group(); zone: Zone = 'kitchen'; private want: Zone = 'kitchen'; private dip = 1;
  readonly sun = new THREE.DirectionalLight(0xffffff, 1); readonly hero = new THREE.SpotLight(0xffffff, 0, 4.5, 0.62, 1, 2); readonly hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 0.3);
  /** renk = dışarısı çarpanı, bkz. yukarıdaki yama */ private outside = new THREE.AmbientLight(0xffffff, 1);
  readonly lamps = Array.from({ length: 4 }, () => new THREE.PointLight(0xffffff, 0, 6, 2)); private dir = new THREE.Vector3(0, 1, 0); private snap = true; private heroK = 0; private az = 0; private side = 1; private heroP = new THREE.Vector3(0, 1, -3);
  shadowDirty = true; private lastDir = new THREE.Vector3();
  constructor() {
    const { sun, hero, hemi } = this; sun.castShadow = hero.castShadow = true; sun.shadow.radius = 2.6; sun.shadow.bias = -0.00003; sun.shadow.normalBias = 0.0012;
    hero.shadow.mapSize.set(1024, 1024); hero.shadow.radius = 6; hero.shadow.bias = -0.00006; hero.shadow.normalBias = 0.0006; hero.shadow.camera.near = 0.25; hero.shadow.camera.far = 4.5;
    this.group.name = 'look:lights'; this.group.add(sun, sun.target, hero, hero.target, hemi, this.outside, ...this.lamps);
    for (const l of [sun, hero, hemi, this.outside, ...this.lamps]) l.layers.enable(31);                         // saydamların ayrı geçişi (post.ts) aynı ışık kümesini görsün
    for (const l of [sun, hero]) { l.shadow.camera.layers.set(0); l.shadow.camera.layers.enable(31); }
  }
  setQuality(q: Quality) { const s = q === 'high' ? 3072 : q === 'med' ? 2048 : 1024; if (this.sun.shadow.mapSize.x !== s) { this.sun.shadow.mapSize.set(s, s); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; } this.sun.shadow.normalBias = q === 'low' ? 0.008 : 0.0012; const h = q === 'low' ? 512 : 1024; if (this.hero.shadow.mapSize.x !== h) { this.hero.shadow.mapSize.set(h, h); this.hero.shadow.map?.dispose(); this.hero.shadow.map = null; } this.shadowDirty = true; }
  /** sonraki güncellemede geçiş yapma, doğrudan hedefe otur */
  reset() { this.snap = true; this.zone = this.want; this.dip = 1; this.shadowDirty = true; }
  setZone(z: Zone) { this.want = z; if (this.snap) { this.zone = z; this.dip = 1; } }
  /** Güneş yönü (dünyaya göre güneşe doğru). Mutfakta lavabo penceresinden (-z), dükkân/caddede ön vitrinden (+z) gelir. */
  private sunDir(m: Mood, z: Zone, o: THREE.Vector3) {
    if (z === 'kitchen') { const a = (m.az < 0 ? 33 * -m.az : -17 * m.az) * RAD + 4 * RAD, e = m.el * RAD; return o.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); }
    const a = 38 * m.az * RAD, e = (z === 'shop' ? 14 + m.el * 0.62 : 20 + m.el * 0.85) * RAD; return o.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
  }
  update(dt: number, m: Mood, cam: THREE.PerspectiveCamera, focus: THREE.Vector3, focusK: number) {
    const swapping = this.want !== this.zone; if (swapping) { this.dip -= dt * 5; if (this.dip <= 0) { this.dip = 0; this.zone = this.want; this.shadowDirty = true; } } else this.dip = Math.min(1, this.dip + dt * 3.2);
    const z = this.zone, k = this.dip * this.dip * (3 - 2 * this.dip), b = BOX[z], { sun, hero, hemi } = this; this.sunDir(m, z, this.dir);
    // güneş + gölge kutusu
    if (this.snap || this.shadowDirty || this.lastDir.distanceToSquared(this.dir) > 1.2e-5) { this.lastDir.copy(this.dir); this.shadowDirty = true; const c = sun.shadow.camera; sun.target.position.set(b.c[0], b.c[1], b.c[2]); sun.position.copy(sun.target.position).addScaledVector(this.dir, b.d); c.left = c.bottom = -b.r; c.right = c.top = b.r; c.near = 0.3; c.far = b.far; c.updateProjectionMatrix(); }
    sun.color.setRGB(m.sun[0], m.sun[1], m.sun[2]); sun.intensity = m.sunI * k * (z === 'street' ? 0.6 : 1); env.uSunDir.value.copy(this.lastDir); env.uSunColor.value.setRGB(m.sun[0], m.sun[1], m.sun[2]).multiplyScalar(Math.min(1, m.sunI / 6)); env.uNight.value = m.night;
    const hk = z === 'street' ? 1.2 * (1 - m.night * 0.35) : 0.66 - 0.24 * m.night; hemi.color.setRGB(m.hemiS[0], m.hemiS[1], m.hemiS[2]); hemi.groundColor.setRGB(m.hemiG[0], m.hemiG[1], m.hemiG[2]); hemi.intensity = hk;
    { const nt = m.night, d = 1.55 * (1 - nt); if (z === 'street') this.outside.color.setRGB(1, 1, 1); else this.outside.color.setRGB(d + 0.075 * nt, d + 0.10 * nt, d + 0.21 * nt); }
    for (let i = 0; i < 4; i++) { const s = LAMPS[z][i], l = this.lamps[i]; l.position.set(s.p[0], s.p[1], s.p[2]); l.distance = s.d; l.color.set(s.c ?? WARM); l.intensity = s.i * k * m.lamp * (1 - 0.35 * this.heroK * (1 - 0.4 * m.night)) * (s.day + (1 - s.day) * m.night); }
    // ürün ışığı: odağın yanından-arkasından, kameraya göre; yavaş izler (ürün döndürülürken ışık savrulmaz)
    const dx = focus.x - cam.position.x, dy = focus.y - cam.position.y, dz = focus.z - cam.position.z, dist = Math.hypot(dx, dy, dz), near = 1 - THREE.MathUtils.smoothstep(dist, 0.9, 2.6); const tk = focusK > 0.02 && z !== 'street' ? near * Math.min(1, focusK * 1.7) : 0, moved = this.heroP.distanceToSquared(focus) > 0.12;
    if (moved && this.heroK > 0.02 && !this.snap) this.heroK = damp(this.heroK, 0, 14, dt); else { this.heroP.copy(focus); this.heroK = this.snap ? tk : damp(this.heroK, tk, 4, dt); }
    let a = Math.atan2(dx, dz), d = a - this.az; d = Math.atan2(Math.sin(d), Math.cos(d)); this.az = this.snap || this.heroK < 0.03 ? a : this.az + d * (1 - Math.exp(-0.9 * dt));
    const s = Math.sin(this.az), c = Math.cos(this.az), side = -c * this.dir.x + s * this.dir.z; if (this.heroK < 0.03 || this.snap) this.side = side >= 0 ? 1 : -1;      // güneşle aynı yandan
    const f = 0.60, r = 0.72 * this.side; hero.position.set(this.heroP.x + s * f - c * r, this.heroP.y + 0.84, this.heroP.z + c * f + s * r);
    hero.position.x = THREE.MathUtils.clamp(hero.position.x, -3.85, 3.85); hero.position.z = THREE.MathUtils.clamp(hero.position.z, z === 'kitchen' ? -5.75 : 0.35, z === 'kitchen' ? -0.5 : 5.7);   // duvarın/rafın içine girmesin (kendi gölgesinde kalıyordu)
    hero.target.position.copy(this.heroP); const nt = m.night; hero.color.setRGB(1, 0.94 - 0.06 * nt, 0.86 - 0.14 * nt); hero.intensity = 6.4 * this.heroK * k * (1 - 0.15 * nt); this.snap = false;
  }
  get heroOn() { return this.hero.intensity > 0.01; } /** 0..1 ürün ışığı etkisi */ get heroClose() { return this.heroK; } get zoneK() { return this.dip; }
}
