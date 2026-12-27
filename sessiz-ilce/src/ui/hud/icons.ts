// Ruh hâli ve gösterge simgeleri. Hepsi bu proje için çizildi (24×24, tek renk çizgi).
import type { MoodId } from '../../core/types';
const f = 'fill="currentColor" stroke="none"';
export const MOOD_ICON: Record<MoodId, string> = {
  hungry: '<path d="M3 13h18c0 4.4-3.4 7-9 7s-9-2.6-9-7z"/><path d="M9 3v5M12 3v5M15 3v5M9 8c0 2 6 2 6 0"/>',
  thirsty: '<path d="M9 3h6v3l2 3v11a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V9l2-3z"/><path d="M7 18.5h10"/>',
  tired: '<path d="M3 13c3 4.5 13 4.5 16 0"/><path d="M5 16l-1.5 2M9 17.5L8.5 20M13.5 17.5l.5 2.5M17 16l1.5 2"/><path d="M15 3h5l-5 6h5"/>',
  winded: '<path d="M12 3v9"/><path d="M12 9c-2 0-2.5 2-4 2.5C5 12.5 4 16 4 20c3.5.5 6-.5 6-3v-4"/><path d="M12 9c2 0 2.5 2 4 2.5 3 1 4 4.5 4 8.5-3.5.5-6-.5-6-3v-4"/>',
  pain: `<path d="M13.5 2L5 13.5h5.5L9 22l10-12.5h-6z" ${f}/>`,
  panic: `<circle cx="7" cy="11" r="4.5"/><circle cx="17" cy="11" r="4.5"/><circle cx="7" cy="11" r="1.3" ${f}/><circle cx="17" cy="11" r="1.3" ${f}/><path d="M3 4l3 1M21 4l-3 1M9 20c1-1.5 5-1.5 6 0"/>`,
  stress: '<path d="M4 8c3-6 14-5 15 1s-10 9-12 4 7-9 10-4-2 11-8 9-7-8-3-11 13-1 13 4"/>',
  sad: '<path d="M5 9l4-1.5M19 9l-4-1.5"/><path d="M7 19c2-4 8-4 10 0"/><path d="M8 11.5v3.5M16 11.5v1.5"/>',
  bored: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5H8M2.5 21.5l19-19"/>',
  sick: `<path d="M9 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z"/><circle cx="11" cy="17.5" r="1.9" ${f}/><path d="M11 16V9M16.5 5h3M16.5 8.5h2M16.5 12h3"/>`,
  cold: '<path d="M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17"/><path d="M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5"/>',
  hot: '<path d="M12 21c-4 0-6.5-2.6-6.5-6 0-4 3.5-5.5 4-10 3 1.5 4 4 3.8 6 1-.5 1.5-1.5 1.7-2.5 2.2 1.7 3.5 4 3.5 6.5 0 3.4-2.5 6-6.5 6z"/><path d="M12 21c-1.7 0-2.7-1.2-2.7-2.7 0-1.5 1.3-2.2 2.7-4 1.4 1.8 2.7 2.5 2.7 4 0 1.5-1 2.7-2.7 2.7z"/>',
  wet: '<path d="M8 8l-4 2 1.5 4L8 13v8h8v-8l2.5 1L20 10l-4-2c-1 2-7 2-8 0z"/><path d="M7.5 2l-1 2.5M12.5 2l-1 2.5M17.5 2l-1 2.5M12.3 13l-.8 2"/>',
  bleeding: `<path d="M12 2c3.8 4.8 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 2.2-6.2 6-11z" ${f}/><path d="M7 22h10"/>`,
  heavy: '<path d="M9 7a3 3 0 1 1 6 0"/><path d="M6.5 7h11L21 21H3z"/><path d="M9 14h6M9 17h6"/>',
  injured: '<rect x="1.8" y="8" width="20.4" height="8" rx="2.5" transform="rotate(-38 12 12)"/><path d="M8.7 8.7l6.6 7M10.3 13.3v.1M12 12v.1M13.7 10.7v.1"/>',
  infected: '<path d="M4 9c2-6 14-6 16 0"/><path d="M4 9l2.5 3.5L9 8l3 4.5L15 8l2.5 4.5L20 9"/><path d="M5 16c2.5 5 11.5 5 14 0"/><path d="M5 16l3-1 1.5 4L12 15.5l2.5 3.5 1.5-4 3 1"/>',
  drunk: '<path d="M9 3l10 5-4.5 6.5c-1.5 2-4 2.2-6 1.2s-3-3.5-2-5.7z"/><path d="M7.5 9.5c3 0 5 3.5 9 2M8.5 15.7L5 21M2 19.5l6.5 3"/>',
  fed: '<path d="M3 13h18c0 4.4-3.4 7-9 7s-9-2.6-9-7z"/><path d="M5 13c1-3 13-3 14 0"/><path d="M9.5 7c-1.2-1.5 1.2-2.5 0-4M14.5 7c-1.2-1.5 1.2-2.5 0-4"/>',
};
export const GLYPH = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"/>',
  moon: '<path d="M19 15A8 8 0 0 1 9 5a8 8 0 1 0 10 10z"/>',
  cloud: '<path d="M7 18a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 9.3 4.3 4.3 0 0 1 17 18z"/>',
  rain: '<path d="M7 14a4 4 0 0 1-.5-7.5A5.5 5.5 0 0 1 17 6a4 4 0 0 1 0 8z"/><path d="M8 17l-1 3M12.5 17l-1 3M17 17l-1 3"/>',
  snow: '<path d="M7 14a4 4 0 0 1-.5-7.5A5.5 5.5 0 0 1 17 6a4 4 0 0 1 0 8z"/><path d="M7.5 18v.1M12 20v.1M16.5 18v.1" stroke-width="2.6"/>',
  fog: '<path d="M4 7h12M8 11h13M3 15h12M9 19h10"/>',
  pause: '<path d="M8.5 5v14M15.5 5v14" stroke-width="3"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>',
  reset: '<path d="M5 5v5h5"/><path d="M5.5 10A7.5 7.5 0 1 1 5 14"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M8.5 8.500v.1M15.5 8.500v.1M12 12v.1M8.5 15.5v.1M15.5 15.5v.1" stroke-width="2.6"/>',
  prev: '<path d="M14 6l-6 6 6 6"/>', next: '<path d="M10 6l6 6-6 6"/>',
};

