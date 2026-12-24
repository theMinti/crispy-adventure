// /dev/street.html?st=title&hour=8.5&weather=rain&name=...&noshop
import '@fontsource/sansita-swashed/700.css'; import { studio, q } from './harness'; import { createStreet } from '../render/street'; import { createShop } from '../render/shop';
studio({ station: 'title', async build(ctx) {
  const t0 = performance.now(), s = createStreet(); console.warn('street init ms', Math.round(performance.now() - t0)); ctx.scene.add(s.group); console.warn(JSON.stringify(s.group.children.flatMap(o => o.children.length ? o.children : [o]).map((o: any) => [o.name || o.type, Math.round(((o.geometry?.index?.count ?? 0) / 3) * (o.count ?? 1))]))); s.setSign(q.get('name') ?? "Elif'in Pastanesi"); s.setWeather(ctx.weather); s.setQuality?.(ctx.quality); await (document as any).fonts.load('700 100px "Sansita Swashed"', 'Elif Günaydın ğış'); await new Promise(r => setTimeout(r, 60));
  let sh: any = null; if (!q.has('noshop')) try { sh = createShop(); ctx.scene.add(sh.group); await sh.init?.(ctx); } catch (e) { console.warn('shop yok', e); }
  return c => { s.update(c); sh?.update(c); };
} });
