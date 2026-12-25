// Örnekli açıklık parçaları: kapı, bahçe/garaj kapısı, pencere, cam, barikat, oyuncu duvarı.
// Yerel eksen: kenar X boyunca (-.5...5), dış yüz +Z, taban y=0. Bir geometride birçok çeşit; örnek başına bit maskesi hangisinin görüneceğini seçer.
import * as THREE from 'three';
import { GeoBuilder, type PrimOpts } from '../shared/geo';
import { hash } from '../../core/rng';
import { HEAD, SILL, VHEAD, VSILL } from './palette';

/** GeoBuilder + parça bilgisi (aP: bit, hareket, taban y, kırılma sırası) */
export class Parts {
  g = new GeoBuilder(); private rg: [number, number, number, number, number, number][] = []; private bit = 0; private mo = 0; private rnd = 0; private lo = -1;
  /** lo: kesit bu yüksekliğin altına inince parça tümden kaybolur (verilmezse kendi tabanı) */
  at(bit: number, motion = 0, rnd = 0, lo = -1): this { this.lo = lo; this.bit = bit; this.mo = motion; this.rnd = rnd; return this; }
  break(r: number): this { this.rnd = r; return this; }
  private rec(f: () => void): this { const a = this.g.vertexCount; f(); this.rg.push([a, this.g.vertexCount, this.bit, this.mo, this.rnd, this.lo]); return this; }
  box(w: number, h: number, d: number, x = 0, y = 0, z = 0, o: PrimOpts = {}): this { return this.rec(() => this.g.box(w, h, d, x, y, z, o)); }
  cyl(a: number, b: number, h: number, s: number, x = 0, y = 0, z = 0, o: PrimOpts & { smooth?: boolean; open?: boolean } = {}): this { return this.rec(() => this.g.cyl(a, b, h, s, x, y, z, o)); }
  ball(r: number, det: number, x = 0, y = 0, z = 0, o: PrimOpts & { smooth?: boolean } = {}): this { return this.rec(() => this.g.ball(r, det, x, y, z, o)); }
  beam(a: [number, number, number], b: [number, number, number], r: number, s = 5, o: PrimOpts = {}): this { return this.rec(() => this.g.beam(a, b, r, s, o)); }
  ext(p: [number, number][], d: number, x = 0, y = 0, z = 0, o: PrimOpts = {}): this { return this.rec(() => this.g.extrude(p, d, x, y, z, o)); }
  build(): THREE.BufferGeometry {
    const g = this.g.build(), P = g.attributes.position, a = new Float32Array(P.count * 4); for (const [i0, i1, bit, mo, r, lo] of this.rg) { let y = lo < 0 ? 99 : lo; if (lo < 0) for (let i = i0; i < i1; i++) y = Math.min(y, P.getY(i)); for (let i = i0; i < i1; i++) { a[i * 4] = bit; a[i * 4 + 1] = mo; a[i * 4 + 2] = Math.max(0, y); a[i * 4 + 3] = r; } }
    g.setAttribute('aP', new THREE.BufferAttribute(a, 4)); return g;
  }
}
const W = 0xe6e2d8, WOOD = 0x6b5138, DARK = 0x3a3028, IRON = 0x44463f, STEEL = 0x74787a, GLASS = 0x182024;
const wood: PrimOpts = { rough: .9 }, paint: PrimOpts = { c: W, paint: 1, rough: .7 }, iron: PrimOpts = { c: IRON, rough: .55, metal: .5 };

