import * as THREE from 'three';

export interface PrimOpts {
  c?: THREE.ColorRepresentation; rough?: number; metal?: number; emis?: number;
  paint?: number;                          // yüzey türü (aMat.w): 0 düz boya, 0..1 ahşap damarı miktarı, 2 kadife, 3 fildişi/porselen
  rx?: number; ry?: number; rz?: number;
  sx?: number; sy?: number; sz?: number;
  jitter?: number;                         // köşe bozulması (m)
  taper?: [number, number];                // kutu üst yüzü ölçeği (x,z)
  shade?: number;                          // alt kısmı karartma 0..1 (sahte AO)
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

/**
 * Vertex-renkli prosedürel model kurucu. Çıktı: position, normal, color, aMat(rough, metal, emissive, paint). İndekssiz, düz gölgeli
 * (smooth:true verilen silindir/küre hariç). Birim = metre, yukarı = +Y. Yön kuralları: src/core/layout.ts.
 */
export class GeoBuilder {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private mat: number[] = [];
  private stack: THREE.Matrix4[] = []; m = new THREE.Matrix4(); private seed = 1;
  def: Required<Pick<PrimOpts, 'c' | 'rough' | 'metal' | 'emis' | 'paint'>> = { c: 0x888888, rough: 0.85, metal: 0, emis: 0, paint: 0 };
  set(o: Partial<typeof this.def>): this { Object.assign(this.def, o); return this; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1): this { this.stack.push(this.m.clone()); this.m.multiply(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(s, s, s))); return this; }
  pop(): this { this.m = this.stack.pop() ?? new THREE.Matrix4(); return this; }
  private rnd(): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  /** herhangi bir geometriyi (yerel dönüşümle) ekle */
  add(g: THREE.BufferGeometry, x = 0, y = 0, z = 0, o: PrimOpts = {}): this {
    const src = g.index ? g.toNonIndexed() : g; const P = src.attributes.position, N = src.attributes.normal, C = src.attributes.color;
    const L = _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), _s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1)).clone().premultiply(this.m);
    const nm = new THREE.Matrix3().getNormalMatrix(L), v = new THREE.Vector3(), n = new THREE.Vector3(); _c.set(o.c ?? this.def.c);
    const r = o.rough ?? this.def.rough, me = o.metal ?? this.def.metal, em = o.emis ?? this.def.emis, pa = o.paint ?? this.def.paint;
    let y0 = Infinity, y1 = -Infinity; if (o.shade) for (let i = 0; i < P.count; i++) { const yy = P.getY(i); if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; }
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(L); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      this.pos.push(v.x, v.y, v.z); this.nor.push(n.x, n.y, n.z);
      const k = o.shade ? 1 - o.shade * (1 - (P.getY(i) - y0) / Math.max(1e-4, y1 - y0)) : 1;
      if (C && o.c === undefined) this.col.push(C.getX(i) * k, C.getY(i) * k, C.getZ(i) * k); else this.col.push(_c.r * k, _c.g * k, _c.b * k);
      this.mat.push(r, me, em, pa);
    }
    return this;
  }
  /** merkez (x,y,z) */
  box(w: number, h: number, d: number, x = 0, y = 0, z = 0, o: PrimOpts = {}): this {
    const g = new THREE.BoxGeometry(w, h, d); const P = g.attributes.position;
    if (o.taper) for (let i = 0; i < P.count; i++) if (P.getY(i) > 0) { P.setX(i, P.getX(i) * o.taper[0]); P.setZ(i, P.getZ(i) * o.taper[1]); }
    if (o.jitter) { const map = new Map<string, number[]>(); for (let i = 0; i < P.count; i++) { const k = `${P.getX(i).toFixed(3)},${P.getY(i).toFixed(3)},${P.getZ(i).toFixed(3)}`; let j = map.get(k); if (!j) map.set(k, j = [0, 0, 0].map(() => (this.rnd() - 0.5) * 2 * o.jitter!)); P.setXYZ(i, P.getX(i) + j[0], P.getY(i) + j[1], P.getZ(i) + j[2]); } }
    if (o.taper || o.jitter) { const f = g.toNonIndexed(); f.computeVertexNormals(); return this.add(f, x, y, z, o); }
    return this.add(g, x, y, z, o);
  }
  /** Y ekseni silindir; rz: Math.PI/2 → X boyunca. */
  cyl(rTop: number, rBot: number, h: number, seg = 8, x = 0, y = 0, z = 0, o: PrimOpts & { smooth?: boolean; open?: boolean } = {}): this {
    let g: THREE.BufferGeometry = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, o.open ?? false); if (!o.smooth) { g = g.toNonIndexed(); g.computeVertexNormals(); } return this.add(g, x, y, z, o);
  }
  ball(r: number, det = 1, x = 0, y = 0, z = 0, o: PrimOpts & { smooth?: boolean } = {}): this {
    const g: THREE.BufferGeometry = o.smooth ? new THREE.SphereGeometry(r, 8 + det * 4, 6 + det * 3) : new THREE.IcosahedronGeometry(r, det);
    if (o.jitter) { const P = g.attributes.position, map = new Map<string, number>(); for (let i = 0; i < P.count; i++) { const k = `${P.getX(i).toFixed(3)},${P.getY(i).toFixed(3)},${P.getZ(i).toFixed(3)}`; let j = map.get(k); if (j === undefined) map.set(k, j = 1 + (this.rnd() - 0.5) * 2 * o.jitter / r); P.setXYZ(i, P.getX(i) * j, P.getY(i) * j, P.getZ(i) * j); } g.computeVertexNormals(); }
    return this.add(g, x, y, z, o);
  }
  /** XY düzlemindeki çokgeni Z boyunca (depth, ortalı) uzat. Gövde profilleri için ideal. */
  extrude(pts: [number, number][], depth: number, x = 0, y = 0, z = 0, o: PrimOpts & { bevel?: number } = {}): this {
    const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))); const b = o.bevel ?? 0;
    const g = new THREE.ExtrudeGeometry(s, { depth: depth - b * 2, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 1, steps: 1 }); g.translate(0, 0, -(depth - b * 2) / 2);
    return this.add(g, x, y, z, o);
  }
  /** iki nokta arası boru/kiriş */
  beam(a: [number, number, number], b: [number, number, number], r: number, seg = 5, o: PrimOpts = {}): this {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), D = B.clone().sub(A), L = D.length();
    let g: THREE.BufferGeometry = seg === 4 ? new THREE.BoxGeometry(r * 2, L, r * 2) : new THREE.CylinderGeometry(r, r, L, seg); g = g.toNonIndexed(); g.computeVertexNormals();
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()))); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    return this.add(g, 0, 0, 0, o);
  }
  get vertexCount(): number { return this.pos.length / 3; }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(); const f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('aMat', f(this.mat, 4)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
