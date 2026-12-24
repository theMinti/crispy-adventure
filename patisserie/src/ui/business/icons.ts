// Tek kalem: 24'lük ızgara, 1,8 çizgi, yuvarlak uç. Dolgu yalnız vurguda (.f = currentColor %18).
const P: Record<string, string> = {
  shop: '<path d="M4 10v9h16v-9"/><path class="f" d="M3 5h18l1 4a2.6 2.6 0 0 1-5 .6 2.6 2.6 0 0 1-5 0 2.6 2.6 0 0 1-5 0A2.6 2.6 0 0 1 2 9z"/><path d="M9 19v-5h6v5"/>',
  bench: '<path class="f" d="M4 6h16a8 5.5 0 0 1-16 0z"/><path d="M12 11.500V14"/><path class="f" d="M5 20l1.500-6h11L19 20z"/><path d="m12 18.200 1.600-1.700"/>',
  mixer: '<path class="f" d="M5 4h11a3.500 3.500 0 0 1 0 7H9V7H5z"/><path d="M5 4v14.500"/><path d="M3 20h17"/><path d="M14 11v2"/><path d="M9.500 13h9c0 3-1.500 5-4.500 5s-4.500-2-4.500-5z"/>',
  stove: '<path class="f" d="M5 9h13v4a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M18 10.500h3.500M4 9h15"/><path d="M7.500 20.500h8"/><path d="M9.500 3c1 1.200-1 1.800 0 3M13.500 3c1 1.200-1 1.800 0 3"/>',
  oven: '<rect x="3.500" y="3.500" width="17" height="17" rx="2.500"/><path d="M3.500 8.500h17"/><rect class="f" x="7" y="11.500" width="10" height="6" rx="1"/><path d="M7.500 6h.01M11 6h.01M16.500 6h.01"/>',
  fridge: '<rect class="f" x="6" y="2.500" width="12" height="18" rx="2.500"/><path d="M6 9.500h12M9 5.500v1.500M9 12.500v3M8 20.500v1M16 20.500v1"/>',
  rack: '<path d="M5 3v18M19 3v18"/><path d="M5 8h14M5 13.500h14M5 19h14"/><path class="f" d="M8 8a2 2 0 0 1 4 0zM12.500 13.500a2 2 0 0 1 4 0zM8 19a2 2 0 0 1 4 0z"/>',
  decor: '<path class="f" d="M6 3.500c4 1.500 8 1.500 12 0-.5 5-2.500 9-4.500 12h-3C8.500 12.500 6.500 8.500 6 3.500z"/><path d="m10.500 15.500.7 3h1.600l.7-3"/><path d="M9 21h6"/>',
  pack: '<path class="f" d="M4 9h16v11H4z"/><path d="M3 9h18M12 9v11"/><path d="M12 9C9 9 7.500 7.500 7.500 6S10 3.500 12 9zM12 9c3 0 4.500-1.500 4.500-3S14 3.500 12 9z"/>',
  display: '<path d="M3 20h18v-7H3z"/><path class="f" d="M3 13c0-5 2-8.500 5-8.500h13V13z"/><path d="M8 13a2 2 0 0 1 4 0M14.500 13a2 2 0 0 1 4 0"/>',
  overview: '<path class="f" d="M4 20V9l8-5.500L20 9v11z"/><path d="M4 14h16M12 14v6"/>',
  recipes: '<path class="f" d="M5 4.500A1.500 1.500 0 0 1 6.500 3H19v15H6.500A1.500 1.500 0 0 0 5 19.500z"/><path d="M5 19.500A1.500 1.500 0 0 0 6.500 21H19v-3"/><path d="M9 7.500h6M9 11h4"/>',
  lab: '<path d="M12 21v-7"/><path class="f" d="M12 14C8 14 7 9 8 6c.7-2 2.300-3 4-3s3.300 1 4 3c1 3 0 8-4 8z"/><path d="M12 3v11M9.800 13c-1.200-4-.8-7.500 2.200-10M14.200 13c1.200-4 .8-7.500-2.200-10"/>',
  market: '<path class="f" d="m4 10 1.500 9.500h13L20 10z"/><path d="M3 10h18M8 10l3-6.500M16 10l-3-6.500M9.500 13.500v3M14.500 13.500v3"/>',
  pricing: '<path class="f" d="M3.500 12.500V4.500a1 1 0 0 1 1-1h8L21 12l-8.500 8.500z"/><circle cx="8" cy="8" r="1.400"/><path d="m11 14.500 3.500-3.500"/>',
  lessons: '<path class="f" d="M7 13.500c-2.500 0-4-1.800-4-3.800 0-2.200 1.800-3.700 3.800-3.600C7.500 4 9.500 3 12 3s4.500 1 5.200 3.100c2-.1 3.800 1.400 3.800 3.600 0 2-1.500 3.800-4 3.800V20H7z"/><path d="M7 17h10"/>',
  report: '<path class="f" d="M5 3h14v18l-2.300-1.500L14.300 21 12 19.500 9.700 21l-2.400-1.500L5 21z"/><path d="M9 14v-3M12 14V8M15 14v-4"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle class="f" cx="15" cy="7" r="2.200"/><circle class="f" cx="9" cy="17" r="2.200"/>',
  credits: '<circle class="f" cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  sun: '<circle class="f" cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400"/>',
  cloud: '<path class="f" d="M7 18.500a4 4 0 0 1-.3-8A5.500 5.500 0 0 1 17.300 9.500 4.500 4.500 0 0 1 17 18.500z"/>',
  rain: '<path class="f" d="M7 14.500a3.800 3.800 0 0 1-.3-7.600A5.500 5.500 0 0 1 17.300 6 4.300 4.300 0 0 1 17 14.500z"/><path d="m8.500 17.500-1 3M12.500 17.500l-1 3M16.500 17.500l-1 3"/>',
  snow: '<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9"/><path d="m9.500 4.500 2.500 2 2.500-2M9.500 19.500l2.500-2 2.500 2"/>',
  pause: '<path d="M8.500 5v14M15.500 5v14" stroke-width="3"/>', play: '<path fill="currentColor" d="M8 5.500v13l10.500-6.500z"/>', clock: '<circle class="f" cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>', check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', trash: '<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l1 13h9l1-13M10 11v5M14 11v5"/>',
  search: '<circle cx="10.500" cy="10.500" r="6"/><path d="m15 15 5 5"/>', lock: '<rect class="f" x="5" y="10.500" width="14" height="10" rx="2.500"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', back: '<path d="m14.500 5.500-6.500 6.500 6.500 6.500"/>', edit: '<path class="f" d="M4 20l1-4.500L16 4.500 19.500 8 8.500 19z"/><path d="m13.500 7 3.500 3.500"/>', copy: '<rect class="f" x="8" y="8" width="12" height="12" rx="2.500"/><path d="M16 8V6.500A2.500 2.500 0 0 0 13.500 4h-7A2.500 2.500 0 0 0 4 6.500v7A2.500 2.500 0 0 0 6.500 16H8"/>',
  warn: '<path class="f" d="M12 4 21 19.500H3z"/><path d="M12 10v4M12 17h.01"/>', bulb: '<path class="f" d="M9 17c0-2-3-3.500-3-7.500a6 6 0 0 1 12 0c0 4-3 5.500-3 7.500z"/><path d="M9.500 20.500h5"/>', allergen: '<circle class="f" cx="12" cy="12" r="8.500"/><path d="M12 7.500v5.500M12 16.300h.01"/>',
  dinein: '<circle class="f" cx="12.500" cy="12.500" r="4.500"/><path d="M4 4v5a1.500 1.500 0 0 0 3 0V4M5.500 10.500V20M20.500 20V4c-1.500 1.500-1.800 4-1.500 8.500h1.500"/>',
  takeaway: '<path class="f" d="M5.500 8h13l1 12.500h-15z"/><path d="M9 11V7a3 3 0 0 1 6 0v4"/>', pickup: '<circle class="f" cx="12" cy="13" r="7.500"/><path d="M12 9v4l2.500 1.500M9.500 2.500h5"/>',
  delivery: '<circle cx="6.500" cy="17.500" r="2.500"/><circle cx="18" cy="17.500" r="2.500"/><path d="M9 17.500h6.500L14 6.500h-2.500"/><path class="f" d="M3 8h7v6H3z"/><path d="M14.500 10.500c3 0 5 2 5.500 4.500"/>', gift: '<path class="f" d="M12 20.500C6 16.500 3 13.300 3 9.500a4.500 4.500 0 0 1 9-2 4.500 4.500 0 0 1 9 2c0 3.800-3 7-9 11z"/>',
};
export function icon(id: string, size = 20): SVGSVGElement { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', String(size)); s.setAttribute('height', String(size)); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'bz-i'); s.innerHTML = P[id] ?? P.credits; return s; }
const STAR = 'M12 2.800l2.800 5.900 6.400.8-4.700 4.500 1.200 6.400L12 17.200l-5.700 3.200 1.200-6.400L2.800 9.500l6.400-.8z';
/** 0..5, kesirli dolan yıldızlar */
export function stars(v: number, size = 16): HTMLElement { const e = document.createElement('span'); e.className = 'bz-stars'; e.setAttribute('role', 'img'); e.setAttribute('aria-label', `${v.toFixed(1)} / 5`); const row = `<svg viewBox="0 0 120 24" width="${size * 5}" height="${size}" aria-hidden="true">${[0, 1, 2, 3, 4].map(i => `<path transform="translate(${i * 24} 0)" d="${STAR}"/>`).join('')}</svg>`; e.innerHTML = `<span class="off">${row}</span><span class="on" style="width:${Math.max(0, Math.min(100, v * 20))}%">${row}</span>`; return e; }
