// 気球の動き。乱数も実時間も使わないので、同じ操作なら必ず同じ場所に降りる。
import { FLIGHT, LAYERS, WINDS, GUIDES, GUIDE_LOOP, RANKS } from './config.js';

const vec = ({ dir, speed }) => {
  const a = (dir * Math.PI) / 180;
  return { x: Math.sin(a) * speed, z: -Math.cos(a) * speed }; // 正面は -z
};

export function makeCourse(index) {
  const w = WINDS[index % WINDS.length];
  const low = vec(w.low), high = vec(w.high);
  return {
    low, high,
    target: {
      x: low.x * w.target.low + high.x * w.target.high,
      z: low.z * w.target.low + high.z * w.target.high,
    },
  };
}

export function windAt(course, y) {
  const t = Math.min(1, Math.max(0, (y - LAYERS.boundary) / LAYERS.blend + 0.5));
  const k = t * t * (3 - 2 * t);
  return {
    x: course.low.x + (course.high.x - course.low.x) * k,
    z: course.low.z + (course.high.z - course.low.z) * k,
  };
}

export function newFlight(course) {
  return {
    course, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    tick: 0, top: 0, landed: false,
    heat: new Uint8Array(Math.round(FLIGHT.burnDelay / FLIGHT.step)), // 遅れて効く焚き火の列
  };
}

export function stepFlight(f, burning) {
  if (f.landed) return;
  const dt = FLIGHT.step;
  const i = f.tick % f.heat.length;
  const lift = f.heat[i];
  f.heat[i] = burning ? 1 : 0;
  f.tick++;

  let want = lift ? FLIGHT.riseSpeed : -FLIGHT.sinkSpeed;
  if (want > 0) want *= Math.min(1, Math.max(0, (FLIGHT.ceiling - f.y) / 10));
  f.vy += ((want - f.vy) * dt) / FLIGHT.response;
  f.y += f.vy * dt;

  if (f.y <= 0) {
    f.y = f.vy = f.vx = f.vz = 0;
    if (f.top >= FLIGHT.hopHeight) f.landed = true;
    return;
  }
  f.top = Math.max(f.top, f.y);
  const w = windAt(f.course, f.y);
  f.vx += ((w.x - f.vx) * dt) / FLIGHT.windResponse;
  f.vz += ((w.z - f.vz) * dt) / FLIGHT.windResponse;
  f.x += f.vx * dt;
  f.z += f.vz * dt;
}

export const distanceToTarget = (f) =>
  Math.hypot(f.x - f.course.target.x, f.z - f.course.target.z);

export const rankOf = (d) => RANKS.find((r) => d <= r.within)?.id ?? 'miss';

// ほかの気球の位置。その高さの風だけで決まる。size は現れるとき・去るときの大きさ。
export function guideAt(course, i, time) {
  const g = GUIDES[i], half = GUIDE_LOOP / 2;
  const u = ((((g.at + half + time) % GUIDE_LOOP) + GUIDE_LOOP) % GUIDE_LOOP) - half;
  const w = windAt(course, g.height);
  return { x: w.x * u, y: g.height, z: -g.ahead + w.z * u, size: Math.min(1, (half - Math.abs(u)) / 3) };
}