export const DOOR = { frame: 1, inner: 2, outer: 4, shop: 8, metal: 16, broken: 32, lock: 64 } as const;
export function doorGeo(): THREE.BufferGeometry {
  const p = new Parts(); p.at(0); for (const x of [-.475, .475]) p.box(.05, 2.1, .23, x, 1.05, 0, paint); p.box(1, .05, .23, 0, 2.085, 0, paint); p.box(.9, .02, .2, 0, .01, 0, { c: 0x6f685c });
  const leaf = (bit: number, o: PrimOpts, th = .045) => { p.at(bit, 1).box(.89, 2.04, th, 0, 1.04, 0, o); };
  leaf(1, paint); for (const z of [-.028, .028]) { p.box(.58, .75, .012, 0, 1.5, z, { ...paint, c: 0xc4beb0 }); p.box(.58, .62, .012, 0, .58, z, { ...paint, c: 0xc4beb0 }); p.box(.13, .025, .03, .36, 1.02, z * 1.6, { c: 0x8a7a4a, rough: .4, metal: .6 }); }
  leaf(2, paint, .06); for (const z of [-.036, .036]) { for (const x of [-.21, .21]) { p.box(.3, .7, .014, x, .55, z, { ...paint, c: 0xbab4a6 }); p.box(.3, .42, .014, x, 1.15, z, { ...paint, c: 0xbab4a6 }); } p.box(.5, .32, .01, 0, 1.66, z, { c: GLASS, rough: .15 }); for (const x of [-.16, 0, .16]) p.box(.018, .32, .014, x, 1.66, z * 1.1, iron); p.box(.04, .22, .04, .37, 1.05, z * 1.4, { c: 0x8a7a4a, rough: .4, metal: .6 }); }
  p.at(3, 1).box(.84, 1.62, .012, 0, 1.16, 0, { c: GLASS, rough: .1 }); for (const x of [-.415, .415]) p.box(.06, 2.04, .05, x, 1.04, 0, paint); for (const [y, h] of [[2.03, .06], [.18, .3], [1.05, .05]]) p.box(.88, h, .05, 0, y, 0, paint); for (const z of [-.05, .05]) p.box(.03, .4, .03, .32, 1.15, z, { c: STEEL, rough: .3, metal: .7 }); p.box(.26, .17, .006, -.1, 1.45, .012, { c: 0xb8ac90 });
  leaf(4, { ...paint, rough: .55, metal: .3 }, .05); for (const z of [-.03, .03]) { for (const y of [.35, 1.05, 1.75]) p.box(.84, .05, .02, 0, y, z, { ...paint, c: 0xc0bcb2, metal: .3, rough: .55 }); p.box(.16, .04, .05, .32, 1.1, z * 1.4, iron); p.box(.86, .24, .008, 0, .14, z, { c: 0x5a4030, rough: .9 }); }
  // kırık: menteşede kalan parça + yerde kapı kanadı
  p.at(5); p.box(.2, 1.1, .05, -.34, .62, -.02, { c: WOOD, ...wood, rz: .05 }); p.box(.1, .5, .05, -.4, 1.7, 0, { c: WOOD, ...wood, rz: -.08 }); p.ext([[-.42, 0], [.4, .05], [.46, .7], [.2, .95], [.28, 1.3], [-.1, 1.12], [-.44, 1.5]], .05, .05, .06, -.75, { c: WOOD, ...wood, rx: -1.5, ry: .3 }); for (let i = 0; i < 7; i++) p.box(.3 - i * .025, .02, .06, -.4 + hash(i, 2) * .9, .02, -.7 + hash(i, 3) * 1.2, { c: i & 1 ? WOOD : 0x8a6d4a, ry: hash(i, 4) * 3 });
  p.at(6); p.beam([.2, 1.02, .07], [.47, 1.0, .12], .014, 5, iron); p.box(.075, .095, .035, .34, .95, .085, { c: 0x9a8440, rough: .4, metal: .7 }); return p.build();
}

export const GATE = { iron: 1, posts: 2, garage: 4, garBroken: 8 } as const;
export function gateGeo(): THREE.BufferGeometry {
  const p = new Parts(); p.at(0, 1); for (const y of [.14, .62, 1.12]) p.box(.88, .035, .03, 0, y, 0, iron); for (const x of [-.43, .43]) p.box(.04, 1.12, .035, x, .62, 0, iron); for (let i = 0; i < 6; i++) p.box(.022, 1.1, .02, -.32 + i * .128, .67, 0, iron); p.box(.86, .3, .012, 0, .32, 0, { c: 0x50554c, rough: .6, metal: .4 });
  p.at(1); for (const x of [-.5, .5]) { p.box(.16, 1.3, .16, x, .65, 0, { c: 0x877f70 }); p.box(.21, .07, .21, x, 1.33, 0, { c: 0x716a5d }); }
  p.at(2, 2); for (let i = 0; i < 12; i++) p.box(1, .19, .045, 0, .1 + i * .2, i & 1 ? .006 : -.006, { ...paint, metal: .35, rough: .55, c: i % 4 === 3 ? 0xcac6bc : W }); p.box(.24, .04, .05, 0, .35, .05, iron);
  p.at(3); for (let i = 0; i < 5; i++) p.box(1, .19, .045, 0, 1.5 + i * .19, -.02 + (i - 4) * .05, { ...paint, metal: .35, rough: .6, rx: .25, rz: (hash(i, 8) - .5) * .12 }); p.box(.9, .5, .05, .1, .05, -.5, { ...paint, metal: .35, rx: 1.45, ry: .3 }); return p.build();
}

