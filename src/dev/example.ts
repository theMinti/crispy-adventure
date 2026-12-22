import * as THREE from 'three';
import { harness } from './harness'; import { mockSim } from './mock';
import { GeoBuilder } from '../render/shared/geo'; import { uberMaterial } from '../render/shared/worldfx';
import type { RenderModule } from '../render/shared/env';
const g = new GeoBuilder().set({ c: 0x6c6a49 }).extrude([[-3, .6], [-2.6, 1.3], [2, 1.35], [3.2, .9], [2.8, .5]], 2.6, 0, 0, 0, { bevel: .06, shade: .3 }).cyl(.4, .4, .4, 12, 1.6, .4, 1.2, { c: 0x222222, rx: Math.PI / 2 }).build();
const mod: RenderModule = { init(s, _m, sim) { const m = new THREE.Mesh(g, uberMaterial()); m.position.set(48, sim.terrain.heightAt(48, 48), 48); m.castShadow = m.receiveShadow = true; s.add(m); }, update() { }, dispose() { } };
harness({ modules: [mod], sim: mockSim(), dist: 30 });
