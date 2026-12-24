// Üretim işi: işçi ve ana iş parçacığı aynı işlevi kullanır.
import type { Sfx } from './index'; import type { Pcm } from './dsp'; import { renderSfx } from './recipes'; import { renderNote, renderPerc, type Inst, type Perc } from './instruments';
/** 's:id:one|loop:v' | 'n:inst:midi' | 'p:perc' */
export function renderKey(key: string): Pcm { const [t, a, b, c] = key.split(':'); return t === 's' ? renderSfx(a as Sfx, b as 'one' | 'loop', +c) : t === 'n' ? renderNote(a as Exclude<Inst, 'perc'>, +b) : renderPerc(a as Perc); }
