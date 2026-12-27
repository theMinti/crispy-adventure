// Beden fiziği: ivme ve fren, darbe itkisi, gövde gövdeye itişme, çarpma ve devrilme zinciri.
// Yürüme hızı (vx, vz) ile darbe itkisi (kx, kz) ayrı tutulur: itilen biri yürümeye çalışırken de savrulur.
import { TICK, type Actor } from '../core/types'; import { angDiff, clamp } from '../core/math';
import type { Core, Zed } from './state'; import { collide } from './move';
/** Kütle oranı (oyuncu 1) */
export const mass = (q: Zed): number => q.kind === 'brute' ? 2.6 : q.kind === 'crawler' || !q.legs ? .7 : q.kind === 'sprinter' ? .85 : 1;
/** Hızı hedefe en çok a (m/sn²) ile yaklaştır; sona doğru yumuşar */
export function drive(o: Actor, tx: number, tz: number, a: number, dt = TICK): void { const dx = tx - o.vx, dz = tz - o.vz, d = Math.hypot(dx, dz); if (d < 1e-4) { o.vx = tx; o.vz = tz; return; } const s = Math.min(a * dt, d * Math.min(1, dt * 14)) / d; o.vx += dx * s; o.vz += dz * s; }
/** İtki ver (m/sn) */
export function push(o: Actor, dir: number, v: number): void { o.kx = clamp((o.kx ?? 0) + Math.cos(dir) * v, -6, 6); o.kz = clamp((o.kz ?? 0) + Math.sin(dir) * v, -6, 6); }
/** Açıyı hedefe çevir: yumuşak ama en çok w rad/sn */
export function turn(o: Actor, want: number, rate: number, w: number, dt = TICK): void { const d = angDiff(o.yaw, want), m = w * dt; o.yaw += clamp(d * Math.min(1, dt * rate), -m, m); }
/** Adım boyu (bir çevrim, m): çizimdeki yürüyüşle aynı eğri, ayak sesi ayak basınca çıksın */
export const strideOf = (v: number, run: boolean, crouch: boolean): number => crouch ? .42 + .42 * v : run ? .95 + .36 * v : .56 + .42 * v;
/** Zemin tutuşu 0..1: ıslak zeminde ve karda kalkış/duruş uzar */
export const grip = (s: Core): number => s.player.inBld ? 1 : 1 - .28 * s.weather.wetGround - .3 * s.weather.snowCover;

/** Zombi ile oyuncunun gövde teması. Yavaş temas iter; koşarak çarpma omuz atar, ikisini de sarsar. */
export function touchPlayer(s: Core, q: Zed): void {
  const p = s.player; if (p.dead) return; const low = q.state === 'down' || !q.legs, R = q.kind === 'brute' ? .66 : low ? .42 : .55; let dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d >= R) return; if (d < 1e-3) { dx = Math.cos(p.yaw); dz = Math.sin(p.yaw); d = 1; } const ux = dx / d, uz = dz / d, pen = R - Math.min(d, R), m = mass(q);
  const v = Math.hypot(p.vx, p.vz), close = (p.vx - q.vx) * ux + (p.vz - q.vz) * uz;
  if (!low && p.running && close > 2.4 && (p.vx * ux + p.vz * uz) > 1.8 && !(q.bumpT! > s.time.t)) { // omuz atma
    q.bumpT = s.time.t + .8; const st = s.lvl('strength'), a = Math.atan2(uz, ux), f = close / m * .55; p.vx *= .42; p.vz *= .42; push(p, a + Math.PI, .5 * m); p.endurance = Math.max(0, p.endurance - 4 * s.stat('end_cost')); s.ev({ t: 'swing', x: p.x, z: p.z, yaw: a, w: 'shove' }); s.emit(q.x, q.z, 6);
    if (m < 2) { q.hitT = s.time.t; q.hitDir = a; q.hitPart = 0; knock(s, q, a, f, s.rng.ok(.22 + st * .045)); s.xp('strength', .8); }
    if (p.act !== 'fall' && s.rng.ok((m > 2 ? .5 : .07) * s.stat('fall') * (p.endurance < 20 ? 2 : 1))) { p.act = 'fall'; p.actT = 0; p.actDur = 1.3; }
  }
  const into = p.vx * ux + p.vz * uz; if (!low && into > 0) { p.vx -= ux * into * .28 * Math.min(1.6, m); p.vz -= uz * into * .28 * Math.min(1.6, m); } // omuzla itmek yavaşlatır
  // yük paylaşımı: zombi ağırsa ve üstüne geliyorsa oyuncu geriler
  const share = clamp(.12 + .2 * (m - 1) + (v < .3 ? .1 : 0), .08, .55); q.x += ux * pen * (1 - share); q.z += uz * pen * (1 - share); collide(s.world, q, .26); const left = R - Math.hypot(q.x - p.x, q.z - p.z); if (left > .001 && !['climb', 'vault', 'sleep'].includes(p.act)) { const k = Math.min(left, .06); p.x -= ux * k; p.z -= uz * k; collide(s.world, p, .27); }
}
/** Sendelet ya da devir */
export function knock(s: Core, q: Zed, dir: number, v: number, fall: boolean): void { if (q.state === 'dead' || q.act === 'climb') return; if (q.state !== 'down') { q.state = fall && q.legs ? 'down' : 'stagger'; q.act = 'none'; q.actT = 0; q.cd = fall && q.legs ? s.rng.r(1.3, 2.4) : .3 + v * .12; } q.vx = Math.cos(dir) * v; q.vz = Math.sin(dir) * v; }
/** Savrulan bedenin çarptıklarını sars: kalabalıkta domino */
export function domino(s: Core, q: Zed, near: Zed[]): void {
  const v = Math.hypot(q.vx, q.vz); if (v < 1.1) return; for (const f of near) { if (f === q || f.state === 'dead' || f.state === 'down' || !f.legs || f.act === 'climb' || f.bumpT! > s.time.t) continue; const ux = f.x - q.x, uz = f.z - q.z, d = Math.hypot(ux, uz); if (d > .62 || d < .01) continue; const c = (q.vx * ux + q.vz * uz) / d; if (c < .9) continue; f.bumpT = s.time.t + .7; const m = mass(f), t = c * mass(q) / (mass(q) + m); q.vx -= ux / d * t * .8; q.vz -= uz / d * t * .8; if (m < 2) { f.hitT = s.time.t; f.hitDir = Math.atan2(uz, ux); f.hitPart = 0; knock(s, f, f.hitDir, t * 1.1, c > 2.1 && s.rng.ok(.3)); } }
}
