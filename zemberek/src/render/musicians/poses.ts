// Bölüm başına tutuş verisi (müzisyen yereli: +Z ileri, +X figürün solu). Özgün.
import type { SectionId } from '../../core/types';
import type { V3 } from '../../core/instruments';
/** el çatısı: z = bilekten parmaklara, y = elin sırtı (yaklaşık; dikleştirilir) */
export interface HandDir { z: V3; y: V3 }
export interface Pose {
  /** çalgı gövdeye mi asılı (true) yere mi basıyor (false) */
  worn: boolean;
  /** dinlenme: pivot noktası p, kayma d, eksen-açı */
  rest: { p: V3; d: V3; ax: V3; an: number };
  L: HandDir; R: HandDir;
  /** dirsek yönleri (gövde yereli) */
  eL: V3; eR: V3;
  /** dinlenmede sağ el dizde mi (yay/tokmak) */
  knee: boolean;
  /** en çok öne yığılma (rad) */
  slump: number;
}
const X: V3 = [1, 0, 0], Z0: V3 = [0, 0, 0]; const dnL: V3 = [.62, -.78, -.12], dnR: V3 = [-.62, -.78, -.12];
const none = { p: Z0, d: Z0, ax: X, an: 0 };
const viol: Pose = { worn: true, rest: { p: [.055, 1.088, .078], d: [.055, -.36, .06], ax: [-.866, 0, .5], an: .98 }, L: { z: [-.2, .95, .1], y: [-.85, 0, .5] }, R: { z: [.5, -.1, .85], y: [0, 1, 0] }, eL: [.35, -.93, .1], eR: [-.95, -.28, -.05], knee: true, slump: .62 };
const reed: Pose = { worn: true, rest: { p: [0, 1.188, .118], d: [0, -.19, .03], ax: X, an: .33 }, L: { z: [-.70, .42, .58], y: [.55, .35, .75] }, R: { z: [.70, .42, .58], y: [-.55, .35, .75] }, eL: dnL, eR: dnR, knee: false, slump: .55 };
export const POSES: Record<SectionId, Pose> = {
  vln1: viol, vln2: viol, vla: viol,
  vc: { worn: false, rest: none, L: { z: [-.9, .12, .4], y: [.4, .1, .9] }, R: { z: [.3, -.2, .9], y: [0, .8, .6] }, eL: [.95, -.3, -.1], eR: [-.92, -.38, .05], knee: true, slump: .30 },
  cb: { worn: false, rest: none, L: { z: [-.9, .2, .4], y: [.35, .1, .93] }, R: { z: [.3, -.4, .85], y: [0, .8, .6] }, eL: [.95, -.35, -.05], eR: [-.85, -.5, -.1], knee: true, slump: .34 },
  fl: { worn: true, rest: { p: [0, 1.188, .13], d: [.13, -.36, .08], ax: X, an: 0 }, L: { z: [-.45, .85, -.25], y: [.2, .3, .93] }, R: { z: [.1, .55, .82], y: [0, .82, -.55] }, eL: [.55, -.83, .15], eR: [-.72, -.68, -.15], knee: false, slump: .55 },
  ob: reed, cl: reed,
  bn: { worn: true, rest: { p: [-.27, .4, .22], d: [0, -.02, .02], ax: [0, 0, 1], an: .10 }, L: { z: [-.74, .3, .6], y: [.5, .35, .8] }, R: { z: [.45, .15, .88], y: [-.88, .25, .4] }, eL: dnL, eR: dnR, knee: false, slump: .40 },
  hn: { worn: true, rest: { p: [.02, .9, .28], d: [.03, -.12, .02], ax: X, an: .15 }, L: { z: [-.45, .3, .84], y: [.75, .55, .3] }, R: { z: [-.55, -.25, -.8], y: [-.4, .9, 0] }, eL: dnL, eR: [-.8, -.5, .25], knee: false, slump: .42 },
  tp: { worn: true, rest: { p: [0, 1.188, .118], d: [0, -.20, .16], ax: X, an: 1.15 }, L: { z: [-.35, .35, .87], y: [.92, .2, .3] }, R: { z: [.35, -.05, .93], y: [-.55, .83, .1] }, eL: [.85, -.52, 0], eR: [-.85, -.52, 0], knee: false, slump: .55 },
  tb: { worn: true, rest: { p: [0, 1.188, .118], d: [.02, -.08, .12], ax: X, an: .85 }, L: { z: [-.35, .4, .85], y: [.92, .25, .25] }, R: { z: [.25, .15, .95], y: [-.92, .3, .2] }, eL: [.8, -.6, 0], eR: [-.7, -.7, 0], knee: false, slump: .5 },
  tu: { worn: true, rest: none, L: { z: [-.35, .25, .9], y: [.93, .1, .33] }, R: { z: [.62, -.05, .78], y: [-.3, .92, .25] }, eL: dnL, eR: dnR, knee: false, slump: .24 },
  timp: { worn: false, rest: none, L: { z: [-.35, -.1, .93], y: [.25, .96, .1] }, R: { z: [.35, -.1, .93], y: [-.25, .96, .1] }, eL: [.8, -.6, -.15], eR: [-.8, -.6, -.15], knee: false, slump: .5 },
  perc: { worn: false, rest: none, L: { z: [-.35, -.1, .93], y: [.25, .96, .1] }, R: { z: [.35, -.1, .93], y: [-.25, .96, .1] }, eL: [.8, -.6, -.15], eR: [-.8, -.6, -.15], knee: false, slump: .45 },
  harp: { worn: false, rest: none, L: { z: [-.35, .1, .93], y: [.93, .3, .3] }, R: { z: [.3, .1, .95], y: [-.93, .3, .3] }, eL: [.9, -.42, 0], eR: [-.9, -.42, 0], knee: false, slump: .24 },
};
