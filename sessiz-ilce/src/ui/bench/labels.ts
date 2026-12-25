// Silahın üstündeki yuva etiketleri: ince çizgiyle bağlı kâğıt fişler. Üst ve alt şeride dizilir, çakışmayı şerit içinde açar.
import type { Anchor } from './stage';
export interface LabelInfo { key: string; name: string; part: string; state: 'full' | 'empty' | 'req' | 'miss' /*katalogda sahip olunmayan*/ }
const UP = ['muzzle', 'barrel', 'handguard', 'optic', 'optic2', 'cover', 'slide', 'bolt', 'head'];
interface L { el: HTMLButtonElement; line: SVGPathElement; dot: SVGCircleElement; key: string; x: number; y: number; w: number; init: boolean }

export class Labels {
  private items = new Map<string, L>(); private svg: SVGSVGElement; private h = 34;
  constructor(private root: HTMLElement) { this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); this.svg.classList.add('bn-lines'); root.append(this.svg); }
  set(infos: LabelInfo[], sel: string | null, falling: string[]): void {
    const keep = new Set(infos.map(i => i.key)); for (const [k, it] of this.items) if (!keep.has(k)) { it.el.remove(); it.line.remove(); it.dot.remove(); this.items.delete(k); }
    for (const i of infos) {
      let it = this.items.get(i.key);
      if (!it) { const el = document.createElement('button'); el.type = 'button'; el.tabIndex = -1; el.dataset.slot = i.key; const ns = 'http://www.w3.org/2000/svg', line = document.createElementNS(ns, 'path'), dot = document.createElementNS(ns, 'circle'); this.svg.append(line, dot); this.root.append(el); it = { el, line, dot, key: i.key, x: 0, y: 0, w: 0, init: false }; this.items.set(i.key, it); }
      const cls = `bn-tag ${i.state}${sel === i.key ? ' sel' : ''}${falling.includes(i.key) ? ' fall' : ''}`; if (it.el.className !== cls) { it.el.className = cls; it.line.setAttribute('class', cls); it.dot.setAttribute('class', cls); }
      const h = `<small></small><b></b>`; if (!it.el.firstChild) it.el.innerHTML = h; const [s, b] = it.el.children as unknown as [HTMLElement, HTMLElement]; if (s.textContent !== i.name) s.textContent = i.name; if (b.textContent !== i.part) b.textContent = i.part; it.el.title = `${i.name}: ${i.part}`; it.el.setAttribute('aria-pressed', String(sel === i.key)); it.w = 0;
    }
  }
  /** box: etiketlerin yerleşebileceği alan (sahne pikseli). */
  place(an: Anchor[], box: { x0: number; x1: number; y0: number; y1: number }, dt: number): void {
    const A = new Map(an.map(a => [a.key, a])), up: L[] = [], dn: L[] = [];
    for (const it of this.items.values()) { if (!A.has(it.key)) continue; if (!it.w) { it.w = it.el.offsetWidth; this.h = it.el.offsetHeight; } (UP.includes(it.key) ? up : dn).push(it); }
    while (up.length > dn.length + 2) { const m = up.findIndex(i => i.key === 'muzzle' || i.key === 'bolt'); dn.push(...up.splice(m < 0 ? 0 : m, 1)); }
    for (const [L, top] of [[up, true], [dn, false]] as const) {
      if (!L.length) continue; L.sort((a, b) => A.get(a.key)!.x - A.get(b.key)!.x || a.key.localeCompare(b.key)); const gap = 8, width = box.x1 - box.x0, two = L.reduce((s, i) => s + i.w + gap, 0) > width, hop = two ? 2 : 1, lane = this.h + 7;
      // Komşuları (iki şeritte: aynı şerittekileri) eşit iterek aç, sonra kenarlara sığdır.
      const X = L.map(i => A.get(i.key)!.x), need = (i: number, j: number) => (L[i].w + L[j].w) / 2 + gap; for (let n = 0; n < 40; n++) for (let i = 0; i < X.length; i++) { for (let o = 1; o <= hop; o++) { const j = i + o; if (j >= X.length) break; const d = (o === hop ? need(i, j) : 26) - (X[j] - X[i]); if (d > 0) { X[i] -= d / 2; X[j] += d / 2; } } X[i] = Math.max(box.x0 + L[i].w / 2, Math.min(box.x1 - L[i].w / 2, X[i])); }
      L.forEach((it, i) => {
        const a = A.get(it.key)!, up2 = two && i % 2 === 0, ty = top ? box.y0 + (up2 ? 0 : two ? lane : 0) : box.y1 - lane + 7 - (up2 ? 0 : two ? lane : 0), k = it.init ? 1 - Math.exp(-14 * dt) : 1; it.init = true; it.x += (X[i] - it.x) * k; it.y += (ty - it.y) * k;
        it.el.style.transform = `translate(${(it.x - it.w / 2).toFixed(1)}px,${it.y.toFixed(1)}px)`; const y0 = top ? it.y + lane - 7 : it.y, mid = top ? Math.min(a.y - 6, y0 + Math.max(12, (a.y - y0) * .45)) : Math.max(a.y + 6, y0 - Math.max(12, (y0 - a.y) * .45));
        it.line.setAttribute('d', `M${it.x.toFixed(1)} ${y0.toFixed(1)}V${mid.toFixed(1)}L${a.x.toFixed(1)} ${a.y.toFixed(1)}`); it.dot.setAttribute('cx', a.x.toFixed(1)); it.dot.setAttribute('cy', a.y.toFixed(1)); it.dot.setAttribute('r', a.back ? '2' : '3.2');
      });
    }
  }
}