export const WIN = { frame: 1, shop: 2, shards: 4, open: 8, closed: 16, shopShards: 32 } as const;
export function windowGeo(): THREE.BufferGeometry {
  const p = new Parts(), h = HEAD - SILL, m = (HEAD + SILL) / 2; p.at(0); for (const x of [-.465, .465]) p.box(.07, h, .1, x, m, 0, paint); p.box(.035, h, .06, 0, m, 0, paint); p.box(1, .07, .1, 0, HEAD - .035, 0, paint); p.box(1, .07, .1, 0, SILL + .035, 0, paint); p.box(.93, .03, .055, 0, SILL + .82, 0, paint); p.box(1.06, .05, .2, 0, SILL - .005, .13, { c: 0x756f65 }); p.box(1, .035, .2, 0, SILL + .005, -.12, { c: 0x837c6e });
  const vh = VHEAD - VSILL, vm = (VHEAD + VSILL) / 2; p.at(1); for (const x of [-.48, .48]) p.box(.045, vh, .09, x, vm, 0, paint); p.box(1, .09, .1, 0, VHEAD - .045, 0, paint); p.box(1, .09, .1, 0, VSILL + .045, 0, paint); p.box(1, .035, .06, 0, VHEAD - .42, 0, paint); p.box(1.0, .05, .16, 0, VSILL - .01, .1, { c: 0x7f7a6f });
  const shard = (y0: number, y1: number, sd: number) => { const o: PrimOpts = { c: 0x8fa5a6, rough: .12 }; for (let i = 0; i < 9; i++) { const a = hash(i, sd), x = -.42 + i * .105, l = .07 + a * .2; if (i !== 4) p.ext([[-.055, 0], [.055, 0], [(a - .5) * .08, l]], .006, x, y0, 0, o); if (i % 2 === 0 && i !== 4) p.ext([[-.05, 0], [.05, 0], [(a - .5) * .08, -l * .8]], .006, x, y1, 0, o); } for (let i = 0; i < 12; i++) p.ext([[-.04, 0], [.05, -.02], [.01, .07]], .006, -.5 + hash(i, sd + 3), .012, (hash(i, sd + 4) - .35) * 1.3, { ...o, rx: 1.57, ry: hash(i, sd + 5) * 6 }); };
  p.at(2); shard(SILL + .07, HEAD - .07, 5); p.at(5); shard(VSILL + .09, VHEAD - .09, 11);
  // perde: içeride (−Z) kıvrımlı kumaş
  const cur = (x0: number, x1: number, n: number, z: number) => { for (let i = 0; i < n; i++) { const w = (x1 - x0) / n; p.box(w * 1.12, 1.42, .012, x0 + w * (i + .5), 1.42, z + (i & 1 ? .018 : -.018), { c: i & 1 ? 0xbdb6a8 : W, paint: 1, rough: .95, ry: (i & 1 ? .35 : -.35) }); } };
  p.at(3, 0, 0, 1.4).box(1.1, .03, .03, 0, 2.16, -.17, { c: DARK }); cur(-.5, -.3, 4, -.16); cur(.3, .5, 4, -.16); p.at(4, 0, 0, 1.4).box(1.1, .03, .03, 0, 2.16, -.17, { c: DARK }); cur(-.5, .5, 12, -.16); return p.build();
}
export const PANE = { win: 1, shop: 2 } as const;
export function glassGeo(): THREE.BufferGeometry { const p = new Parts(); p.at(0).box(.9, HEAD - SILL - .12, .008, 0, (HEAD + SILL) / 2, 0, { c: 0xffffff, rough: .1 }); p.at(1).box(.94, VHEAD - VSILL - .16, .008, 0, (VHEAD + VSILL) / 2, 0, { c: 0xffffff, rough: .08 }); return p.build(); }

/** bit 0..3 pencere tahtası, 4..7 kapı tahtası, 8/9 pencere levhası, 10/11 kapı levhası */
export function barricadeGeo(): THREE.BufferGeometry {
  const p = new Parts(), plank = (y: number, i: number, k: number) => { for (const s of [1, -1]) { const a = (hash(i, k, s) - .5) * .3, l = 1.16 + hash(i, k, 7) * .14, c = [0x8a6d4a, 0x75593b, 0x927650, 0x6b5138][i], x = (hash(i, k, 9) - .5) * .08; p.box(l, .15 + hash(i, k, 3) * .03, .03, x, y, s * (.135 + (i & 1) * .02), { c, rough: .92, rz: a }); for (const q of [-1, 1]) p.box(.018, .018, .012, x + q * (l / 2 - .09), y + q * Math.sin(a) * (l / 2 - .09), s * (.155 + (i & 1) * .02), { c: 0x2c2a28, metal: .6, rough: .5 }); } };
  [1.12, 1.72, 1.42, 1.98].forEach((y, i) => { p.at(i); plank(y, i, 1); }); [.7, 1.5, 1.1, 1.9].forEach((y, i) => { p.at(4 + i); plank(y, i, 2); });
  const sheet = (y: number, h: number, i: number) => { for (const s of [1, -1]) { p.box(1.08, h, .018, 0, y, s * (.13 + i * .015), { c: i ? 0x6f7577 : 0x7f8586, rough: .5, metal: .55, rz: (i ? -.035 : .03) }); for (const x of [-.48, .48]) for (const q of [-.4, 0, .4]) p.box(.03, .03, .014, x, y + q * h, s * (.142 + i * .015), { c: 0x4a4038, metal: .5, rough: .6 }); p.box(.5, .02, .004, .1, y - h * .2, s * (.141 + i * .015), { c: 0x7c4429 }); } };
  p.at(8); sheet(1.3, .78, 0); p.at(9); sheet(1.78, .66, 1); p.at(10); sheet(.62, 1.05, 0); p.at(11); sheet(1.55, .95, 1); return p.build();
}

