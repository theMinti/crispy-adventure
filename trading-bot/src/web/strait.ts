import { MARKET_IDS } from '../core/markets.ts';
import type { Level, MarketId } from '../core/types.ts';
import type { MarketView } from '../core/snapshot.ts';
import { calm, esc, ink, pct } from './format.ts';

const PIER = 92, HEAD = 74, GAP = 24, END = 156;
const LAMP: Record<Level, string> = { green: '#7dffb0', yellow: '#fff07a', orange: '#ffb04d', red: '#ff5038' };
interface Boat { li: HTMLElement; val: HTMLElement; name: HTMLElement; x: number; y: number; tx: number; ty: number; held: boolean; ranked: boolean; phase: number; ring: number }
interface Fleet { id: MarketId; dir: 1 | -1; water: HTMLElement; list: HTMLElement; lines: HTMLElement[]; boats: Map<string, Boat>; lane: number; cuts: number[]; view: MarketView | null; box: { x: number; y: number; w: number; h: number }; rain: number }

/** The strait seen from above. The canvas draws land, sea and boats; each lane is also a real button on top. */
export class Strait {
  private g: CanvasRenderingContext2D; private w = 0; private h = 0; private raf = 0; private last = 0; private on = true; private narrow = false;
  private c: Record<string, string> = {};
  readonly fleets: Record<MarketId, Fleet>;
  constructor(private stage: HTMLElement, private cv: HTMLCanvasElement, open: (id: MarketId, sym: string) => void) {
    this.g = cv.getContext('2d')!;
    this.fleets = Object.fromEntries(MARKET_IDS.map((id, i) => {
      const water = document.createElement('section'), dir = i ? -1 : 1; water.className = `water of-${id}${i ? ' right' : ''}`; water.setAttribute('aria-label', `${i ? 'New York' : 'Istanbul'} shares, strongest first`);
      water.innerHTML = '<p class="line"></p><p class="line"></p><ol class="lanes"></ol>'; stage.append(water);
      water.addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('[data-sym]'); if (b) open(id, b.dataset.sym!); });
      return [id, { id, dir, water, list: water.querySelector('ol')!, lines: [...water.querySelectorAll<HTMLElement>('.line')], boats: new Map(), lane: 36, cuts: [], view: null, box: { x: 0, y: 0, w: 0, h: 0 }, rain: 0 }];
    })) as unknown as typeof this.fleets;
    const ro = new ResizeObserver(() => this.fit()); ro.observe(stage); for (const f of this.all) ro.observe(f.water);
    new IntersectionObserver(e => { this.on = e[e.length - 1].isIntersecting; this.kick(); }).observe(cv);
    const theme = () => { this.paint(); this.kick(); }; matchMedia('(prefers-color-scheme: dark)').addEventListener('change', theme);
    new MutationObserver(theme).observe(document.documentElement, { attributeFilter: ['data-theme'] }); this.paint();
  }
  private get all() { return Object.values(this.fleets); }
  private paint() { for (const k of ['land', 'quay', 'sea', 'deep', 'foam', 'boat', 'idle', 'ink']) this.c[k] = ink(document.body, `--${k}`); }
  private fit() {
    const r = this.stage.getBoundingClientRect(), d = Math.min(devicePixelRatio, 2); this.w = r.width; this.h = r.height; this.narrow = matchMedia('(max-width: 940px)').matches;
    this.cv.width = r.width * d; this.cv.height = r.height * d; this.g.setTransform(d, 0, 0, d, 0, 0);
    for (const f of this.all) { const b = f.water.getBoundingClientRect(); f.box = { x: b.left - r.left, y: b.top - r.top, w: b.width, h: b.height }; this.lay(f, true); }
    if (this.w) this.draw(performance.now()); this.kick();
  }
  set(v: MarketView) { const f = this.fleets[v.id]; f.view = v; this.lay(f, false); if (calm.matches) this.draw(performance.now()); this.kick(); }
  /** Where a share's boat is on the page, for trade effects. Rings the boat. */
  spot(id: MarketId, sym: string) { const f = this.fleets[id], b = f.boats.get(sym), r = f.water.getBoundingClientRect(); if (!b) return null; b.ring = performance.now(); return { x: r.left + this.px(f, b), y: r.top + b.y }; }
  private px(f: Fleet, b: Boat) { return f.dir > 0 ? b.x : f.box.w - b.x; }

  /** Gives every share a lane by rank and a distance by its past year. */
  private lay(f: Fleet, jump: boolean) {
    const v = f.view; if (!v || !f.box.w) return;
    const ranked = v.rows.filter(r => r.strength != null).length, buy = v.rows.slice(0, v.slots).filter(r => (r.strength ?? 0) > 0).length, keep = Math.min(v.keep, ranked);
    const rows = v.rows.filter((r, i) => i < v.keep || r.held || r.queued), foot = this.narrow ? 24 : 78, head = this.narrow ? 118 : HEAD;
    if (this.narrow) { f.lane = 38; const need = `${head + rows.length * f.lane + 2 * GAP + foot}px`; if (f.water.style.minHeight !== need) f.water.style.minHeight = need; }
    else { f.water.style.minHeight = ''; f.lane = Math.max(23, Math.min(44, (f.box.h - head - foot - 2 * GAP) / rows.length)); }
    const top = Math.max(...v.rows.map(r => r.strength ?? 0), .05), reach = Math.max(20, f.box.w - PIER - 26 - END), pos = new Map(v.positions.map(p => [p.sym, p]));
    let y = head; f.cuts = []; f.lines.forEach(l => (l.hidden = true));
    const cut = (k: number, t: string) => { const l = f.lines[k]; l.hidden = false; l.textContent = t; l.style.transform = `translateY(${y + 1}px)`; f.cuts.push(y + GAP - 4); y += GAP; }, seen = new Set<string>(), order: HTMLElement[] = [];
    rows.forEach((r, n) => {
      const i = v.rows.indexOf(r), p = n ? v.rows.indexOf(rows[n - 1]) : -1;
      if (i >= buy && p < buy && buy < keep) cut(0, v.rising ? 'Buys above this line' : 'No buying while the market is falling');
      if (i >= keep && p < keep) cut(1, 'Sells below this line');
      let b = f.boats.get(r.sym); const ty = y + f.lane / 2, tx = PIER + 26 + reach * Math.sqrt(Math.max(0, r.strength ?? 0) / top);
      if (!b) {
        const li = document.createElement('li'); li.innerHTML = `<button class="lane" data-sym="${esc(r.sym)}"><span class="name"><i></i><b>${esc(r.sym)}</b></span><span class="val"></span></button>`; f.list.append(li);
        f.boats.set(r.sym, b = { li, val: li.querySelector('.val')!, name: li.querySelector('.name i')!, x: PIER, y: ty, tx, ty, held: r.held, ranked: true, phase: Math.random() * 7, ring: 0 });
      }
      Object.assign(b, { tx, ty, held: r.held, ranked: i < ranked }); if (jump || calm.matches) { b.x = tx; b.y = ty; }
      const at = pos.get(r.sym), html = `${r.strength == null ? 'Falling' : pct(r.strength, 0)}${r.queued ? `<small>${r.queued === 'buy' ? 'buying next' : 'selling next'}</small>` : at ? `<small>bot ${pct(at.last / at.entry - 1, 0)}</small>` : ''}`;
      if (b.val.innerHTML !== html) b.val.innerHTML = html; const no = i < ranked ? String(i + 1) : ''; if (b.name.textContent !== no) b.name.textContent = no;
      b.li.style.height = `${f.lane}px`; b.li.querySelector('button')!.setAttribute('aria-label', `${r.name}, ${r.strength == null ? 'below its 200-day average' : `place ${i + 1}, ${pct(r.strength, 0)} over a year`}${r.held ? ', held by the bot' : ''}`);
      seen.add(r.sym); order.push(b.li); y += f.lane;
    });
    for (const [s, b] of f.boats) if (!seen.has(s)) { b.li.remove(); f.boats.delete(s); }
    if (!f.list.contains(document.activeElement) && order.some((x, i) => f.list.children[i] !== x)) f.list.replaceChildren(...order);
    this.place(f);
  }
  private place(f: Fleet) {
    for (const b of f.boats.values()) {
      const x = this.px(f, b); b.li.style.transform = `translateY(${b.y - f.lane / 2}px)`;
      b.val.style.transform = f.dir > 0 ? `translate(${x + 24}px, -50%)` : `translate(calc(${x - 24}px - 100%), -50%)`;
    }
  }
  private kick() { if (!this.raf && this.on && !calm.matches) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); } }
  private tick = (t: number) => {
    this.raf = this.on && !calm.matches ? requestAnimationFrame(this.tick) : 0; const dt = Math.min(.05, (t - this.last) / 1000), k = 1 - Math.exp(-dt * 4.2); this.last = t;
    for (const f of this.all) { let moved = false; for (const b of f.boats.values()) { const dx = b.tx - b.x, dy = b.ty - b.y; if (Math.abs(dx) + Math.abs(dy) > .15) { b.x += dx * k; b.y += dy * k; moved = true; } } if (moved) this.place(f); f.rain += ((f.view && !f.view.rising ? 1 : 0) - f.rain) * dt * 1.5; }
    this.draw(t);
  };

  private draw(ms: number) {
    const { g, w, h, c } = this, t = ms / 1000; if (!w) return;
    const sea = g.createLinearGradient(0, 0, w, 0), mid = c.deep; if (this.narrow) { sea.addColorStop(0, c.sea); sea.addColorStop(1, mid); } else { sea.addColorStop(.18, c.sea); sea.addColorStop(.5, mid); sea.addColorStop(.82, c.sea); }
    g.globalAlpha = 1; g.fillStyle = sea; g.fillRect(0, 0, w, h);
    // Small chart-style waves drifting with the current.
    g.strokeStyle = c.foam; g.lineWidth = 1.6; g.lineCap = 'round';
    const cols = Math.ceil(w / 92), rowsN = Math.ceil(h / 54);
    for (let r = 0; r < rowsN; r++) for (let q = -1; q <= cols; q++) {
      const x = q * 92 + (r % 2) * 46 + ((t * 9) % 92), y = r * 54 + 22 + Math.sin(t * .9 + q * 1.7 + r) * 4; g.globalAlpha = .1 + .09 * Math.sin(t * 1.3 + q * 2.1 + r * 1.3);
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 6, y - 7, x + 12, y); g.quadraticCurveTo(x + 18, y - 7, x + 24, y); g.stroke();
    }
    g.globalAlpha = 1;
    for (const f of this.all) if (f.box.w && f.view) this.fleet(f, t, ms);
    for (const f of this.all) if (f.box.w && f.view) this.shore(f, t);
  }

  private fleet(f: Fleet, t: number, ms: number) {
    const { g, c } = this, { x: ox, y: oy, w, h } = f.box, d = f.dir, X = (x: number) => ox + (d > 0 ? x : w - x);
    g.save(); g.beginPath(); g.rect(ox, oy, w, h); g.clip();
    // Lighthouse beam, in the colour of the safety light.
    const lx = X(34), ly = oy + 34, lit = LAMP[f.view!.level], sweep = .62 + Math.sin(t * (f.view!.level === 'red' ? 2.2 : .55)) * .62, a = d > 0 ? sweep : Math.PI - sweep, len = Math.max(w, 420) * 1.1;
    const beam = g.createRadialGradient(lx, ly, 8, lx, ly, len); beam.addColorStop(0, lit); beam.addColorStop(1, 'transparent'); g.fillStyle = beam; g.globalAlpha = .42; g.beginPath(); g.moveTo(lx, ly); g.arc(lx, ly, len, a - .13, a + .13); g.closePath(); g.fill(); g.globalAlpha = 1;
    // Buoys along the buying and selling lines.
    for (const y of f.cuts) for (let x = PIER + 14; x < w - 6; x += 24) { const by = oy + y + Math.sin(t * 2 + x * .06) * 1.6; g.beginPath(); g.arc(X(x), by, 3.2, 0, 7); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(X(x), by, 1.7, 0, 7); g.fillStyle = c.boat; g.fill(); }
    for (const b of f.boats.values()) {
      const bob = Math.sin(t * 1.8 + b.phase), x = X(b.x), y = oy + b.y + bob * 1.2, far = b.x - PIER;
      if (b.ranked && far > 30) {
        // Wake: two foam lines fanning out behind the boat, brighter for shares the bot holds.
        const from = X(PIER + 2), gr = g.createLinearGradient(from, 0, x, 0); gr.addColorStop(0, 'transparent'); gr.addColorStop(1, b.held ? '#fff' : c.idle); g.strokeStyle = gr;
        for (const s of [-1, 1]) { g.globalAlpha = b.held ? .85 : .38; g.lineWidth = b.held ? 2.4 : 1.4; g.beginPath(); g.moveTo(x - d * 12, y + s * 3); g.quadraticCurveTo(x - d * far * .5, y + s * 5, from, oy + b.ty + s * Math.min(9, f.lane * .3)); g.stroke(); }
        if (b.held) { g.globalAlpha = .9; g.strokeStyle = c.boat; g.lineWidth = 2.4; g.setLineDash([10, 16]); g.lineDashOffset = d * (t * 34 % 26) * d; g.beginPath(); g.moveTo(x - d * 14, y); g.lineTo(from, oy + b.ty); g.stroke(); g.setLineDash([]); }
        g.globalAlpha = 1;
      }
      const since = ms - b.ring; if (b.ring && since < 1500) for (let i = 0; i < 3; i++) { const k = (since - i * 160) / 1100; if (k > 0 && k < 1) { g.globalAlpha = 1 - k; g.strokeStyle = '#fff'; g.lineWidth = 3 * (1 - k) + .5; g.beginPath(); g.ellipse(x, y, 16 + 60 * k, 8 + 30 * k, 0, 0, 7); g.stroke(); } } g.globalAlpha = 1;
      this.boat(x, y, d, Math.atan2(b.ty - b.y, 60) * d + bob * .035, b.held);
    }
    if (f.rain > .02) {
      const gloom = g.createLinearGradient(X(w), 0, X(w * .55), 0); gloom.addColorStop(0, 'transparent'); gloom.addColorStop(1, '#00141c'); g.globalAlpha = .34 * f.rain; g.fillStyle = gloom; g.fillRect(ox, oy, w, h); g.globalAlpha = .5 * f.rain; g.strokeStyle = '#d8f3f8'; g.lineWidth = 1.4; g.beginPath();
      for (let i = 0; i < w * h / 3000; i++) { const s = 520 + (i % 7) * 60, x = (i * 97.3 - t * 90 + 1e5) % w, y = (i * 61.7 + t * s) % h; g.moveTo(ox + x, oy + y); g.lineTo(ox + x - 3, oy + y + 15); }
      g.stroke();
    }
    g.restore();
  }
  private boat(x: number, y: number, d: number, turn: number, held: boolean) {
    const { g, c } = this; g.save(); g.translate(x, y); g.rotate(turn); g.scale(d, 1);
    g.fillStyle = 'rgb(0 25 34 / .35)'; g.beginPath(); g.ellipse(-1, 4, 18, 7, 0, 0, 7); g.fill();
    g.beginPath(); g.moveTo(19, 0); g.quadraticCurveTo(10, -8, -6, -7.5); g.lineTo(-15, -6); g.quadraticCurveTo(-18, 0, -15, 6); g.lineTo(-6, 7.5); g.quadraticCurveTo(10, 8, 19, 0); g.closePath(); g.fillStyle = held ? c.boat : c.idle; g.fill();
    g.fillStyle = held ? '#fff' : 'rgb(255 255 255 / .55)'; g.beginPath(); g.roundRect(-11, -4, 17, 8, 3); g.fill();
    g.fillStyle = held ? '#21303a' : c.deep; g.beginPath(); g.arc(-5, 0, 2.3, 0, 7); g.fill(); if (held) { g.fillStyle = c.boat; g.fillRect(1, -2.6, 2.6, 5.2); }
    g.restore();
  }

  private shore(f: Fleet, t: number) {
    const { g, c, w } = this, { x: ox, y: oy, w: fw, h } = f.box, d = f.dir, edge = d > 0 ? ox : ox + fw;
    const wave = (y: number, k: number) => (d > 0 ? 5 * Math.sin(y / 61) + 3 * Math.sin(y / 23 + 1) : 2.5 * Math.sin(y / 90)) + k;
    const coast = (k: number) => { g.beginPath(); for (let y = this.narrow ? oy : 0; y <= oy + h; y += 8) { const x = edge + d * (wave(y, k) + (this.narrow ? 2 : 0)); y === (this.narrow ? oy : 0) ? g.moveTo(x, y) : g.lineTo(x, y); } };
    for (const [k, a] of [[15, .16], [8, .3]] as const) { coast(k + Math.sin(t * 1.1 + k) * 2.5); g.strokeStyle = c.foam; g.globalAlpha = a; g.lineWidth = 5; g.stroke(); } g.globalAlpha = 1;
    coast(0); g.lineTo(d > 0 ? 0 : w, oy + h); g.lineTo(d > 0 ? 0 : w, this.narrow ? oy : 0); g.closePath(); g.fillStyle = c.land; g.fill();
    if (this.narrow) { g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, oy); for (let x = w; x >= 0; x -= 8) g.lineTo(x, oy + 5 * Math.sin(x / 47) - 6); g.closePath(); g.fill(); }
    // One pontoon for each share, moving with its boat. Istanbul's are rounded, New York's are square.
    for (const { y } of f.boats.values()) { const ph = Math.min(27, f.lane - 5); g.fillStyle = 'rgb(0 25 34 / .28)'; g.beginPath(); g.roundRect(d > 0 ? edge - 6 : edge - PIER + 6, oy + y - ph / 2 + 3, PIER, ph, d > 0 ? 13 : 2); g.fill(); g.fillStyle = c.quay; g.beginPath(); g.roundRect(d > 0 ? edge - 6 : edge - PIER + 6, oy + y - ph / 2, PIER, ph, d > 0 ? [0, 13, 13, 0] : [2, 0, 0, 2]); g.fill(); }
    // Lighthouse from above: rock, gallery, lamp.
    const lx = edge + d * 34, ly = oy + 34, lit = LAMP[f.view!.level]; g.fillStyle = c.land; g.beginPath(); g.ellipse(lx - d * 14, ly, 34, 20, 0, 0, 7); g.fill();
    for (const [r, col] of [[14, '#fff'], [11, c.boat], [8, '#fff']] as const) { g.beginPath(); g.arc(lx, ly, r, 0, 7); g.fillStyle = col; g.fill(); }
    g.shadowColor = lit; g.shadowBlur = 16 + 8 * Math.sin(t * 3); g.beginPath(); g.arc(lx, ly, 6, 0, 7); g.fillStyle = lit; g.fill(); g.shadowBlur = 0; g.lineWidth = 1.5; g.strokeStyle = '#10262c'; g.stroke();
  }
}
