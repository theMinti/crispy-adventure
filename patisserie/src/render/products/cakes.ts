// Kek ailesi: round-cake cupcake cheesecake brownie loaf tart revani lava tiramisu.
// stage 'raw' = kalıptaki hamur (set/brown ilerledikçe pişen kek; fırında bunu kullan). 'baked' = kalıptan çıkmış, katlanmış/dilimlenmiş son hâl.
import * as THREE from 'three'; import { mesh } from '../shared/geo'; import { clamp } from '../../core/rng';
import type { BaseModel, DecorSurface, FoodMaterial, ProductLook } from '../contracts'; import type { BakeState, Decor } from '../../core/types';
import { GB, MorphGeo, TAU, roundSkin, type P } from './cakes-geo'; import type { Form, Live } from './cakes-mat'; import { food } from '../food'; import { createTopping } from '../decor';
import { cheesecake, cupcake, lava, roundCake, tart, tiramisu, type Arc } from './cakes-round'; import { BROWNIE, LOAF, REVANI, brownie, loaf, revani } from './cakes-rect';
/** Kesik boşluğunun yönü (atan2(z,x)) ve genişliği */
const GAP: Record<string, [number, number]> = { 'round-cake': [1.02, 0.72], cheesecake: [1.02, 0.68], tart: [1.02, TAU / 8], lava: [1.02, 1.25] };
const DEF: Record<string, P> = { loaf: { rise: 1, sink: 0, crack: 0.6 }, brownie: { rise: 1, sink: 0, crack: 0.5 }, cheesecake: { rise: 1, sink: 0.22, crack: 0 } };

function form(l: ProductLook): Form {
  const cut = !!l.cut, G = cut ? GAP[l.form] : undefined, a: Arc = G ? [G[0] + G[1] / 2, G[0] - G[1] / 2 + TAU] : null, W = (f: Form) => { if (a) f.gap = [a[1] - TAU, a[0]]; return f; };
  switch (l.form) {
    case 'cheesecake': return W(cheesecake(l, a)); case 'tart': return W(tart(l, a)); case 'lava': return W(lava(l, a)); case 'tiramisu': return tiramisu(l);
    case 'cupcake': return cupcake(l, cut ? [Math.PI, TAU] : null); // z=0 düzleminde yarım, kesit +z'ye
    case 'brownie': { const { w, d, n } = BROWNIE; return brownie(l, cut ? { gone: { x0: w / 2 - w / n, x1: 1, z0: d / 2 - d / n, z1: 1 } } : {}); }
    case 'revani': { const { w, d, nx, nz } = REVANI; return revani(l, cut ? { gone: { x0: w / 2 - w / nx, x1: 1, z0: d / 2 - d / nz, z1: 1 } } : {}); }
    case 'loaf': return loaf(l, cut ? { gone: { x0: LOAF.w / 2 - 0.05, x1: 1, z0: -1, z1: 1 } } : {});
    default: return W(roundCake(l, a));
  }
}
function assemble(l: ProductLook, f: Form): BaseModel {
  const group = new THREE.Group(), raw = l.stage === 'raw', st: Partial<BakeState> = { brown: raw ? 0 : 0.45, ...l.bake }, d = DEF[l.form] ?? { rise: 1, sink: 0, crack: 0 }, shape: P = { rise: 0, sink: 0, crack: 0 }; let cooked = 0, brown = 0;
  const read = (b: Partial<BakeState>, stage: 'raw' | 'baked') => { Object.assign(st, b); const R = stage === 'raw'; brown = clamp(st.brown ?? 0); shape.rise = clamp(st.rise ?? (R ? 0 : 1), 0, 1.25); const k = Math.min(1, shape.rise); shape.sink = clamp(st.sink ?? (R ? 0 : d.sink)) * k; shape.crack = clamp(st.crack ?? (R ? 0 : d.crack)) * k; cooked = R ? Math.max(st.set ?? 0, brown * 2.2) : 1; };
  read({}, l.stage); const live: Live[] = f.parts.map(q => { const morph = new MorphGeo(q.make, shape), m = mesh(morph.geo, q.skin.baked, q.cast ?? true, q.receive ?? true); m.renderOrder = q.order ?? 0; group.add(m); return { mesh: m, morph, skin: q.skin }; });
  const surface: DecorSurface & { gap?: [number, number] } = { shape: f.shape, r: 0, w: f.w, d: f.d, top: 0, bevel: f.bevel, heightAt: (x, z) => f.height(shape, x, z), coatable: f.coatable, gap: f.gap };
  let lb = -1, lc = -1; const paint = () => { surface.r = f.r(shape); surface.top = f.top(shape); if (Math.abs(brown - lb) < 0.004 && Math.abs(cooked - lc) < 0.02) return; lb = brown; lc = cooked; for (const o of live) { o.skin.bake?.(brown, cooked); o.mesh.material = o.skin.raw && cooked < 0.42 ? o.skin.raw : o.skin.baked; } }; paint();
  return { group, surface, setBake(b, stage) { read(b, stage); for (const o of live) o.morph.set(shape); paint(); }, dispose() { for (const o of live) { o.morph.dispose(); for (const m of [o.skin.baked, o.skin.raw]) if (m && (m as FoodMaterial).food) m.dispose(); } } };
}
export function createCake(l: ProductLook): BaseModel { return assemble(l, form(l)); }

