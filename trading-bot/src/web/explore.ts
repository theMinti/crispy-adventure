import perspective from '@perspective-dev/client';
import perspective_viewer, { type HTMLPerspectiveViewerElement } from '@perspective-dev/viewer';
import '@perspective-dev/viewer-datagrid';
import '@perspective-dev/viewer-charts';
import '@perspective-dev/viewer/themes/pro.css';
import SERVER_WASM from '@perspective-dev/server/dist/wasm/perspective-server.wasm?url';
import VIEWER_WASM from '@perspective-dev/viewer/dist/wasm/perspective-viewer.wasm?url';

/** Every closed trade in Perspective, the open-source grid and charting tool that began at JPMorgan. */
const NEWEST = [['Sold', 'desc']], BASE = { group_by: [], split_by: [], filter: [], aggregates: {}, expressions: {}, settings: false, theme: 'Pro', title: 'Closed trades' };
const VIEWS: Record<string, object> = {
  'Every trade': { plugin: 'Datagrid', columns: ['Sold', 'Market', 'Company', 'Result %', 'Days held', 'Why it sold', 'Verdict', 'Bought', 'Bought at', 'Sold at', 'Result, local money'], sort: NEWEST },
  'By year': { plugin: 'Y Line', group_by: ['Year'], split_by: ['Market'], columns: ['Result %'], aggregates: { 'Result %': 'avg' }, sort: [] },
  'By reason': { plugin: 'Datagrid', group_by: ['Market', 'Why it sold'], columns: ['Trades', 'Result %', 'Won %', 'Days held'], aggregates: { Trades: 'sum', 'Result %': 'avg', 'Won %': 'avg', 'Days held': 'avg' }, sort: [] },
  'By company': { plugin: 'Datagrid', group_by: ['Market', 'Company'], columns: ['Trades', 'Result %', 'Won %', 'Days held'], aggregates: { Trades: 'sum', 'Result %': 'avg', 'Won %': 'avg', 'Days held': 'avg' }, sort: [['Result %', 'desc']] },
};
const $ = (id: string) => document.getElementById(id)!, viewer = document.querySelector('perspective-viewer') as HTMLPerspectiveViewerElement;
try {
  const res = await fetch('/api/trades'); if (!res.ok) throw new Error('The bot did not answer. Check that it is still running.');
  const { title, dashboard, rows } = await res.json() as { title: string; dashboard: boolean; rows: Record<string, unknown>[] };
  $('mode').textContent = title; $('back').hidden = !dashboard;
  if (!rows.length) $('note').textContent = 'No closed trades yet. They appear here once the bot has sold something.';
  else {
    await perspective_viewer.init({ server: fetch(SERVER_WASM), viewer: fetch(VIEWER_WASM) });
    const worker = await perspective.worker();
    const kind = (k: string, v: unknown) => (k === 'Sold' || k === 'Bought' ? 'date' : typeof v === 'number' ? 'float' : 'string');
    const table = await worker.table(Object.fromEntries(Object.entries(rows[0]).map(([k, v]) => [k, kind(k, v)])) as any);
    await table.update(rows as any);
    viewer.hidden = false; await viewer.load(table);
    const pick = async (name: string) => { await viewer.restore({ ...BASE, ...VIEWS[name] } as any); for (const b of $('views').children) b.setAttribute('aria-pressed', String(b.textContent === name)); };
    for (const name of Object.keys(VIEWS)) { const b = document.createElement('button'); b.textContent = name; b.onclick = () => void pick(name); $('views').append(b); }
    await pick('Every trade'); $('note').hidden = true;
  }
} catch (e: any) { $('note').hidden = false; $('note').textContent = `The explorer could not start. ${e.message ?? e}`; console.error(e); }
