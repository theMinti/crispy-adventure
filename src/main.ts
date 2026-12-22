import { Game } from './game/game';
import { FONT_HREF, UI } from './ui/index';
import { drawMapPreview } from './maps/index';
import { MAPS } from './core/defs';
import type { MapId } from './core/types';
import { creditsHtml } from './game/credits';

const canvas = document.getElementById('view') as HTMLCanvasElement, root = document.getElementById('ui') as HTMLElement, boot = document.getElementById('boot');
if (FONT_HREF) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = FONT_HREF; document.head.append(l); }
try {
  const game = new Game(canvas), ui = new UI(root, game); game.ui = ui; ui.setCredits?.(creditsHtml()); (window as any).game = game;
  await new Promise(r => setTimeout(r, 30)); await game.start(); boot?.remove(); (window as any).__ready = true;
  // Pafta önizlemeleri açılışı bekletmesin: boş anlarda birer birer çizilir.
  for (const id of Object.keys(MAPS) as MapId[]) { await new Promise(r => setTimeout(r, 60)); const c = document.createElement('canvas'); c.width = c.height = 560; drawMapPreview(id, c); ui.setMapPreview(id, c); }
} catch (e) { console.error(e); if (boot) boot.innerHTML = '<p>Oyun başlatılamadı. Tarayıcında WebGL2 açık mı? Donanım hızlandırmayı açıp sayfayı yenile.</p>'; }