/** Sol sütun: pencere anahtarı, ad, tuş, simge */
export const WINS: [string, [string, string], string, string][] = [
  ['inv', ['Envanter', 'Inventory'], 'I', '<path d="M8 6V5a4 4 0 0 1 8 0v1"/><path d="M5 9.500a3.500 3.500 0 0 1 3.500-3.500h7A3.500 3.500 0 0 1 19 9.500V20H5z"/><path d="M8 13.500h8V20M8 13.500V20M10.500 16h3M9 9.500h6"/>'],
  ['health', ['Sağlık', 'Health'], 'H', '<path d="M12 20.500S3.500 15.500 3.500 9.300A4.600 4.600 0 0 1 12 6.800a4.600 4.600 0 0 1 8.500 2.500c0 6.200-8.500 11.200-8.500 11.200z"/><path d="M6.500 12h3l1.500-3 2 5.500 1.500-2.500h3"/>'],
  ['skills', ['Beceriler', 'Skills'], 'K', '<circle cx="12" cy="6.500" r="3.500"/><path d="M5 20.500c0-5 3-8 7-8s7 3 7 8z"/>'],
  ['craft', ['Üretim', 'Crafting'], 'J', '<path d="M13 8.500L4.500 17a2.100 2.100 0 0 0 3 3l8.500-8.500"/><path d="M11 6l3-3 6.500 5.500-2.500 3-2.500-1-2 1.500z"/>'],
  ['build', ['İnşa', 'Build'], 'B', '<path d="M3 20.500h18M5 20.500V11l7-6.500 7 6.500v9.500"/><path d="M9.500 20.500V14h5v6.500"/>'],
  ['map', ['Harita', 'Map'], 'M', '<path d="M3.500 6l5.500-2.500 6 2.500 5.500-2.500V18L15 20.500 9 18l-5.500 2.500z"/><path d="M9 3.500V18M15 6v14.500"/>'],
  ['bench', ['Silah tezgâhı', 'Gun bench'], 'V', '<path d="M2.500 8.500h18V12h-8l-1 3h-3l-2 5h-4l2-8z"/><path d="M17 8.500V7M11.500 12c.3 1.200-.2 2.200-1 3"/>'],
  ['help', ['Yardım', 'Help'], 'F1', '<path d="M8.500 9a3.500 3.500 0 1 1 5.200 3c-1.200.8-1.700 1.400-1.700 2.800"/><path d="M12 18.500v.1" stroke-width="2.800"/>'],
];
export const HAND_ICON = '<path d="M7.500 21v-4L4.500 12.500c-.8-1.400 1-2.500 2-1.300L8.500 13.500V5.500a1.300 1.300 0 0 1 2.600 0V11 4.300a1.300 1.300 0 0 1 2.600 0V11 5.300a1.300 1.300 0 0 1 2.600 0V12 8a1.200 1.200 0 0 1 2.400 0v7c0 2-1.200 3-1.700 4v2z"/>';
/** Yedi parçalı rakam; sönük parçalar da belli belirsiz görünür. */
const SEG = ['M2 1h7l-1.500 2h-4z', 'M9.500 1.500v7l-2-1.200V3.500z', 'M9.500 9.500v7l-2-2v-3.800z', 'M2 17h7l-1.500-2h-4z', 'M1.500 9.500v7l2-2v-3.800z', 'M1.500 1.500v7l2-1.200V3.500z', 'M2.200 9l1.400-1h4l1.400 1-1.400 1h-4z'], ON: Record<string, string> = { 0: '012345', 1: '12', 2: '01346', 3: '01236', 4: '1256', 5: '02356', 6: '023456', 7: '012', 8: '0123456', 9: '012356' };
export function seg7(c: string): SVGSVGElement { const t = document.createElement('template'), on = ON[c]; t.innerHTML = on ? `<svg class="hud-seg7" viewBox="0 0 11 18" aria-hidden="true">${SEG.map((d, i) => `<path d="${d}"${on.includes(String(i)) ? '' : ' class="off"'}/>`).join('')}</svg>` : `<svg class="hud-seg7" viewBox="0 0 3 18" aria-hidden="true"><path d="M.5 5h2v2h-2zM.5 11h2v2h-2z"/></svg>`; return t.content.firstChild as SVGSVGElement; }
