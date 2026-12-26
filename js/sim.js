// 気球の動き。乱数も実時間も使わないので、同じ操作なら必ず同じ場所に降りる。
import { FLIGHT, TOUCH, BAG, LAYER_BLEND, STAGES, FLIGHTS, SHIFT_NOTICE, GUIDES, GUIDE_LOOP, RANKS } from './config.js';

const vec = ({ dir, speed }) => {
  const a = (dir * Math.PI) / 180;
  return { x: Math.sin(a) * speed, z: -Math.cos(a) * speed }; // 正面は -z
};
const mix = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });

export function makeCourse(index) {
  const f = FLIGHTS[index % FLIGHTS.length], stage = STAGES[f.stage];
  const course = {
    stage: f.stage, tops: stage.tops, river: stage.river || null,
    winds: f.winds.map(vec),
    shift: f.shift ? { at: f.shift.at, over: f.shift.over, after: f.shift.after.map(vec) } : null,
    target: { x: 0, z: 0 },
  };
  for (const [layer, sec] of f.target) {
    const w = course.winds[layer];
    course.target.x += w.x * sec;
    course.target.z += w.z * sec;
  }
  return course;
}

function layered(winds, tops, y) {
  let w = winds[0];
  tops.forEach((top, i) => {
    const t = Math.min(1, Math.max(0, (y - top) / LAYER_BLEND + 0.5));
    w = mix(w, winds[i + 1], t * t * (3 - 2 * t));
  });
  return w;
}
// 風が変わった割合（0 から 1）と、その積み重ね（秒）
const turned = (s, t) => Math.min(1, Math.max(0, (t - s.at) / s.over));
const turnedSum = (s, t) => (t <= s.at ? 0 : t < s.at + s.over ? (t - s.at) ** 2 / (2 * s.over) : t - s.at - s.over / 2);

export function windAt(course, y, time = 0) {
  const w = layered(course.winds, course.tops, y);
  return course.shift ? mix(w, layered(course.shift.after, course.tops, y), turned(course.shift, time)) : w;
}

export function inRiver(course, x, z) {
  const r = course.river;
  return !!r && Math.abs(z - r.z - r.wave * Math.sin(x / r.length)) < r.half;
}

export function newFlight(course) {
  return {
    course, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    tick: 0, top: 0, landed: false, bounces: 0, wet: false, bag: null,
    trail: [{ x: 0, y: 0, z: 0 }], // 航跡。0.25秒ごとに記録する
    heat: new Uint8Array(Math.round(FLIGHT.burnDelay / FLIGHT.step)), // 遅れて効く焚き火の列
  };
}

// 砂袋は1回の飛行に1つだけ。気球の勢いのまま離れ、風に流されて落ちる
export const canDrop = (f) => !f.bag && !f.landed && f.y >= BAG.minHeight;
export function dropBag(f) {
  if (!canDrop(f)) return false;
  f.bag = { x: f.x, y: f.y, z: f.z, vx: f.vx, vy: f.vy, vz: f.vz, down: false, wet: false };
  return true;
}
function stepBag(f) {
  const b = f.bag, dt = FLIGHT.step;
  if (!b || b.down) return;
  const w = windAt(f.course, b.y, f.tick * dt);
  b.vy -= (BAG.gravity + BAG.drag * b.vy) * dt;
  b.vx += ((w.x - b.vx) * dt) / BAG.windResponse;
  b.vz += ((w.z - b.vz) * dt) / BAG.windResponse;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  if (b.y <= 0) { b.y = 0; b.down = true; b.wet = inRiver(f.course, b.x, b.z); }
}

export function stepFlight(f, burning) {
  if (f.landed) return;
  const dt = FLIGHT.step;
  const i = f.tick % f.heat.length;
  const lift = f.heat[i];
  f.heat[i] = burning ? 1 : 0;
  f.tick++;
  stepBag(f);

  let want = lift ? FLIGHT.riseSpeed : -FLIGHT.sinkSpeed;
  if (want > 0) want *= Math.min(1, Math.max(0, (FLIGHT.ceiling - f.y) / 10));
  f.vy += ((want - f.vy) * dt) / FLIGHT.response;
  f.y += f.vy * dt;

  if (f.tick % 15 === 0 && f.y > 0) f.trail.push({ x: f.x, y: f.y, z: f.z });
  if (f.y <= 0) {
    f.y = 0;
    const flown = f.top >= FLIGHT.hopHeight;
    if (flown && inRiver(f.course, f.x, f.z)) { f.landed = f.wet = true; f.vx = f.vy = f.vz = 0; return; }
    if (flown && f.vy < -TOUCH.soft && f.bounces < TOUCH.most) { f.vy *= -TOUCH.kick; f.bounces++; }
    else { f.vx = f.vy = f.vz = 0; f.landed = flown; return; }
  }
  f.top = Math.max(f.top, f.y);
  const w = windAt(f.course, f.y, f.tick * dt);
  f.vx += ((w.x - f.vx) * dt) / FLIGHT.windResponse;
  f.vz += ((w.z - f.vz) * dt) / FLIGHT.windResponse;
  f.x += f.vx * dt;
  f.z += f.vz * dt;
}

export const distanceToTarget = (f, p = f) =>
  Math.hypot(p.x - f.course.target.x, p.z - f.course.target.z);

export const rankOf = (d, wet = false) => (wet ? 'river' : RANKS.find((r) => d <= r.within)?.id ?? 'miss');

export const guideHeight = (course, i) => GUIDES[i].heights[course.tops.length - 1];

// ほかの気球の位置。その高さの風だけで決まる。time は飛び立ってからの秒（前は負）。
// size は現れるとき・去るときの大きさ。
export function guideAt(course, i, time) {
  const g = GUIDES[i], y = guideHeight(course, i), half = GUIDE_LOOP / 2;
  const u = ((((g.at + half + time) % GUIDE_LOOP) + GUIDE_LOOP) % GUIDE_LOOP) - half;
  const now = time + SHIFT_NOTICE, born = now - u - half; // 前ぶれの分だけ先の風に乗る
  const w = windAt(course, y, born);
  let x = w.x * u, z = -g.ahead + w.z * u;
  if (course.shift) {
    const s = course.shift, a = layered(course.winds, course.tops, y), b = layered(s.after, course.tops, y);
    const k = turnedSum(s, now) - turnedSum(s, born) - turned(s, born) * (now - born);
    x += (b.x - a.x) * k; z += (b.z - a.z) * k;
  }
  return { x, y, z, size: Math.min(1, (half - Math.abs(u)) / 3) };
}
