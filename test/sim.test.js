import test from 'node:test';
import assert from 'node:assert/strict';
import { FLIGHT, WINDS, GUIDES } from '../js/config.js';
import { makeCourse, newFlight, stepFlight, distanceToTarget, windAt, guideAt, rankOf } from '../js/sim.js';

// 低い所で a 秒、高い所で b 秒ただよってから離す操縦
function fly(course, a, b) {
  const f = newFlight(course);
  const hold = (h) => f.y + f.vy * 2.2 < h;
  while (!f.landed && f.tick < 60 * 400) {
    const t = f.tick * FLIGHT.step;
    stepFlight(f, t < a ? hold(22) : t < a + b ? hold(62) : false);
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
  const a = fly(makeCourse(0), 12, 30), b = fly(makeCourse(0), 12, 30);
  assert.ok(a.landed);
  assert.deepEqual([a.x, a.z, a.tick], [b.x, b.z, b.tick]);
});

WINDS.forEach((_, i) => {
  test(`風${i + 1}: 1m以内に降りられる。下の風だけでは届かない`, () => {
    const c = makeCourse(i);
    let best = { d: 1e9 };
    const tryIt = (a, b) => {
      const f = fly(c, a, b), d = distanceToTarget(f);
      if (d < best.d) best = { d, a, b, sec: f.tick * FLIGHT.step };
    };
    for (let a = 2; a <= 40; a += 2) for (let b = 14; b <= 60; b += 2) tryIt(a, b);
    for (const s of [0.5, 0.1]) {
      const { a, b } = best;
      for (let p = -5; p <= 5; p++) for (let q = -5; q <= 5; q++) tryIt(a + p * s, b + q * s);
    }
    console.log(`風${i + 1}`, best);
    assert.ok(best.d < 1);
    assert.ok(best.sec > 45 && best.sec < 110);
    for (let t = 0; t < 150; t++) {
      const { low, target } = c;
      assert.ok(Math.hypot(low.x * t - target.x, low.z * t - target.z) > 30);
    }
    // 下と上は左右が逆
    assert.ok(c.low.x * c.high.x < 0);
  });
});

test('ほかの気球は、その高さの風どおりに流れる', () => {
  const c = makeCourse(0);
  GUIDES.forEach((g, i) => {
    const p = guideAt(c, i, 0), q = guideAt(c, i, 1), w = windAt(c, g.height);
    assert.ok(Math.abs(q.x - p.x - w.x) < 1e-9 && Math.abs(q.z - p.z - w.z) < 1e-9);
  });
});

test('結果の境目', () => {
  assert.deepEqual([1, 1.01, 5, 15, 30, 30.1].map(rankOf), ['bull', 'gold', 'gold', 'silver', 'ok', 'miss']);
});
