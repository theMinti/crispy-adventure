// KÜL HATTI ikon seti. Hepsi elle yazıldı: 32×32 ızgara, dolu şablon silueti, parçalar arasında 1.5–2 birimlik "şablon köprüsü".
// Dış kaynak yok.
const F = (d: string, r = '') => `<path d="${d}"${r}/>`;
const S = (d: string, w = 2.4, r = '') => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}"${r}/>`;
const C = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const O = (x: number, y: number, r: number, w = 2) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="currentColor" stroke-width="${w}"/>`;
const G = (t: string, ...k: string[]) => `<g transform="${t}">${k.join('')}</g>`;
/** evenodd delik */
const H = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const E = ' fill-rule="evenodd"';
const wheels = (...x: number[]) => x.map(v => C(v, 25, 3.1)).join('');
const quad = (s = 1, x = 16, y = 16) => G(`translate(${x} ${y}) scale(${s})`, S('M-8-8L8 8M8-8L-8 8', 2.6), F('M-4-3h8v6h-8z'), O(-9, -9, 4.6), O(9, -9, 4.6), O(-9, 9, 4.6), O(9, 9, 4.6));
const shovel = G('rotate(45 16 16)', F('M12 19h8v6l-4 5-4-5z'), F('M14.8 6h2.4v12h-2.4z'), F('M12 1.500h8v3.500h-8z'));
const hammer = G('rotate(-45 16 16)', F('M7 4h15l3 3v4H7z'), F('M14 12.500h4V31h-4z'));
const rifle = G('rotate(-38 16 16)', F('M-1 13.500h8.500v4.500L1 21h-2z'), F('M9 12.500h10v5.200H9z'), F('M14 19h3.600l1.400 6h-3.600z'), F('M20.500 13h6v3.600h-6z'), F('M27.500 13.900h6v1.700h-6z'), F('M11 9.500h5v1.700h-5z'));
const pickup = F('M2 16.500h11l2.500-6H23l3 6h4.500V24h-2.200a4.200 4.200 0 0 0-8.300 0h-7a4.200 4.200 0 0 0-8.300 0H2z') + wheels(9, 24);
const shell = (x: number, y: number, s = 1, r = 0) => G(`translate(${x} ${y}) rotate(${r}) scale(${s})`, F('M-2.600-1h5.200v2C2.600 5 1 7 0 8.500-1 7-2.600 5-2.600 1z'), F('M-3.600-6h7.200L2.400-2.500h-4.800z'));
const puff = (x: number, y: number, s: number) => G(`translate(${x} ${y}) scale(${s})`, F('M-8 6a5 5 0 0 1-1-9.500A7 7 0 0 1 4-7a5.500 5.500 0 0 1 5 9A4.500 4.500 0 0 1 6 6z'));
const man = (x: number, y: number, s = 1) => G(`translate(${x} ${y}) scale(${s})`, F('M-3.600-7.500A3.600 3.600 0 0 1 3.600-7.500v1h-7.200z'), F('M-2.800-5.500h5.600V-3L1-1.500h-2L-2.800-3z'), F('M-5.500 0h11l1 8h-13z'));
const arrowR = F('M3 13h14V6l12 10-12 10v-7H3z');

const I = {
  // --- mangalar / roller
  rifle,
  mg: F('M1 12h6v6l-6 2z') + F('M8.500 11h11v6h-11z') + F('M21 12h4v3.500h-4z') + F('M26 12.700h5.500v2H26z') + F('M10 18.500h8V26h-8z') + S('M23.500 16.500L20.500 26M23.500 16.500L27.500 26', 2) + F('M11 7.500h6v2h-6z'),
  at: G('rotate(-35 16 16)', F('M-1 11.500l4 1.500v6l-4 1.500z'), F('M4.500 13H20v6H4.500z'), F('M21.500 13.800h2.500l1-2.800h3l5 5-5 5h-3l-1-2.800h-2.500z'), F('M9 20.500h3v5H9z'), F('M15 20.500h3v4h-3z'), F('M10 9h5v2.500h-5z')),
  sniper: O(16, 16, 10, 2.4) + F('M14.900 1h2.200v9h-2.200zM14.900 22h2.200v9h-2.200zM1 14.900h9v2.200H1zM22 14.900h9v2.200h-9z') + C(16, 16, 1.8),
  engineer: G('rotate(45 16 16)', F('M12.300 20h7.400v5.500L16 30l-3.700-4.500z'), F('M14.900 6h2.200v12.500h-2.200z'), F('M12.500 1.500h7V5h-7z')) + G('rotate(-45 16 16)', F('M3 9.500C8 4 24 4 29 9.500l-1.500 2C22 8.500 10 8.500 4.500 11.500z'), F('M14.900 20h2.200v10h-2.200zM14.900 11h2.200v2.500h-2.200z')),
  drone: quad(),
  mortar: G('rotate(32 14 16)', F('M10.500 4h6.500v19h-6.500z'), F('M9.500 24.500h8.500v3h-8.500z')) + S('M19 15l9 13M19 15l3.500 13', 2) + F('M2 27.500h11V30H2z') + shell(26, 7, .72, 212),
  medic: F('M11 5h10v4h-2V7h-6v2h-2z') + F('M3 10.500h26V27H3zM14 13v4h-4v3.500h4v4h4v-4h4V17h-4v-4z', E),
  tank: F('M8.500 11.500h11l2.500 2.500v4.500H7V14z') + F('M12 8h5v2.200h-5z') + F('M23.500 13.500H32v2.400h-8.500z') + F(`M1.500 20h28l1.500 3-3.500 5.500H6L1.500 24z${H(7.5, 24.5, 1.7)}${H(13, 24.5, 1.7)}${H(18.500, 24.5, 1.7)}${H(24, 24.5, 1.7)}`, E),
  ifv: F('M9 8h8.500l1.500 2v3H8v-3z') + F('M20 9.500h10.500v1.600H20z') + F(`M1.500 14.500h21L30.500 20v4l-3 4.500H6L1.500 24z${H(7.5, 24.3, 1.7)}${H(13, 24.3, 1.7)}${H(18.500, 24.3, 1.7)}${H(24, 24.3, 1.7)}`, E),
  spg: F('M2.500 9H15v3l2.500 2.500v3.500h-15z') + S('M16 11.500L31 3', 2.8) + F(`M1.500 19.500h28l1.500 3.500-3.500 5.500H6L1.500 24z${H(7.5, 24.3, 1.7)}${H(13, 24.3, 1.7)}${H(18.500, 24.3, 1.7)}${H(24, 24.3, 1.7)}`, E),
  mlrs: G('rotate(-24 11 13)', F('M1 7h20v2.600H1zM1 11h20v2.600H1zM1 15h20v2.600H1z')) + F('M22.500 12h4.500l3.500 5v6h-8z') + F('M2 20.500h19V23H2z') + wheels(6.500, 14, 25.500),
  truck: F('M2 8.500C6 7 15 7 19 8.500V21H2z') + F('M21 12h5l4.500 5.500V23H21z') + F('M2 22.500h17.500v1.200H2z') + wheels(7.500, 14.500, 25.500),
  technical: pickup + F('M7 11h2.200v4H7z') + F('M4 7.500h9V10H4zM14 8h6v1.400h-6z'),
  rockettruck: pickup + G('rotate(-28 8 12)', F('M0 5.500h13l2 1-2 1H0zM0 9.500h13l2 1-2 1H0zM0 13.500h13l2 1-2 1H0z')),
  ugv: F('M8 11h13v6.500H8z') + F('M11 6h7v3.500h-7z') + S('M24.500 17V4', 1.8) + C(24.500, 4, 1.9) + F(`M7 19h18a5 5 0 0 1 0 10H7a5 5 0 0 1 0-10z${H(8, 24, 1.8)}${H(16, 24, 1.8)}${H(24, 24, 1.8)}`, E),
  // --- tahkimat ve binalar
  hq: F('M4 17h24v11h-8v-6h-8v6H4z') + F('M2 13.500L16 8l14 5.500V15.500H2z') + F('M15 1h1.800v6H15zM17.800 1H25l-2 2.200 2 2.300h-7.200z'),
  sandbag: F('M4 21h9.500c1.500 2 1.500 5 0 7H4c-1.500-2-1.500-5 0-7zM17.500 21H28c1.500 2 1.500 5 0 7H17.500c-1.500-2-1.500-5 0-7zM11 12.500h10c1.500 2 1.500 5 0 7H11c-1.500-2-1.500-5 0-7z'),
  wire: O(8, 16, 6.500) + O(16, 16, 6.500) + O(24, 16, 6.500) + S('M8 6.500v4M12.500 24.500l2-3.500M19.500 7.500l-2 3M24 25.500v-4M1 27.500h30', 2),
  mine: F('M10 11h12v3.500H10z') + F('M5.500 16h21l3.500 4v4.500H2V20z') + F('M14.500 6h3v3.500h-3z') + F('M4 26h24v2H4z'),
  hedgehog: S('M4 27L25 5M28 27L7 5', 3.6) + S('M16 3v11M16 19.500V29', 3.6),
  mgnest: F('M2 21h8.500c1.300 2 1.300 5 0 7H2c-1.300-2-1.300-5 0-7zM12.500 21h8c1.300 2 1.300 5 0 7h-8c1.300-2 1.300-5 0-7zM22.500 21H30c1.300 2 1.300 5 0 7h-7.500c1.300-2 1.300-5 0-7z') + F('M7 11.500h13v5H7zM21.500 12.500H31v2.400h-9.500z') + F('M3 12h2.500v4H3z') + F('M12 17.800h4v2h-4z') + F('M11 7h4v3h-4z'),
  bunker: F('M7 8h18l6 19H1zM9 14v4h14v-4z', E),
  dronehub: F('M4 19h24v9H4zM8 22v3h6v-3z', E) + F('M2.500 15.500h27V17.500h-27z') + quad(.5, 16, 7.5),
  jammer: S('M16 13L10.500 29M16 13l5.500 16M12.500 23h7', 2.2) + C(16, 10, 2.6) + S('M9.500 4.500a8 8 0 0 0 0 11M22.500 4.500a8 8 0 0 1 0 11', 2.2) + S('M5 1.500a13 13 0 0 0-1 15M27 1.500a13 13 0 0 1 1 15', 2.2, ' stroke-dasharray="4 2.500"'),
  ammo: F('M3 17h26v11H3zM6 21v3h20v-3z', E) + F('M6 9l2.500-5L11 9v6.500H6zM13.500 9L16 4l2.500 5v6.500h-5zM21 9l2.500-5L26 9v6.500h-5z'),
  tunnel: F('M3 28V15l8-9h10l8 9v13h-5.500V17.500L19 12h-6l-4.500 5.500V28z') + F('M11 25h10v3H11zM12 20.500h8V23h-8z'),
  ied: F('M4 13h15v14H4z') + F('M6.500 8.500h10V11.500h-10z') + S('M20.500 20h4.500V10', 2) + F('M22.500 3h1.800v3.500h-1.800zM28.500 4.500l1.200 1.200-2.600 2.600-1.200-1.200zM18 5.700l1.200-1.200 2.600 2.600-1.200 1.200z') + C(24.500, 9, 1.8),
  cache: F('M2 18h13v10H2zM17 18h13v10H17zM9.500 6.500h13v10h-13z') ,
  house: F('M1.500 15L16 4l14.500 11-1.800 2L16 7.500 3.300 17z') + F('M6 17.500L16 10l10 7.500V28h-7v-7h-6v7H6z'),
  apartment: F('M7 3h18v26h-6.500v-5h-5v5H7zM10.500 7v3h3.500V7zM18 7v3h3.500V7zM10.500 13v3h3.500v-3zM18 13v3h3.500v-3zM10.500 19v3h3.500v-3zM18 19v3h3.500v-3z', E),
  warehouse: F('M2 28V13l9-6v6l9-6v6l10-6v21H21v-8H11v8z'),
  // --- destek güçleri
  recon: G('rotate(-40 16 16)', F('M14 3l2-2.500L18 3v23h-4z'), F('M-3 11h15.500v4.500L-3 13.500zM35 11H19.500v4.500L35 13.500z'), F('M8 26h16v3H8z')),
  smoke: puff(10, 14, .95) + puff(22, 11, .85) + F('M3 23h26v2.200H3zM7 27.500h18v2.200H7z'),
  artillery: shell(7, 12, 1.15) + shell(16, 8, 1.15) + shell(25, 13, 1.15) + F('M2 27h28v2.400H2z') + F('M13 24.800l3-4 3 4z'),
  airstrike: F('M16 1l2.500 7v5l11 7v3l-11-3v4l4 3.500V30L16 28.500 9.500 30v-2.500l4-3.500v-4l-11 3v-3l11-7V8z'),
  ballistic: F('M12.500 9c0-4 2-7 3.500-8 1.500 1 3.500 4 3.500 8v11h-7z') + F('M11 13v9H6.500v-3zM21 13v9h4.500v-3z') + F('M13 23.500h6L16 31.500z'),
  fpvswarm: quad(.46, 16, 7.500) + quad(.46, 7.500, 22) + quad(.46, 24.500, 22),
  ambush: man(16, 13, 1.25) + F('M1 24.500h7.500V27H1zM23.500 24.500H31V27h-7.500z') + S('M10 27.500v3M16 25.500v5M22 27.500v3', 2),
  mortars: S('M2 25C4 9 13 6 17 17', 2, ' stroke-dasharray="4 2.200"') + S('M9 14C13 2 24 3 26.500 16', 2, ' stroke-dasharray="4 2.200"') + shell(17.500, 20, .8, -12) + shell(27, 20, .8, -8) + F('M10 29h21v2H10z'),
  detonate: F('M8 3h16v3.500H8zM14.500 8h3v7h-3z') + F('M5 16.500h22V28H5zM9 20v4.500h6V20z', E),
  // --- emirler
  attackMove: F('M2 13h11V6.500L22 16l-9 9.500V19H2z') + S('M24 5.500a13 13 0 0 1 0 21', 2.4) + F('M26 14.900h5.500v2.200H26z'),
  move: arrowR,
  stop: F('M10.500 3h11L29 10.500v11L21.500 29h-11L3 21.500v-11zM9.500 13.500v5h13v-5z', E),
  hold: F('M4 4h24v12c0 7-6 11-12 14C10 27 4 23 4 16zM14 9v11.500h4V9zM8.500 9v3h3.500V9zM20 9v3h3.500V9z', E),
  retreat: F('M12 3v6.500h7c6 0 10 4 10 9.500s-4 9.500-10 9.500H8V24h11c3 0 5-2 5-5s-2-5-5-5h-7v6.500L2 11.800z'),
  grenade: F('M9 15.500h14l2 4.500c0 6-4 10-9 10s-9-4-9-10z') + F('M12 9.500h8V14h-8z') + F('M13.500 5H22l5 8-2.500 1.500L21 8h-7.500z') + O(9.500, 6.500, 3, 1.8),
  smokegren: F('M5 14h11v15H5zM5 18.500v2h11v-2z', E) + F('M7 9h7v3.500H7z') + puff(23, 10, .72) + puff(24, 20, .5),
  fpv: G('rotate(24 16 12)', F('M9 10.500h14v4.500H9z'), S('M4 8v4h6M28 8v4h-6', 2.2), F('M-1 6h10v1.900H-1zM23 6h10v1.900H23z'), F('M13 16.500h6l-1 3h-4z')) + S('M9 22l4 7M15 24l2 4', 2) ,
  trench: S('M1 12h6v8h7v-8h7v8h7v-8h4', 3.2) + F('M1 25h30v2.400H1z') + F('M4 5h2v3.500H4zM15 5h2v3.500h-2zM26 5h2v3.500h-2z'),
  digtunnel: F('M1 6h30v2.400H1z') + S('M5 9v9h8v7h18', 4.4) + F('M20 12h2.500v6H20zM25 12h2.500v6H25z'),
  build: hammer,
  enter: F('M14 3h15v26H14v-6h3.500v2.500h8V6.500h-8V9H14z') + F('M2 13.500h9V8l9 8-9 8v-5.500H2z'),
  exit: F('M3 3h15v6h-3.500V6.500h-8v19h8V23H18v6H3z') + F('M12 13.500h10V8l9 8-9 8v-5.500H12z'),
  rally: F('M7 2h3v28H7z') + F('M11.500 3H28l-4.500 5.500L28 14H11.500z') + F('M3 27h11v2.500H3z'),
  // --- asker durumları
  idle: C(6, 16, 2.8) + C(16, 16, 2.8) + C(26, 16, 2.8), moving: S('M7 6l9 10-9 10M17 6l9 10-9 10', 3.6), toCover: S('M3 9l7 7-7 7', 3.4) + F('M10 14.300h9v3.400h-9z') + F('M22 5h6v23h-6z'),
  inCover: man(16, 13, 1.35) + F('M2 21h28v8H2z'), engaging: F('M2 13h10v6H2z') + F('M14 11l4 3V5l4 7 8-3-5 7 5 7-8-3-4 7v-9l-4 3z'),
  suppressed: man(16, 23, 1) + S('M5 3v9M16 1v9M27 3v9', 2.8) + S('M2 9l3 4 3-4M13 7l3 4 3-4M24 9l3 4 3-4', 2), reloading: F('M12 10h8l3 14h-8z') + S('M6 21a11 11 0 0 1 3-14M26 11a11 11 0 0 1-3 14', 2.6) + F('M6 5h6v6zM26 27h-6v-6z'),
  looting: F('M4 19h24v10H4z') + F('M14.300 11h3.400v6.500h-3.400z') + F('M9 11.500L16 3l7 8.500z'), dragging: man(24, 13, 1.05) + G('translate(8 25) rotate(-80)', man(0, 0, .85).replace(/^/, '')) + S('M14 22l5-5', 2.4),
  healing: F('M12 4h8v8h8v8h-8v8h-8v-8H4v-8h8z'), digging: shovel, building: hammer, assaulting: S('M4 26L16 14 28 26M4 15L16 3l12 12', 4), retreating: F('M12 3v6.500h7c6 0 10 4 10 9.500s-4 9.500-10 9.500H8V24h11c3 0 5-2 5-5s-2-5-5-5h-7v6.500L2 11.800z'),
  garrisoned: F('M4 3h24v26H4zM8 7v18h16V7z', E) + man(16, 17, 1), downed: G('translate(20 20) rotate(90)', man(0, 0, 1.2)) + F('M2 27.500h28V30H2z') + F('M7 5h4v4h4v4h-4v4H7v-4H3V9h4z'),
  piloting: F('M3 9h26v11h-9.500L16 16.500 12.500 20H3zM7 12.500v4h5v-4zM20 12.500v4h5v-4z', E) + S('M8 25a11 11 0 0 0 16 0', 2.4), shelling: shell(16, 10, 1.4) + F('M4 26h24v3H4z'), dead: S('M7 7l18 18M25 7L7 25', 4),
  // --- arayüz
  supply: F('M3 9h26v5H3zM3 16h26v12H3zM12 19.500v3h8v-3z', E) + F('M11 4h10v3.500h-10z'),
  command: F('M9 11h15v19H9zM12.500 14.500v4h8v-4zM12.500 21v2h8v-2zM12.500 25v2h8v-2z', E) + F('M11 1h2.500v8.500H11z') + S('M18 8a5 5 0 0 1 5-5M18 3.500', 0) + S('M18.500 8.500c0-3 1.500-5 4.500-5.500', 2),
  pop: F('M4 18C4 9 9 5 16 5s12 4 12 13z') + F('M2 19.700h28v3.200H2z') + F('M8 24.500h3c1 3 3 4 5 4s4-1 5-4h3c-1 5-4 6.500-8 6.500s-7-1.500-8-6.500z'),
  pause: F('M7 5h6.500v22H7zM18.500 5H25v22h-6.500z'), playbtn: F('M8 4l19 12L8 28z'), menu: F('M4 6.500h24V10H4zM4 14.300h24v3.400H4zM4 22h24v3.500H4z'), close: S('M7 7l18 18M25 7L7 25', 3.4), back: S('M20 5L9 16l11 11', 3.6), check: S('M5 17l7 8L27 7', 3.8),
  plus: F('M14 5h4v9h9v4h-9v9h-4v-9H5v-4h9z'), minus: F('M5 14h22v4H5z'), clock: O(16, 16, 12, 2.6) + S('M16 8v8.500l6 4', 2.6), under: F('M1 6h30v3H1z') + F('M4 11.500h7V14H4zM21 11.500h7V14h-7z') + F('M8 29V21.500a8 8 0 0 1 16 0V29h-4.500v-7a3.500 3.500 0 0 0-7 0v7z'), cam: F('M2 9h18v14H2z') + F('M22 14l8-5v14l-8-5z') + F('M5 5h7v2.500H5z'),
  flag: F('M6 2h3v28H6z') + F('M10.500 3.500H27l-4 5 4 5H10.500z'), alert: F('M16 2l15 27H1zM14.300 11l.7 9h2l.7-9zM14.500 22.500v3h3v-3z', E), vet: F('M16 8l12 9v5.500L16 14 4 22.500V17z'), target: O(16, 16, 11, 2.6) + O(16, 16, 4, 2.6), health: F('M12 4h8v8h8v8h-8v8h-8v-8H4v-8h8z'), kills: O(16, 16, 9, 2.6) + F('M14.700 1h2.600v11h-2.600zM14.700 20h2.600v11h-2.600zM1 14.700h11v2.600H1zM20 14.700h11v2.600H20z'),
  morning: F('M6 20a10 10 0 0 1 20 0z') + F('M1 22h30v2.500H1zM14.700 3h2.600v5h-2.600z') + S('M4.500 9l3.500 3M27.500 9L24 12', 2.4), noon: C(16, 16, 6.500) + S('M16 1.500v5M16 25.500v5M1.500 16h5M25.500 16h5M5.700 5.700l3.600 3.600M22.700 22.700l3.600 3.600M26.300 5.700l-3.600 3.600M9.300 22.700l-3.600 3.600', 2.6), dusk: F('M7 19a9 9 0 0 1 18 0z') + F('M1 20.500h30V23H1zM5 25h22v2.200H5zM10 29h12v2H10z'), night: F('M20 3a13 13 0 1 0 9 19A12 12 0 0 1 20 3z'),
  clear: C(16, 16, 6.500) + S('M16 1.500v5M16 25.500v5M1.500 16h5M25.500 16h5M5.700 5.700l3.600 3.600M22.700 22.700l3.600 3.600M26.300 5.700l-3.600 3.600M9.300 22.700l-3.600 3.600', 2.6), overcast: puff(16, 17, 1.45), rain: puff(16, 11, 1.25) + S('M9 21l-3 8M17 21l-3 8M25 21l-3 8', 2.4), snow: puff(16, 11, 1.25) + C(8, 24, 2) + C(16, 27, 2) + C(24, 24, 2), dust: S('M2 9h18c5 0 5-6 1-6M2 16h25M2 23h16c6 0 6 7 1 7', 2.8), sheet: F('M4 4l8 3v21l-8-3zM13.500 7l5.500-3v21l-5.500 3zM20.500 4l7.500 3v21l-7.500-3z'),
} as const;
export type IconName = keyof typeof I;
export const ICONS = Object.keys(I) as IconName[];
const ALIAS: Record<string, IconName> = { marksman: 'sniper', droneop: 'drone', house_a: 'house', house_b: 'house', barn: 'warehouse', office: 'apartment', shop: 'house', compound: 'house' };
export function icon(name: string, c = ''): string {
  const n = (name in I ? name : ALIAS[name] ?? 'target') as IconName;
  return `<svg class="i ${c}" viewBox="0 0 32 32" fill="currentColor" stroke="none" aria-hidden="true" focusable="false">${I[n]}</svg>`;
}
/** durum adı roller ile çakışmasın diye (ör. 'tunnel' yapı/durum aynı çizim) doğrudan ad kullanılır */
export const statusIcon = (s: string) => icon(s, 'st');
