// Orkestranın hataya karşılığı: her şef hatasının kendi duyulur ve görünür sonucu var; doğru işaret toparlar.
import type { Difficulty, GameEvent, Grade, IOrchestra, SectionId, ZoneId } from '../core/types';
import { SECTIONS } from '../core/types';
import { ZONES, ZONE_OF } from '../core/layout';

export interface ReactionHost {
  orch: IOrchestra; emit(e: GameEvent): void; say(z: ZoneId, text: string): void; hint(text: string): void;
  /** bölüm düzeyi; until: oyun saatinde kendiliğinden toparlanma anı (0 = kalıcı) */
  level(s: SectionId, v: number, ramp: number, until: number): void; time(): number;
}
const BEAT: Record<Grade, number> = { kacti: 0.24, daginik: 0.1, iyi: -0.13, parlak: -0.19 };
const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x;

export class Reactions {
  /** 0 birlikte .. 1 herkes ayrı telden */ trouble = 0;
  private jobs: { at: number; f: () => void }[] = []; private lost = false; private asleep = new Set<ZoneId>(); private blurtT = -9; private flubT = -9; private cutT = -9; private cutN = 0; private k = 1;
  constructor(private h: ReactionHost) { }
  reset(d: Difficulty): void { this.trouble = 0; this.jobs.length = 0; this.lost = false; this.asleep.clear(); this.blurtT = this.flubT = this.cutT = -9; this.cutN = 0; this.k = [0.7, 1, 1.15][d]; this.h.orch.setTrouble(0); }
  private in(s: number, f: () => void) { this.jobs.push({ at: this.h.time() + s, f }); }
  private add(v: number) { this.trouble = clamp(this.trouble + (v > 0 ? v * this.k : v), 0, 1); }

  /** vuruş kaçtıkça bölümler kopar; toparlanınca herkes başıyla onaylar */
  beat(g: Grade): void {
    this.add(BEAT[g]);
    if (!this.lost && this.trouble > 0.5) { this.lost = true; this.h.emit({ k: 'react', how: 'sasir', sections: SECTIONS }); }
    else if (this.lost && this.trouble < 0.15) { this.lost = false; this.h.emit({ k: 'react', how: 'evet', sections: SECTIONS }); }
  }
  /** serbest kürsü: dengesiz kol */
  erratic(): void { this.beat('kacti'); }
  steady(): void { this.beat('iyi'); }

  /** giriş verilmedi: bölüm tökezleyip susar, biri çatlak bir notayla girer, kalanı çekinerek katılır */
  cueMissed(z: ZoneId, sections: SectionId[]): void {
    const h = this.h, t = h.time(); this.add(0.08); this.asleep.add(z); for (const s of sections) h.level(s, 0, 0.12, t + 7); h.emit({ k: 'react', how: 'sasir', sections }); h.say(z, `${ZONES[z].name} girişi kaçırdı`);
    this.in(1.1, () => { if (!this.asleep.has(z)) return; for (const s of sections) h.level(s, 0.42, 0.1, t + 7); const s = h.orch.blurt(sections, 'catlak'); if (s) h.emit({ k: 'react', how: 'utan', sections: [s], solo: true }); });
    this.in(7, () => this.asleep.delete(z));
  }
  cueGiven(z: ZoneId): void { this.asleep.delete(z); }
  /** geç de olsa işaret: susan bölüm hemen toparlar. true: işaret bir işe yaradı */
  late(z: ZoneId): boolean {
    if (!this.asleep.has(z)) return false; this.asleep.delete(z); for (const s of ZONES[z].sections) this.h.level(s, 1, 0.35, 0); this.h.emit({ k: 'react', how: 'evet', sections: ZONES[z].sections }); this.h.say(z, `${ZONES[z].name} toparladı`); return true;
  }
  /** sırası olmayan bölüme işaret: inanıp girerler, komşular dönüp bakar */
  falseCue(z: ZoneId): void {
    const h = this.h, t = h.time(); if (t - this.blurtT < 1.4) return; this.blurtT = t; const s = h.orch.blurt(ZONES[z].sections, 'erken'); if (!s) return;
    this.add(0.06); h.emit({ k: 'react', how: 'utan', sections: [s] }); h.emit({ k: 'react', how: 'bak', sections: SECTIONS, at: s }); h.say(z, `${ZONES[z].name} sırası gelmeden girdi`);
  }
  /** kesiş verilmedi: biri durmadığını geç fark eder */
  cutMissed(): void {
    const h = this.h; this.add(0.08); const by = [...SECTIONS].filter(s => s !== 'perc' && s !== 'timp' && s !== 'harp').sort((a, b) => h.orch.activity(b) - h.orch.activity(a)); const s = h.orch.blurt(by, 'uzat'); if (!s) return;
    h.emit({ k: 'react', how: 'uzat', sections: [s], solo: true }); h.emit({ k: 'react', how: 'bak', sections: SECTIONS, at: s }); h.say(ZONE_OF[s], 'Biri kesişi görmedi');
  }
  /** yersiz kesiş: herkes bir an susar, sonra şaşkınlıkla sürer */
  falseCut(): void {
    const h = this.h, t = h.time(); if (this.cutN >= 3 || t - this.cutT < 2.5) return; this.cutT = t; const on = SECTIONS.filter(s => !this.asleep.has(ZONE_OF[s]));
    if (++this.cutN === 3) h.hint('Kesiş işareti orkestrayı susturur. Vuruş için tıklama, yalnız kolunu gezdir.'); for (const s of on) h.level(s, 0.08, 0.06, 0); h.emit({ k: 'react', how: 'sasir', sections: SECTIONS });
    this.in(0.55, () => { for (const s of on) if (!this.asleep.has(ZONE_OF[s])) h.level(s, 1, 0.25 + 0.5 * Math.random(), 0); });
  }
  /** motorun yanlış nota çaldırdığı an */
  flub(s: SectionId): void { const t = this.h.time(); if (t - this.flubT < 1.1) return; this.flubT = t; this.h.emit({ k: 'react', how: 'utan', sections: [s], solo: true }); if (this.trouble < 0.7) this.h.emit({ k: 'react', how: 'bak', sections: [s], at: s }); }

  update(): void { const t = this.h.time(); for (let i = 0; i < this.jobs.length; i++) if (this.jobs[i].at <= t) { const [j] = this.jobs.splice(i--, 1); j.f(); } this.h.orch.setTrouble(this.trouble); }
}
