// El ağını önceden üretip handData.ts'e gömer (init süresi için). handMesh.ts değişince: npx tsx src/render/hands/bake.ts
import { writeFileSync } from 'node:fs';
import { buildHand } from './handMesh';
const g = buildHand().geometry, a = g.attributes, n = a.position.count, I = g.index!.array, out = new ArrayBuffer(8 + n * 30 + I.length * 2), v = new DataView(out); let o = 0;
v.setUint32(0, n, true); v.setUint32(4, I.length, true); o = 8;
const i16 = (k: string, c: number, s: number) => { const A = a[k].array; for (let i = 0; i < n * c; i++) { v.setInt16(o, Math.max(-32767, Math.min(32767, Math.round(A[i] * s))), true); o += 2; } };
i16('position', 3, 120000); i16('normal', 3, 32767); i16('aSeam', 3, 100);
for (const k of ['color']) { const A = a[k].array; for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) v.setUint8(o++, c < 3 ? Math.round(A[i * 3 + c] * 255) : 0); }
for (let i = 0; i < n * 4; i++) v.setUint8(o++, a.skinIndex.array[i]);
for (let i = 0; i < n * 4; i++) v.setUint8(o++, Math.round(a.skinWeight.array[i] * 255));
for (let i = 0; i < I.length; i++) { v.setUint16(o, I[i], true); o += 2; }
writeFileSync(new URL('./handData.ts', import.meta.url), `// ÜRETİLMİŞ DOSYA: bake.ts yazar, elle düzenleme.\nexport default '${Buffer.from(out).toString('base64')}';\n`); console.log(n, I.length / 3, out.byteLength, o);
