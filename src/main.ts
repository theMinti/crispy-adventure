import { Game } from './game/game';
import { FONT_HREF, UI } from './ui/index';
import { drawMapPreview } from './maps/index';
import { creditsHtml } from './game/credits';

const canvas = document.getElementById('view') as HTMLCanvasElement, root = document.getElementById('ui') as HTMLElement, boot = document.getElementById('boot');
if (FONT_HREF) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = FONT_HREF; document.head.append(l); }
try {
  const game = new Game(canvas), ui = new UI(root, game); game.ui = ui; ui.setCredits?.(creditsHtml()); ui.setMapPreview?.((id, c) => drawMapPreview(id, c)); (window as any).game = game;
  await new Promise(r => setTimeout(r, 30)); await game.start(); boot?.remove(); (window as any).__ready = true;
} catch (e) { console.error(e); if (boot) boot.innerHTML = '<p>Oyun başlatılamadı. Tarayıcında WebGL2 açık mı? Donanım hızlandırmayı açıp sayfayı yenile.</p>'; }