/** Dilim yayı: ortası -z'de, ucu +z'ye bakar */
const wedge = (n: number): [number, number] => [-Math.PI / 2 - Math.PI / n, -Math.PI / 2 + Math.PI / n];
/** Servis için tek porsiyon; taban y=0, ortası orijinde. d verilirse yaş pasta dilimine kaplama ve ilk süs de konur. */
export function createSlice(l: ProductLook, d?: Decor): THREE.Object3D {
  const g = new THREE.Group(), L: ProductLook = { ...l, stage: 'baked' }; let f: Form, dz = 0, dx = 0;
  switch (l.form) {
    case 'round-cake': f = roundCake({ ...L, filling: L.filling ?? { kind: 'cream', color: '#fffaf0' } }, wedge(10), !!d?.toppings?.some(t => t.id === 'strawberry')); dz = 0.056; break;
    case 'cheesecake': f = cheesecake(L, wedge(10), false); dz = 0.058; break;
    case 'tart': f = tart(L, wedge(8)); dz = 0.066; break;
    case 'brownie': { const h = BROWNIE.w / BROWNIE.n / 2; f = brownie(L, { only: { x0: -h, x1: h, z0: -h, z1: h } }); break; }
    case 'revani': { const { w, d: q, nx, nz } = REVANI; f = revani(L, { only: { x0: 0, x1: w / nx, z0: -q / nz / 2, z1: q / nz / 2 } }); dx = -w / nx / 2; break; }
    case 'loaf': { const h = LOAF.w / LOAF.n / 2; f = loaf(L, { only: { x0: -h, x1: h, z0: -1, z1: 1 } }); break; }
    default: return createCake(L).group;
  }
  const m = assemble(L, f), o = m.group; o.position.set(dx, 0, dz); if (d && l.form === 'round-cake') decorSlice(o, m.surface, d, l.seed);
  if (l.form === 'loaf') { o.rotation.z = Math.PI / 2; o.position.set(0.034, LOAF.w / LOAF.n / 2, 0); } g.add(o); return g;
}
/** Yaş pasta diliminin dış ve üst kreması + bir süs */
function decorSlice(o: THREE.Group, s: DecorSurface, d: Decor, seed: number) {
  const a = wedge(10), R = s.r, c = d.coat, t = 0.0045; if (c && c.kind !== 'naked') {
    const g = new GB(), hs = (r: number, h: number) => s.heightAt(Math.cos(h) * r * 0.95, Math.sin(h) * r * 0.95), top = (f: number, h: number) => hs(f * R, h) + t - Math.max(0, (f - 0.93) / 0.07) ** 2 * 0.004;
    roundSkin(g, { arc: a, nT: 160, rings: [1, 0.99, 0.97, 0.93, 0.8, 0.6, 0.4, 0.2, 0], side: 4, R: () => R + t, H: top });
    a.forEach((h, e) => { // kesitte krema kalınlığı: üst şerit ve dış şerit
      const V = (r: number, y: number) => g.v(r * Math.cos(h), y, r * Math.sin(h)); let p: number[] | null = null; for (let i = 0; i <= 14; i++) { const k = (i / 14) * (R + t), q = [V(k, hs(Math.min(k, R), h) - 0.0012), V(k, top(i / 14, h))]; if (p) g.quad(p[0], q[0], q[1], p[1], !e); p = q; }
      const y = hs(R, h), q = [V(R - 0.0012, 0), V(R + t, 0), V(R + t, y), V(R - 0.0012, y)]; g.quad(q[0], q[1], q[2], q[3], !e); });
    o.add(mesh(g.build(), food(c.kind === 'whipped' ? 'cream' : c.kind, { color: c.color, seed })));
  }
  const id = d.toppings?.[0]?.id; if (id) { const k = createTopping(id), r = R * 0.68; k.position.set(0, s.heightAt(0, -r) + (c ? t : 0), -r); o.add(k); }
}