// ---------- Oyuncunun kurduğu kenarlar ----------
export const BUILT = { stick: 1, plank: 2, metal: 4, door: 8 /*çerçeve+kanat*/, fence: 16 } as const;
export function builtPart(p: Parts, k: keyof typeof BUILT, bit: number): void {
  p.at(bit); const c = (i: number, s: number) => [0x7a5f42, 0x866a48, 0x6d5338, 0x937651][Math.floor(hash(i, s) * 4)];
  if (k === 'stick') { for (const x of [-.48, .48]) p.cyl(.045, .055, 2, 6, x, 1, 0, { c: 0x57442f }); for (let i = 0; i < 11; i++) { const h = 1.55 + hash(i, 1) * .5, x = -.42 + i * .084; p.break(.12 + hash(i, 2) * .85).beam([x, 0, (hash(i, 3) - .5) * .06], [x + (hash(i, 4) - .5) * .1, h, (hash(i, 5) - .5) * .06], .024 + hash(i, 6) * .012, 5, { c: [0x5e4a34, 0x6d583c, 0x4f3e2b][i % 3] }); } p.break(0); for (const y of [.5, 1.35]) { p.beam([-.5, y, .06], [.5, y + .05, .06], .026, 5, { c: 0x5a4731 }); for (const x of [-.45, 0, .45]) p.box(.05, .1, .13, x, y + .02, .03, { c: 0x9a8a62 }); } }
  else if (k === 'plank') { for (const x of [-.46, .46]) p.box(.09, 2.3, .09, x, 1.15, -.04, { c: 0x5e4630 }); for (let i = 0; i < 12; i++) p.break(.15 + hash(i, 12) * .85).box(1.02, .178, .032, (hash(i, 13) - .5) * .03, .1 + i * .19, .03, { c: c(i, 14), rz: (hash(i, 15) - .5) * .03 }); p.break(0).beam([-.44, .2, -.06], [.44, 2.0, -.06], .04, 4, { c: 0x66503a }); }
  else if (k === 'metal') { for (const x of [-.47, .47]) p.cyl(.035, .035, 2.35, 7, x, 1.17, -.03, { c: 0x5c605f, rough: .5, metal: .6 }); for (let i = 0; i < 9; i++) p.box(.112, 2.2, .02, -.448 + i * .112, 1.14, i & 1 ? .035 : .015, { c: i === 3 || i === 7 ? 0x7c5a44 : 0x7a8082, rough: .5, metal: .5 }); for (const y of [.3, 1.2, 2.05]) p.box(1, .05, .03, 0, y, -.02, { c: 0x5a4a3e, rough: .6, metal: .5 }); }
  else if (k === 'door') { for (const x of [-.47, .47]) p.box(.08, 2.2, .12, x, 1.1, 0, { c: 0x5e4630 }); p.box(1.02, .09, .12, 0, 2.2, 0, { c: 0x5e4630 }); p.at(bit, 1); for (let i = 0; i < 5; i++) p.box(.166, 2.05, .035, -.345 + i * .172, 1.07, 0, { c: c(i, 21) }); for (const y of [.4, 1.7]) p.box(.82, .12, .03, 0, y, .032, { c: 0x6a5138 }); p.beam([-.36, .45, .035], [.36, 1.65, .035], .045, 4, { c: 0x6a5138, sz: .4 }); p.box(.05, .16, .05, .33, 1.05, .05, iron); for (const y of [.4, 1.7]) p.box(.22, .045, .012, -.33, y, .052, iron); }
  else { for (const x of [-.46, .46]) p.box(.09, 1.02, .09, x, .51, 0, { c: 0x5e4630 }); for (const [i, y] of [.32, .62, .9].entries()) p.break(.3 + i * .25).box(1.04, .13, .03, 0, y, .05, { c: c(i, 31), rz: (hash(i, 32) - .5) * .06 }); p.break(0); }
}
export function builtGeo(): THREE.BufferGeometry { const p = new Parts(); (Object.keys(BUILT) as (keyof typeof BUILT)[]).forEach((k, i) => builtPart(p, k, i)); return p.build(); }
