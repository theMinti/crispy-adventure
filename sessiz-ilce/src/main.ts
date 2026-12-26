import './ui/theme.css'; import { Game } from './game/game'; import './ui/mobile.css'; import { times } from './game/view'; import { watchTouch } from './core/touch';
const boot = document.getElementById('boot')!; const canvas = document.getElementById('view') as HTMLCanvasElement;
watchTouch();
async function run(): Promise<void> {
  if (!document.createElement('canvas').getContext('webgl2')) { boot.querySelector('p')!.textContent = 'Bu oyun WebGL 2 gerektiriyor. Tarayıcında donanım hızlandırmayı aç ya da başka bir tarayıcı dene.'; return; }
  const g = new Game(canvas, document.getElementById('ui')!, boot); (window as unknown as { game: Game; loadTimes: unknown }).game = g; (window as unknown as { loadTimes: unknown }).loadTimes = times; await g.start(); (window as unknown as { __ready: boolean }).__ready = true;
}
run().catch(e => { console.error(e); boot.hidden = false; boot.querySelector('p')!.textContent = 'Oyun başlatılamadı: ' + (e instanceof Error ? e.message : String(e)); });
