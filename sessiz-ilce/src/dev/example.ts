import * as THREE from 'three';
import { harness } from './harness'; import { mockSim } from './mock'; import { GeoBuilder } from '../render/shared/geo'; import { uberMaterial } from '../render/shared/worldfx'; import type { RenderModule } from '../render/shared/env';
const g = new GeoBuilder().set({ c: 0x7a5a3c }).box(1.6, .1, 1, 0, .72, 0).box(.1, .7, .1, .7, .35, .4).box(.1, .7, .1, -.7, .35, .4).box(.1, .7, .1, .7, .35, -.4).box(.1, .7, .1, -.7, .35, -.4).build();
const mod: RenderModule = { init(s) { const m = new THREE.Mesh(g, uberMaterial()); m.position.set(31, 0, 38); m.castShadow = m.receiveShadow = true; s.add(m); }, update() { }, dispose() { } };
harness({ modules: [mod], sim: mockSim(), dist: 14 });
