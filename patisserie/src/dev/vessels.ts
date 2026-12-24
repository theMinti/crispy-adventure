// /dev/vessels.html?mix=0,.3,.7,1&r=cupcake  → aynı kâsede aşamalar | ?set=samples → örnekler | ?set=mixer | ?set=kinds | &stir (canlı karıştır)
import { q, qn, studio } from './harness';
import { createMixer, createVessel, type VesselX } from '../render/vessels';
import type { VesselContents } from '../render/contracts';
import type { ToolId, VesselKind } from '../core/types';
import type { Ctx } from '../render/shared/env';
import { BOWL, MIXER, POT } from '../core/layout';
type S = { kind: VesselKind; items: [string, number][]; c?: Partial<VesselContents>; tool?: ToolId };
const R: Record<string, S> = {
  cupcake: { kind: 'bowl', items: [['butter', 115], ['sugar', 200], ['egg', 100], ['vanilla', 8], ['milk', 120], ['flour', 190], ['baking-powder', 6]] },
  cookie: { kind: 'bowl', items: [['butter', 170], ['sugar-brown', 150], ['sugar', 75], ['egg', 75], ['vanilla', 6], ['flour', 250], ['choc-chips', 200]] },
  brownie: { kind: 'bowl', items: [['butter', 150], ['choc-dark', 200], ['sugar', 220], ['egg', 150], ['flour', 90], ['cocoa', 30], ['walnut', 80]] },
  chantilly: { kind: 'mixer-bowl', items: [['cream', 500], ['sugar-powder', 50], ['vanilla', 5]], tool: 'whisk', c: { homog: 1, air: 0.85 } },
  curdled: { kind: 'mixer-bowl', items: [['cream', 500], ['sugar-powder', 50]], tool: 'whisk', c: { homog: 1, air: 0.7, over: 1 } },
  meringue: { kind: 'mixer-bowl', items: [['egg-white', 120], ['sugar', 240]], tool: 'whisk', c: { homog: 1, air: 1 } },
  dough: { kind: 'mixer-bowl', items: [['flour-bread', 500], ['milk', 230], ['butter', 75], ['sugar', 70], ['egg', 50], ['yeast', 7], ['salt', 8]], tool: 'hook', c: { homog: 1, gluten: 0.95 } },
  shaggy: { kind: 'mixer-bowl', items: [['flour-bread', 500], ['milk', 230], ['butter', 75], ['sugar', 70], ['egg', 50], ['yeast', 7]], tool: 'hook', c: { homog: 0.7, gluten: 0.15 } },
  melt: { kind: 'saucepan', items: [['butter', 150], ['choc-dark', 200]], c: { heat: 0.42, homog: 0.35, goal: 'melt' } },
  melted: { kind: 'saucepan', items: [['butter', 150], ['choc-dark', 200]], c: { heat: 1, homog: 1, goal: 'melt' } },
  pudding: { kind: 'saucepan', items: [['milk', 700], ['sugar', 130], ['cornstarch', 45], ['egg-yolk', 36], ['vanilla', 5]], c: { heat: 0.95, homog: 1, boil: 0.8, goal: 'thicken' } },
  milk: { kind: 'saucepan', items: [['milk', 500], ['sugar', 100]], c: { heat: 0.6, homog: 1, boil: 0.9 } }, caramel: { kind: 'saucepan', items: [['sugar', 250], ['water', 60]], c: { heat: 0.85, homog: 1, boil: 0.6, goal: 'caramel' } },
  scorched: { kind: 'saucepan', items: [['milk', 700], ['sugar', 130], ['cornstarch', 45], ['egg-yolk', 36]], c: { heat: 1, homog: 1, boil: 0.5, goal: 'thicken', scorched: 0.7 } },
};
const cont = (s: S, x: Partial<VesselContents> = {}): VesselContents => ({ items: s.items.map(([ing, g]) => ({ ing, g })), homog: 0, air: 0, gluten: 0, over: 0, heat: 0, boil: 0, ...s.c, ...x });
const set = q.get('set') ?? (q.has('mix') || q.has('r') ? 'mix' : 'samples'), n = set === 'mixer' ? 1 : 4;
studio({ look: set === 'mixer' ? [0, 0.17, 0] : [0, 0.05, 0], dist: set === 'mixer' ? 1.0 : 1.45, yaw: set === 'mixer' ? -0.6 : 0, pitch: set === 'mixer' ? 0.3 : 0.85, fov: 30, build(ctx) {
  const ups: ((c: Ctx) => void)[] = [], live: VesselX[] = []; const put = (s: S, x: number, z: number, y = 0, c = cont(s)) => { const v = createVessel(s.kind); v.group.position.set(x, y, z); if (s.kind === 'saucepan') v.group.rotation.y = -0.7; v.setTool(s.tool ?? null, true); v.setContents(c); ctx.scene.add(v.group); ups.push(k => v.update(k)); live.push(v); return v; };
  const m = (tool: ToolId, s: S, headUp: boolean, x: number, y = 0, z = 0, on = true) => { const o = createMixer(); o.group.position.set(x, y, z); (o.vessel as VesselX).setTool(tool, true); o.vessel.setContents(cont(s)); o.set({ on, speed: qn('speed', 4), tool, headUp }); ctx.scene.add(o.group); ups.push(c => o.update(c)); return o; };
  if (q.get('st') === 'bench') put(R[q.get('r') ?? 'cupcake'], BOWL[0], BOWL[2], BOWL[1], cont(R[q.get('r') ?? 'cupcake'], { homog: qn('h', 0.3) }));
  else if (q.get('st') === 'stove') put(R[q.get('r') ?? 'pudding'], POT[0], POT[2], POT[1]);
  else if (q.get('st') === 'mixer') m((q.get('tool') as ToolId) ?? 'whisk', R[q.get('r') ?? 'chantilly'], q.has('up'), MIXER[0], MIXER[1], MIXER[2]);
  else if (set === 'mixer') m((q.get('tool') as ToolId) ?? 'paddle', R[q.get('r') ?? 'cupcake'], q.has('up'), 0);
  else if (set === 'mixers') { m('paddle', { ...R.cupcake, c: { homog: 0.9, air: 0.4 } }, false, -0.42); m('whisk', R.meringue, true, 0, 0, 0, false); m('hook', R.dough, false, 0.42); }
  else if (set === 'kinds') { (['bowl', 'mixer-bowl', 'saucepan'] as const).forEach((k, i) => put({ kind: k, items: [] }, (i - 1) * 0.36, 0)); }
  else { const mx = (q.get('mix') ?? '0,.3,.7,1').split(',').map(Number), list = q.has('mix') || q.has('r') ? mx.map(h => ({ s: R[q.get('r') ?? 'cupcake'], h: h as number | null })) : (q.get('list') ?? 'cookie,chantilly,meringue,dough,shaggy,melt,pudding,curdled').split(',').map(k => ({ s: R[k], h: null as number | null })), cols = Math.min(n, list.length), rows = Math.ceil(list.length / cols); list.forEach(({ s, h }, i) => put(s, ((i % cols) - (cols - 1) / 2) * 0.285, (Math.floor(i / cols) - (rows - 1) / 2) * 0.30, 0, h === null ? cont(s, s.c?.homog === undefined ? { homog: 1 } : {}) : cont(s, { homog: h, air: h * 0.3 }))); }
  let a = 0; return c => { if (q.has('stir')) { a += c.dt * 7; for (const v of live) v.stir(a, 0.045 + 0.02 * Math.sin(a * 0.3), 0.8); } for (const u of ups) u(c); };
} });
