import test from 'node:test';
import assert from 'node:assert/strict';
import { FLIGHT, FLIGHTS, GUIDES, SHIFT_NOTICE } from '../js/config.js';
import { makeCourse, newFlight, stepFlight, distanceToTarget, windAt, guideAt, guideHeight, rankOf, inRiver, dropBag, canDrop } from '../js/sim.js';

// 各層で決めた秒数ただよってから離す操縦。flare なら地面の手前で一度焚く
export function fly(course, secs, flare = true) {
  const f = newFlight(course), heights = course.tops.length === 1 ? [22, 62] : [16, 43, 74];
  while (!f.landed && f.tick < 60 * 300) {
    let t = f.tick * FLIGHT.step, k = 0;
    while (k < secs.length && t >= secs[k]) t -= secs[k++];
    stepFlight(f, k < secs.length ? secs[k] > 0 && f.y + f.vy * 2.2 < heights[k] : flare && f.vy < -1.3 && f.y < 4.6 && f.y > 3);
  }
  return f;
}

test('焚いてから約1.5秒は上がらず、そのあと上がる', () => {
  const f = newFlight(makeCourse(0));
  let t = 0;
  while (f.y <= 0) { stepFlight(f, true); t += FLIGHT.step; }
  assert.ok(Math.abs(t - FLIGHT.burnDelay) < 0.05, `${t}`);
});

test('同じ操作なら同じ場所に降りる', () => {
  const a = fly(makeCourse(4), [10, 20, 5]), b = fly(makeCourse(4), [10, 20, 5]);
  assert.ok(a.landed);
  assert.deepEqual([a.x, a.z, a.tick], [b.x, b.z, b.tick]);
});

test('そのまま落ちると跳ね、手前で一度焚くと跳ねない', () => {
  const c = makeCourse(0), hard = fly(c, [12, 20], false), soft = fly(c, [12, 20]);
  assert.ok(hard.bounces >= 1);
  assert.equal(soft.bounces, 0);
});

FLIGHTS.forEach((spec, i) => {
  test(`飛行${i + 1}（${spec.stage}）: 跳ねずに1m以内へ降りられる`, () => {
    const c = makeCourse(i), n = c.winds.length;
    let best = { d: 1e9 };
    const tryIt = (s) => {
      if (s.some((v) => v < 0)) return;
      const f = fly(c, s), d = distanceToTarget(f);
      if (!f.wet && !f.bounces && d < best.d) best = { d, s, sec: f.tick * FLIGHT.step };
    };
    const grid = (fn, r, k = 0, s = []) => (k === n ? fn(s) : r.forEach((v) => grid(fn, r, k + 1, [...s, v])));
    grid(tryIt, n === 2 ? [2, 6, 10, 14, 18, 22, 26, 30, 34] : [0, 4, 8, 12, 16, 20, 24, 28]);
    for (const step of [1.5, 0.5, 0.12]) { const o = best.s; grid((d) => tryIt(o.map((v, k) => v + d[k] * step)), [-3, -2, -1, 0, 1, 2, 3]); }
    console.log(`飛行${i + 1}`, best, c.target);
    assert.ok(best.d < 1);
    assert.ok(best.sec > 35 && best.sec < 110);
    if (c.river) for (let a = 0; a < 7; a++) assert.ok(!inRiver(c, c.target.x + 14 * Math.sin(a), c.target.z + 14 * Math.cos(a)));
    if (c.river) assert.ok(c.target.z < c.river.z - 30 && inRiver(c, 0, c.river.z));
  });
});

test('ほかの気球は、その高さの風どおりに流れる。風が変わるときは先に曲がる', () => {
  for (const [n, times] of [[0, [0]], [4, [0, 20, 31.5, 36, 60]]]) {
    const c = makeCourse(n), e = 1e-4;
    GUIDES.forEach((_, i) => times.forEach((t) => {
      const p = guideAt(c, i, t), q = guideAt(c, i, t + e), w = windAt(c, guideHeight(c, i), t + SHIFT_NOTICE);
      assert.ok(Math.abs((q.x - p.x) / e - w.x) < 1e-2 && Math.abs((q.z - p.z) / e - w.z) < 1e-2, `${n} ${i} ${t}`);
    }));
  }
});

test('砂袋: 10m以上で1つだけ落とせ、狙えば中心1m以内に落ち、気球より先に着く', () => {
  const c = makeCourse(0);
  let best = { d: 1e9 };
  const tryIt = (a, b, h) => { // 低い所で a 秒、高い所で b 秒。降りる途中の h m で落とす
    const f = newFlight(c);
    while (!f.landed) {
      const t = f.tick / 60;
      stepFlight(f, t < a ? f.y + f.vy * 2.2 < 22 : t < a + b ? f.y + f.vy * 2.2 < 62 : false);
      if (t > a + b && f.y < h) dropBag(f);
    }
    assert.ok(f.bag.down);
    const d = distanceToTarget(f, f.bag);
    if (d < best.d) best = { d, a, b, h, landing: distanceToTarget(f) };
  };
  for (let a = 16; a <= 30; a += 2) for (let b = 14; b <= 24; b += 2) for (const h of [11, 16, 22, 30]) tryIt(a, b, h);
  for (const q of [0.6, 0.2]) { const { a, b, h } = best; for (let m = -3; m <= 3; m++) for (let n = -3; n <= 3; n++) for (const k of [-3, -1, 0, 1, 3]) tryIt(a + m * q, b + n * q, Math.max(10.5, h + k * q * 2)); }
  console.log('砂袋の最良', best);
  assert.ok(best.d < 1);
  const f = newFlight(c); f.y = 9.9;
  assert.equal(dropBag(f), false);
  f.y = 10;
  assert.equal(dropBag(f), true);
  assert.equal(canDrop(f), false);
});

test('結果の境目', () => {
  assert.deepEqual([1, 1.01, 5, 15, 30, 30.1].map((d) => rankOf(d)), ['bull', 'gold', 'gold', 'silver', 'ok', 'miss']);
  assert.equal(rankOf(0.5, true), 'river');
});
