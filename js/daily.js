// 「今日の風」。日付だけから作るので、同じ日なら誰でも同じ風になる。
// 自動操縦で実際に飛ばし、降りた場所を×印にするので、必ずたどり着ける。
import { FLIGHT, STAGES } from './config.js';
import { SEASONS } from './looks.js';
import { courseFrom, newFlight, stepFlight, inRiver } from './sim.js';

const HEIGHTS = { 1: [22, 62], 2: [16, 43, 74], 4: [10, 24, 40, 57, 80] };

// 各層で決めた秒数ただよってから離す操縦。flare なら地面の手前で一度焚く
export function fly(course, secs, flare = true) {
  const f = newFlight(course), heights = HEIGHTS[course.tops.length];
  while (!f.landed && f.tick < 60 * 300) {
    let t = f.tick * FLIGHT.step, k = 0;
    while (k < secs.length && t >= secs[k]) t -= secs[k++];
    stepFlight(f, k < secs.length ? secs[k] > 0 && f.y + f.vy * 2.2 < heights[k] : flare && f.vy < -1.3 && f.y < 4.6 && f.y > 3);
  }
  return f;
}

export function dateKey(d = new Date()) {
  const two = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

export function dailyFlight(key) {
  let seed = 1;
  for (const c of key) seed = (seed * 131 + c.charCodeAt(0)) % 2147483647;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  for (let i = 0; i < 5; i++) rnd();
  const names = Object.keys(STAGES), stage = names[int(0, names.length - 1)];
  const look = SEASONS[stage][seed % 2]; // 風の決め方には影響しない
  const n = STAGES[stage].tops.length + 1;
  const winds = (side) => Array.from({ length: n }, (_, i) => ({
    dir: (i % 2 ? -side : side) * int(14, 48), // 隣り合う層は左右を逆にする
    speed: (28 + int(0, 6) + Math.round((i * 26) / (n - 1))) / 10,
  }));
  for (let tries = 0; tries < 500; tries++) {
    const side = rnd() < 0.5 ? -1 : 1;
    const spec = { stage, look, winds: winds(side), target: { x: 0, z: 0 } };
    if (stage === 'dusk') spec.shift = { at: int(30, 38), over: 5, after: winds(-side) };
    if (stage === 'valley') spec.valley = { dir: 180 + int(-20, 20), speed: int(24, 30) / 10 };
    const secs = Array.from({ length: n }, () => int(0, n > 3 ? 12 : 20));
    if (secs.filter((s) => s > 4).length < 2) continue;
    const course = courseFrom(spec), f = fly(course, secs), sec = f.tick * FLIGHT.step;
    if (!f.landed || f.bounces || f.wet || sec < 50 || sec > 95) continue;
    if (f.z > -190 || f.z < -260 || Math.abs(f.x) > 45) continue;
    if (inRiver(course, f.x, f.z + 16)) continue;
    spec.target = { x: Math.round(f.x * 10) / 10, z: Math.round(f.z * 10) / 10 };
    return { spec, secs };
  }
  return null;
}
