// Yumruk, işaret, baget ve anahtar tutuşu kapsül çarpışmalı küçük bir çözücüyle bulundu (değme = 0, iç içe geçme yok).
// El pozları: derece cinsinden 25 sayı. Baş parmak [bükme, açma, dönme, MCP, IP], sonra işaret..serçe [MCP, PIP, DIP, yana, -]. Özgün.
export type Pose = Float32Array;
const P = (t: number[], a: number[], b: number[], c: number[], d: number[]): Pose => Float32Array.from([...t, ...[a, b, c, d].flatMap(f => [f[0], f[1], f[2], f[3], 0])]);
/** yana: + = orta parmaktan uzağa */
export const POSES = {
  rest: P([4, 4, 6, 14, 18], [18, 26, 14, -4], [24, 32, 18, 0], [30, 36, 20, -3], [32, 36, 20, -6]),
  palmUp: P([-10, -16, 0, 2, 4], [4, 9, 5, 3], [9, 13, 8, 0], [13, 16, 9, 0], [12, 18, 10, 3]),
  palmDown: P([2, 2, 6, 8, 10], [2, 7, 4, -3], [4, 9, 6, 0], [4, 9, 6, -2], [2, 8, 6, -4]),
  point: P([24, -23, 14.5, 47.9, 44], [2, 6, 3, -4], [88, 101, 52, 0], [86.8, 103, 53.7, 2.8], [86.4, 92.8, 48.3, 5.9]),
  fist: P([-11.2, -15.2, 42.2, 62, 14.8], [88.8, 101.6, 52.4, 4.3], [90, 102.7, 53.3, 0], [87.1, 103.1, 53.6, 2.7], [86.6, 92.7, 48.3, 5.7]),
  gather: P([18, 14, 24, 14, 18], [44, 34, 20, -6], [48, 34, 20, 0], [50, 36, 20, -4], [50, 38, 22, -10]),
  baton: P([11.9, -0.8, 31.6, 34.2, 32.5], [40.4, 78.3, 40.7, -10], [50.1, 89, 45.5, 0], [64.2, 98.2, 51.5, -8], [82, 73.9, 38.7, 8]),
  key: P([11.3, -43.6, 20.3, 61.8, 44.7], [24.3, 67.3, 35.2, -10], [22.4, 77.8, 39.3, 0], [22.6, 67.8, 34.9, -7.7], [10.8, 56.8, 29.9, -16]),
  open: P([-8, -10, 4, 2, 4], [26, 24, 14, 2], [28, 26, 14, 0], [30, 26, 14, 0], [30, 26, 14, 3]),
};
export type PoseName = keyof typeof POSES;
/** baget pozunun tuttuğu eksen (el uzayı, m): kavrama noktası ve uca doğru yön. Poz ile birlikte çözüldü. */
export const GRIP = { p: [-0.0182, -0.0427, -0.0917] as [number, number, number], d: [-0.491, -0.093, -0.866] as [number, number, number] };
