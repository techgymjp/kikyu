import test from 'node:test';
import assert from 'node:assert/strict';
import { FLIGHT, FLIGHTS, GUIDES, SHIFT_NOTICE } from '../js/config.js';
import { fly, dailyFlight } from '../js/daily.js';
import { courseFrom, makeCourse, newFlight, stepFlight, distanceToTarget, windAt, guideAt, guideHeight, rankOf, inRiver, dropBag, canDrop } from '../js/sim.js';

test('焚いてから約1.5秒は上がらず、そのあと上がる', () => {
  const f = newFlight(makeCourse(0));
  let t = 0;
  while (f.y <= 0) { stepFlight(f, true); t += FLIGHT.step; }
  assert.ok(Math.abs(t - FLIGHT.burnDelay) < 0.05, `${t}`);
});

test('同じ操作なら同じ場所に降りる', () => {
  const a = fly(makeCourse(8), [10, 20, 5]), b = fly(makeCourse(8), [10, 20, 5]);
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
    // 種を決めた手探りで、良い秒数の組を探す
    let seed = 12345;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 900; k++) tryIt(Array.from({ length: n }, () => rnd() * (n > 3 ? 18 : 34)));
    for (const w of [5, 2, 5, 2, 0.6, 2, 0.6]) for (let k = 0; k < 400 && best.d > 0.6; k++) tryIt(best.s.map((v) => Math.max(0, v + (rnd() - 0.5) * 2 * w)));
    console.log(`飛行${i + 1}`, best, c.target);
    assert.ok(best.d < 1);
    assert.ok(best.sec > 35 && best.sec < 110);
    if (c.river) for (let a = 0; a < 7; a++) assert.ok(!inRiver(c, c.target.x + 14 * Math.sin(a), c.target.z + 14 * Math.cos(a)));
    if (c.river) assert.ok(c.target.z < c.river.z - 30 && inRiver(c, 0, c.river.z));
  });
});

test('ほかの気球は、その高さの風どおりに流れる。風が変わるときは先に曲がる', () => {
  for (const [n, times] of [[0, [0]], [8, [0, 20, 31.5, 36, 60]], [4, [0, 10, 25]], [6, [0, 30]]]) {
    const c = makeCourse(n), e = 1e-4;
    GUIDES.forEach((_, i) => times.forEach((t) => {
      const p = guideAt(c, i, t), q = guideAt(c, i, t + e), w = windAt(c, guideHeight(c, i), t + SHIFT_NOTICE, i === 0 ? p.z : 0);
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

test('谷の中だけ風が逆になる', () => {
  const c = makeCourse(4), z = c.target.z;
  assert.ok(windAt(c, 10, 0, 0).z < 0 && windAt(c, 10, 0, z).z > 0 && windAt(c, 40, 0, z).z < 0);
});

test('今日の風: 1年分すべて、同じ日付なら同じで、×印へたどり着ける', () => {
  const seen = {};
  for (let i = 0; i < 366; i++) {
    const key = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10), a = dailyFlight(key);
    assert.ok(a, key);
    if (i < 20) assert.deepEqual(a, dailyFlight(key));
    const f = fly(courseFrom(a.spec), a.secs);
    assert.ok(distanceToTarget(f) < 0.2 && !f.wet, key);
    seen[a.spec.stage] = (seen[a.spec.stage] || 0) + 1;
  }
  console.log('舞台の出方', seen);
  assert.equal(Object.keys(seen).length, 5);
});

test('巻き戻し: 同じ操作を飛ばし直すと、途中の場所も砂袋もぴったり同じ', async () => {
  const { replay } = await import('../js/sim.js');
  for (const i of [2, 4, 8]) {
    const course = makeCourse(i), a = newFlight(course), log = [], at = [];
    while (!a.landed && log.length < 60 * 200) {
      if (log.length === 1300) dropBag(a);
      log.push(a.tick < 900 || a.tick % 400 < 60);
      stepFlight(a, log.at(-1));
      at.push([a.x, a.y, a.z, a.bag?.x]);
    }
    const until = log.length - 1200, b = replay(course, log, until, 1300);
    assert.deepEqual([b.x, b.y, b.z, b.bag?.x], at[until - 1]);
    for (let k = until; k < log.length; k++) stepFlight(b, log[k]);
    assert.deepEqual([b.x, b.z, b.landed], [a.x, a.z, a.landed]);
  }
});
